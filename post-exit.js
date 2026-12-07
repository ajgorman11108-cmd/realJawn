'use strict';
// Passive counterfactual audit. Never edits paper exits, sends signals or claims actual fills.
const BidAudit=require('./bid-audit');
const VERSION='v48.1-post-exit-1', HORIZONS=[30,60,120,300], TOLERANCE=5000, GAP=20000, finite=Number.isFinite;
const valid=(x,w)=>x?.status==='complete'&&finite(x.completedAt)&&finite(w?.end)&&x.completedAt<w.end&&finite(x.exitBid)&&x.exitBid>=0&&x.exitBid<=1&&finite(x.contracts)&&x.contracts>0&&finite(x.cost)&&x.cost>=0;
const events=w=>Object.values(w?.events||{});
function needs(w,now){return finite(w?.end)&&now<w.end&&events(w).some(x=>valid(x,w)&&x.completedAt<=now&&!x.postExit?.closedAt);}
function point(x,bid,at){return {bid,at,grossPnL:x.contracts*bid-x.cost,vsExit:x.contracts*(bid-x.exitBid)};}
function observe(w,d,now){if(!w)return false;let changed=false;for(const x of events(w)){
 if(!valid(x,w))continue;
 let a=x.postExit;
 // Old completed trades are not reconstructed. Start only in the original live market.
 if(!a&&d&&now<w.end&&now>=x.completedAt){a=x.postExit={version:VERSION,startedAt:now,peak:point(x,x.exitBid,x.completedAt),trough:point(x,x.exitBid,x.completedAt),last:point(x,x.exitBid,x.completedAt),observations:0,gaps:0,maxGapMs:0,horizons:{},recoveredAt:null};changed=true;}
 if(!a||a.closedAt)continue;
 const t=d?.bookReceived,b=BidAudit.observed(d,x.side,now);
 if(finite(t)&&t>a.last.at&&t<w.end&&t<=now&&now-t<=12000&&finite(b)&&b>=0&&b<=1){
  const elapsed=t-a.last.at;a.maxGapMs=Math.max(a.maxGapMs,elapsed);if(elapsed>GAP)a.gaps++;
  const p=point(x,b,t);a.last=p;a.observations++;
  if(b>a.peak.bid)a.peak=p;if(b<a.trough.bid)a.trough=p;
  if(a.recoveredAt===null&&x.grossPnL<0&&p.grossPnL>1e-9)a.recoveredAt=t;
  for(const k of HORIZONS){const due=x.completedAt+k*1000;if(!a.horizons[k]&&t>=due&&t<=due+TOLERANCE)a.horizons[k]=p;}
  changed=true;
 }
 for(const k of HORIZONS){const due=x.completedAt+k*1000;if(!a.horizons[k]&&(now>due+TOLERANCE||now>=w.end)){a.horizons[k]={missing:true,reason:due>=w.end?'Horizon beyond market close':'No observed quote near horizon'};changed=true;}}
 if(now>=w.end){const tail=w.end-a.last.at;a.maxGapMs=Math.max(a.maxGapMs,tail);if(tail>GAP)a.gaps++;a.closedAt=w.end;changed=true;}
 }return changed;}
function awaiting(w){return events(w).some(x=>x.postExit&&!x.postExit.settlement);}
function settle(w,y,now){if(![0,1].includes(y)||!w||now<w.end)return false;let changed=false;for(const x of events(w)){const a=x.postExit;if(!a||a.settlement)continue;const payout=(x.side==='UP'?1:0)===y?1:0;a.settlement={outcome:y,payout,at:now,grossPnL:x.contracts*payout-x.cost,vsExit:x.contracts*(payout-x.exitBid),basis:'Hypothetical hold to official settlement; not a realized exit'};changed=true;}return changed;}
function report(s){const all=Object.values(s.windows).flatMap(events).filter(x=>x.postExit), observed=all.filter(x=>x.postExit.observations>0), losses=observed.filter(x=>x.grossPnL<0), recovered=losses.filter(x=>x.postExit.recoveredAt!==null);return {tracked:all.length,observed:observed.length,closed:all.filter(x=>x.postExit.closedAt).length,withGaps:all.filter(x=>x.postExit.gaps>0).length,lossesObserved:losses.length,recovered:recovered.length,betterBid:observed.filter(x=>x.postExit.peak.bid>x.exitBid).length,settled:all.filter(x=>x.postExit.settlement).length};}
module.exports={VERSION,HORIZONS,needs,observe,awaiting,settle,report};

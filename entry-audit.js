'use strict';
// Observational entry opportunity metric, NOT a realized trade or a calibrated forecast.
const BidAudit=require('./bid-audit'),Rel=require('./scalp-reliability');
const VERSION='v48.1-entry-path-1', MOVE=.05, GAP=20000, EPS=1e-9, finite=Number.isFinite;
const events=w=>Object.values(w?.events||{});
const eligible=(x,w)=>finite(x.at)&&finite(x.ask)&&x.ask>0&&x.ask<1&&finite(w.end)&&x.at<w.end&&['UP','DOWN'].includes(x.side);
const point=(bid,at)=>({bid,at});
const update=(p,bid,at)=>!p||bid>p.bid?point(bid,at):p;
function needs(w,now){return !!w&&now<w.end&&events(w).some(x=>eligible(x,w)&&x.entryAudit&&!x.entryAudit.closedAt);}
function observe(w,d,now){if(!w)return false;let changed=false;for(const x of events(w)){
 if(!eligible(x,w))continue;
 let a=x.entryAudit;
 // Only initialize during the original live market, never synthesize past paths.
 if(!a&&d&&now<w.end&&now>=x.at&&x.status==='pending'){
  const initial=finite(x.bid)&&x.bid>=0&&x.bid<=x.ask&&finite(x.last)&&x.last<=x.at&&x.at-x.last<=12000?point(x.bid,x.last):null;
  a=x.entryAudit={version:VERSION,startedAt:now,lastAt:x.at,entryAsk:x.ask,observations:0,gaps:0,maxGapMs:0,lateStart:now-x.at>GAP,preExitPeak:initial,postExitPeak:null,peak:initial,path:initial?[initial]:[]};changed=true;
 }
 if(!a)continue;
 if(a.closedAt){const p=Rel.isReliable(x.monitor)?null:x.postExit?.peak;if(p&&finite(p.at)&&finite(p.bid)&&p.bid>=0&&p.bid<=1&&finite(x.completedAt)&&p.at>x.completedAt&&p.at>=x.at&&p.at<w.end&&p.at<=now){if(!a.peak||p.bid>a.peak.bid){a.peak=point(p.bid,p.at);changed=true;}if(!a.postExitPeak||p.bid>a.postExitPeak.bid){a.postExitPeak=point(p.bid,p.at);changed=true;}}continue;}
 const valid=!Rel.isReliable(x.monitor)||!Rel.quality(d,now);const t=valid?d?.bookReceived:null,b=valid?BidAudit.observed(d,x.side,now):null;
 if(finite(t)&&t>Math.max(a.lastAt,a.coverageAt??0)&&t<w.end&&t<=now&&now-t<=12000&&d?.sideBookStatus?.[x.side]==='no executable bid'&&t>(a.lastNoBidAt||0)){a.noBidObservations=(a.noBidObservations||0)+1;a.lastNoBidAt=t;if(Rel.isReliable(x.monitor)){const gap=t-(a.coverageAt??a.lastAt);if(gap>GAP)a.gaps++;a.maxGapMs=Math.max(a.maxGapMs,gap);a.coverageAt=t;}changed=true;}
 if(finite(t)&&t>Math.max(a.lastAt,a.coverageAt??0)&&t<w.end&&t<=now&&now-t<=12000&&finite(b)&&b>=0&&b<=1){
  const gap=t-(a.coverageAt??a.lastAt);a.coverageAt=t;a.maxGapMs=Math.max(a.maxGapMs,gap);if(gap>GAP)a.gaps++;
  a.lastAt=t;a.observations++;if(Array.isArray(a.path))a.path.push(point(b,t));a.peak=update(a.peak,b,t);
  if(finite(x.completedAt)&&t>x.completedAt)a.postExitPeak=update(a.postExitPeak,b,t);else a.preExitPeak=update(a.preExitPeak,b,t);
  changed=true;
 }
 // Recover a genuine timestamped bid from the independent post-exit audit, not settlement.
 const post=Rel.isReliable(x.monitor)?null:x.postExit?.peak;
 if(post&&finite(post.at)&&finite(post.bid)&&post.bid>=0&&post.bid<=1&&finite(x.completedAt)&&post.at>x.completedAt&&post.at>=x.at&&post.at<w.end&&post.at<=now){
  if(!a.peak||post.bid>a.peak.bid){a.peak=point(post.bid,post.at);changed=true;}
  if(!a.postExitPeak||post.bid>a.postExitPeak.bid){a.postExitPeak=point(post.bid,post.at);changed=true;}
 }
 // The exit itself is an observed bid, not an inferred maximum.
 if(finite(x.completedAt)&&finite(x.exitBid)&&x.completedAt>=x.at&&x.completedAt<w.end&&!a.exitRecorded){
  a.preExitPeak=update(a.preExitPeak,x.exitBid,x.completedAt);a.peak=update(a.peak,x.exitBid,x.completedAt);a.exitRecorded=true;changed=true;
 }
 if(now>=w.end){const tail=w.end-(a.coverageAt??a.lastAt);a.maxGapMs=Math.max(a.maxGapMs,tail);if(tail>GAP)a.gaps++;a.closedAt=w.end;changed=true;}
 }return changed;}
function score(x){const a=x.entryAudit;if(!a||!a.closedAt)return 'pending';if(a.peak&&a.peak.bid>=x.ask+MOVE-EPS)return 'hit';if(a.lateStart||a.gaps||(!a.observations&&!(Rel.isReliable(x.monitor)&&a.noBidObservations)))return 'unknown';return 'miss';}
function reversal(x){return /^(Reversal exit|Trailing exit|Confirmed reversal)/i.test(x.exitReason||'');}
function exitScore(x){const a=x.entryAudit;if(!a||!a.closedAt||!reversal(x)||!finite(x.exitBid))return null;
 if(a.postExitPeak&&a.postExitPeak.bid>=Math.max(x.ask+MOVE,x.exitBid+MOVE)-EPS)return 'rebound';
 if(a.lateStart||a.gaps||!a.postExitPeak)return 'unknown';return 'no-rebound';}
function report(s){const all=Object.values(s.windows).flatMap(events),tracked=all.filter(x=>x.entryAudit);function row(a){const n=a.filter(x=>['hit','miss'].includes(score(x))).length,hits=a.filter(x=>score(x)==='hit').length,exits=a.filter(x=>['rebound','no-rebound'].includes(exitScore(x))).length;return {tracked:a.length,n,hits,misses:n-hits,unknown:a.filter(x=>score(x)==='unknown').length,pending:a.filter(x=>score(x)==='pending').length,hitWithGaps:a.filter(x=>score(x)==='hit'&&(x.entryAudit.gaps||x.entryAudit.lateStart)).length,exits,rebounds:a.filter(x=>exitScore(x)==='rebound').length,exitUnknown:a.filter(x=>exitScore(x)==='unknown').length};}return {...row(tracked),legacy:all.length-tracked.length,up:row(tracked.filter(x=>x.side==='UP')),down:row(tracked.filter(x=>x.side==='DOWN'))};}
module.exports={VERSION,MOVE,needs,observe,score,exitScore,report};

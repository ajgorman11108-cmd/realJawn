'use strict';
// Audit only: never manufacture an exit or overwrite prior P/L.
const Post=require('./post-exit'),BidAudit=require('./bid-audit');
const Entry=require('./entry-audit');
const classic='v48-classic-paper';
const delays=[3,5,10], tolerance=3000, finite=Number.isFinite;
function needs(w,now){return Entry.needs(w,now)||Post.needs(w,now)||Object.values(w?.events||{}).some(x=>x.status==='pending'||(x.execution&&delays.some(k=>!x.execution.samples[k]&&now<=x.execution.signalAt+k*1000+tolerance)));}
function observe(w,d,now){if(!w)return false;let changed=false;for(const x of Object.values(w.events)){
 if(x.status==='complete'&&!x.execution&&x.completedAt===d?.bookReceived){x.execution={signalAt:now,quoteAt:x.completedAt,samples:{}};changed=true;}
 const a=x.execution;if(!a)continue;
 for(const k of delays){if(a.samples[k])continue;const due=a.signalAt+k*1000,limit=due+tolerance,t=d?.bookReceived,bid=BidAudit.observed(d,x.side,now);
 if(finite(t)&&t>=due&&t<=limit&&t<w.end&&t<=now&&now-t<=12000&&finite(bid)&&bid>=0&&bid<=1){a.samples[k]={at:t,bid,grossPnL:x.contracts*bid-x.cost};changed=true;}
 else if(now>limit||now>=w.end){a.samples[k]={missing:true,reason:now>=w.end?'Market closed':'No observed quote in sample window'};changed=true;}
 }
 }const post=Post.observe(w,d,now),entry=Entry.observe(w,d,now);return post||entry||changed;}
function expire(s,now){let changed=false;for(const w of Object.values(s.windows))if(observe(w,null,now))changed=true;return changed;}
function settle(w,y,now){if(![0,1].includes(y)||!w||now<w.end)return false;let changed=false;for(const x of Object.values(w.events)){if(x.status!=='incomplete'||x.settlementAudit)continue;const payout=(x.side==='UP'?1:0)===y?1:0;x.settlementAudit={outcome:y,at:now,payout,grossPnL:x.contracts*payout-x.cost,basis:x.monitor===classic?'paper fallback to official settlement; earlier executable exit unknown':'hypothetical hold to official settlement; actual exit unknown'};changed=true;}return Post.settle(w,y,now)||changed;}
function report(s){const all=Object.values(s.windows).flatMap(w=>Object.values(w.events)),missing=all.filter(x=>x.status==='incomplete'),resolved=missing.filter(x=>x.settlementAudit),samples=Object.fromEntries(delays.map(k=>{const eligible=all.filter(x=>x.execution),obs=eligible.map(x=>x.execution.samples[k]).filter(x=>x&&!x.missing);return [k,{eligible:eligible.length,n:obs.length,wins:obs.filter(x=>x.grossPnL>0).length,missing:eligible.filter(x=>x.execution.samples[k]?.missing).length,gross:obs.reduce((a,x)=>a+x.grossPnL,0)}];}));const cohort=all.filter(x=>x.monitor===classic), exits=cohort.filter(x=>x.status==='complete'), fallback=cohort.filter(x=>x.status==='incomplete'&&x.settlementAudit), accounted=[...exits.map(x=>x.grossPnL),...fallback.map(x=>x.settlementAudit.grossPnL)];return {entryPath:Entry.report(s),postExit:Post.report(s),classic:{entries:cohort.length,observed:exits.length,gapRecovered:exits.filter(x=>x.gap).length,settlementFallback:fallback.length,unresolved:cohort.length-accounted.length-cohort.filter(x=>x.status==='pending').length,pending:cohort.filter(x=>x.status==='pending').length,accounted:accounted.length,wins:accounted.filter(x=>x>0).length,gross:accounted.reduce((a,x)=>a+x,0)},unverified:missing.length,settled:resolved.length,awaiting:missing.length-resolved.length,holdGross:resolved.reduce((a,x)=>a+x.settlementAudit.grossPnL,0),holdWins:resolved.filter(x=>x.settlementAudit.grossPnL>0).length,samples};}
function awaitingSettlement(w){return Post.awaiting(w)||Object.values(w?.events||{}).some(x=>x.status==='incomplete'&&!x.settlementAudit);}
module.exports={needs,observe,expire,settle,report,awaitingSettlement};

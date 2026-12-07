'use strict';
const assert=require('node:assert/strict'), S=require('./scalp'),A=require('./scalp-audit'),E=require('./entry-audit');
for(const side of ['UP','DOWN']){
 const t=1800000000000,m={slug:side,start:t-240000,end:t+660000},sign=side==='UP'?1:-1;
 const f={patternEvidence:{score:.5+.2*sign},indicatorEvidence:{score:.5+.2*sign},chart:{structure:sign}};
 const s=S.state();function step(ms,bid,ask,extra={}){const now=t+ms,sec=Math.floor(now/1000)-1,d={market:m,bookReceived:now,ticks:[30,10,0].map(n=>[sec-n,0,0,0,60000+sign*(30-n),1]),...(ask===null?{auditBids:{[side]:bid}}:{books:{[side]:[bid,ask]}})};S.observe(s,d,f,now,{classic:true,...extra});A.observe(s.windows[side],d,now);}
 step(0,.19,.20);const x=s.windows[side].events[side];assert.equal(x.monitor,S.RESTORED);step(5000,.27,.28);step(10000,.22,.23,{exitsOnly:true});assert.equal(x.status,'complete');assert.match(x.exitReason,/Trailing/);const profit=x.grossPnL;
 step(500000,.70,null,{exitsOnly:true});assert(A.needs(s.windows[side],t+510000));A.expire(s,m.end);assert.equal(E.score(x),'hit');assert.equal(x.entryAudit.peak.bid,.70);assert.equal(x.entryAudit.postExitPeak.bid,.70);assert.equal(x.entryAudit.path.at(-1).bid,.70);assert.equal(x.grossPnL,profit);
 // Recover a timestamped observed post-exit peak even from an already closed audit.
 x.entryAudit.peak={bid:.25,at:t+5000};x.entryAudit.postExitPeak=null;assert(A.expire(s,m.end+1000));assert.equal(x.entryAudit.peak.bid,.70);assert.equal(E.score(x),'hit');
}
console.log('PASS: default classic behavior, both sides, late one-sided peak after SELL, complete observed path, closed-audit reconciliation, unchanged exit P/L.');

'use strict';
const assert=require('node:assert/strict'),S=require('./scalp'),R=require('./sell-review'),A=require('./entry-audit');
const t=1800000000000;
for(const side of ['UP','DOWN']){
 const sign=side==='UP'?1:-1,m={slug:side,start:t,end:t+900000},s=S.state(),f={patternEvidence:{score:.5+.2*sign},indicatorEvidence:{score:.5+.2*sign},chart:{structure:sign},direction:side==='UP'?0:1};
 let scans=0,trend=1,tickTrend=1;
 function step(ms,bid,ask=bid+.01,extra={}){const now=t+ms,sec=Math.floor(now/1000)-1;const d={market:m,bookReceived:now,ticks:[30,10,0].map(n=>[sec-n,0,0,0,60000+sign*tickTrend*(30-n),1]),books:{[side]:[bid,ask]}};S.observe(s,d,f,now,{classic:true,review:true,sellReview:()=>{scans++;return {pattern:.5+.2*sign*trend,indicator:.5+.2*sign*trend,names:['test short pattern']};},...extra});A.observe(s.windows[side],d,now);}
 step(0,.19,.20);const x=s.windows[side].events[side];assert.equal(x.monitor,R.MONITOR);
 step(5000,.3,.31,{exitsOnly:true});assert.equal(scans,0);
 step(10000,.25,.26,{exitsOnly:true});assert.equal(scans,1);assert.equal(x.status,'pending');assert.match(x.sellReview.latest.status,/supports called side/);assert.match(x.sellReview.first.reason,/Trailing/);
 step(15000,.70,.71,{exitsOnly:true});assert.equal(x.status,'pending');assert.equal(x.peak,.70);
 trend=-1;tickTrend=-1;step(20000,.55,.56,{exitsOnly:true});assert.equal(x.status,'pending');assert.match(x.sellReview.latest.status,/1\/2/);
 step(21000,.54,.55,{exitsOnly:true});assert.equal(x.status,'pending');
 step(25000,.53,.54,{exitsOnly:true});assert.equal(x.status,'complete');assert.match(x.exitReason,/Reversal exit/);
 step(40000,.90,.91,{exitsOnly:true});A.observe(s.windows[side],null,m.end);assert.equal(x.entryAudit.peak.bid,.90);assert.equal(A.score(x),'hit');assert.equal(A.exitScore(x),'rebound');assert.equal(x.exitBid,.53);
 assert.equal(S.summary(s).find(a=>a.kind.startsWith('1.0 BETA 6')).n,1);
 // Missing data cannot create a technical reversal; separate time exit still works.
 const y={side,ask:.2,peak:.8};assert.equal(R.evaluate(y,.4,t+1000,t+1000,'trigger',[],null),null);assert.match(y.sellReview.latest.status,/unavailable/);
}
const rows=Array.from({length:60},(_,i)=>{const p=80000+i;return [t/1000-(60-i)*60,p-1,p+1,p-.5,p,10];});const out=R.rescan(rows,t);assert.ok('pattern'in out&&'indicator'in out);assert.deepEqual(R.rescan([...rows,[t/1000,1,100000,1,99999,1]],t),out);
console.log('PASS: both sides, same-cycle SELL candidate review, continuation veto despite opposite end prediction, distinct confirmation, post-SELL peak and rebound, missing data, closed candles only.');

'use strict';
const A=require('node:assert/strict'),S=require('./scalp');
const t=1700000400000,m={slug:'strict',start:t-300000,end:t+600000,target:60000};
const opts={risk:true,confirmedExit:true,strictEntry:true};
for(const side of ['UP','DOWN']){
 const sign=side==='UP'?1:-1;
 const d=(dt,bid=.32,ask=.33,trend=1)=>{const at=t+dt,sec=Math.floor(at/1000)-1;return {market:m,books:{[side]:[bid,ask]},bookReceived:at,ticks:trend===null?[]:[30,10,0].map(n=>[sec-n,0,0,0,60000+sign*trend*(30-n),1])};};
 const f=(trend=1)=>({patternEvidence:{score:.5+sign*trend*.3},indicatorEvidence:{score:.5+sign*trend*.3},chart:{structure:sign*trend}});
 const s=S.state();
 const step=(dt,bid,ask,trend,forecast=f(trend))=>S.observe(s,d(dt,bid,ask,trend),forecast,t+dt,opts);
 step(0,.32,.33,-1);A.equal(s.windows.strict,undefined);
 step(5000,.32,.33,1,{patternEvidence:f().patternEvidence});A.equal(s.windows.strict,undefined);
 step(10000,.32,.33,1,{...f(),indicatorEvidence:f(-1).indicatorEvidence});A.equal(s.windows.strict,undefined);
 step(15000,.32,.33,1);A.equal(Object.keys(s.windows.strict.events).length,0);
 step(16000,.32,.33,1);A.equal(Object.keys(s.windows.strict.events).length,0);
 step(20000,.32,.33,1);const x=s.windows.strict.events[side];A.equal(x.entryPolicy,S.STRICT);A.equal(x.confirmed,true);
 // A small pullback and friendly chart do not trigger a discretionary exit.
 step(25000,.38,.39,1);step(30000,.34,.35,1);A.equal(x.status,'pending');
 // Even without a profit activation, sustained adverse chart evidence can exit.
 step(35000,.32,.33,-1);A.equal(x.status,'pending');
 step(40000,.31,.32,-1);A.equal(x.status,'complete');A.match(x.exitReason,/repeated opposing/);
 A.equal(S.summary(s).reduce((n,r)=>n+r.n,0),1);
 // Missing data never qualifies; late entries never qualify; protective stops remain.
 const stop=S.state();S.observe(stop,d(0),f(),t,opts);S.observe(stop,d(5000),f(),t+5000,opts);S.observe(stop,d(6000,.20,.21,null),null,t+6000,{exitsOnly:true});A.match(stop.windows.strict.events[side].exitReason,/Protective/);
 A.equal(S.strictEntry(d(0,.32,.33,null),f(),side,t).kind,undefined);
 A.equal(S.strictEntry(d(460000),f(),side,t+460000).kind,undefined);
 // No stale reused reference tick can count twice.
 const stale=S.state();const q=d(0);S.observe(stale,q,f(),t,opts);S.observe(stale,{...q,bookReceived:t+5000},f(),t+5000,opts);A.equal(Object.keys(stale.windows.strict.events).length,0);
}
console.log('PASS: both sides require aligned data and distinct observations; reject conflicting/missing/late inputs; normal pullback hold; repeated reversal exit; protective stop; no duplicated accounting.');

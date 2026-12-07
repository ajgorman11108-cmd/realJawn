'use strict';
const assert=require('node:assert/strict'), S=require('./scalp'), H=require('./scalp-hold');
const t=1700000400000,m={slug:'test',start:t-300000,end:t+600000,target:60000};
for(const side of ['UP','DOWN']){
 const sign=side==='UP'?1:-1;
 const d=(dt,bid,ask,trend)=>{const at=t+dt,sec=Math.floor(at/1000)-1;return {market:m,books:{[side]:[bid,ask]},bookReceived:at,ticks:trend===undefined?[]:[30,10,0].map(n=>[sec-n,0,0,0,60000+sign*trend*(30-n),1])};};
 const f=trend=>({patternEvidence:{score:.5+sign*trend*.3},indicatorEvidence:{score:.5+sign*trend*.3},chart:{structure:sign*trend}});
 const s=S.state(); const step=(dt,bid,ask,trend)=>S.observe(s,d(dt,bid,ask,trend),trend===undefined?null:f(trend),t+dt,{risk:true,confirmedExit:true,exitsOnly:dt>0});
 step(0,.32,.33,1);const x=s.windows.test.events[side];assert.equal(x.monitor,H.MONITOR);
 step(5000,.38,.39,1);step(10000,.34,.35,1);assert.equal(x.status,'pending');assert.equal(x.baselineExit.bid,.34);
 step(15000,.65,.66,1);assert.equal(x.status,'pending');step(20000,.70,.71,1);step(25000,.66,.67,-1);assert.equal(x.status,'pending');assert.equal(x.reversalWatch.count,1);
 step(26000,.65,.66);assert.equal(x.status,'pending');assert.equal(x.reversalWatch.count,1);step(30000,.64,.65,-1);assert.equal(x.status,'complete');assert.equal(x.exitBid,.64);assert.match(x.exitReason,/repeated opposing/);assert.equal(H.report(s).better,1);assert.equal(S.summary(s).reduce((n,r)=>n+r.n,0),1);
 const stop=S.state();S.observe(stop,d(0,.32,.33,1),f(1),t,{risk:true,confirmedExit:true});S.observe(stop,d(2000,.20,.21),null,t+2000,{exitsOnly:true});assert.match(stop.windows.test.events[side].exitReason,/Protective/);
 const old=S.state();S.observe(old,d(0,.32,.33,1),f(1),t,{risk:true});S.observe(old,d(5000,.38,.39,1),f(1),t+5000,{exitsOnly:true});S.observe(old,d(10000,.34,.35,1),f(1),t+10000,{exitsOnly:true,confirmedExit:true});assert.match(old.windows.test.events[side].exitReason,/Trailing/);
 const gap=S.state();S.observe(gap,d(0,.32,.33,1),f(1),t,{risk:true,confirmedExit:true});S.observe(gap,d(25000,.30,.31),null,t+25000,{exitsOnly:true});assert.equal(gap.windows.test.events[side].gap,true);assert.equal(H.report(gap).paired,0);
 const time=S.state();S.observe(time,d(565000,.32,.33,1),f(1),t+565000,{risk:true,confirmedExit:true});S.observe(time,d(571000,.34,.35),null,t+571000,{exitsOnly:true});assert.match(time.windows.test.events[side].exitReason,/Time exit/);
}
const x={ask:.33,peak:.50};const e={refAt:t,delta10:-1,delta30:-1,evidence:-.5};assert.equal(H.softExit(x,.45,e,t),null);assert.equal(H.softExit(x,.44,e,t+4000),null);assert.equal(x.reversalWatch.count,1);assert.equal(H.softExit(x,.48,{...e,refAt:t+5000,delta10:1},t+5000),null);assert.equal(x.reversalWatch,undefined);console.log('PASS: both sides, hold through pullback and target, fresh repeated evidence, stop, deadline, gap, old cohort, paired accounting.');

'use strict';
const assert=require('node:assert/strict'),S=require('./scalp');
const now=1700000400000,k={slug:'test',start:now-300000,end:now+600000,target:60000};
const ticks=Array.from({length:100},(_,i)=>[now/1000-100+i,0,0,0,60000+i,1]);
const f={patternEvidence:{score:.8},indicatorEvidence:{score:.7}}, opposing={patternEvidence:{score:.2}};
const d={market:k,ticks,books:{UP:[.38,.40],DOWN:[.60,.62]},bookReceived:now};
const next=(t,bid,ask=bid+.02)=>({...d,ticks:ticks.map(r=>[r[0]+t/1000,...r.slice(1)]),books:{UP:[bid,ask]},bookReceived:now+t});
let s=S.state();assert(S.observe(s,d,opposing,now));let a=S.signals(s,d,opposing,now)[0];assert.equal(a.label,'PAPER BUY UP');assert.equal(a.confirmed,false);assert.match(a.reason,/not aligned/);assert.equal(a.ask,.40);assert.equal(a.contracts,50);assert.equal(S.examine({...d,books:{UP:[.39,.401]}},f,'UP',now).label,'WAITING FOR ≤40%');assert.equal(S.examine(d,f,'UP',now+16000).label,'DATA UNAVAILABLE');assert.equal(S.examine({...d,ticks:[]},f,'UP',now).confirmed,false);
S.observe(s,next(5000,.52),f,now+5000);S.observe(s,next(10000,.58),f,now+10000);S.observe(s,next(16000,.64),f,now+16000);a=S.signals(s,next(16000,.64),f,now+16000)[0];assert.equal(a.label,'TRACKING PAPER UP');assert.match(a.reason,/Trend and momentum aligned/);assert.equal(a.currentBid,.64);assert.equal(a.ask,.40);assert.equal(s.windows.test.events.UP.status,'pending');
S.observe(s,next(20000,.65),f,now+20000);assert.equal(s.windows.test.events.UP.exitBid,.65);assert.equal(S.summary(s)[0].hits,1);assert.equal(S.signals(s,next(20000,.65),f,now+20000)[0].label,'PAPER EXIT UP');assert(Math.abs(S.summary(s)[0].grossPnL-12.5)<1e-8);S.observe(s,next(25000,.73),f,now+25000);assert.equal(s.windows.test.events.UP.exitBid,.65);assert.equal(S.summary(s)[0].n,1);
s=S.state();S.observe(s,d,f,now);S.observe(s,next(5000,.73,.86),f,now+5000);assert.equal(s.windows.test.events.UP.exitBid,.73);s=S.state();S.observe(s,d,f,now);S.observe(s,next(25000,.73),f,now+25000);assert.equal(S.summary(s)[0].incomplete,1);assert.equal(S.summary(s)[0].n,0);
s=S.state();S.observe(s,d,f,now);for(let t=5000;t<=570000;t+=5000)S.observe(s,next(t,.20),f,now+t);assert.equal(s.windows.test.events.UP.exitReason,'Time exit · target not reached');assert(S.summary(s)[0].grossPnL<0);assert.equal(S.examine(next(570000,.20),f,'UP',now+570000).label,'NO NEW SETUP');
const down={...d,ticks:ticks.map((r,i)=>[...r.slice(0,4),60100-i,1]),books:{DOWN:[.38,.40],UP:[.60,.62]}};s=S.state();assert(S.observe(s,down,opposing,now));assert.equal(S.signals(s,down,opposing,now)[1].label,'PAPER BUY DOWN');
// Preserve old records and original 65–70 conditional policy.
s=S.state();S.observe(s,d,f,now);s.windows.test.events.UP.monitor='v43.1-exit-monitor';S.observe(s,next(5000,.65),f,now+5000);assert.equal(s.windows.test.events.UP.status,'pending');S.observe(s,next(10000,.68),opposing,now+10000);assert.equal(s.windows.test.events.UP.exitBid,.68);assert.equal(S.summary(s)[3].n,1);assert.equal(S.summary(s)[0].n,0);
s=S.state();S.observe(s,d,f,now);delete s.windows.test.events.UP.monitor;S.observe(s,next(5000,.72,.86),f,now+5000);assert.equal(s.windows.test.events.UP.status,'pending');assert.equal(S.summary(s)[4].pending,1);
console.log('PASS: immediate paper trigger both sides, 40% inclusive, missing or conflicting evidence tracked separately, 65% exit, immutable records, losses, stale quotes, old cohorts.');

// New reversal-exit cohort: all price-only entry behavior stays identical.
const falling=(t,bid)=>({...next(t,bid),ticks:ticks.map((r,i)=>[r[0]+t/1000,0,0,0,60100-i,1])});
s=S.state();S.observe(s,d,f,now);S.observe(s,next(5000,.57),f,now+5000);S.observe(s,next(10000,.54),f,now+10000);assert.equal(s.windows.test.events.UP.status,'pending'); // supportive momentum, shallow retreat
S.observe(s,falling(15000,.535),opposing,now+15000);let x=s.windows.test.events.UP;assert.equal(x.exitBid,.535);assert.match(x.exitReason,/Reversal exit/);assert.equal(x.peak,.57);assert(x.grossPnL>0);assert.equal(x.hit,false);assert.equal(S.summary(s)[0].earlyWins,1);assert.equal(S.signals(s,falling(15000,.535),opposing,now+15000)[0].label,'PAPER EXIT UP');
s=S.state();S.observe(s,d,f,now);S.observe(s,next(5000,.60),f,now+5000);S.observe(s,{...next(10000,.53),ticks:[]},null,now+10000);assert.match(s.windows.test.events.UP.exitReason,/Trailing exit/);assert.equal(s.windows.test.events.UP.exitBid,.53);
s=S.state();S.observe(s,d,f,now);s.windows.test.events.UP.monitor='v43.3-reversal-exit';S.observe(s,next(5000,.45),f,now+5000);S.observe(s,falling(10000,.40),opposing,now+10000);assert.equal(s.windows.test.events.UP.status,'pending'); // old activation threshold preserved
s=S.state();S.observe(s,d,f,now);s.windows.test.events.UP.monitor='v43.2-price-trigger';S.observe(s,next(5000,.60),f,now+5000);S.observe(s,falling(10000,.48),opposing,now+10000);assert.equal(s.windows.test.events.UP.status,'pending');S.observe(s,next(15000,.65),f,now+15000);assert.equal(S.summary(s)[2].hits,1);assert.equal(S.summary(s)[0].n,0);
s=S.state();S.observe(s,down,opposing,now);const dn=(t,bid,rising)=>({...next(t,bid),books:{DOWN:[bid,bid+.02]},ticks:ticks.map((r,i)=>[r[0]+t/1000,0,0,0,rising?60000+i:60100-i,1])});S.observe(s,dn(5000,.58,false),opposing,now+5000);S.observe(s,dn(10000,.55,true),f,now+10000);assert.match(s.windows.test.events.DOWN.exitReason,/Reversal exit/);assert.equal(s.windows.test.events.DOWN.exitBid,.55);assert.equal(S.signals(s,dn(10000,.55,true),f,now+10000)[1].label,'PAPER EXIT DOWN');
console.log('PASS: both sides reversal exits, peak activation, continuation, missing evidence trailing fallback, previous policy preserved.');

// Compare faster exit with the preserved V43.3 policy on identical quote paths.
for(const old of [false,true]){
 s=S.state();S.observe(s,d,f,now);if(old)s.windows.test.events.UP.monitor='v43.3-reversal-exit';
 S.observe(s,next(5000,.46),f,now+5000);S.observe(s,falling(10000,.44),opposing,now+10000);
 x=s.windows.test.events.UP;assert.equal(x.status,old?'pending':'complete');if(!old){assert.equal(x.exitBid,.44);assert.match(x.exitReason,/2-point/);assert.equal(S.summary(s)[0].earlyWins,1);}
}
s=S.state();S.observe(s,d,f,now);S.observe(s,next(5000,.46),f,now+5000);S.observe(s,{...next(10000,.42),ticks:[]},null,now+10000);assert.equal(s.windows.test.events.UP.exitBid,.42);assert.match(s.windows.test.events.UP.exitReason,/4-point/);
s=S.state();S.observe(s,down,opposing,now);S.observe(s,dn(5000,.46,false),opposing,now+5000);S.observe(s,dn(10000,.44,true),f,now+10000);assert.equal(s.windows.test.events.DOWN.exitBid,.44);assert.match(s.windows.test.events.DOWN.exitReason,/2-point/);
s=S.state();S.observe(s,d,f,now);S.observe(s,next(5000,.44),f,now+5000);S.observe(s,falling(10000,.40),opposing,now+10000);assert.equal(s.windows.test.events.UP.status,'pending');
console.log('PASS: faster paper exit activation and both sides, old policy comparison, missing momentum fallback and sub-threshold hold.');

'use strict';
const assert=require('node:assert/strict'),S=require('./scalp');
const now=1700000400000,market={slug:'repeat',start:now-300000,end:now+600000,target:60000};
function snap(t,side,bid,ask,aligned=true,missing=false){const at=now+t;const sign=(side==='UP'?1:-1)*(aligned?1:-1);const ticks=Array.from({length:100},(_,i)=>[at/1000-100+i,0,0,0,60000+sign*i,1]);return [{market,bookReceived:at,books:{[side]:[bid,ask]},ticks:missing?[]:ticks},{patternEvidence:{score:sign===1?.8:.2},indicatorEvidence:{score:sign===1?.7:.3}},at];}
for(const side of ['UP','DOWN']){
 let s=S.state();const step=(...args)=>S.observe(s,...snap(args[0],side,...args.slice(1)));const events=()=>s.windows.repeat.events;
 step(0,.38,.40);step(5000,.65,.67);const first=JSON.stringify(events()[side]);assert.equal(events()[side].status,'complete');
 step(10000,.38,.40);step(20000,.38,.40);assert.equal(Object.keys(events()).length,1); // cooldown
 step(25000,.37,.39,false);assert.equal(Object.keys(events()).length,1); // no aligned evidence
 step(30000,.30,.39);assert.equal(Object.keys(events()).length,1); // wide spread
 step(35000,.37,.39,true,true);assert.equal(Object.keys(events()).length,1); // missing evidence
 step(40000,.37,.39);assert.equal(Object.keys(events()).length,2);assert.equal(events()[side+':2'].monitor,'v43.7-confirmed-repeat');assert.equal(events()[side+':2'].confirmed,true);assert.equal(JSON.stringify(events()[side]),first);
 assert.equal(S.signals(s,...snap(40000,side,.37,.39)).find(x=>x.side===side).label,'PAPER BUY '+side);
 step(40000,.37,.39);step(45000,.37,.39);assert.equal(Object.keys(events()).length,2); // no duplicate, no overlap
 step(50000,.46,.48);step(55000,.44,.46,false);assert.match(events()[side+':2'].exitReason,/Reversal exit/);assert.equal(S.summary(s).at(-1).n,1);
 s=JSON.parse(JSON.stringify(s));step(60000,.37,.39);step(75000,.37,.39);assert.equal(Object.keys(events()).length,3);assert.equal(events()[side+':3'].status,'pending');
 assert.equal(S.summary(s).reduce((n,r)=>n+r.n+r.pending+r.incomplete,0),3);
 assert.equal(JSON.stringify(events()[side]),first);
}
// No reset on a continuously aligned cheap quote after an early exit or history reload.
let s=S.state();const step=(t,bid,ask,aligned=true,missing=false)=>S.observe(s,...snap(t,'UP',bid,ask,aligned,missing));step(0,.28,.30);step(5000,.36,.38);step(10000,.32,.34);assert.match(s.windows.repeat.events.UP.exitReason,/Trailing/);step(15000,.32,.34,true,true);step(30000,.32,.34);assert.equal(Object.keys(s.windows.repeat.events).length,1);step(35000,.32,.34,false);step(40000,.32,.34);assert.equal(Object.keys(s.windows.repeat.events).length,2);
// Quote-gap incompleteness blocks further entries for that side in the window.
s=S.state();step(0,.38,.40);step(25000,.38,.40);step(50000,.65,.67);step(75000,.38,.40);assert.equal(Object.keys(s.windows.repeat.events).length,1);assert.equal(s.windows.repeat.events.UP.status,'incomplete');
console.log('PASS: repeated UP/DOWN setups, cooldown, alignment/spread checks, new reset, no duplicate/overlap, persisted history, unchanged fast exits and unknown-result safety.');

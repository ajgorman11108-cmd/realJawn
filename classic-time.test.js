'use strict';
const A=require('node:assert/strict'),S=require('./scalp');
const end=1700000900000,market={slug:'clock',start:end-900000,end};
for(const side of ['UP','DOWN']){
 const sign=side==='UP'?1:-1;
 const f={patternEvidence:{score:.5+sign*.3},indicatorEvidence:{score:.5+sign*.3},chart:{structure:sign}};
 function snap(left,bid=.32,ask=.33){const now=end-left,sec=Math.floor(now/1000)-1;return [{market,books:{[side]:[bid,ask]},bookReceived:now,ticks:[30,10,0].map(n=>[sec-n,0,0,0,60000+sign*(30-n),1])},f,now];}
 for(const left of [180000,120000,31000]){const s=S.state(),[d,f,now]=snap(left);S.observe(s,d,f,now,{classic:true});A.equal(s.windows.clock,undefined);A.match(S.signals(s,d,f,now,f,false,false,true).find(x=>x.side===side).reason,/Final 3 minutes/);}
 let s=S.state();S.observe(s,...snap(180001),{classic:true});const x=s.windows.clock.events[side];A.equal(x.entryTimePolicy,'classic-min-180s-v12.4');A.equal(x.entrySecondsRemaining,180.001);
 S.observe(s,...snap(175000,.65,.66),{classic:true});A.equal(x.status,'complete');A.equal(x.exitBid,.65);
 // A qualifying reset and a repeat candidate are still blocked near expiration.
 S.observe(s,...snap(170000,.45,.46),{classic:true});S.observe(s,...snap(150000),{classic:true});A.equal(Object.keys(s.windows.clock.events).length,1);
 A.match(S.signals(s,...snap(150000),f,false,false,true).find(x=>x.side===side).reason,/Final 3 minutes/);
 // Legacy, non-classic entry logic remains unchanged.
 A.equal(S.examine(...[snap(120000)[0],f,side,end-120000]).kind,'BUY');
}
console.log('PASS: classic cutoff boundary, both directions, repeats, active exit monitoring, display and legacy mode isolation.');

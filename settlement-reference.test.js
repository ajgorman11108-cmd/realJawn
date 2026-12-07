'use strict';
const A=require('node:assert/strict'),F=require('./fusion47');
const now=1796399990000,m={slug:'x',end:now+10000,start:now+10000-900000,target:90000};
const d={market:m,rows:Array.from({length:31},(_,i)=>[Math.floor(now/60000)*60-(31-i)*60,0,0,0,90000+(i%2)*10,1])};
for(const dir of [0,1]){const f={preds:{adaptive:dir?.7:.3,legacyAdaptive:dir?.7:.3},direction:dir,v5:{spot:dir?89980:90020,p:dir?.9:.1,mean:dir?90020:89980}};const q=F.candidate(d,f,{frames:[]},null,{},now,F.state());A.equal(q.scores.reference,f.v5.p);A.equal(q.side,dir);}
console.log('PASS: settlement average forecast remains the reference even when last spot tick points the opposite way.');

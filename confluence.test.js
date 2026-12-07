'use strict';
const assert=require('node:assert/strict'),C=require('./confluence');
const b=(o,h,l,c)=>({o,h,l,c,b:Math.abs(c-o),r:h-l});
function has(a,name,side){assert(C.rawSignals(a).some(x=>x.name===name&&x.side===side),name+' '+side);}
const dummy=b(100,105,95,101);
has([dummy,dummy,b(101,103,92,102)],'Pin bar',1);
has([dummy,dummy,b(101,110,100,100.5)],'Pin bar',0);
has([dummy,b(105,106,99,100),b(99,108,98,107)],'Engulfing bar',1);
has([dummy,b(100,106,99,105),b(106,107,98,99)],'Engulfing bar',0);
const m=b(100,110,90,105),p=b(101,108,93,104);
has([m,p,b(104,114,102,112)],'Inside bar breakout',1);
has([m,p,b(104,106,85,88)],'Inside bar breakout',0);
has([m,p,b(100,105,87,101)],'Inside bar false breakout',1);
has([m,p,b(105,112,99,103)],'Inside bar false breakout',0);
assert(!C.rawSignals([m,p,b(100,115,85,102)]).some(x=>x.name==='Inside bar false breakout'));
const rows=Array.from({length:60},(_,i)=>{let c=1000+i*3+Math.sin(i*Math.PI/4)*8;return [i*60,c-2,c+2,c-1,c,1]});const now=60*60*1000;assert.equal(C.closed(rows,60,now).length,60);assert.equal(C.closed([...rows,[3600,1,3,2,2,1]],60,now).length,60);assert.equal(C.closed(rows,60,now+200000).length,0);assert.equal(C.aggregate(rows,60,5,now).length,12);assert.equal(C.structure(rows.map(r=>b(r[3],r[2],r[1],r[4]))).regime,'UPTREND');
const v={candidates:[{side:1,confirmed:true,tf:'1m',name:'Pin bar'}]};const s=C.shadow(v,.45);assert.equal(s.side,1);assert.equal(C.shadow({candidates:[{side:1,confirmed:false}]},.45),null);assert.equal(C.shadow({candidates:[...v.candidates,{side:0,confirmed:true}]},.45),null);assert.equal(C.shadow(v,NaN),null);const report=C.report({windows:{a:{outcome:1,entry:{confluence:s}},b:{outcome:0,entry:{}}}});assert.equal(report.n,1);assert.equal(report.baseHits,0);assert.equal(report.hits,1);assert.equal(C.scan(rows,{},now).higher.length,0);console.log('Confluence tests passed');
const setup=rows.map(r=>[...r]);setup[59]=[59*60,1169,1178,1176,1177,1];const found=C.frame(setup,'1m',60,now);assert(found.setups.some(x=>x.name==='Pin bar'&&x.side===1&&x.eligible&&x.levels.includes('swing trendline')));const noHigher=C.scan(setup,{},now);assert(noHigher.candidates.every(x=>!x.confirmed));assert.equal(C.shadow(noHigher,.45),null);
// Higher-frame context aligned to the same timestamp; no future bars.
const at=3600000*200;const short=setup.map(r=>[r[0]+at/1000-3600,...r.slice(1)]);const hours=rows.map(r=>[at/1000-60*3600+r[0]*60,...r.slice(1)]);const aligned=C.scan(short,{hour:hours},at);assert(aligned.candidates.some(x=>x.confirmed&&x.align.includes('1h')));assert(C.shadow(aligned,.45));console.log('Confluence integration fixtures passed');

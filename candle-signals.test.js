'use strict';
const assert=require('node:assert/strict'),C=require('./candle-signals'),P=require('./patterns'),PM=require('./patternmodel');
// Synthetic fixtures; prices and candle ordering are not real market observations.
const bar=(o,c,l=Math.min(o,c)-.2,h=Math.max(o,c)+.2)=>[l,h,o,c];
const down=Array.from({length:7},(_,i)=>bar(120-i*3,118-i*3));
const fixture=tail=>down.slice(0,8-tail.length).concat(tail).map((x,i)=>[i*60,...x,10]);
const mirror=rows=>rows.map(([t,l,h,o,c,v])=>[t,250-h,250-l,250-o,250-c,v]);
const pairs=[
 ['Dragonfly doji','Gravestone doji',[bar(96,96.05,91,96.2)]],
 ['Hammer','Hanging man',[bar(95.8,96.5,91,96.7)]],
 ['Bullish harami','Bearish harami',[bar(105,99),bar(100,102)]],
 ['Bullish kicker','Bearish kicker',[bar(105,99),bar(107,113)]],
 ['Three inside up','Three inside down',[bar(105,99),bar(100,102),bar(102,107)]],
 ['Three outside up','Three outside down',[bar(105,101),bar(100,106),bar(105,109)]],
 ['Three white soldiers','Three black crows',[bar(99,103),bar(102,106),bar(105,109)]],
 ['Piercing line','Dark cloud cover',[bar(105,99),bar(99,103)]],
];
const covered=new Set();for(const [bull,bear,tail] of pairs){const r=fixture(tail);for(const [name,side,rows] of [[bull,1,r],[bear,0,bear==='Hanging man'?mirror(r).map((x,i)=>i===7?[x[0],250-96.7-4.8,250-95.8+.2,250-96.5,250-95.8,10]:x):mirror(r)]]){const hits=C.detect(rows);assert(hits.some(x=>x.name===name&&x.side===side),name+' absent: '+JSON.stringify(hits));covered.add(name);}}
for(const [name,tail] of [['Morning star',[bar(105,99),bar(98.5,98.7),bar(99,104)]],['Bullish abandoned baby',[bar(105,99),bar(97,97.02,96.8,97.2),bar(98,104)]]]){const hits=C.detect(fixture(tail));assert(hits.some(x=>x.name===name&&x.side===1),name+' absent: '+JSON.stringify(hits));covered.add(name);}
assert.equal(covered.size,C.NAMES.length);assert.deepEqual([...covered].sort(),[...C.NAMES].sort());
const approximate=C.detect(fixture([bar(105,99),bar(98.5,98.52,97,99),bar(98.52,104)]));assert(approximate.some(x=>x.name==='Bullish abandoned baby'&&x.variant.includes('approximation')));
const rows=fixture([bar(105,99),bar(100,102),bar(102,107)]),now=480000;const frame=P.analyzeFrame(rows,'1m');assert(frame.candleSignals.some(x=>x.name==='Three inside up'));assert(!frame.patterns.some(x=>x.name==='Three inside up'));const scan={frames:[frame]},original={...frame};delete original.candleSignals;assert.deepEqual(PM.evidence(scan,now),PM.evidence({frames:[original]},now));assert.deepEqual(C.shadow([{tf:'1m',candleSignals:[{side:1}]}],.45),{version:C.VERSION,score:.8*.45+.2*.85,side:1,base:.45,signal:.85});assert.equal(C.shadow([],0.8),null);
const state=P.state(),market={slug:'test',start:300000,end:1200000};const forecast={direction:0,preds:{adaptive:.45},main:'legacy'};assert(P.observe(state,market,scan,now,forecast));assert(state.windows.test.entry.candleShadow);const saved=JSON.stringify(state.windows.test.entry);P.observe(state,market,scan,now+1000,{...forecast,preds:{adaptive:.9}});assert.equal(JSON.stringify(state.windows.test.entry),saved);P.resolve(state,'test',1,market.end);assert.equal(C.report(state).n,1);assert.equal(C.report(state).baseHits,0);assert.equal(C.report(state).shadowHits,1);assert(C.report(state).patterns.some(x=>x.name==='Three inside up'&&x.correct===1));console.log('PASS: all 18 named signals, gap approximation labels, separate shadow model, immutable checkpoint, paired settlement scoring.');

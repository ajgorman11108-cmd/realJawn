'use strict';
const A=require('node:assert/strict'),S=require('./swing-forecast');
const now=1700000400000,m={slug:'swing',start:now-120000,end:now+780000},tick=(at,p)=>[Math.floor(at/1000),p,p,p,p,1],r=[tick(now-1000,100)];
const scan=(ps,score)=>({frames:[{tf:'1m',asOf:now-1000,patterns:ps,indicators:score===undefined?[]:[{name:'Momentum',family:'momentum',score}]}]});
const up={name:'Hammer',side:1},down={name:'Gravestone doji',side:0};
for(const h of S.HORIZONS){const s=S.state(),q=S.candidate(m,scan([up],.8),null,r,now,h);A.equal(q.side,1);A.ok(S.observe(s,q,m));A.equal(S.observe(s,q,m),false);A.equal(S.candidate(m,scan([down],-.8),null,r,now,h).side,0);A.equal(S.candidate(m,scan([up,down]),null,r,now,h).side,null);A.equal(S.candidate(m,scan([up],-.9),null,r,now,h).side,null);A.equal(S.candidate(m,scan([up]),null,[tick(now-9000,100)],now,h),null);A.equal(S.resolve(s,[tick(q.due-1000,110)],q.due+1000),false);A.ok(S.resolve(s,[tick(q.due,110)],q.due+1000));A.equal(S.report(s).find(x=>x.horizon===h).hits,1);A.equal(S.report(s).find(x=>x.horizon===h).total,1);const other=S.state();S.observe(other,q,m);S.resolve(other,[],q.due+31000);A.equal(S.report(other).find(x=>x.horizon===h).unknown,1);}
console.log('PASS: pattern-driven UP/DOWN swing predictions, conflicts, stale data, locked scoring, no early tick substitution, missing endpoints.');

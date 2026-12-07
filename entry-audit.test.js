'use strict';
const A=require('node:assert/strict'),Audit=require('./scalp-audit'),E=require('./entry-audit');
for(const side of ['UP','DOWN']){
 const t=100000,end=t+60000,x={side,at:t,ask:.38,bid:.37,status:'pending',contracts:52,cost:19.76},w={end,events:{x}},s={windows:{m:w}};
 function obs(sec,bid){return Audit.observe(w,{bookReceived:t+sec*1000,books:{[side]:[bid,bid+.01]}},t+sec*1000);}
 obs(0,.37);obs(5,.40);Object.assign(x,{status:'complete',completedAt:t+10000,exitBid:.36,exitReason:'Trailing exit · 4-point retreat',grossPnL:-1.04});obs(10,.36);A.ok(Audit.needs(w,t+25000));obs(20,.37);obs(30,.68);obs(40,.60);obs(50,.51);Audit.expire(s,end);A.equal(E.score(x),'hit');A.equal(E.exitScore(x),'rebound');A.equal(x.entryAudit.preExitPeak.bid,.40);A.equal(x.entryAudit.peak.bid,.68);A.equal(x.grossPnL,-1.04);A.equal(Audit.report(s).entryPath.hits,1);A.equal(Audit.report(s).entryPath.rebounds,1);A.ok(!Audit.needs(w,end));
}
const t=100000,x={side:'UP',at:t,ask:.38,status:'pending'},w={end:t+60000,events:{x}},s={windows:{m:w}};Audit.observe(w,{bookReceived:t,books:{UP:[.37,.38]}},t);Audit.observe(w,{bookReceived:t+5000,books:{UP:[.38,.39]}},t+5000);Audit.expire(s,w.end);A.equal(E.score(x),'unknown');A.equal(E.report(s).n,0);const y={side:'DOWN',at:t,ask:.38,status:'complete',completedAt:t+5000,exitBid:.4};Audit.expire({windows:{m:{end:w.end,events:{y}}}},w.end);A.equal(y.entryAudit,undefined);
console.log('PASS: entry direction opportunity independent of exit P/L, both sides, before/after peaks, missing path, historical records unchanged.');

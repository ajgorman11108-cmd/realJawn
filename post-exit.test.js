'use strict';
const A=require('node:assert/strict'), Audit=require('./scalp-audit'), Post=require('./post-exit');
const t=100000, end=t+180000;
for(const side of ['UP','DOWN']){
 const x={side,status:'complete',completedAt:t,exitBid:.36,grossPnL:-1.04,contracts:52,cost:19.76}, w={end,events:{[side]:x}},s={windows:{m:w}};
 const step=(offset,bid,now=offset)=>Audit.observe(w,{bookReceived:t+offset,books:{[side]:[bid,bid+.01]}},t+now);
 A.ok(step(0,.36));A.ok(Audit.needs(w,t+25000));
 step(4000,.36);step(6000,.36);step(10000,.36);A.ok(Audit.needs(w,t+60000));
 step(30000,.45);A.equal(x.postExit.recoveredAt,t+30000);A.equal(x.postExit.horizons[30].bid,.45);
 step(60000,.68);A.equal(x.postExit.peak.bid,.68);A.ok(Math.abs(x.postExit.peak.grossPnL-15.60)<1e-8);A.ok(Math.abs(x.postExit.peak.vsExit-16.64)<1e-8);
 step(61000,.99,80000);step(50000,.95,61000);A.equal(x.postExit.peak.bid,.68); // stale/out of order
 step(120000,.50);A.equal(x.postExit.horizons[120].bid,.50);
 A.equal(x.exitBid,.36);A.equal(x.grossPnL,-1.04);A.equal(x.status,'complete');A.ok(Audit.expire(s,end));A.equal(x.postExit.closedAt,end);A.ok(!Audit.needs(w,end));A.ok(x.postExit.horizons[300].missing);A.ok(x.postExit.gaps>0);A.ok(Audit.awaitingSettlement(w));
 A.ok(Audit.settle(w,side==='UP'?1:0,end+1));A.equal(x.postExit.settlement.payout,1);A.equal(x.settlementAudit,undefined);A.equal(x.grossPnL,-1.04);A.ok(!Audit.awaitingSettlement(w));A.equal(Audit.report(s).postExit.recovered,1);
 A.ok(!Audit.settle(w,side==='UP'?0:1,end+2));
}
const w={end,events:{UP:{side:'UP',status:'complete',completedAt:t,exitBid:.36,grossPnL:-1.04,contracts:52,cost:19.76}}};Audit.expire({windows:{old:w}},end+1);A.equal(w.events.UP.postExit,undefined);A.equal(Post.report({windows:{old:w}}).tracked,0);
console.log('PASS: post-SELL polling through expiry, both sides, recovery and hypothetical profit, delayed samples, quote gaps, official settlement separate, historical exits immutable.');

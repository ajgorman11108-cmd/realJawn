'use strict';
const assert=require('node:assert/strict'),A=require('./scalp-audit');
const t=100000,w={end:t+60000,events:{UP:{side:'UP',status:'complete',completedAt:t,exitBid:.46,grossPnL:4,contracts:50,cost:19},DOWN:{side:'DOWN',status:'incomplete',contracts:50,cost:19}}};
assert(A.observe(w,{bookReceived:t,books:{UP:[.46,.47]}},t+100));assert.equal(w.events.UP.execution.signalAt,t+100);assert(A.needs(w,t+1000));
A.observe(w,{bookReceived:t+4000,books:{UP:[.33,.34]}},t+4000);assert.equal(w.events.UP.execution.samples[3].grossPnL,-2.5);assert.equal(w.events.UP.execution.samples[5],undefined);
A.observe(w,{bookReceived:t+6000,books:{UP:[.32,.33]}},t+6000);assert.equal(w.events.UP.execution.samples[5].bid,.32);A.expire({windows:{test:w}},t+15000);assert(w.events.UP.execution.samples[10].missing);assert.equal(w.events.UP.grossPnL,4);
assert(!A.settle(w,1,t+1000));assert(A.settle(w,1,w.end));assert.equal(w.events.DOWN.settlementAudit.grossPnL,-19);assert.equal(w.events.DOWN.status,'incomplete');assert.equal(w.events.DOWN.grossPnL,undefined);assert(!A.settle(w,0,w.end+1));const r=A.report({windows:{test:w}});assert.equal(r.settled,1);assert.equal(r.samples[3].wins,0);assert.equal(r.samples[10].missing,1);console.log('PASS: signal timestamp, delayed quotes, missing samples, official settlement audit, immutable original exits.');

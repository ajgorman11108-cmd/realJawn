'use strict';
const assert=require('node:assert/strict'),S=require('./scalp'),R=require('./scalp-risk'),I=require('./scalp-import'),fs=require('node:fs');
const t=1700000400000,m={slug:'test',start:t-300000,end:t+600000,target:60000};
const snap=(at,side,bid,ask)=>({market:m,books:{[side]:[bid,ask]},bookReceived:at,ticks:[]});
for(const side of ['UP','DOWN']){
 const s=S.state(),step=(dt,b,a,extra={})=>S.observe(s,snap(t+dt,side,b,a),null,t+dt,{risk:true,...extra});
 step(0,.38,.40,{scan:{at:t,frames:[{tf:'1m',regime:'RANGE',support:59900,resistance:60100}],candidates:[{side:side==='UP'?1:0,tf:'1m',name:'Pin bar',confirmed:true,levels:['support']}],higher:[]}});
 const x=s.windows.test.events[side];assert.equal(x.monitor,R.MONITOR);assert.equal(x.risk.regime,'RANGE');assert.equal(x.risk.matching.length,1);assert.ok(Math.abs(x.risk.stop-.32)<1e-9);assert.ok(x.risk.plannedRatio>=2);
 step(3000,.30,.32,{exitsOnly:true});assert.equal(x.status,'complete');assert.equal(x.exitBid,.30);assert.match(x.exitReason,/Protective/);assert.equal(x.grossPnL,-5);assert.equal(S.summary(s).reduce((n,a)=>n+a.n,0),1);
 const g=S.state();S.observe(g,snap(t,side,.38,.40),null,t,{risk:true});S.observe(g,snap(t+30000,side,.12,.13),null,t+30000,{exitsOnly:true});const y=g.windows.test.events[side];assert.equal(y.gap,true);assert.match(y.exitReason,/Gap recovery/);assert.equal(y.exitBid,.12);assert.equal(S.summary(g).find(a=>a.kind.includes('gap recovery')).n,1);
 const h=S.state();S.observe(h,snap(t,side,.38,.40),null,t,{risk:true});S.expire(h,m.end);assert.equal(h.windows.test.events[side].status,'incomplete');assert.equal(h.windows.test.events[side].grossPnL,undefined);
 const old=S.state();S.observe(old,snap(t,side,.38,.40),null,t);S.observe(old,snap(t+5000,side,.25,.26),null,t+5000,{risk:true});assert.equal(old.windows.test.events[side].status,'pending');
 const only=S.state();S.observe(only,snap(t,side,.38,.40),null,t,{risk:true,exitsOnly:true});assert.equal(Object.keys(only.windows).length,0);
 const wide=S.state();S.observe(wide,snap(t,side,.29,.40),null,t,{risk:true});assert.equal(Object.keys(wide.windows).length,0);
}
// Synthetic import fixture; the distributable beta must not include personal history.
const seed=S.state();for(let i=0;i<39;i++){const at=t+i*900000,win=i<21,done=i<27;seed.windows['fixture-'+i]={end:at+900000,events:{UP:{side:'UP',at,ask:.4,monitor:'v43.6-fast-exit',status:done?'complete':'incomplete',cost:20,contracts:50,...(done?{grossPnL:win?4:-2,exitBid:win?.48:.36}: {})}}};}
const local=S.state();assert.equal(I.merge(local,seed).added,39);assert.equal(I.merge(local,seed).duplicate,39);const rows=S.summary(local);assert.equal(rows.reduce((n,x)=>n+x.n,0),27);assert.equal(rows.reduce((n,x)=>n+x.wins,0),21);assert.equal(rows.reduce((n,x)=>n+x.incomplete,0),12);assert.ok(Math.abs(rows.reduce((n,x)=>n+x.grossPnL,0)-72)<1e-8);const first=Object.values(local.windows)[0].events.UP;first.exitReason='local retained';I.merge(local,seed);assert.equal(first.exitReason,'local retained');
console.log('PASS: new paper stops, both sides, actual observed bid, gap recovery/unknown, no exit-only entry, historical policy retained, synthetic import deduplicated.');

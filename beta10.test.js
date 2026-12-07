'use strict';
const A=require('node:assert/strict'),R=require('./scalp-reliability'),S=require('./scalp'),E=require('./entry-audit');
const t=1800000000000;
for(const side of ['UP','DOWN']){
 const market={slug:side,start:t,end:t+900000},state=S.state(),sign=side==='UP'?1:-1;
 const f={patternEvidence:{score:.5+.2*sign},indicatorEvidence:{score:.5+.2*sign},chart:{structure:sign}};
 function step(ms,bid=.19,ask=.20,qty=200,age=null,exitsOnly=false){const now=t+ms,sec=Math.floor(now/1000)-1;const d={market,bookReceived:now,bookMeta:{elapsedMs:100,cacheAgeSec:age},executionDepth:{[side]:{bids:[[bid,qty]],asks:[[ask,qty]]}},books:{[side]:[bid,ask]},ticks:[30,10,0].map(n=>[sec-n,0,0,0,60000+sign*(30-n),1])};S.observe(state,d,f,now,{classic:true,patient:true,reliable:true,strictEntry:true,activeForecast:f,exitsOnly,sellReview:()=>({pattern:.5+.2*sign,indicator:.5+.2*sign,names:[]})});E.observe(state.windows[side],d,now);return d;}
 step(1000,.19,.20,1);A.equal(Object.keys(state.windows[side].events).length,0);
 step(5000,.19,.20,200,10);A.equal(Object.keys(state.windows[side].events).length,0);
 step(9000);step(13000);A.equal(Object.keys(state.windows[side].events).length,0,'repeated book cannot confirm');
 step(17000,.20,.21);const x=state.windows[side].events[side];A.equal(x.monitor,R.MONITOR);A.equal(x.reliability.confirmationMs,8000);
 step(21000,.32,.33,200,null,true);step(25000,.10,.11,1,null,true);A.equal(x.status,'pending','do not fabricate full-size exit');A.match(x.lastExecutionBlock.reason,/depth/);
 step(29000,.10,.11,200,null,true);A.equal(x.status,'complete');step(33000,.70,.71,200,null,true);A.equal(x.entryAudit.peak.bid,.70);A.equal(R.report(state).accepted,1);
}
const raw={marketData:{marketSlug:'m',state:'MARKET_STATE_OPEN',bids:[],offers:[{qty:200,px:{value:'.8'}}]}};A.equal(R.levels(raw,'m').DOWN.bids[0][1],200);A.equal(R.levels(raw,'wrong'),null);
const x={monitor:R.MONITOR,side:'UP',at:t,ask:.2,bid:.19,last:t,status:'pending'},w={end:t+40000,events:{x}};
E.observe(w,{bookReceived:t,bookMeta:{elapsedMs:10},books:{UP:[.19,.20]}},t);
for(const ms of [5000,15000,25000,35000])E.observe(w,{bookReceived:t+ms,bookMeta:{elapsedMs:10},sideBookStatus:{UP:'no executable bid'}},t+ms);
E.observe(w,null,w.end);A.equal(x.entryAudit.gaps,0);A.equal(E.score(x),'miss');A.equal(x.entryAudit.peak.bid,.19);
const bad={...x,entryAudit:undefined,status:'pending'},w2={end:t+40000,events:{bad}};E.observe(w2,{bookReceived:t,bookMeta:{elapsedMs:10},books:{UP:[.19,.20]}},t);E.observe(w2,{bookReceived:t+30000,bookMeta:{elapsedMs:10,cacheAgeSec:30},books:{UP:[.8,.81]}},t+30000);E.observe(w2,null,w2.end);A.equal(E.score(bad),'unknown');A.equal(bad.entryAudit.peak.bid,.19);
console.log('PASS: quote age/depth gates, distinct book confirmation, full-size exit guard, peak continuation, no-bid coverage and stale data rejection.');

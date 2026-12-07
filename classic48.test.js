'use strict';
const A=require('node:assert/strict'), S=require('./scalp'), Audit=require('./scalp-audit');
const t=1700000400000,m={slug:'classic',start:t-300000,end:t+600000};
for(const side of ['UP','DOWN']){
 const sign=side==='UP'?1:-1;
 const d=(dt,bid=.32,ask=.33,trend=-1)=>{const at=t+dt,sec=Math.floor(at/1000)-1;return {market:m,books:{[side]:[bid,ask]},bookReceived:at,ticks:trend===null?[]:[30,10,0].map(n=>[sec-n,0,0,0,60000+sign*trend*(30-n),1])};};
 const f=(trend=-1)=>({patternEvidence:{score:.5+sign*trend*.3},indicatorEvidence:{score:.5+sign*trend*.3},chart:{structure:sign*trend}});
 const opts={classic:true,activeForecast:{...f(1),fusionEvidenceVersion:'modern'}};
 let s=S.state(); const step=(dt,bid,ask,trend=-1,extra={})=>S.observe(s,d(dt,bid,ask,trend),f(trend),t+dt,{...opts,...extra});
 step(0,.32,.33);let x=s.windows.classic.events[side];A.equal(x.monitor,S.RESTORED);A.equal(x.confirmed,false);A.equal(x.modernEvidence.confirmed,false);A.equal(x.evidenceVersion,undefined);
 step(5000,.38,.39);step(10000,.34,.35);A.match(x.exitReason,/Trailing exit/);A.equal(x.exitBid,.34);A.equal(x.status,'complete');
 A.equal(S.summary(s).reduce((n,r)=>n+r.n,0),1);
 s=S.state();step(0,.32,.33);x=s.windows.classic.events[side];step(5000,.65,.66);A.equal(x.exitBid,.65);
 s=S.state();step(0,.32,.33);x=s.windows.classic.events[side];step(5000,.38,.39);step(10000,.36,.37);A.match(x.exitReason,/Reversal exit/);
 s=S.state();step(0,.32,.33);x=s.windows.classic.events[side];S.observe(s,{market:m,books:null,ticks:[]},null,t+21000,{exitsOnly:true});A.equal(x.status,'pending');A.equal(x.gap,true);step(25000,.20,.21,-1,{exitsOnly:true});A.equal(x.status,'complete');A.match(x.exitReason,/Gap recovery/);A.equal(Audit.report(s).classic.gapRecovered,1);
 s=S.state();step(0,.32,.33);x=s.windows.classic.events[side];S.expire(s,m.end);A.equal(x.status,'incomplete');A.equal(x.grossPnL,undefined);A.equal(Audit.report(s).classic.unresolved,1);A.ok(Audit.settle(s.windows.classic,side==='UP'?0:1,m.end+1));A.equal(x.settlementAudit.grossPnL,-x.cost);A.equal(x.exitBid,undefined);A.equal(Audit.report(s).classic.unresolved,0);A.equal(Audit.report(s).classic.settlementFallback,1);A.equal(Audit.report(s).classic.accounted,1);A.equal(Audit.report(s).classic.gross,-x.cost);A.equal(S.summary(s).reduce((n,r)=>n+r.n,0),0);
 s=S.state();step(0,.20,.33);A.equal(s.windows.classic,undefined);step(5000,.32,.33,null);A.equal(s.windows.classic,undefined);
}
console.log('PASS: classic fast exits both sides, price-only explicitly tagged, data gate, missing quote recovery, official settlement fallback separate from verified exits.');

'use strict';
// Closed-candle technical evidence. Tick count is NOT exchange volume.
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
const clip=x=>Math.max(-1,Math.min(1,x));
function ema(a,n){let v=a[0];for(const x of a.slice(1))v+=(2/(n+1))*(x-v);return v;}
function emaSeries(a,n){let v=a[0];return a.map((x,i)=>i?v+=(2/(n+1))*(x-v):v);}
function technical(rows,atr,trend){const x=rows.map(r=>r[4]),z=x.at(-1),prev=x.at(-2),n=x.length,items=[],features={};if(!(atr>0))return{items,features};
 const add=(name,family,score,detail)=>{if(Number.isFinite(score)&&Math.abs(score)>.001)items.push({name,family,score:clip(score),detail});};
 const change=x.slice(1).map((v,i)=>v-x[i]);const ma=k=>avg(x.slice(-k));
 if(n>=21){const spread=(ema(x,9)-ema(x,21))/atr;features.emaSpread=spread;add('EMA 9/21','trend',Math.tanh(spread),'EMA spread / ATR');}
 if(n>=20){const spread=(ma(5)-ma(20))/atr;features.smaSpread=spread;add('SMA 5/20','trend',Math.tanh(spread),'Fast vs slow simple moving average');}
 if(n>=35){const fast=emaSeries(x,12),slow=emaSeries(x,26),line=fast.map((v,i)=>v-slow[i]),hist=line.at(-1)-ema(line,9);features.macdHistogram=hist;add('MACD histogram','momentum',Math.tanh(hist/(.3*atr)),'MACD minus signal line');}
 if(n>=15){const d=change.slice(-14),g=avg(d.map(v=>Math.max(0,v))),l=avg(d.map(v=>Math.max(0,-v))),rsi=g+l===0?50:100*g/(g+l);features.rsi=rsi;add('RSI 14','momentum',clip((rsi-50)/35),'RSI momentum around 50; not automatic reversal');
 const last=rows.slice(-14),hi=Math.max(...last.map(r=>r[2])),lo=Math.min(...last.map(r=>r[1]));if(hi>lo){const k=100*(z-lo)/(hi-lo);features.stochastic=k;features.williamsR=k-100;add('Stochastic %K / Williams %R','momentum',clip((k-50)/50),'Shared range-position measurement, counted once');}
 const tr=[],plus=[],minus=[];for(let i=n-14;i<n;i++){const r=rows[i],p=rows[i-1],u=r[2]-p[2],dn=p[1]-r[1];tr.push(Math.max(r[2]-r[1],Math.abs(r[2]-p[4]),Math.abs(r[1]-p[4])));plus.push(u>dn&&u>0?u:0);minus.push(dn>u&&dn>0?dn:0);}
 const denom=avg(tr);if(denom>0){const p=100*avg(plus)/denom,m=100*avg(minus)/denom;features.plusDI=p;features.minusDI=m;features.dx=p+m?100*Math.abs(p-m)/(p+m):0;add('Directional movement +DI/-DI','trend',p+m?(p-m)/(p+m):0,'14-bar directional movement; DX strength, not smoothed ADX');}}
 if(n>=20){const a=x.slice(-20),mid=avg(a),sd=Math.sqrt(avg(a.map(v=>(v-mid)**2)));features.bollingerWidth=mid>0?4*sd/mid:null;if(sd>0){features.bollingerZ=(z-mid)/sd;add('Bollinger Bands','range',Math.tanh((z-mid)/(2*sd)),'Position relative to moving center; width is context');}
 const tp=rows.slice(-20).map(r=>(r[1]+r[2]+r[4])/3),tm=avg(tp),md=avg(tp.map(v=>Math.abs(v-tm)));if(md>0){features.cci=(tp.at(-1)-tm)/(.015*md);add('CCI 20','momentum',Math.tanh(features.cci/150),'Typical-price deviation');}}
 if(n>=21){const a=rows.slice(-21,-1),hi=Math.max(...a.map(r=>r[2])),lo=Math.min(...a.map(r=>r[1]));features.donchianHigh=hi;features.donchianLow=lo;if(z>hi)add('Donchian breakout','range',Math.tanh((z-hi)/atr+.5),'Close above prior 20 highs');if(z<lo)add('Donchian breakdown','range',-Math.tanh((lo-z)/atr+.5),'Close below prior 20 lows');}
 if(n>=20){const mid=ema(x,20),dist=(z-mid)/(2*atr);features.keltnerPosition=dist;add('Keltner channel','range',Math.tanh(dist),'EMA20 ± 2 ATR, using available ATR estimate');}
 // ATR is a volatility scale, not a direction by itself. Opposing evidence can cancel.
 return{items,features};}
module.exports={technical};

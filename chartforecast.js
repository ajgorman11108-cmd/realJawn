(function(root){'use strict';
// Prospective research model: completed reference-index candles only. No market quotes or live ticks.
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function slope(a){const center=(a.length-1)/2,mean=avg(a);return a.reduce((s,x,i)=>s+(i-center)*(x-mean),0)/a.reduce((s,x,i)=>s+(i-center)**2,0);}
function erf(x){const s=Math.sign(x);x=Math.abs(x);const t=1/(1+.3275911*x);return s*(1-(((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t)*Math.exp(-x*x));}
function forecast(rows,k,now){
 if(!k||!Number.isFinite(k.target)||k.target<=0||now<k.start||now>=k.end)throw Error('Chart forecast needs verified market terms');
 const sec=Math.floor(now/1000),c=rows.filter(r=>r[0]+60<=sec&&r[5]>0).slice(-61);if(c.length<61||c.some((r,i)=>i&&r[0]-c[i-1][0]!==60)||sec-c.at(-1)[0]-60>90)throw Error('Chart forecast needs 61 fresh consecutive completed candles');
 const x=c.map(r=>r[4]),d=x.slice(1).map((p,i)=>p-x[i]),meanD=avg(d),sigma=Math.sqrt(avg(d.map(z=>(z-meanD)**2)));if(!(sigma>0))throw Error('Chart volatility unavailable');
 const s5=slope(x.slice(-5)),s15=slope(x.slice(-15)),s30=slope(x.slice(-30));
 const recent=c.slice(-5),prior=c.slice(-10,-5),structure=(Math.sign(Math.max(...recent.map(r=>r[2]))-Math.max(...prior.map(r=>r[2])))+Math.sign(Math.min(...recent.map(r=>r[1]))-Math.min(...prior.map(r=>r[1]))))/2;
 const wick=avg(c.slice(-3).map(r=>((Math.min(r[3],r[4])-r[1])-(r[2]-Math.max(r[3],r[4])))/Math.max(.01,r[2]-r[1])));
 const long=.55*s15+.45*s30,accel=clamp(s5-long,-sigma,sigma);
 // Explicit untrained hypothesis: longer trend, short trend change, higher highs/lows and wick rejection.
 const drift=clamp(.45*long+.20*s5+.15*accel+.12*sigma*structure+.08*sigma*wick,-.65*sigma,.65*sigma);
 const anchor=x.at(-1),asOf=(c.at(-1)[0]+60)*1000;
 // Fix the forecast between completed candles; estimate final-minute mean, not the final tick.
 const horizon=Math.max(0,(k.end-30000-asOf)/60000),shift=drift*horizon,mean=anchor+shift;
 const sd=Math.max(.05,sigma*Math.sqrt(Math.max(.25,horizon))),p=clamp(.5+.4*erf((mean-k.target)/(sd*Math.SQRT2)),.1,.9);
 return {mean,spot:anchor,low:mean-1.645*sd,high:mean+1.645*sd,p,sd,asOf,drift,shift,s5,s15,s30,structure,wick,trend:drift>0?'UP':drift<0?'DOWN':'FLAT',momentum:x.at(-1)-x.at(-6),support:Math.min(...c.slice(-20).map(r=>r[1])),resistance:Math.max(...c.slice(-20).map(r=>r[2]))};
}
const KEY='mm.research.early.v23',VERSION='classic-v5-early-v23',binary=x=>x===0||x===1,checkpoint=h=>h==='5m'?60000:120000,windowMs=30000;
function observe(list,d,m,now,mode,legacy){const k=d?.market,h=k?.horizon||(k?.end-k?.start===300000?'5m':k?.end-k?.start===900000?'15m':null);
 if(mode!=='live'||!['5m','15m'].includes(h)||!k||!m||![now,k.start,k.end,k.target,m.mean,m.asOf,d.fetched].every(Number.isFinite)||now<k.start||now>=k.end||now-d.fetched>12000||now<d.fetched||m.asOf>now||typeof k.slug!=='string')return false;
 const point={at:now,asOf:m.asOf,side:m.mean>=k.target?1:0},mark=k.start+checkpoint(h);let r=list.find(x=>x.slug===k.slug),changed=false;
 if(!r){r={version:VERSION,slug:k.slug,horizon:h,start:k.start,end:k.end,target:k.target,initial:point,changes:[],scored:null,outcome:null};list.push(r);changed=true;}
 if(r.outcome!==null||r.start!==k.start||r.end!==k.end)return changed;
 const last=r.changes.at(-1)||r.initial;if(now>last.at&&last.side!==point.side){r.changes.push(point);changed=true;}
 // A fair paired score: current-side baseline observed at exactly the same timestamp; no backfill.
 const tick=d.ticks?.filter(t=>t[5]>0&&t[0]<Math.floor(now/1000)).at(-1);
 if(!r.scored&&now>=mark&&now<mark+windowMs&&m.asOf>=mark&&tick&&Math.floor(now/1000)-tick[0]<=8&&Number.isFinite(tick[4])){r.scored={...point,baseline:tick[4]>=k.target?1:0,legacy:Number.isFinite(legacy?.mean)?(legacy.mean>=k.target?1:0):null};changed=true;}
 return changed;
}
function summary(list,h){const rows=list.filter(r=>r.version===VERSION&&r.horizon===h),scored=rows.filter(r=>binary(r.scored?.side)&&binary(r.scored?.baseline)),done=scored.filter(r=>binary(r.outcome)),w=done.filter(r=>r.scored.side===r.outcome).length,b=done.filter(r=>r.scored.baseline===r.outcome).length,paired=done.filter(r=>binary(r.scored.legacy)),lw=paired.filter(r=>r.scored.legacy===r.outcome).length,cw=paired.filter(r=>r.scored.side===r.outcome).length;return{n:done.length,w,wrong:done.length-w,pending:scored.length-done.length,rate:done.length?w/done.length:null,b,paired:paired.length,lw,cw,missed:rows.filter(r=>binary(r.outcome)&&!r.scored).length};}
function status(r,now){if(!r.scored)return now<r.start+checkpoint(r.horizon)+windowMs&&!binary(r.outcome)?'Awaiting early checkpoint':'Not scored';if(!binary(r.outcome))return 'Pending';return r.scored.side===r.outcome?'Correct':'Incorrect';}
function resolve(list,slug,outcome,now){if(!binary(outcome))return false;const r=list.find(x=>x.slug===slug);if(!r||now<r.end||r.outcome!==null)return false;r.outcome=outcome;r.resolvedAt=now;return true;}
const api={forecast,KEY,VERSION,checkpoint,windowMs,observe,summary,status,resolve};if(typeof module!=='undefined')module.exports=api;else root.ChartForecast=api;
})(typeof window==='undefined'?globalThis:window);

'use strict';
// Coinbase candles provide context only, never settlement labels or the official target.
const specs=[[60,1,'1m'],[60,5,'5m'],[60,15,'15m'],[300,12,'1h'],[3600,4,'4h'],[3600,24,'1d'],[86400,7,'1w']];
const cache=new Map();
function valid(rows,seconds,now){return Array.isArray(rows)?[...new Map(rows.filter(r=>Array.isArray(r)&&r.length>=6&&r.slice(0,6).every(Number.isFinite)&&r[0]+seconds<=now/1000&&r[4]>0&&r[5]>=0).map(r=>[r[0],r])).values()].sort((a,b)=>a[0]-b[0]):[];}
function read(rows,seconds,n,now){const r=valid(rows,seconds,now).slice(-(n+1));if(r.length!==n+1||now/1000-r.at(-1)[0]-seconds>seconds*1.5||r.some((x,i)=>i&&x[0]-r[i-1][0]!==seconds))return null;const change=Math.log(r.at(-1)[4]/r[0][4]);return {change,side:change>0?'UP':change<0?'DOWN':'FLAT',asOf:(r.at(-1)[0]+seconds)*1000};}
async function candles(seconds){const old=cache.get(seconds),now=Date.now(),ttl=seconds===60?30000:seconds===300?60000:300000;if(old&&now-old.at<ttl)return old.rows;try{const res=await fetch('https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity='+seconds,{headers:{'User-Agent':'MoneyMakers/24'},signal:AbortSignal.timeout(4500)});if(!res.ok)throw Error('HTTP '+res.status);const rows=await res.json();if(!Array.isArray(rows))throw Error('Invalid candles');cache.set(seconds,{at:Date.now(),rows});return rows;}catch{return old&&now-old.at<ttl*2?old.rows:[];}}
async function getTrends(){const pairs=await Promise.all([60,300,3600,86400].map(async s=>[s,await candles(s)]));const map=new Map(pairs),now=Date.now();return Object.fromEntries(specs.map(([s,n,k])=>[k,read(map.get(s),s,n,now)]));}
module.exports={getTrends,read,valid,candles};

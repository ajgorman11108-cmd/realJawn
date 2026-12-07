'use strict';
// Explicit closed-bar approximations, only directional on a confirmed break.
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const clamp=x=>Math.max(-1,Math.min(1,x));
function extras(rows,atr){const patterns=[],indicators=[];if(!(atr>0)||rows.length<8)return{patterns,indicators};const n=rows.length,x=rows.map(r=>r[4]),z=rows.at(-1),p=rows.at(-2),tol=.15*atr;
 const add=(name,side,evidence)=>patterns.push({name,side,evidence});const vote=(name,family,score,detail)=>{if(Number.isFinite(score)&&Math.abs(score)>.001)indicators.push({name,family,score:clamp(score),detail});};
 const body=r=>Math.abs(r[4]-r[3]),dir=r=>Math.sign(r[4]-r[3]),range=r=>r[2]-r[1];
 const before=x.at(-2)-x.at(-7);
 if(body(z)>.65*range(z)&&body(z)>.5*atr){if(dir(z)===1&&before< -atr&&z[3]-z[1]<tol)add('Bullish belt hold',1,'Long bullish body opens near low after decline');if(dir(z)===-1&&before>atr&&z[2]-z[3]<tol)add('Bearish belt hold',0,'Long bearish body opens near high after rally');}
 if(dir(z)===-dir(p)&&body(z)>.6*atr&&body(p)>.6*atr&&Math.abs(z[4]-p[4])<=tol&&Math.abs(z[3]-p[4])>.5*atr)add(dir(z)===1?'Bullish counterattack':'Bearish counterattack',dir(z)===1?1:0,'Opposite long bodies with matching closes');
 if(n>=13){const pole=x.at(-8)-x.at(-13),base=x.at(-8),a=rows.slice(-7,-1),hi=Math.max(...a.map(r=>r[2])),lo=Math.min(...a.map(r=>r[1])),slope=a.at(-1)[4]-a[0][4];if(pole>3*atr&&slope<=tol&&base-lo<.55*pole&&hi-lo<.6*pole&&z[4]>hi+tol&&p[4]<=hi)add('Bullish flag (price-only)',1,'Impulse, shallow countertrend range, confirmed break');if(pole< -3*atr&&slope>=-tol&&hi-base<-.55*pole&&hi-lo<-.6*pole&&z[4]<lo-tol&&p[4]>=lo)add('Bearish flag (price-only)',0,'Impulse, shallow countertrend range, confirmed break');}
 const box=rows.slice(-9,-1),hi=Math.max(...box.map(r=>r[2])),lo=Math.min(...box.map(r=>r[1]));if(hi-lo<2.5*atr){if(z[4]>hi+tol)add('Rectangle upside breakout',1,'Close breaks compact prior eight-bar range');if(z[4]<lo-tol)add('Rectangle downside breakout',0,'Close breaks compact prior eight-bar range');if(z[4]>=lo&&z[4]<=hi)add('Horizontal trading range',null,'Compact prior eight-bar range');}
 // Three-candle price imbalance, counted as context until price tests the zone.
 const a=rows.at(-3);if(z[1]>a[2]+tol)add('Bullish fair value gap',null,'Three-candle non-overlap; not verified institutional orders');if(z[2]<a[1]-tol)add('Bearish fair value gap',null,'Three-candle non-overlap; not verified institutional orders');
 const wma=(a,k)=>{const b=a.slice(-k);return b.reduce((s,v,i)=>s+v*(i+1),0)/(k*(k+1)/2);};
 if(n>=24){vote('WMA 9/21','trend',Math.tanh((wma(x,9)-wma(x,21))/atr),'Linearly weighted close averages');const raw=[];for(let i=20;i<n;i++){const a=x.slice(0,i+1);raw.push(2*wma(a,10)-wma(a,20));}if(raw.length>=5){const h=wma(raw,4),prev=wma(raw.slice(0,-1),4);vote('HMA 20 slope','trend',Math.tanh((h-prev)/atr),'Hull moving average slope');}}
 // Wilder-smoothed ADX (strength alone has no direction); direction comes from DI spread.
 if(n>=29){let tr=0,plus=0,minus=0,adx=null;const dx=[];for(let i=1;i<n;i++){const r=rows[i],p=rows[i-1],u=r[2]-p[2],d=p[1]-r[1],t=Math.max(r[2]-r[1],Math.abs(r[2]-p[4]),Math.abs(r[1]-p[4])),up=u>d&&u>0?u:0,dn=d>u&&d>0?d:0;if(i<=14){tr+=t;plus+=up;minus+=dn;}else{tr=tr-tr/14+t;plus=plus-plus/14+up;minus=minus-minus/14+dn;}if(i>=14&&tr>0){const a=100*plus/tr,b=100*minus/tr,v=a+b?100*Math.abs(a-b)/(a+b):0;dx.push(v);if(dx.length===14)adx=mean(dx);else if(dx.length>14)adx=(13*adx+v)/14;}}if(adx!==null&&plus+minus>0)vote('Wilder ADX / DI','trend',(plus-minus)/(plus+minus)*Math.min(1,adx/25),'Smoothed trend strength weights directional movement');}
 if(n>=29){const rs=[];for(let i=n-14;i<n;i++){const d=x.slice(i-14,i+1).slice(1).map((v,j)=>v-x[i-14+j]);const g=mean(d.map(v=>Math.max(v,0))),l=mean(d.map(v=>Math.max(-v,0)));rs.push(g+l?100*g/(g+l):50);}const hi=Math.max(...rs),lo=Math.min(...rs);if(hi>lo)vote('Stochastic RSI','momentum',2*(rs.at(-1)-lo)/(hi-lo)-1,'14-period range of rolling RSI');}
 return{patterns,indicators};}
module.exports={extras};

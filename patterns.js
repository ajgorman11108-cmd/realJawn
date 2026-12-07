'use strict';
// Prospective, read-only pattern research. No quote-based trading rules.
const CS=require('./candle-signals');
const {technical}=require('./technical');const {expanded}=require('./expanded');const {extras}=require('./additional');
const VERSION='v31-pattern-lab-1', ENTRY=180000, TOL=30000;
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
const max=a=>Math.max(...a), min=a=>Math.min(...a), sign=Math.sign;
function completed(rows,now){const m=new Map();for(const r of rows||[]){if(!Array.isArray(r)||r.length<6||!r.slice(0,6).every(Number.isFinite)||r[0]*1000+60000>now||r[0]%60!==0||r[1]<=0||r[2]<r[1]||r[3]<r[1]||r[3]>r[2]||r[4]<r[1]||r[4]>r[2]||r[5]<=0)continue;m.set(r[0],r.slice(0,6));}const all=[...m.values()].sort((a,b)=>a[0]-b[0]);const out=[];for(let i=all.length-1;i>=0;i--){if(out.length&&out[0][0]-all[i][0]!==60)break;out.unshift(all[i]);}return out;}
function aggregate(rows,n,now){const groups=new Map();for(const r of rows){const t=Math.floor(r[0]/(n*60))*n*60;if(!groups.has(t))groups.set(t,[]);groups.get(t).push(r);}return [...groups].filter(([t,a])=>a.length===n&&a[0][0]===t&&(t+n*60)*1000<=now).map(([t,a])=>[t,min(a.map(r=>r[1])),max(a.map(r=>r[2])),a[0][3],a.at(-1)[4],a.reduce((s,r)=>s+r[5],0)]);}
function ema(a,n){let v=a[0];for(const x of a.slice(1))v+=(2/(n+1))*(x-v);return v;}
function slope(a){const mid=(a.length-1)/2;return a.reduce((s,x,i)=>s+(i-mid)*x,0)/a.reduce((s,x,i)=>s+(i-mid)**2,0);}
function candle(r){const [t,l,h,o,c]=r;return{t,l,h,o,c,range:h-l,b:Math.abs(c-o),lower:Math.min(o,c)-l,upper:h-Math.max(o,c),dir:sign(c-o)};}
function analyzeFrame(rows,tf){if(rows.length<8)return null;const c=rows.map(candle),x=c.map(r=>r.c),z=c.at(-1),p=c.at(-2),q=c.at(-3),prior=c.slice(-8,-1);const ranges=c.slice(-15).map((r,i,a)=>Math.max(r.range,i?Math.abs(r.h-a[i-1].c):0,i?Math.abs(r.l-a[i-1].c):0));const atr=avg(ranges);if(!(atr>0))return null;
 const hits=[],add=(name,side,evidence)=>hits.push({name,side,evidence,tf});const trend=slope(x.slice(-8,-1)),tol=.3*atr,body=Math.max(z.b,.03*atr),beforeUp=trend>.04*atr,beforeDown=trend<-.04*atr;
 if(z.range>0&&z.b<=.1*z.range)add('Doji',null,'Body ≤10% of range');
 if(z.range>0&&z.b<=.3*z.range&&z.lower>=2*body&&z.upper<=.35*z.range){if(beforeDown)add('Hammer',1,'Lower-wick rejection after decline');else if(beforeUp)add('Hanging man',0,'Lower-wick warning after rally');}
 if(z.range>0&&z.b<=.3*z.range&&z.upper>=2*body&&z.lower<=.35*z.range){if(beforeUp)add('Shooting star',0,'Upper-wick rejection after rally');else if(beforeDown)add('Inverted hammer',1,'Upper wick after decline; unconfirmed');}
 if(z.dir===1&&p.dir===-1&&z.o<=p.c&&z.c>=p.o)add('Bullish engulfing',1,'Real body engulfs prior bearish candle');
 if(z.dir===-1&&p.dir===1&&z.o>=p.c&&z.c<=p.o)add('Bearish engulfing',0,'Real body engulfs prior bullish candle');
 if(q.dir===-1&&q.b>.5*atr&&p.b<.5*q.b&&z.dir===1&&z.c>(q.o+q.c)/2)add('Morning star (crypto approximation)',1,'Three-candle reversal; no gap required');
 if(q.dir===1&&q.b>.5*atr&&p.b<.5*q.b&&z.dir===-1&&z.c<(q.o+q.c)/2)add('Evening star (crypto approximation)',0,'Three-candle reversal; no gap required');
 for(const d of [1,-1])if([q,p,z].every(r=>r.dir===d&&r.b>=.55*r.range&&r.b>.2*atr)&&d*(p.c-q.c)>0&&d*(z.c-p.c)>0)add(d===1?'Three white soldiers':'Three black crows',d===1?1:0,'Three strong sequential closes');
 if(z.h<p.h&&z.l>p.l)add('Inside bar',null,'Range contraction');
 if(z.h>p.h&&z.l<p.l)add('Outside bar',null,'Range expansion');
 if(Math.abs(z.h-p.h)<=tol&&p.dir===1&&z.dir===-1&&beforeUp)add('Tweezer top',0,'Similar highs with opposite candles');
 if(Math.abs(z.l-p.l)<=tol&&p.dir===-1&&z.dir===1&&beforeDown)add('Tweezer bottom',1,'Similar lows with opposite candles');
 // Additional formations from the reference; continuous-market approximations are labeled.
 if(z.range>0&&z.b<=.30*z.range&&z.lower>=.2*z.range&&z.upper>=.2*z.range)add('Spinning top',null,'Small body, two substantial wicks');
 if(z.range>0&&z.b>=.9*z.range&&z.b>.5*atr)add(z.dir===1?'Bullish marubozu':'Bearish marubozu',z.dir===1?1:0,'Strong body with minimal wicks');
 if(p.b>.5*atr&&z.b<.6*p.b&&Math.min(z.o,z.c)>=Math.min(p.o,p.c)&&Math.max(z.o,z.c)<=Math.max(p.o,p.c)){if(beforeDown&&p.dir===-1&&z.dir===1)add('Bullish harami',1,'Contained opposite body after decline');if(beforeUp&&p.dir===1&&z.dir===-1)add('Bearish harami',0,'Contained opposite body after rally');}
 if(beforeDown&&p.dir===-1&&z.dir===1&&z.o<=p.c+tol&&z.c>(p.o+p.c)/2&&z.c<p.o)add('Piercing line (crypto approximation)',1,'Closes beyond midpoint of previous red body');
 if(beforeUp&&p.dir===1&&z.dir===-1&&z.o>=p.c-tol&&z.c<(p.o+p.c)/2&&z.c>p.o)add('Dark cloud cover (crypto approximation)',0,'Closes below midpoint of previous green body');
 if(z.range>0&&z.b<=.15*z.range){if(z.lower>=.7*z.range)add('Dragonfly doji',null,'Lower wick dominates; awaiting direction');if(z.upper>=.7*z.range)add('Gravestone doji',null,'Upper wick dominates; awaiting direction');}
 const recent=c.slice(-4),old=c.slice(-8,-4),hi=max(prior.map(r=>r.h)),lo=min(prior.map(r=>r.l));
 if(max(recent.map(r=>r.h))>max(old.map(r=>r.h))+tol&&min(recent.map(r=>r.l))>min(old.map(r=>r.l))+tol)add('Higher highs / higher lows',1,'Consecutive four-bar ranges rising');
 if(max(recent.map(r=>r.h))<max(old.map(r=>r.h))-tol&&min(recent.map(r=>r.l))<min(old.map(r=>r.l))-tol)add('Lower highs / lower lows',0,'Consecutive four-bar ranges falling');
 if(z.c>hi+tol)add('Resistance breakout',1,'Close above previous seven-bar high');
 if(z.c<lo-tol)add('Support breakdown',0,'Close below previous seven-bar low');
 if(z.h>hi+tol&&z.c<hi)add('Upper liquidity sweep / fakeout',0,'High pierces range, close returns inside');
 if(z.l<lo-tol&&z.c>lo)add('Lower liquidity sweep / fakeout',1,'Low pierces range, close returns inside');
 // Confirmed swing pivots require two completed bars on each side. No future candles.
 const piv=[];for(let i=Math.max(2,c.length-30);i<c.length-2;i++){const a=c.slice(i-2,i+3),r=c[i];if(a.every((b,j)=>j===2||r.h>b.h))piv.push({i,v:r.h,type:1});if(a.every((b,j)=>j===2||r.l<b.l))piv.push({i,v:r.l,type:-1});}
 for(const d of [1,-1]){const a=piv.filter(r=>r.type===d);if(a.length<2)continue;const u=a.at(-2),v=a.at(-1);if(v.i-u.i<3)continue;const middle=c.slice(u.i+1,v.i),neck=d===1?min(middle.map(r=>r.l)):max(middle.map(r=>r.h));if(Math.abs(u.v-v.v)<=.6*atr&&d*(u.v-neck)>atr&&d*(z.c-neck)<-tol&&d*(p.c-neck)>=-tol)add(d===1?'Double top':'Double bottom',d===1?0:1,'Similar confirmed pivots and neckline close break');if(a.length>=3){const w=a.at(-3);if(u.i-w.i>=3&&Math.abs(w.v-v.v)<=.7*atr&&d*(u.v-Math.max(w.v*d,v.v*d)*d)>.7*atr){const m1=c.slice(w.i+1,u.i),n1=d===1?min(m1.map(r=>r.l)):max(m1.map(r=>r.h));if(d*(z.c-neck)<-tol&&d*(p.c-neck)>=-tol&&Math.abs(n1-neck)<atr)add(d===1?'Head and shoulders':'Inverse head and shoulders',d===1?0:1,'Three confirmed swing pivots and neckline break');}}}
 // Three similar pivots and a fresh neckline break; confirmed swing pivots only.
 for(const d of [1,-1]){const a=piv.filter(r=>r.type===d).slice(-3);if(a.length!==3||a[1].i-a[0].i<3||a[2].i-a[1].i<3)continue;const v=a.map(r=>r.v),mid=c.slice(a[0].i+1,a[2].i),neck=d===1?min(mid.map(r=>r.l)):max(mid.map(r=>r.h));if(max(v)-min(v)<=.7*atr&&d*(avg(v)-neck)>atr&&d*(z.c-neck)<-tol&&d*(p.c-neck)>=-tol)add(d===1?'Triple top':'Triple bottom',d===1?0:1,'Three similar confirmed pivots and neckline break');}
 // Trendline shapes are only directional after the closing candle confirms a break.
 const tops=piv.filter(r=>r.type===1).slice(-3),bottoms=piv.filter(r=>r.type===-1).slice(-3);
 if(tops.length>=2&&bottoms.length>=2){const a=tops[0],b=tops.at(-1),u=bottoms[0],v=bottoms.at(-1),hs=(b.v-a.v)/(b.i-a.i),ls=(v.v-u.v)/(v.i-u.i),j=c.length-1,h=b.v+hs*(j-b.i),l=v.v+ls*(j-v.i),hp=h-hs,lp=l-ls,flat=.05*atr;
 if(h>l&&hs-ls<-flat){let shape=Math.abs(hs)<=flat&&ls>flat?'Ascending triangle':Math.abs(ls)<=flat&&hs<-flat?'Descending triangle':hs<-flat&&ls>flat?'Symmetrical triangle':hs< -flat&&ls< -flat?'Falling wedge':hs>flat&&ls>flat?'Rising wedge':null;if(shape){if(z.c>h+tol&&p.c<=hp+tol)add(shape+' · upside break',1,'Confirmed swing trendlines converge; close breaks upper boundary');else if(z.c<l-tol&&p.c>=lp-tol)add(shape+' · downside break',0,'Confirmed swing trendlines converge; close breaks lower boundary');}}
 }
 const changes=x.slice(1).map((v,i)=>v-x[i]),d14=changes.slice(-14),g=avg(d14.map(v=>Math.max(0,v))),loss=avg(d14.map(v=>Math.max(0,-v))),rsi=changes.length>=14?(g+loss===0?50:100*g/(g+loss)):null;
 const e9=x.length>=9?ema(x,9):null,e21=x.length>=21?ema(x,21):null,macd=x.length>=26?ema(x,12)-ema(x,26):null;const bb=x.slice(-20),mid=avg(bb),sd=Math.sqrt(avg(bb.map(v=>(v-mid)**2)));
 const tech=technical(rows,atr,trend),extra=extras(rows,atr);for(const p of extra.patterns)add(p.name,p.side,p.evidence);tech.items.push(...extra.indicators);const more=expanded(rows,atr);for(const p of more.patterns)add(p.name,p.side,p.evidence);tech.items.push(...more.indicators);
 return{tf,bars:rows.length,asOf:(rows.at(-1)[0]+60*Number(tf.slice(0,-1)))*1000,patterns:hits,candleSignals:CS.detect(rows),indicators:tech.items,features:{...tech.features,atr,rsi,ema9:e9,ema21:e21,macd,bollingerWidth:bb.length===20?4*sd/mid:null,slope:trend,rangeHigh:hi,rangeLow:lo,tickCount:rows.at(-1)[5]},regime:Math.abs(trend)<.04*atr?'Range / choppy':trend>0?'Uptrend':'Downtrend'};
}
function scan(rows,now){const c=completed(rows,now);if(c.length<8||now-(c.at(-1)[0]+60)*1000>90000)return{status:'Waiting for fresh consecutive closed candles',frames:[]};return{status:'Observed closed candles',frames:[analyzeFrame(c,'1m'),analyzeFrame(aggregate(c,5,now),'5m'),analyzeFrame(aggregate(c,15,now),'15m')].filter(Boolean)};}
function state(){return{version:VERSION,windows:{},candles:[]};}
function accumulate(s,rows,now){const recent=completed(rows,now);if(!recent.length)return [];const map=new Map((s.candles||[]).map(r=>[r[0],r]));for(const r of recent)map.set(r[0],r);s.candles=[...map.values()].sort((a,b)=>a[0]-b[0]).slice(-900);return s.candles;}

function observe(s,k,scan,now,forecast=null){if(!k||k.end-k.start!==900000||now<k.start||now>=k.end)return false;let r=s.windows[k.slug],created=!r;if(!r)r=s.windows[k.slug]={slug:k.slug,start:k.start,end:k.end,outcome:null,initial:null,entry:null,entryMissed:false,events:[]};if(r.outcome!==null||r.end!==k.end)return false;let changed=created;if(scan.frames.length){const sig=JSON.stringify(scan.frames.map(f=>[f.tf,f.asOf]));if(r.lastKey!==sig){r.lastKey=sig;r.events.push({at:now,frames:scan.frames});changed=true;}if(!r.initial){r.initial={at:now,frames:scan.frames};changed=true;}if(!r.entry&&now>=k.start+ENTRY&&now<k.start+ENTRY+TOL&&scan.frames.some(f=>f.tf==='1m'&&f.asOf>=k.start+ENTRY)){r.entry={at:now,frames:scan.frames,forecast:forecast&&Number.isFinite(forecast.preds?.adaptive)?{side:forecast.direction,p:forecast.preds,engine:forecast.main,influence:forecast.patternInfluence??0}:null};changed=true;} }if(r.entry&&!r.entry.forecast&&now>=k.start+ENTRY&&now<k.start+ENTRY+TOL&&scan.frames.some(f=>f.tf==='1m'&&f.asOf>=k.start+ENTRY)&&Number.isFinite(forecast?.preds?.adaptive)){r.entry={at:now,frames:scan.frames,forecast:{side:forecast.direction,p:forecast.preds,engine:forecast.main,influence:forecast.patternInfluence??0}};changed=true;}if(r.entry&&r.entry.at===now&&forecast&&r.entry.frames.some(f=>Array.isArray(f.candleSignals))){r.entry.candleShadow=CS.shadow(r.entry.frames,forecast.preds?.adaptive);}
if(!r.entry&&!r.entryMissed&&now>=k.start+ENTRY+TOL){r.entryMissed=true;changed=true;}return changed;}
function resolve(s,slug,y,now){const r=s.windows[slug];if(!r||r.outcome!==null||now<r.end||![0,1].includes(y))return false;r.outcome=y;r.resolvedAt=now;return true;}
function report(s){const all=Object.values(s.windows),done=all.filter(r=>[0,1].includes(r.outcome)),scored=done.filter(r=>r.entry),map=new Map();for(const r of scored)for(const f of r.entry.frames)for(const p of f.patterns){const key=f.tf+' · '+p.name;if(!map.has(key))map.set(key,{name:p.name,tf:f.tf,side:p.side,n:0,correct:0,up:0});const a=map.get(key);a.n++;a.up+=r.outcome;if(p.side===r.outcome)a.correct++;}return{tracked:all.length,settled:done.length,scored:scored.length,missing:done.length-scored.length,baselineUp:scored.filter(r=>r.outcome===1).length,patterns:[...map.values()].map(a=>({...a,rate:a.side===null?null:a.correct/a.n})).sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name))};}
module.exports={VERSION,ENTRY,TOL,completed,aggregate,accumulate,analyzeFrame,scan,state,observe,resolve,report};

'use strict';
// Independent prospective paper model. Kaufman ch. 5, 6, 9, 17, 19, 21, 23 inspired.
const VERSION='v1-beta-adaptive-1', finite=Number.isFinite, binary=x=>x===0||x===1, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const state=()=>({version:VERSION,windows:{}});
function features(rows,now){
 const sec=Math.floor(now/1000), a=[...new Map((rows||[]).filter(r=>Array.isArray(r)&&r[0]%60===0&&r[0]+60<=sec&&r[4]>0&&r.slice(0,5).every(finite)&&r[2]>=r[1]&&r[4]>=r[1]&&r[4]<=r[2]).map(r=>[r[0],r])).values()].sort((x,y)=>x[0]-y[0]).slice(-60);
 if(a.length<25||sec-a.at(-1)[0]>130||a.some((r,i)=>i&&r[0]-a[i-1][0]!==60))return null;
 const c=a.map(r=>r[4]), er=(i,n=10)=>{let travel=0;for(let j=i-n+1;j<=i;j++)travel+=Math.abs(c[j]-c[j-1]);return travel?Math.abs(c[i]-c[i-n])/travel:0;};
 let k=c[9],prev=k;for(let i=10;i<c.length;i++){prev=k;const sc=(er(i)*(2/3-2/31)+2/31)**2;k+=sc*(c[i]-k);}
 const last=c.at(-1), tr=a.slice(-15).map((r,i)=>{const p=a[a.length-16+i][4];return Math.max(r[2]-r[1],Math.abs(r[2]-p),Math.abs(r[1]-p));}),atr=tr.reduce((s,x)=>s+x,0)/tr.length;
 if(!(atr>0))return null;
 const e=er(c.length-1), b=c.slice(-12), mid=(b.length-1)/2, avg=b.reduce((s,x)=>s+x,0)/b.length, slope=b.reduce((s,x,i)=>s+(i-mid)*(x-avg),0)/b.reduce((s,x,i)=>s+(i-mid)**2,0), mom=(last-c.at(-4))/atr, accel=(last-2*c.at(-4)+c.at(-7))/atr;
 const trend=clamp(.5*(last-k)/atr+.3*slope/atr*3+.2*mom,-1,1), range=clamp((avg-last)/atr,-1,1);
 // A range is not a reversal by itself; weak or conflicting evidence gets zero influence.
 const vote=e>=.45?trend:e<=.22&&Math.sign(accel)===Math.sign(range)?range*.55:0;
 return {er:e,kama:k,kamaSlope:k-prev,atr,slope,momentum:mom,acceleration:accel,regime:e>=.45?'TREND':e<=.22?'RANGE':'MIXED',vote};
}
function candidate(d,q,now,s){const m=d?.market;if(!m||!q||!finite(q.score)||q.score<0||q.score>1||now<m.start||now>=m.end)return null;const a=features(d.rows,now), elapsed=now-m.start;
 // End-of-market reference estimate takes precedence; adaptive contribution is deliberately limited.
 const weight=a? .18*clamp((m.end-now-60000)/180000,0,1):0, score=clamp(q.score*(1-weight)+(.5+.35*(a?.vote||0))*weight,.001,.999);
 return {...q,engine:VERSION,at:now,side:score>=.5?1:0,score,baseline:q.side,baselineScore:q.score,adaptive:a,adaptiveWeight:weight,elapsed};}
function track(s,m,now){if(!m||m.end-m.start!==900000||now<m.start||now>=m.end)return null;return s.windows[m.slug] ||= {slug:m.slug,start:m.start,end:m.end,outcome:null,initial:null,entry:null,final:null,latest:null};}
function observe(s,m,q,now){const r=track(s,m,now);if(!r||!q||!binary(q.side)||q.at!==now||r.outcome!==null||r.latest?.at>=now)return false;const t=now-m.start;if(t<=15000&&!r.initial)r.initial=q;if(t>=165000&&t<=180000)r.entry=q;if(m.end-now<=30000)r.final=q;r.latest=q;return true;}
function resolve(s,old,now){let changed=false;for(const r of Object.values(s.windows)){const a=old?.windows?.[r.slug];if(r.outcome===null&&r.end<=now&&a?.end===r.end&&binary(a.outcome)){r.outcome=a.outcome;r.resolvedAt=now;changed=true;}}return changed;}
function report(s){const rows=Object.values(s.windows), settled=rows.filter(r=>binary(r.outcome)), summaries={};for(const k of ['initial','entry','final']){const a=settled.filter(r=>r[k]),hits=a.filter(r=>r[k].side===r.outcome).length,paired=a.filter(r=>binary(r[k].baseline));summaries[k]={n:a.length,hits,rate:a.length?hits/a.length:null,missed:settled.length-a.length,pending:rows.filter(r=>!binary(r.outcome)&&r[k]).length,paired:paired.length,baselineHits:paired.filter(r=>r[k].baseline===r.outcome).length,fusionHits:paired.filter(r=>r[k].side===r.outcome).length,brier:a.length?a.reduce((z,r)=>z+(r[k].score-r.outcome)**2,0)/a.length:null};}return {engine:VERSION,tracked:rows.length,settled:settled.length,pending:rows.length-settled.length,summaries,recent:rows.sort((a,b)=>b.end-a.end).slice(0,30)};}
module.exports={VERSION,state,features,candidate,track,observe,resolve,report};

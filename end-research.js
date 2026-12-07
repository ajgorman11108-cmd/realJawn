'use strict';
// V44 settlement research only. Does not participate in scalp or legacy learning.
// Bible pp. 58–80: structure, key levels, top-down context; pp. 148–150: false breaks.
const Q=require('./confidence');
const VERSION='v44-end-1', valid=x=>Number.isFinite(x)&&x>=0&&x<=1, binary=x=>x===0||x===1;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dir=x=>x>=.5?1:0;
const state=()=>({version:VERSION,windows:{}});
function phase(m,now){return Math.min(4,Math.floor((now-m.start)/180000));}
function candidate(d,f,scan,cf,now,s){
 const m=d?.market;if(!m||m.end-m.start!==900000||now<m.start||now>=m.end||!valid(f?.v5?.p)||!Number.isFinite(f.v5.spot)||!(m.target>0))return null;
 const previous=Q.candidate(f,scan,cf,now), anchor=f.v5.p, legacy=valid(previous?.score)?previous.score:null;
 const fresh=cf?.slug===m.slug&&now-cf.at>=0&&now-cf.at<=12000;
 const ages={'1m':90000,'5m':450000,'15m':1350000,'1h':7200000,'4h':28800000,'1d':172800000};
 const recent=x=>Number.isFinite(x.asOf)&&x.asOf<=now&&now-x.asOf<=(ages[x.tf]||0);
 const frames=fresh?(cf.frames||[]).filter(recent):[], higher=fresh?(cf.higher||[]).filter(recent):[];
 const local=frames.find(x=>x.tf==='1m'), regime=local?.regime||'Unavailable';
 const signed=r=>r==='UPTREND'?1:r==='DOWNTREND'?-1:0;
 const hs=higher.map(x=>signed(x.regime)).filter(Boolean), top=hs.length&&hs.every(x=>x===hs[0])?hs[0]:0;
 const medium=frames.filter(x=>x.tf!=='1m').map(x=>signed(x.regime)).filter(Boolean);
 const conflict=!!(top&&medium.some(x=>x!==top));
 const clean=!conflict&&regime!=='CHOPPY'&&regime!=='Unavailable';
 let impulse=0, reasons=[];
 if(clean&&top&&signed(regime)===top){impulse=.10*top;reasons.push('Higher-timeframe trend alignment');}
 if(clean){const signals=(cf.candidates||[]).filter(x=>frames.some(y=>y.tf===x.tf)&&x.eligible&&x.levels?.length&&(x.confirmed||regime==='RANGE')&&(!top||x.side===(top===1?1:0)));
  if(signals.length&&signals.every(x=>x.side===signals[0].side)){impulse+=signals[0].side?.12:-.12;reasons.push(...new Set(signals.map(x=>x.name+' at key level')));}}
 // A directional setup is not itself a forecast of finishing above the strike.
 // Reduce pattern influence when the target is far away or time is nearly over.
 const remaining=m.end-now, proximity=1-Math.min(1,Math.abs(anchor-.5)*2), horizon=clamp(remaining/180000,0,1);
 const structure=clamp(anchor+clamp(impulse,-.18,.18)*proximity*horizon,.02,.98);
 const models={legacy,anchor,structure};
 const slot=phase(m,now), prior=Object.values(s.windows).filter(r=>r.slug!==m.slug&&binary(r.outcome)&&r.resolvedAt<now&&r.end<=now&&r.slots?.[slot]?.models).sort((a,b)=>b.end-a.end).slice(0,120);
 const weights={legacy:clean?.40:.25,anchor:clean?.35:.60,structure:clean?.25:.15};
 if(prior.length>=20){for(const k of Object.keys(weights)){const a=prior.filter(r=>valid(r.slots[slot].models[k]));if(a.length>=20){const loss=a.reduce((n,r)=>n+(r.slots[slot].models[k]-r.outcome)**2,0)/a.length;weights[k]*=Math.exp(-4*loss);}}}
 if(!valid(legacy))weights.legacy=0;
 const total=Object.values(weights).reduce((a,b)=>a+b,0);let score=Object.keys(weights).reduce((n,k)=>n+weights[k]*models[k],0)/total;
 // Last minute: emphasize the live settlement-reference model, not stale chart votes.
 const late=clamp(1-remaining/90000,0,1)*.85;score=score*(1-late)+anchor*late;
 const side=dir(score), strength=Math.max(score,1-score), context=clean?(regime==='RANGE'?'range':'trend'):'uncertain';
 const matches=prior.filter(r=>{const p=r.slots[slot];return p.side===side&&p.context===context&&Math.abs(p.score-score)<=.12&&Math.abs((p.at-r.start)-(now-m.start))<=60000;});
 const hits=matches.filter(r=>r.slots[slot].side===r.outcome).length;
 const estimate=(8*strength+hits)/(8+matches.length), confidence=matches.length>=30?Q.lower(hits,matches.length):null;
 return {slug:m.slug,at:now,side,score,strength,context,models,weights,slot,strategies:reasons,estimate:{value:estimate,exact:{n:matches.length,hits},base:{n:0,hits:0}},n:matches.length,hits,confidence,qualified:clean&&strength>=.8&&confidence!==null&&confidence>=.8,reason:'V44 experimental · '+regime+(conflict?' · timeframe conflict':'')};
}
function observe(s,m,p){if(!p||p.slug!==m.slug||!binary(p.side)||p.at<m.start||p.at>=m.end)return false;let r=s.windows[m.slug];if(!r)r=s.windows[m.slug]={slug:m.slug,start:m.start,end:m.end,outcome:null,slots:{},initial:null,entry:null,final:null};if(r.end!==m.end||r.outcome!==null||p.at<(r.final?.at??0))return false;
 const q={at:p.at,side:p.side,score:p.score,context:p.context,models:p.models,estimate:p.estimate.value};if(!r.slots[p.slot])r.slots[p.slot]=q;
 if(!r.initial&&p.at-m.start<150000)r.initial=q;
 if(p.at>=m.start+168000&&p.at<=m.start+180000)r.entry=q;
 r.final=q;return true;}
function resolve(s,slug,y,now){const r=s.windows[slug];if(!r||r.outcome!==null||!binary(y)||now<r.end)return false;r.outcome=y;r.resolvedAt=now;return true;}
function report(s){const rows=Object.values(s.windows),settled=rows.filter(r=>binary(r.outcome));const summaries={};for(const k of ['initial','entry','final']){const usable=r=>r[k]&&(k!=='final'||r.end-r[k].at<=30000);const a=settled.filter(usable);const hits=a.filter(r=>r[k].side===r.outcome).length;const paired=a.filter(r=>valid(r[k].models?.legacy));summaries[k]={n:a.length,hits,rate:a.length?hits/a.length:null,missed:settled.length-a.length,pending:rows.filter(r=>r.outcome===null&&usable(r)).length,paired:paired.length,legacyHits:paired.filter(r=>dir(r[k].models.legacy)===r.outcome).length,newHits:paired.filter(r=>r[k].side===r.outcome).length};}
 return {tracked:rows.length,settled:settled.length,pending:rows.length-settled.length,summaries,recent:rows.sort((a,b)=>b.end-a.end).slice(0,30)};}
module.exports={VERSION,state,candidate,observe,resolve,report};

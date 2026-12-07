'use strict';
const M=require('./model'), C=require('./chartforecast'), A=require('./accuracy');
// Chart and cross-timeframe experts drive the forecast. V5 is a benchmark only.
const MODELS=['chart','context'], MARKS=[120000,180000,300000,600000], TOL=30000, VERSION='v25-chart-context-1';
const KEYS=['1m','5m','15m','1h','4h','1d','1w'];
const binary=x=>x===0||x===1, probability=x=>Number.isFinite(x)&&x>=0&&x<=1, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function erf(x){const s=Math.sign(x);x=Math.abs(x);const t=1/(1+.3275911*x);return s*(1-(((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t)*Math.exp(-x*x));}
function state(){return {version:VERSION,windows:{},loss:{chart:0,context:0},learned:0};}
function weights(s){const raw=MODELS.map(k=>Math.exp(-2*s.loss[k]));const sum=raw.reduce((a,b)=>a+b,0);return Object.fromEntries(MODELS.map((k,i)=>[k,.15+.7*raw[i]/sum]));}
function contextForecast(chart,trends,k,now){
 const maxAges=[150000,150000,150000,750000,7500000,7500000,172800000];
 if(!KEYS.every((x,i)=>trends[x]&&Number.isFinite(trends[x].change)&&Number.isFinite(trends[x].asOf)&&trends[x].asOf<=now&&now-trends[x].asOf<=maxAges[i]))return null;
 const scale=[.001,.002,.004,.008,.016,.03,.07],mix=[.12,.20,.24,.20,.12,.08,.04];
 const signal=KEYS.reduce((a,x,i)=>a+mix[i]*Math.tanh(trends[x].change/scale[i]),0);
 const horizon=Math.max(0,(k.end-30000-chart.asOf)/60000);
 // A deliberately bounded, untrained trend hypothesis; context supplies price drift, not a direction vote.
 const sigma=chart.sd/Math.sqrt(Math.max(.25,horizon));
 const adjustment=.65*sigma*signal*horizon;
 const mean=chart.mean+adjustment,sd=chart.sd;
 const p=clamp(.5+.4*erf((mean-k.target)/(sd*Math.SQRT2)),.1,.9);
 return{mean,sd,p,adjustment,signal,horizon};
}
function forecast(d,trends,s,now){const k=d.market;if(k.end-k.start!==900000||now<d.fetched||now-d.fetched>12000)throw Error('Stale or wrong market');
 const v5=M.forecast(d.rows,d.ticks,k,now);let chart=null;try{chart=C.forecast(d.rows,k,now);}catch{}
 const context=chart?contextForecast(chart,trends,k,now):null;
 const preds={v5:v5.p,baseline:v5.spot>=k.target?1:0,chart:chart?.p??null,context:context?.p??null,adaptive:null};
 const w=weights(s);let mainMean=null,direction=null,reason='Waiting for fresh completed candles and all seven timeframe returns.';
 if(chart&&context){preds.adaptive=w.chart*chart.p+w.context*context.p;direction=preds.adaptive>=.5?1:0;mainMean=w.chart*chart.mean+w.context*context.mean;reason='Completed reference candles + seven exchange timeframes; no live tick or contract quote used in the primary score.';}
 return{v5,preds,weights:w,main:'adaptive',direction,mainMean,chart,context,reason};}
function observe(s,k,f,now){if(!k||k.end-k.start!==900000||now<k.start||now>=k.end||!Number.isFinite(k.target)||k.target<=0||!binary(f.direction)||!probability(f.preds.adaptive))return false;
 const point={at:now,side:f.direction,p:{...f.preds},weights:{...f.weights},learned:s.learned,engine:f.main};
 if(Number.isFinite(f.v5?.spot))point.referencePrice=f.v5.spot;
 let r=s.windows[k.slug],changed=false;if(!r){r=s.windows[k.slug]={slug:k.slug,start:k.start,end:k.end,target:k.target,initial:point,changes:[],marks:{},outcome:null};changed=true;}
 if(r.end!==k.end||r.target!==k.target||r.outcome!==null)return changed;
 const last=r.latest||r.changes.at(-1)||r.initial;if(now<last.at)return changed;
 // Freeze the last call known at the exact checkpoint; never use a later flip to rewrite it.
 if(now>=k.start+A.ENTRY&&!r.primary12){const p=now===k.start+A.ENTRY?point:A.point(r,'entry',now);if(p){r.primary12={...p,recording:p.at===k.start+A.ENTRY?'observed':'carried'};changed=true;}}
 const lastDirection=r.changes.at(-1)||r.initial;if(now>lastDirection.at&&point.side!==lastDirection.side){r.changes.push(point);changed=true;}
 if(!r.latest||now>r.latest.at){r.latest=point;changed=true;}
 if(now>=k.start+A.ENTRY&&(!r.final||now>r.final.at)){r.final={...point,recording:'observed'};changed=true;}
 for(const mark of MARKS){if(!r.marks[mark]&&now>=k.start+mark&&now<k.start+mark+TOL){r.marks[mark]=point;changed=true;}}
 return changed;}
function resolve(s,slug,y,now){const r=s.windows[slug];if(!r||r.outcome!==null||now<r.end||!binary(y))return false;if(!r.primary12){const p=A.point(r,'entry',now);if(p)r.primary12={...p,recording:'reconstructed'};}r.outcome=y;r.resolvedAt=now;const p=r.marks[MARKS[0]]?.p;if(p&&MODELS.every(k=>probability(p[k]))){for(const k of MODELS)s.loss[k]=.97*s.loss[k]+(p[k]-y)**2;s.learned++;r.learned=true;}return true;}
function summary(s,mark,model='adaptive',paired=false){const all=Object.values(s.windows),get=r=>mark==='initial'?(r.initial.at-r.start<150000?r.initial:null):r.marks[mark];const rows=all.map(r=>({r,p:get(r)})).filter(({p})=>p&&probability(p.p[model])&&(!paired||['v5','adaptive','baseline'].every(k=>probability(p.p[k]))));const done=rows.filter(({r})=>binary(r.outcome)),correct=done.filter(({r,p})=>(p.p[model]>=.5?1:0)===r.outcome).length;return {n:done.length,correct,wrong:done.length-correct,pending:rows.length-done.length,missed:all.filter(r=>binary(r.outcome)&&!get(r)).length,rate:done.length?correct/done.length:null,brier:done.length?done.reduce((a,{r,p})=>a+(p.p[model]-r.outcome)**2,0)/done.length:null};}
module.exports={state,forecast,observe,resolve,summary,weights,contextForecast,MARKS,TOL,VERSION};

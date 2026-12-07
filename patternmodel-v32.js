'use strict';
// Experimental fixed-weight forecast. Scores are not calibrated probabilities.
const VERSION='v32-pattern-blend-1', MIX=.55;
const FRAME={'1m':.50,'5m':.35,'15m':.15};
const good=x=>Number.isFinite(x)&&x>=0&&x<=1;
const clip=x=>Math.max(.1,Math.min(.9,x));
function family(name){if(/head and shoulders|double (top|bottom)/i.test(name))return 'structural reversal';if(/sweep|fakeout/i.test(name))return 'rejection';if(/higher highs|lower highs|breakout|breakdown/i.test(name))return 'market structure';return 'candles';}
function evidence(scan,now){const frames=[];const seen=new Set();for(const f of scan?.frames||[]){const w=FRAME[f.tf];if(!w||seen.has(f.tf)||!Number.isFinite(f.asOf)||f.asOf>now||now-f.asOf>Number(f.tf.slice(0,-1))*60000+90000)continue;seen.add(f.tf);const families=new Map(),names=new Set();for(const p of f.patterns||[]){if(![0,1].includes(p.side)||typeof p.name!=='string'||names.has(p.name))continue;names.add(p.name);const group=family(p.name);if(!families.has(group))families.set(group,[]);families.get(group).push(p.side===1?1:-1);}
 if(!families.size)continue;const votes=[...families.values()].map(a=>a.reduce((s,x)=>s+x,0)/a.length);frames.push({tf:f.tf,w,score:votes.reduce((s,x)=>s+x,0)/votes.length,names:[...names]});}
 const total=frames.reduce((s,f)=>s+f.w,0);return total?{score:clip(.5+.35*frames.reduce((s,f)=>s+f.w*f.score,0)/total),frames}:null;}
function apply(base,scan,now){const legacy=base.preds.adaptive,ev=evidence(scan,now);const chart=base.preds.chart,baseScore=good(legacy)?legacy:good(chart)?chart:null;
 const p=ev?(baseScore===null?ev.score:clip((1-MIX)*baseScore+MIX*ev.score)):baseScore;
 const direction=p===null?null:p>=.5?1:0;
 return {...base,preds:{...base.preds,legacyAdaptive:legacy,pattern:ev?.score??null,adaptive:p},direction,main:VERSION,patternInfluence:ev?(baseScore===null?1:MIX):0,patternEvidence:ev,baseSource:good(legacy)?'chart/context':good(chart)?'chart only':'unavailable',reason:p===null?'Waiting for valid chart or directional patterns.':ev?'Directional closed-candle patterns contribute to the main forecast.':'No directional pattern; existing chart forecast fallback.'};}
function comparison(state){const rows=Object.values(state.windows).filter(r=>[0,1].includes(r.outcome)&&r.entry?.forecast?.engine===VERSION);const paired=rows.filter(r=>good(r.entry.forecast.p.adaptive)&&good(r.entry.forecast.p.legacyAdaptive)&&good(r.entry.forecast.p.v5)&&good(r.entry.forecast.p.baseline));const models=['adaptive','legacyAdaptive','v5','baseline'];return{n:rows.length,paired:paired.length,active:rows.filter(r=>r.entry.forecast.influence>0).length,models:models.map(k=>({key:k,n:paired.length,correct:paired.filter(r=>(r.entry.forecast.p[k]>=.5?1:0)===r.outcome).length}))};}
module.exports={VERSION,MIX,evidence,apply,comparison};

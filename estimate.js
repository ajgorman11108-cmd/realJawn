'use strict';
// V43 experimental estimate of current direction correctness. No orders.
// Historical outcomes are observations, not independent guarantees; all
// thresholds and pseudo-counts below are fixed research hypotheses.
const VERSION='v43-estimate-1', finite=Number.isFinite, valid=x=>finite(x)&&x>=0&&x<=1;
const PRIOR=8, BASE_WEIGHT=.25, BASE_CAP=8, MAX_OFFSET=60000, MAX_DIFF=.12;
const side=p=>p>=.5?1:0, strength=p=>Math.max(p,1-p);
function settled(r,m,now){return r&&r.slug!==m.slug&&[0,1].includes(r.outcome)&&finite(r.start)&&r.end-r.start===900000&&finite(r.resolvedAt)&&r.resolvedAt>=r.end&&r.resolvedAt<now&&r.end<=now;}
function closeTime(p,r,m,now){return finite(p?.at)&&p.at>=r.start&&p.at<r.end&&Math.floor((p.at-r.start)/180000)===Math.floor((now-m.start)/180000)&&Math.abs((p.at-r.start)-(now-m.start))<=MAX_OFFSET;}
function estimate(c,m,now,combined,legacy,engine){
 if(!c||!valid(c.score)||![0,1].includes(c.side)||!m||!finite(m.start)||m.end-m.start!==900000||now<m.start||now>=m.end)return null;
 const slot=Math.floor((now-m.start)/180000), raw=c.side===1?c.score:1-c.score;
 const exact={n:0,hits:0},base={n:0,hits:0};const seen=new Set();
 for(const r of Object.values(combined?.windows||{})){
  if(!settled(r,m,now)||seen.has(r.slug))continue;const p=r.slots?.[slot];
  // Use at most one observation per market; don't fall back to legacy when
  // a comparable-time combined observation exists but disagrees in context.
  if(!closeTime(p,r,m,now))continue;seen.add(r.slug);
  if(p.side!==c.side||p.context!==c.context||!valid(p.score)||Math.abs(p.score-c.score)>MAX_DIFF)continue;
  exact.n++;exact.hits+=+(p.side===r.outcome);
 }
 // Same underlying model only; no borrowed earlier model accuracy, no
 // final-call accuracy used for early predictions, no cross-market duplication.
 if(typeof engine==='string'&&engine&&valid(c.base)&&c.baseSide===c.side&&side(c.base)===c.side){
  for(const r of Object.values(legacy?.windows||{})){
   if(!settled(r,m,now)||seen.has(r.slug))continue;
   const pts=[r.initial,...Object.values(r.marks||{}),...(r.changes||[]),r.primary12,r.latest,r.final].filter(p=>closeTime(p,r,m,now)&&p.engine===engine&&valid(p.p?.adaptive)&&[0,1].includes(p.side));
   // Select closest timestamp before checking direction; never select on outcome.
   pts.sort((a,b)=>Math.abs((a.at-r.start)-(now-m.start))-Math.abs((b.at-r.start)-(now-m.start))||a.at-b.at);
   const p=pts[0];if(!p||p.side!==c.side||side(p.p.adaptive)!==c.side||Math.abs(strength(p.p.adaptive)-strength(c.base))>MAX_DIFF)continue;
   seen.add(r.slug);base.n++;base.hits+=+(p.side===r.outcome);
  }
 }
 // Base history is only weak proxy evidence for the combined predictor.
 const bw=Math.min(BASE_CAP,BASE_WEIGHT*base.n),value=(PRIOR*raw+exact.hits+(base.n?bw*base.hits/base.n:0))/(PRIOR+exact.n+bw);
 return {version:VERSION,value,raw,exact,base,baseWeight:bw,priorWeight:PRIOR,method:exact.n||base.n?'historically adjusted estimate':'unvalidated model score'};
}
function report(s){let n=0,hits=0,brier=0,high=0,highHits=0;for(const r of Object.values(s?.windows||{})){if(![0,1].includes(r.outcome))continue;const p=Object.values(r.slots||{}).filter(x=>x.estimate?.version===VERSION&&valid(x.estimate.value)&&[0,1].includes(x.side)).sort((a,b)=>a.at-b.at)[0];if(!p)continue;const ok=+(p.side===r.outcome);n++;hits+=ok;brier+=(p.estimate.value-ok)**2;if(p.estimate.value>=.8){high++;highHits+=ok;}}return {n,hits,brier:n?brier/n:null,high,highHits};}
module.exports={VERSION,estimate,report};

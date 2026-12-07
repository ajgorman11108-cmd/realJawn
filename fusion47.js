'use strict';
// Active paper forecast. Scores are model evidence, not probabilities guaranteed by patterns.
const PM=require('./patternmodel'),I=require('./intelligence46');
const VERSION='v47.2-settlement-reference-1',finite=Number.isFinite,valid=x=>finite(x)&&x>=0&&x<=1,binary=x=>x===0||x===1;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const frameWeight={'1m':.5,'5m':.35,'15m':.15},age={'1m':150000,'5m':390000,'15m':990000,'1h':7200000,'4h':28800000,'1d':172800000};
const fresh=(f,now)=>finite(f?.asOf)&&f.asOf<=now&&now-f.asOf<=(age[f.tf]||0);
const signed=x=>x===1?1:-1;
const regime=x=>x==='UPTREND'?1:x==='DOWNTREND'?-1:0;
const state=()=>({version:VERSION,windows:{}});
// One vote per correlated geometry family per frame. Opposing members cancel rather than multiply.
function family(n){if(/pin bar|hammer|hanging man|doji|tweezer|wick|shooting star|rejection/i.test(n))return 'wick rejection';if(/engulf|outside|piercing|dark cloud|kicker/i.test(n))return 'body reversal';if(/inside|harami/i.test(n))return 'compression';if(/star|soldiers|crows/i.test(n))return 'multi-candle';return PM.family(n);}
function patterns(scan,cf,now,short=false){const frames=[],details=[],blocked=[];const cfFresh=cf&&finite(cf.at)&&cf.at<=now&&now-cf.at<=12000;const seen=new Set();for(const f of scan?.frames||[]){if(!frameWeight[f.tf]||short&&f.tf==='15m'||!fresh(f,now)||seen.has(f.tf))continue;seen.add(f.tf);const groups=new Map(),names=new Set();const add=(p,source)=>{if(!binary(p.side)||typeof p.name!=='string')return;const key=p.name.toLowerCase()+'|'+p.side;if(names.has(key))return;names.add(key);const k=family(p.name);if(!groups.has(k))groups.set(k,[]);groups.get(k).push({name:p.name,side:p.side,source});};for(const p of f.patterns||[])add(p,'chart');for(const p of f.candleSignals||[])add(p,'candlestick');if(cfFresh&&cf.frames?.some(x=>x.tf===f.tf&&fresh(x,now))){for(const p of cf.candidates||[]){if(p.tf!==f.tf||!p.eligible)continue;if(p.conflict?.length){blocked.push(p.name+' ('+f.tf+') · higher-frame conflict');continue;}add(p,'Bible key-level setup');}}
 if(!groups.size)continue;const votes=[];for(const [k,a] of groups){const sides=new Set(a.map(x=>x.side)),v=sides.size===1?signed(a[0].side):0;votes.push(v);for(const p of a)details.push({...p,tf:f.tf,family:k,used:v!==0});}frames.push({tf:f.tf,w:frameWeight[f.tf],score:mean(votes),names:[...new Set([...groups.values()].flat().map(p=>p.name))]});}
 const w=frames.reduce((s,f)=>s+f.w,0);return {score:w?.5+.35*frames.reduce((s,f)=>s+f.w*f.score,0)/w:null,frames,details,blocked};}
function flowVote(flow){if(!flow?.coin||!finite(flow.cvd30)||!finite(flow.imbalance)||Math.abs(flow.imbalance)<.05||!flow.tradeCount)return null;const a=Math.sign(flow.cvd30),b=Math.sign(flow.imbalance);return a&&a===b?.5+.18*a:null;}
function structure(cf,now){if(!cf||!finite(cf.at)||now-cf.at<0||now-cf.at>12000)return null;const a=[...(cf.frames||[]),...(cf.higher||[])].filter(f=>fresh(f,now)).map(f=>regime(f.regime)).filter(Boolean);return a.length&&a.every(x=>x===a[0])?.5+.25*a[0]:null;}
function candidate(d,f,scan,cf,flow,now,s){const m=d?.market;if(!m||m.end-m.start!==900000||now<m.start||now>=m.end||!valid(f?.preds?.adaptive))return null;const remaining=m.end-now,slot=Math.min(4,Math.floor((now-m.start)/180000)),session=I.session(m.start),p=patterns(scan,cf,now),tech=PM.indicatorEvidence(scan,now),vol=I.volatility(d.rows,now),spot=f.v5?.spot;
 // PMUS uses the final 60-second BRTI average, not the last spot tick.
 const ref=valid(f.v5?.p)?f.v5.p:null;
 const base=valid(f.preds.legacyAdaptive)?f.preds.legacyAdaptive:valid(f.preds.chart)?f.preds.chart:f.preds.adaptive;
 const local=cf?.frames?.find(x=>x.tf==='1m'&&fresh(x,now)),choppy=local?.regime==='CHOPPY';
 // Flow is short-lived. Require chart alignment and fresh spot-reference agreement before using it.
 let fl=flowVote(flow);const flowAligned=valid(fl)&&valid(p.score)&&Math.sign(fl-.5)===Math.sign(p.score-.5);const basis=finite(flow?.coin?.p)&&finite(spot)?flow.coin.p-spot:null;const basisK=finite(flow?.kraken?.p)&&finite(spot)?flow.kraken.p-spot:null;const basisOkay=finite(basis)&&vol>0&&Math.abs(basis)<=Math.max(spot*vol*3,spot*.0005)&&(!finite(basisK)||Math.abs(basisK)<=Math.max(spot*vol*3,spot*.0005));if(!flowAligned||!basisOkay)fl=null;
 const scores={base,patterns:p.score,technical:tech?.score??null,structure:structure(cf,now),flow:fl,reference:ref};
 const horizon=clamp(remaining/180000,.05,1),weights={base:.25,patterns:.32*horizon*(choppy?.5:1),technical:.17*horizon,structure:.08*horizon,flow:.05*horizon,reference:.25+.55*(1-horizon)};
 const prior=Object.values(s.windows||{}).filter(r=>r.slug!==m.slug&&r.session===session&&binary(r.outcome)&&r.end<=now&&r.resolvedAt<now&&r.slots?.[slot]).sort((a,b)=>b.end-a.end).slice(0,120);
 // Prior settled windows only; separate session/time phase. Do not learn from the current outcome.
 for(const k of Object.keys(weights)){if(!valid(scores[k])){weights[k]=0;continue;}const a=prior.filter(r=>valid(r.slots[slot].scores?.[k]));if(a.length>=30){const loss=mean(a.map(r=>(r.slots[slot].scores[k]-r.outcome)**2));weights[k]*=clamp(Math.exp(-2*(loss-.25)),.6,1.5);}}
 const w=Object.values(weights).reduce((a,b)=>a+b,0);if(!w)return null;for(const k of Object.keys(weights))weights[k]/=w;const score=clamp(Object.keys(scores).reduce((a,k)=>a+(weights[k]?weights[k]*scores[k]:0),0),.001,.999);
 return {engine:VERSION,slug:m.slug,at:now,slot,session,side:score>=.5?1:0,score,baseline:f.direction,scores,weights,priorN:prior.length,patternDetails:p.details,blocked:p.blocked,basis,basisK,reason:choppy?'Choppy: reduced pattern weight':'Combined active evidence',flowStatus:fl===null?'Unavailable or not aligned':'Used'};}
// Short-horizon evidence only; never use the settlement strike or remaining-time probability to drive a scalp.
function scalpForecast(f,scan,cf,flow,now){if(!f)return f;const p=patterns(scan,cf,now,true);if(!valid(p.score))return f;const old=f.patternEvidence?.score;let score=p.score;const fl=flowVote(flow);if(valid(fl)&&Math.sign(fl-.5)===Math.sign(score-.5))score=.85*score+.15*fl; // corroboration only
 // Preserve the baseline sign when short-horizon evidence contradicts it; neutralize instead of inventing conviction.
 if(valid(old)&&Math.sign(old-.5)!==Math.sign(score-.5))score=.5;return {...f,patternEvidence:{...p,score},fusionEvidenceVersion:VERSION};}
function observe(s,m,q){if(!q||q.slug!==m.slug||q.at<m.start||q.at>=m.end)return false;let r=s.windows[m.slug];if(!r)r=s.windows[m.slug]={slug:m.slug,start:m.start,end:m.end,session:q.session,outcome:null,slots:{},marks:{},changes:[]};if(r.end!==m.end||r.outcome!==null||q.at<(r.latest?.at??0))return false;if(!r.slots[q.slot])r.slots[q.slot]=q;if(!r.initial&&q.at-m.start<150000)r.initial=q;if(q.at>=m.start+150000&&q.at<=m.start+180000)r.primary12=q;r.latest=q;r.final=q;return true;}
function resolve(s,legacy,now){let changed=false;for(const r of Object.values(s.windows)){const b=legacy?.windows?.[r.slug];if(r.outcome===null&&r.end<=now&&b?.end===r.end&&binary(b.outcome)){r.outcome=b.outcome;r.resolvedAt=now;changed=true;}}return changed;}
function report(s){const a=require('./model-direction-accuracy').report(s,VERSION);for(const k of ['initial','entry','final']){const rows=Object.values(s.windows).filter(r=>binary(r.outcome)).map(r=>({r,p:k==='entry'?r.primary12:r[k]})).filter(({r,p})=>p&&binary(p.baseline)&&(k!=='final'||r.end-p.at<=30000));a.summaries[k].paired=rows.length;a.summaries[k].baselineHits=rows.filter(({r,p})=>r.outcome===p.baseline).length;a.summaries[k].fusionHits=rows.filter(({r,p})=>r.outcome===p.side).length;}return a;}
module.exports={VERSION,state,patterns,flowVote,candidate,scalpForecast,observe,resolve,report};

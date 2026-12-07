'use strict';
// Prospective paper research. A score is not a probability. Confidence is a
// descriptive Wilson lower bound on matched prior settled markets, not a promise.
const CS=require('./candle-signals'), CF=require('./confluence'), E=require('./estimate');
const VERSION='v42-confidence-1', MIN=30, THRESHOLD=.8, BAND=180000, BUDGET=20, finite=Number.isFinite;
const state=()=>({version:VERSION,windows:{}});
function candidate(f,scan,confluence,now){
 const base=f?.preds?.adaptive;if(!finite(base)||base<0||base>1||![0,1].includes(f.direction))return null;
 const frames=(scan?.frames||[]).filter(x=>finite(x.asOf)&&x.asOf<=now&&now-x.asOf<=({ '1m':90000,'5m':450000,'15m':1350000}[x.tf]||0));
 const candle=CS.shadow(frames,base), fresh=confluence&&finite(confluence.at)&&now-confluence.at>=0&&now-confluence.at<=12000;
 const cf=fresh?CF.shadow(confluence,base):null;
 const parts=[{name:'Existing predictor',score:base,weight:.75}];
 if(candle&&finite(candle.signal))parts.push({name:'Candlestick research',score:candle.signal,weight:.10});
 if(cf)parts.push({name:'Trading Bible confluence',score:cf.candidates[0].side===1?.85:.15,weight:.15});
 const score=parts.reduce((a,p)=>a+p.score*p.weight,0)/parts.reduce((a,p)=>a+p.weight,0),side=score>=.5?1:0;
 const local=fresh?confluence.frames?.find(x=>x.tf==='1m'):null;
 const confirmed=fresh?(confluence.candidates||[]).filter(x=>x.confirmed):[];
 const conflict=confirmed.some(x=>x.side!==side)||!!(candle&&Math.abs(candle.signal-.5)>=.2&&(candle.signal>=.5?1:0)!==side);
 const context=conflict?'conflict':local?.regime==='CHOPPY'?'choppy':cf?'confirmed':local?'unconfirmed':'missing';
 return {score,side,base,baseSide:f.direction,strength:Math.max(score,1-score),context,parts,regime:local?.regime||'Unavailable',strategies:cf?.candidates?.map(x=>x.tf+' '+x.name)||[]};
}
function lower(w,n){if(!n)return null;const z=1.95996398454,p=w/n;return Math.max(0,(p+z*z/(2*n)-z*Math.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n));}
function key(c){return [c.side,c.context,c.strength>=.9?'90+':c.strength>=.8?'80–90':c.strength>=.7?'70–80':'<70'].join('|');}
function history(s,slot,k,now,slug){let n=0,w=0;for(const r of Object.values(s.windows)){if(r.slug===slug||![0,1].includes(r.outcome)||!finite(r.resolvedAt)||r.resolvedAt>=now||r.end>now)continue;const a=r.slots[slot];if(a?.key!==k||a.at>=r.end)continue;n++;w+=+(a.side===r.outcome);}return {n,w,lower:lower(w,n)};}
function resolve(s,old){let changed=false;for(const r of Object.values(s.windows)){const o=old.windows?.[r.slug];if(r.outcome===null&&o?.end===r.end&&[0,1].includes(o.outcome)&&finite(o.resolvedAt)&&o.resolvedAt>=r.end){r.outcome=o.outcome;r.resolvedAt=o.resolvedAt;changed=true;}}return changed;}
function paper(d,c,now){const q=d.books?.[c.side?'UP':'DOWN'];if(!finite(d.bookReceived)||now-d.bookReceived<0||now-d.bookReceived>12000||!Array.isArray(q)||q.length!==2||!q.every(finite)||q[0]<=0||q[0]>q[1]||q[1]>=1||q[1]-q[0]>.05+1e-9)return null;const ask=q[1],contracts=Math.floor(BUDGET/ask+1e-9),cost=contracts*ask;return {ask,contracts,cost,maxLoss:cost,maxProfit:contracts-cost,rewardRisk:(1-ask)/ask,edge:c.confidence-ask,quoteAt:d.bookReceived};}
function observe(s,d,f,scan,cf,now,legacy){const m=d?.market,c=candidate(f,scan,cf,now);if(!c||!m||typeof m.slug!=='string'||!finite(m.start)||m.end-m.start!==900000||now<m.start||now>=m.end)return {changed:false,live:null};
 let r=s.windows[m.slug],changed=false;if(!r){r=s.windows[m.slug]={slug:m.slug,start:m.start,end:m.end,outcome:null,slots:{},firstCall:null};changed=true;}if(r.end!==m.end||r.outcome!==null)return {changed:false,live:null};
 const estimate=E.estimate(c,m,now,s,legacy,f.main);
 const slot=Math.floor((now-m.start)/BAND),k=key(c);let a=r.slots[slot];if(!a){const h=history(s,slot,k,now,m.slug),eligible=c.strength>=THRESHOLD&&!['conflict','choppy','missing'].includes(c.context),qualified=eligible&&h.n>=MIN&&h.lower>=THRESHOLD;
 a=r.slots[slot]={...c,estimate,key:k,at:now,slot,n:h.n,hits:h.w,confidence:h.n>=MIN?h.lower:null,eligible,qualified};changed=true;
 if(qualified&&!r.firstCall){r.firstCall={...a,paper:paper(d,a,now)};}}
 // Only a frozen prospective observation may issue a call. If evidence changes,
 // withdraw it until the next fixed observation instead of cherry-picking a new one.
 const matched=a.key===k;const qualified=matched&&a.qualified;let reason=qualified?'Matched prior results clear 80% gate':!matched?'Evidence changed; waiting for next checkpoint':!a.eligible?'Weak, conflicting, choppy or missing evidence':a.n<MIN?'Collecting comparable settled markets': 'Historical confidence below 80%';
 return {changed,live:{...c,estimate,qualified,confidence:matched?a.confidence:null,n:matched?a.n:0,hits:matched?a.hits:0,reason,at:now,observedAt:a.at,slot,threshold:THRESHOLD,minimum:MIN,slug:m.slug}};
}
function report(s){const all=Object.values(s.windows),settled=all.filter(r=>[0,1].includes(r.outcome)),calls=settled.filter(r=>r.firstCall),papers=calls.filter(r=>r.firstCall.paper),first=settled.map(r=>({r,a:Object.values(r.slots).sort((a,b)=>a.at-b.at)[0]})).filter(x=>x.a);return {estimateStats:E.report(s),tracked:all.length,settled:settled.length,called:calls.length,withheld:settled.length-calls.length,pending:all.length-settled.length,hits:calls.filter(r=>r.firstCall.side===r.outcome).length,paired:first.length,baseHits:first.filter(({r,a})=>a.baseSide===r.outcome).length,combinedHits:first.filter(({r,a})=>a.side===r.outcome).length,paperN:papers.length,paperCost:papers.reduce((s,r)=>s+r.firstCall.paper.cost,0),paperGross:papers.reduce((s,r)=>s+(r.firstCall.side===r.outcome?r.firstCall.paper.contracts:0)-r.firstCall.paper.cost,0),noQuote:calls.length-papers.length,recent:all.sort((a,b)=>b.end-a.end).slice(0,30).map(r=>({end:r.end,outcome:r.outcome,firstCall:r.firstCall?{side:r.firstCall.side,at:r.firstCall.at,confidence:r.firstCall.confidence,n:r.firstCall.n,paper:r.firstCall.paper}:null}))};}
module.exports={VERSION,MIN,THRESHOLD,state,candidate,lower,key,history,observe,resolve,report};

'use strict';
const binary=x=>x===0||x===1;
const valid=(p,r)=>p&&binary(p.side)&&Number.isFinite(p.at)&&p.at>=r.start&&p.at<r.end;
const ENTRY=180000, TOL=30000;
function timeline(r){return [r.initial,...Object.values(r.marks||{}),...(r.changes||[]),r.latest,r.final].filter(p=>valid(p,r)).sort((a,b)=>a.at-b.at);}
// The latest observation is not the time a direction was first established.
// Find the start of the last uninterrupted run of the final side in the saved timeline.
function finalTiming(p,points){
 const history=points.filter(q=>q.at<=p.at);
 let establishedAt=p.at;
 for(let i=history.length-1;i>=0;i--){const q=history[i];if(q.side!==p.side)break;establishedAt=q.at;}
 return {...p,establishedAt,lastRecordedAt:p.at};
}
function point(r,key,now=Date.now()){
 if(key==='initial')return valid(r.initial,r)?r.initial:null;
 const cutoff=r.start+ENTRY;
 if(now<cutoff)return null;
 const points=timeline(r).filter(p=>p.at<=now);
 if(key==='entry'){
  if(valid(r.primary12,r)&&r.primary12.at<=cutoff)return r.primary12;
  const p=points.filter(p=>p.at<=cutoff).at(-1);
  return p?{...p,recording:'reconstructed'}:null;
 }
 if(key==='final'){
  const p=points.filter(p=>p.at>=cutoff).at(-1);
  if(p)return finalTiming({...p,recording:r.final===p&&p.recording==='observed'?'observed':'timeline'},points);
  const entry=point(r,'entry',now);
  return entry?finalTiming({...entry,recording:'carried'},points):null;
 }
 return null;
}
function checkpoints(r,now=Date.now()){return Object.fromEntries(['initial','entry','final'].map(key=>[key,point(r,key,now)]));}
function summary(rows,key,now=Date.now()){let n=0,correct=0,wrong=0,pending=0,missed=0,up=0,down=0,carried=0,reconstructed=0;for(const r of rows){const p=point(r,key,now);if(!binary(r.outcome)){if(p)pending++;continue;}if(!p){missed++;continue;}n++;if(p.recording==='carried')carried++;if(p.recording==='reconstructed')reconstructed++;if(p.side===1)up++;else down++;if(p.side===r.outcome)correct++;else wrong++;}return{n,correct,wrong,pending,missed,up,down,carried,reconstructed,rate:n?correct/n:null};}
function report(s,now=Date.now()){const rows=Object.values(s.windows),settled=rows.filter(r=>binary(r.outcome));return{tracked:rows.length,settled:settled.length,pending:rows.length-settled.length,up:settled.filter(r=>r.outcome===1).length,down:settled.filter(r=>r.outcome===0).length,initial:summary(rows,'initial',now),entry:summary(rows,'entry',now),final:summary(rows,'final',now)};}
module.exports={point,checkpoints,summary,report,ENTRY,TOL};

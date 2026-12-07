'use strict';
// Score saved observations of the same engine that supplies the displayed direction.
// No inference of missing forecasts and no mixing of earlier engine revisions.
const {VERSION}=require('./patternmodel');
const binary=x=>x===0||x===1;
function report(s,engine=VERSION){
 const rows=[];
 for(const r of Object.values(s.windows||{})){
  const points=[r.initial,r.primary12,...Object.values(r.marks||{}),...(r.changes||[]),r.latest,r.final].filter(p=>p?.engine===engine&&binary(p.side)&&Number.isFinite(p.at)&&p.at>=r.start&&p.at<r.end).sort((a,b)=>a.at-b.at);
  if(!points.length)continue;
  const cut=r.start+180000;
  rows.push({slug:r.slug,end:r.end,outcome:r.outcome,initial:points.includes(r.initial)&&r.initial.at-r.start<150000?r.initial:null,entry:points.filter(p=>p.at<=cut&&p.at>=cut-30000).at(-1)||null,final:points.filter(p=>r.end-p.at<=30000).at(-1)||null});
 }
 const settled=rows.filter(r=>binary(r.outcome)),summaries={};
 for(const k of ['initial','entry','final']){const a=settled.filter(r=>r[k]);const hits=a.filter(r=>r[k].side===r.outcome).length;summaries[k]={n:a.length,hits,rate:a.length?hits/a.length:null,missed:settled.length-a.length,pending:rows.filter(r=>!binary(r.outcome)&&r[k]).length};}
 return {engine,tracked:rows.length,settled:settled.length,pending:rows.length-settled.length,summaries,recent:rows.sort((a,b)=>b.end-a.end).slice(0,30)};
}
module.exports={report};

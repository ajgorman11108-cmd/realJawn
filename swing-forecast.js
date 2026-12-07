'use strict';
// Pattern-driven forecast of reference-price changes, not contract returns or order signals.
const Fusion=require('./fusion47'), PM=require('./patternmodel');
const VERSION='v48.3-pattern-swing-1', HORIZONS=[60,180], finite=Number.isFinite;
const state=()=>({version:VERSION,calls:{}});
function ticks(rows,now){return (rows||[]).filter(t=>Array.isArray(t)&&Number.isInteger(t[0])&&t[0]*1000<now&&finite(t[4])&&t[4]>0&&t[5]>0).sort((a,b)=>a[0]-b[0]);}
function candidate(m,scan,cf,rows,now,h){
 if(!HORIZONS.includes(h)||!m||typeof m.slug!=='string'||m.end-m.start!==900000||now<m.start||now+h*1000+8000>=m.end)return null;
 const t=ticks(rows,now).at(-1);if(!t||now-t[0]*1000>8000)return null;
 const allowed=h===60?['1m']:['1m','5m'];
 const local={frames:(scan?.frames||[]).filter(f=>allowed.includes(f.tf))};
 const p=Fusion.patterns(local,cf,now,true), i=PM.indicatorEvidence(local,now);
 const base={horizon:h,at:now,slug:m.slug,end:m.end,reference:t[4],referenceAt:t[0]*1000,due:now+h*1000,patterns:p.details,blocked:p.blocked,patternScore:p.score,indicatorScore:i?.score??null};
 if(!finite(p.score)||Math.abs(p.score-.5)<.025)return {...base,side:null,reason:'No net directional pattern evidence'};
 const direction=Math.sign(p.score-.5);
 if(finite(i?.score)&&direction*(i.score-.5)<-.025)return {...base,side:null,reason:'Pattern and indicator evidence conflict'};
 return {...base,side:direction>0?1:0,reason:finite(i?.score)&&direction*(i.score-.5)>.025?'Directional patterns with aligned indicators':'Directional pattern vote; independent confirmation not established'};
}
function observe(s,q,m){if(!q||q.side===null)return false;const key=q.slug+'|'+q.horizon+'|'+Math.floor((q.at-m.start)/(q.horizon*1000));if(s.calls[key])return false;s.calls[key]={...q,status:'pending'};return true;}
function resolve(s,rows,now){let changed=false;const a=ticks(rows,now);for(const r of Object.values(s.calls)){if(r.status!=='pending'||now<r.due)continue;
 // First observed complete second at or after due, within eight seconds. No earlier proxy.
 const t=a.find(t=>t[0]*1000>=r.due&&t[0]*1000<=r.due+8000&&t[0]*1000<r.end);
 if(t){r.actualAt=t[0]*1000;r.actual=t[4];r.move=r.actual-r.reference;r.status=r.move===0?'flat':(r.move>0?1:0)===r.side?'hit':'miss';changed=true;}
 else if(now>r.due+30000){r.status='unknown';changed=true;}
 }return changed;}
function report(s){const all=Object.values(s.calls);return HORIZONS.map(h=>{const a=all.filter(r=>r.horizon===h),n=k=>a.filter(r=>r.status===k).length;return {horizon:h,hits:n('hit'),total:n('hit')+n('miss')+n('flat'),flats:n('flat'),unknown:n('unknown'),pending:n('pending'),recent:a.sort((x,y)=>y.at-x.at).slice(0,8)};});}
module.exports={VERSION,HORIZONS,state,candidate,observe,resolve,report};

'use strict';
// Prospective paper-only exit hypothesis. A reversal is evidence, never a guarantee.
const MONITOR='v46.2-confirmed-reversal', EPS=1e-9;
function softExit(x,bid,e,now){
 const gain=x.peak-x.ask,retreat=x.peak-bid;
 // Quote-only polling must never count as a new directional observation.
 let a=x.reversalWatch;
 if(a&&now-a.last>15000){delete x.reversalWatch;a=null;}
 if(x.entryPolicy==='v47.1-data-confirmed'?(bid>x.ask+EPS&&retreat<.03-EPS):(gain<.05-EPS||retreat<.03-EPS)){delete x.reversalWatch;return null;}
 if(e.error||!Number.isFinite(e.refAt)||now-e.refAt>8000||e.refAt>now)return null;
 if(a&&e.refAt<=a.last)return null;
 const adverse=e.delta10<0&&e.delta30<0&&e.evidence<-.08;
 if(!adverse){delete x.reversalWatch;return null;}
 if(!a){x.reversalWatch={first:e.refAt,last:e.refAt,count:1};return null;}
 if(e.refAt-a.last<3000)return null;
 a.last=e.refAt;a.count++;
 return a.count>=2?'Reversal exit · repeated opposing 10s/30s momentum and chart evidence':null;
}
function baseline(x,bid,at,reason){if(reason&&!x.baselineExit)x.baselineExit={at,bid,reason,grossPnL:x.contracts*bid-x.cost};}
function report(s){const a=Object.values(s.windows).flatMap(w=>Object.values(w.events)).filter(x=>x.monitor===MONITOR),pairs=a.filter(x=>x.status==='complete'&&!x.gap&&Number.isFinite(x.baselineExit?.grossPnL)&&Number.isFinite(x.grossPnL));return {tracked:a.length,paired:pairs.length,baselineGross:pairs.reduce((n,x)=>n+x.baselineExit.grossPnL,0),newGross:pairs.reduce((n,x)=>n+x.grossPnL,0),better:pairs.filter(x=>x.grossPnL>x.baselineExit.grossPnL+EPS).length,worse:pairs.filter(x=>x.grossPnL<x.baselineExit.grossPnL-EPS).length};}
module.exports={MONITOR,softExit,baseline,report};

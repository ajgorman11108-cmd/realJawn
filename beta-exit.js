'use strict';
const MONITOR='v1-beta-adaptive-exit', finite=Number.isFinite;
// Paper-only hypothesis. Fixed trailing retreat is not sufficient for a directional reversal.
function evaluate(x,bid,e,at,now,adaptive){
 const a=x.betaExit ||= {quotes:[],watch:null};
 if(!finite(at)||!finite(bid)||at>now||bid<0||bid>1)return null;
 if(!a.quotes.length||at>a.quotes.at(-1).at){a.quotes.push({at,bid});if(a.quotes.length>40)a.quotes.shift();}
 const moves=a.quotes.slice(1).map((q,i)=>Math.abs(q.bid-a.quotes[i].bid)),noise=moves.length?moves.reduce((s,v)=>s+v,0)/moves.length:0;
 const threshold=Math.max(.03,Math.min(.12,3*noise));a.threshold=threshold;
 // A separate, explicit protective stop is not a reversal prediction.
 if(bid<=x.ask*.65)return 'Protective paper exit · 35% relative loss limit (observed bid)';
 if(at>=x.deadline)return 'Time exit · expiration protection';
 const ref=e?.refAt, sign=x.side==='UP'?1:-1;
 const valid=!e?.error&&finite(ref)&&now-ref>=0&&now-ref<=8000&&[e?.delta10,e?.delta30,e?.evidence].every(finite);
 const opposing=valid&&e.delta10<0&&e.delta30<0&&e.evidence<-.08;
 const supportive=adaptive&&adaptive.regime==='TREND'&&sign*adaptive.vote>.25;
 if(!opposing||supportive||x.peak-bid<threshold-1e-9){a.watch=null;return null;}
 if(!a.watch||ref-a.watch.first>15000){a.watch={first:ref,last:ref,count:1};return null;}
 if(ref-a.watch.last<3000)return null;a.watch.last=ref;a.watch.count++;
 return a.watch.count>=2?'Reversal exit · repeated opposing chart and momentum beyond adaptive noise band':null;
}
module.exports={MONITOR,evaluate};

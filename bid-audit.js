'use strict';
// A one-sided open book can still contain a verifiable bid. No invented ask or fill.
const finite=Number.isFinite;
function bids(raw,slug){const d=raw?.marketData;if(!d||d.marketSlug!==slug||d.state!=='MARKET_STATE_OPEN')return null;
 const prices=a=>(a||[]).filter(x=>Number(x.qty)>=1).map(x=>Number(x.px?.value??x.px)).filter(x=>finite(x)&&x>0&&x<1);
 const b=Math.max(...prices(d.bids)),a=Math.min(...prices(d.offers));if(finite(b)&&finite(a)&&b>a)return null;const out={};if(finite(b))out.UP=b;if(finite(a))out.DOWN=1-a;return Object.keys(out).length?out:null;}
function observed(d,side,now){const t=d?.bookReceived;if(!finite(t)||t>now||now-t>12000)return null;const q=d?.books?.[side],v=d?.auditBids?.[side];if(Array.isArray(q)&&q.length===2&&q.every(finite)&&q[0]>=0&&q[1]<=1&&q[0]<=q[1])return q[0];return finite(v)&&v>0&&v<1?v:null;}
module.exports={bids,observed};

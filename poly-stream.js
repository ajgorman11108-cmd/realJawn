'use strict';
// Optional official SDK market-data channel. No orders, private socket or account access.
function create({env=process.env,load=()=>import('polymarket-us'),clock=Date.now,onBook=()=>{}}={}){
 let market=null,socket=null,epoch=0,connecting=false,next=0,status='not configured',last=null,latest=null;
 const enabled=!!(env.POLYMARKET_KEY_ID&&env.POLYMARKET_SECRET_KEY);
 function close(){const s=socket;socket=null;latest=null;try{s?.close();}catch{}}
 function ensure(m){if(!m||!enabled||market&&m.start<market.start)return;if(market?.slug!==m.slug){epoch++;close();connecting=false;market=m;last=null;next=0;}if(socket||connecting||clock()<next||clock()>=m.end)return;const token=epoch;connecting=true;status='connecting';(async()=>{try{const mod=await load();if(token!==epoch)return;const client=new mod.PolymarketUS({keyId:env.POLYMARKET_KEY_ID,secretKey:env.POLYMARKET_SECRET_KEY});const s=client.ws.markets();socket=s;const current=()=>token===epoch&&socket===s;const fail=()=>{if(!current())return;status='disconnected · REST fallback';next=clock()+10000;close();};s.on('error',fail);s.on('close',fail);s.on('marketData',raw=>{if(!current()||raw?.marketData?.marketSlug!==m.slug||raw.marketData.state!=='MARKET_STATE_OPEN'||!Array.isArray(raw.marketData.bids)||!Array.isArray(raw.marketData.offers))return;const at=clock();if(at<m.start||at>=m.end)return;last=at;status='receiving market data';latest={raw,at};try{onBook(m,raw,at);}catch{}});await s.connect();if(!current())return;s.subscribeMarketData('mm-book-'+token,[m.slug]);if(!latest)status='subscribed · waiting for book';}catch{if(token===epoch){status='SDK unavailable or connection failed · REST fallback';next=clock()+10000;close();}}finally{if(token===epoch)connecting=false;}})();}
 function get(m){ensure(m);return latest&&market?.slug===m.slug&&clock()-latest.at<=3000&&clock()>=latest.at?latest:null;}
 function info(){return {enabled,status,lastAt:last};}
 return {ensure,get,info,close};
}
module.exports={create};

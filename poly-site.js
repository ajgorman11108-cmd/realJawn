'use strict';
// The website event slug omits the gateway's cpc- prefix. UTC windows never depend on local DST.
(function(root){
 function currentMarket(now,market){
  if(!Number.isFinite(now))return null;
  const start=Math.floor(now/900000)*900000,end=start+900000;
  const d=new Date(start).toISOString();
  const slug='btc-updown-15m-'+d.slice(0,10)+'-'+d.slice(11,16).replace(':','')+'z';
  const verified=!!market&&market.start===start&&market.end===end&&[slug,'cpc-'+slug].includes(market.slug);
  return {start,end,slug,verified,url:'https://polymarket.us/event/'+slug};
 }
 if(typeof module==='object'&&module.exports){module.exports={currentMarket};return;}
 const $=id=>document.getElementById(id),link=$('polyOfficialLink'),status=$('polySiteStatus');
 let market=null,offset=0,last=null;
 function update(){
  const m=currentMarket(Date.now()+offset,market);if(!m)return;
  last=m;link.href=m.url;
  status.textContent=(m.verified?'Matched to bot market':'UTC clock window · venue not yet verified')+' · '+new Date(m.start).toLocaleTimeString()+' – '+new Date(m.end).toLocaleTimeString()+' · '+m.slug;
 }
 root.MMPolySite={update,observe(data){if(Number.isFinite(data?.now))offset=data.now-Date.now();market=data?.market||null;update();}};
 $('polyOpenWindow').addEventListener('click',()=>{update();if(last)root.open(last.url,'_blank','popup,width=1050,height=760,noopener,noreferrer');});
 update();setInterval(update,1000);
})(typeof window==='object'?window:globalThis);

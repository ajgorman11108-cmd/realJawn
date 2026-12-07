'use strict';
// Prospective quote-path research. No orders, positions, balances or settlement-score-as-confidence.
const VERSION='quote-path-v1', MAX_GAP=20000, MIN_N=40, THRESHOLD=.85, SIDE=['UP','DOWN'];
const state=()=>({version:VERSION,windows:{}});
const finite=Number.isFinite, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function wilson(w,n){if(!n)return null;const z=1.96,p=w/n,z2=z*z;return (p+z2/(2*n)-z*Math.sqrt(p*(1-p)/n+z2/(4*n*n)))/(1+z2/n);}
function stats(s,key,slug,now=Date.now()){let n=0,w=0,eighty=0;for(const [id,r] of Object.entries(s.windows)){if(id===slug||r.end>now)continue;for(const x of Object.values(r.events)){if(x.key!==key||x.status!=='complete')continue;n++;w+=Number(x.hit);eighty+=Number(x.eighty);}}return{n,w,rate:n?w/n:null,lower:wilson(w,n),eighty};}
function candidates(d,f,now){const k=d?.market,b=d?.books,left=(k?.end-now)/1000;if(!k||!b||!finite(k.target)||k.target<=0||k.end-k.start!==900000||now<k.start||left<150||!finite(d.bookReceived)||now-d.bookReceived>12000||d.bookReceived>now||!f?.chart||!f?.context||!finite(f?.v5?.spot)||!finite(f.mainMean))return [];
 const sec=Math.floor(now/1000),ticks=(d.ticks||[]).filter(t=>t[0]<sec&&t[5]>0&&finite(t[4]));const last=ticks.at(-1);if(!last||sec-last[0]>8)return [];
 const at=(back)=>ticks.findLast(t=>t[0]<=last[0]-back&&t[0]>=last[0]-back-5)?.[4];const p30=at(30),p60=at(60);if(!finite(p30)||!finite(p60))return [];
 const sigma=f.chart.sd/Math.sqrt(Math.max(.25,(k.end-30000-f.chart.asOf)/60000));if(!(sigma>0))return [];
 const r30=(last[4]-p30)/sigma,r60=(last[4]-p60)/sigma,context=f.context.signal;
 if(![r30,r60,context,f.chart.drift,f.chart.structure,f.chart.wick].every(finite))return [];
 const list=[];for(const side of SIDE){const sign=side==='UP'?1:-1,quote=b[side];if(!Array.isArray(quote)||!quote.every(finite)||quote[0]<=0||quote[1]>=1||quote[0]>quote[1]||quote[1]-quote[0]>.05+1e-9)continue;
  const [bid,ask]=quote;const gap=sign*(last[4]-k.target)/(sigma*Math.sqrt(Math.max(.25,(left-30)/60)));
  const chart=sign*(.50*clamp(f.chart.drift/sigma,-1,1)+.25*f.chart.structure+.15*f.chart.wick+.10*context);
  const momentum=sign*(.6*r30+.4*r60);const finish=sign*(f.mainMean-k.target)>=0;
  // Small fixed cohorts; quote-path outcome is independent of the settlement prediction.
  const time=left>=450?'early':'late', distance=gap<-.8?'far':gap<0?'behind':'ahead';
  if(ask<=.40+1e-9&&chart>0&&momentum>.15){list.push({kind:'BUY',side,key:['BUY',side,time,distance,ask<=.25?'low':'mid',finish?'aligned':'opposed'].join('|'),bid,ask,deadline:k.end-30000,chart,momentum,gap,finish});}
  if(bid>=.15&&chart<0&&momentum<-.15){list.push({kind:'SELL',side,key:['SELL',side,time,distance,bid>=.60?'high':'mid',finish?'aligned':'opposed'].join('|'),bid,ask,deadline:now+120000,chart,momentum,gap,finish});}
 }return list;
}
function cleanQuote(d,side,now){const b=d?.books?.[side];return finite(d?.bookReceived)&&now-d.bookReceived<=12000&&d.bookReceived<=now&&Array.isArray(b)&&b.length===2&&b.every(finite)&&b[0]>0&&b[0]<=b[1]&&b[1]<1&&b[1]-b[0]<=.05+1e-9?b:null;}
function expire(s,now){let changed=false;for(const r of Object.values(s.windows)){if(now<r.end)continue;for(const x of Object.values(r.events)){if(x.status==='pending'){x.status='incomplete';changed=true;}}}return changed;}
function observe(s,d,f,now){let changed=expire(s,now);const k=d?.market;if(!k||now<k.start||now>=k.end)return changed;let r=s.windows[k.slug];if(r){for(const x of Object.values(r.events)){if(x.status!=='pending')continue;const quote=cleanQuote(d,x.side,now),at=d.bookReceived;if(!quote||at<=x.last){if(now-x.last>MAX_GAP){x.status='incomplete';changed=true;}continue;}
   if(at-x.last>MAX_GAP){x.status='incomplete';changed=true;continue;}
   if(at<=x.deadline){x.last=at;const bid=quote[0];x.peak=Math.max(x.peak,bid);x.trough=Math.min(x.trough,bid);x.hit=x.kind==='BUY'?x.peak>=.70:x.trough<=x.bid-.10+1e-9;x.eighty=x.kind==='BUY'&&x.peak>=.80;changed=true;}
   if(at>=x.deadline){x.status='complete';x.completedAt=now;changed=true;}
 }}
 for(const c of candidates(d,f,now)){if(!r){r=s.windows[k.slug]={end:k.end,events:{}};}const id=c.kind+' '+c.side;if(r.events[id])continue;const hist=stats(s,c.key,k.slug,now);r.events[id]={...c,at:now,last:d.bookReceived,peak:c.bid,trough:c.bid,hit:false,eighty:false,status:'pending',prior:hist,qualified:hist.n>=MIN_N&&hist.lower>=THRESHOLD};changed=true;}
 return changed;
}
function signals(s,d,f,now){const k=d?.market;const cs=candidates(d,f,now),r=s.windows[k?.slug];return SIDE.map(side=>{const valid=cleanQuote(d,side,now)&&f?.chart&&f?.context&&finite(k?.end)&&now<k.end;const c=cs.find(x=>x.side===side);if(!valid)return{side,label:'DATA UNAVAILABLE',reason:'Fresh reference, context and two-sided quote required.'};if(k.end-now<150000)return{side,label:'NO NEW ALERT',reason:'Final 2m30s: insufficient observation horizon.'};if(!c)return{side,label:'NO SETUP',reason:'No qualifying combination of chart evidence, momentum and quote.'};const recorded=r?.events[c.kind+' '+c.side],hist=stats(s,c.key,k.slug,now);const qualified=recorded?.key===c.key&&recorded.qualified&&now-recorded.at<=15000&&recorded.status==='pending';return {side,kind:c.kind,label:qualified?c.kind+' '+side:'WATCH '+c.kind+' '+side,qualified,reason:(c.kind==='BUY'?'Rebound toward 70–80%':'Risk of a 10-point quote drop in 2 minutes')+' · '+(qualified?'Prior cohort clears the evidence gate.':'Evidence gate not met for a new alert.'),hist,ask:c.ask,bid:c.bid};});}
function summary(s){const events=Object.values(s.windows).flatMap(r=>Object.values(r.events));return ['BUY','SELL'].map(kind=>{const a=events.filter(x=>x.kind===kind),done=a.filter(x=>x.status==='complete'),alerts=done.filter(x=>x.qualified);return{kind,n:done.length,hits:done.filter(x=>x.hit).length,eighty:done.filter(x=>x.eighty).length,pending:a.filter(x=>x.status==='pending').length,incomplete:a.filter(x=>x.status==='incomplete').length,alerts:alerts.length,alertHits:alerts.filter(x=>x.hit).length};});}
module.exports={state,observe,signals,summary,stats,wilson,candidates,expire,VERSION,MIN_N,THRESHOLD};

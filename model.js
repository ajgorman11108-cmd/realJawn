(function(root){'use strict';
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length, val=x=>Number(x?.value??x), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function terms(m,now=Date.now(),horizon='15m'){
 const t=m?.assetPriceTerms, span={"15m":900000,"5m":300000}[horizon];
 if(!span)throw Error('Unsupported horizon');
 if(!t||t.marketType!=='ASSET_PRICE_MARKET_TYPE_UP_DOWN'||t.asset?.symbol?.toLowerCase()!=='btc'||t.asset?.assetClass!=='ASSET_CLASS_CRYPTO'||t.horizon!==horizon||t.indexSymbol!=='BRTI')throw Error('Not a confirmed BTC BRTI '+horizon+' Up/Down market');
 const start=Date.parse(t.windowStart),end=Date.parse(t.windowEnd);
 if(!(end-start===span&&start<=now&&now<end)||m.active!==true||m.closed===true)throw Error('Market is not the current open window');
 if(!/^[A-Za-z0-9_-]{1,200}$/.test(m.slug))throw Error('Missing market ID');
 const target=val(t.priceToBeat);
 return{slug:m.slug,start,end,target:target>0&&t.priceToBeat?.currency==='USD'?target:null,horizon};
}
function candles(raw,bucket){const s=raw?.series?.find(x=>x.asset?.assetClass==='ASSET_CLASS_CRYPTO'&&x.asset?.symbol==='btc'&&x.currency==='USD'&&x.bucket==='ASSET_PRICE_BUCKET_'+bucket);if(!s||!Array.isArray(s.candles))throw Error('BRTI series missing');return s.candles.map(c=>[Number(c.timestamp),Number(c.low),Number(c.high),Number(c.open),Number(c.close),Number(c.tickCount)]).filter(r=>r.every(Number.isFinite)&&r[1]>0&&r[2]>=r[1]&&r[3]>=r[1]&&r[3]<=r[2]&&r[4]>=r[1]&&r[4]<=r[2]&&r[5]>=0).sort((a,b)=>a[0]-b[0]);}
function quote(raw,slug){const b=raw?.marketData;if(!b||b.marketSlug!==slug||b.state!=='MARKET_STATE_OPEN')return null;const bids=b.bids||[],asks=b.offers||[];const bid=Math.max(...bids.filter(x=>Number(x.qty)>=1).map(x=>val(x.px))),ask=Math.min(...asks.filter(x=>Number(x.qty)>=1).map(x=>val(x.px)));if(!(bid>0&&ask>=bid&&ask<1))return null;return{UP:[bid,ask],DOWN:[1-ask,1-bid]};}
function erf(x){const s=Math.sign(x);x=Math.abs(x);const t=1/(1+.3275911*x);return s*(1-(((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t)*Math.exp(-x*x));}
function forecast(rows,ticks,market,now=Date.now()){
 if(!(market.target>0&&now<market.end&&now>=market.start))throw Error('Waiting for official price to beat');const sec=Math.floor(now/1000),end=market.end/1000;
 const valid=ticks.filter(r=>r[0]<sec&&r[5]>0);const last=valid.at(-1);if(!last||sec-last[0]>8)throw Error('Reference feed stale');const spot=last[4],at=last[0];
 const c=rows.filter(r=>r[0]+60<=sec&&r[5]>0).slice(-61);if(c.length<61||sec-c.at(-1)[0]-60>120||c.slice(1).some((r,i)=>r[0]-c[i][0]!==60))throw Error('Need 61 consecutive closed BRTI candles');
 const changes=c.slice(1).map((r,i)=>r[4]-c[i][4]),mu=avg(changes),sigma=Math.sqrt(changes.reduce((s,x)=>s+(x-mu)**2,0)/(changes.length-1));if(!(sigma>0))throw Error('Volatility unavailable');
 const drift=clamp(avg(changes.slice(-5))*.15,-sigma*.15,sigma*.15)/60;
 const known=new Map(valid.map(r=>[r[0],r[4]]));let sum=0,locked=0,future=[];
 for(let t=end-60;t<end;t++){if(t<=at){if(!known.has(t))throw Error('Missing final-minute reference tick');sum+=known.get(t);locked++;}else{const h=t-at;future.push(h);sum+=spot+drift*h;}}
 const mean=sum/60;let variance=0;for(const a of future)for(const b of future)variance+=Math.min(a,b);const sd=Math.max(.05,sigma/Math.sqrt(60)*Math.sqrt(variance)/60);const low=mean-1.645*sd,high=mean+1.645*sd;
 const p=clamp(.5+.4*erf((mean-market.target)/(sd*Math.SQRT2)),.1,.9);
 const trend=avg(c.slice(-9).map(r=>r[4]))>=avg(c.slice(-21).map(r=>r[4]))?'UP':'DOWN';
 return{spot,mean,low,high,p,sd,locked,trend,momentum:spot-c.at(-6)[4],support:Math.min(...c.slice(-20).map(r=>r[1])),resistance:Math.max(...c.slice(-20).map(r=>r[2])),age:sec-at};}
function signal(m,books,seconds,fee,pos){if(!m)return{label:'WAIT',reason:'Valid reference forecast unavailable.'};if(!books)return{label:'WAIT',reason:'Verified two-sided contract book unavailable. Forecast direction is shown separately.'};const prob={UP:m.p,DOWN:1-m.p};if(pos){const bid=books[pos.side][0],net=bid-pos.entry-pos.fee-fee,hold=prob[pos.side],cash=bid-fee;if(net>=.10)return{label:'PAPER TAKE PROFIT',reason:'Illustrative +10¢ net profit rule reached.'};if(net<=-.08)return{label:'PAPER EXIT',reason:'Illustrative −8¢ net loss rule reached.'};if(cash>hold+.04)return{label:'PAPER EXIT',reason:'Model hold value is below the estimated net exit quote.'};return{label:'PAPER HOLD',reason:'No illustrative exit rule reached. Settlement can still lose.'};}
 if(seconds<90)return{label:'WAIT',reason:'No new simulated entry in the final 90 seconds.'};const s=['UP','DOWN'].sort((a,b)=>(prob[b]-books[b][1])-(prob[a]-books[a][1]))[0];const [bid,ask]=books[s];if(prob[s]-ask-fee>=.08&&ask-bid<=.05&&m.trend===s)return{label:'PAPER BUY '+s,side:s,reason:'Illustrative score exceeds ask + fee by at least 8¢; trend and spread agree.'};const edge=prob[s]-ask-fee,spread=ask-bid,failed=[];if(edge<.08)failed.push('score minus ask and fee '+(edge*100).toFixed(1)+'¢ (needs 8¢)');if(spread>.05)failed.push('spread '+(spread*100).toFixed(1)+'¢ (max 5¢)');if(m.trend!==s)failed.push('trend '+m.trend+' disagrees');return{label:'WAIT',reason:'Paper candidate '+s+': '+failed.join('; ')+'. No tested edge established.'};}
function watchedSignal(m,market,watch,books,fee){
 if(!m||!market||!watch||watch.slug!==market.slug)return{label:'WAIT',reason:'Tracked position: no fresh forecast for its market.'};
 const side=watch.side,opposite=side==='UP'?m.mean<market.target:m.mean>=market.target;
 if(opposite)return{label:'PAPER EXIT ALERT',reason:'Forecast flipped against tracked '+side+'. Reversal may reverse again; no guaranteed exit or fill.'};
 if(m.low<=market.target&&m.high>=market.target)return{label:'PAPER HOLD / RISK',reason:'Tracked '+side+': forecast range spans target. Outcome uncertain; monitor risk.'};
 if(!books)return{label:'PAPER HOLD / RISK',reason:'Forecast aligned with '+side+'; exit quote unavailable. No simulated execution.'};
 return{label:'PAPER HOLD',reason:'Forecast aligned with tracked '+side+'. Settlement can still lose.'};
}
function displaySignal(s){const names={"PAPER BUY UP":"BUY UP SETUP","PAPER BUY DOWN":"BUY DOWN SETUP","PAPER HOLD":"HOLD","PAPER HOLD / RISK":"HOLD / RISK","PAPER EXIT ALERT":"REVERSAL ALERT"};return {...s,label:names[s.label]||s.label,reason:s.reason.replaceAll("Paper candidate","Candidate").replaceAll("simulated entry","entry setup").replaceAll("No simulated execution.","No order execution.")};}
function autoStep(previous,m,market,books,fee,now,mode='live'){
 if(!market||now>=market.end)return {state:null,signal:{label:'WAIT',reason:'Waiting for the next verified market.'}};
 let state=previous&&previous.slug===market.slug&&previous.mode===mode&&previous.end===market.end?previous:null;
 if(!m||!books||!Number.isFinite(fee)||fee<0)return {state,signal:{label:'WAIT',reason:state?'Setup tracking paused: fresh forecast and quotes required.':'Waiting for fresh forecast and quotes.'}};
 if(state?.terminal)return {state,signal:state.terminal};
 const seconds=(market.end-now)/1000;
 if(!state){const s=signal(m,books,seconds,fee,null);if(!s.side)return {state:null,signal:displaySignal(s)};
 if(s.side!==(m.mean>=market.target?'UP':'DOWN'))return {state:null,signal:{label:'WAIT',reason:'Quote-based candidate and projected settlement direction disagree.'}};
 state={slug:market.slug,end:market.end,mode,side:s.side,at:now,ask:books[s.side][1],fee};
 return {state,signal:{label:'ENTRY '+s.side,reason:'Experimental setup first detected. Watching the quoted ask of '+(state.ask*100).toFixed(1)+'¢; no trade or fill assumed. '+displaySignal(s).reason}};}
 const side=state.side, bid=books[side][0], change=bid-state.ask-state.fee-fee;
 const reversed=side==='UP'?m.mean<market.target:m.mean>=market.target;
 const quoteNote=' Observed bid minus original ask and estimated fees: '+(change*100).toFixed(1)+'¢ per contract (not actual P/L).';
 let alert=null;
 if(reversed)alert={label:'REVERSAL ALERT',reason:'Forecast crossed against the original '+side+' setup.'+quoteNote};
 else if(change>=.10-1e-9)alert={label:'PROFIT TARGET',reason:'Illustrative +10¢ quote-move threshold reached for '+side+'.'+quoteNote};
 else if(change<=-.08+1e-9)alert={label:'RISK ALERT',reason:'Illustrative −8¢ quote-move threshold reached for '+side+'.'+quoteNote};
 if(alert){state={...state,terminal:alert};return {state,signal:alert};}
 if(now-state.at<8000)return {state,signal:{label:'ENTRY '+side,reason:'Setup detected; monitoring automatically.'+quoteNote}};
 const uncertain=m.low<=market.target&&m.high>=market.target;
 return {state,signal:{label:uncertain?'HOLD / RISK':'HOLD',reason:side+' setup is still aligned'+(uncertain?', but the forecast range crosses the target.':'.')+quoteNote}};
}
// V23: original V5 forecast and entry thresholds, without the later quote-band restriction.
// All alerts describe hypothetical setups; the score is not a calibrated probability.
function classicCandidate(m,books,seconds,fee){
 if(!m||!books||!Number.isFinite(fee)||fee<0)return {label:'WAIT',reason:'Waiting for fresh forecast and quotes.'};
 if(seconds<90)return {label:'WAIT',reason:'Too little time left for a new setup.'};
 const first=signal(m,books,seconds,fee,null);
 return first.side?{...first,kind:'classic-v5'}:first;
}
function classicStep(previous,m,k,books,fee,now,mode='live'){
 if(!k||now>=k.end)return {state:null,signal:{label:'WAIT',reason:'Waiting for the next verified market.'}};
 let state=previous?.slug===k.slug&&previous.mode===mode&&previous.end===k.end&&previous.kind==='classic-v5'?previous:null;
 if(!m||!books||!Number.isFinite(fee)||fee<0)return {state,signal:{label:'WAIT',reason:'Waiting for fresh forecast and quotes.'}};
 if(state?.terminal)return {state,signal:state.terminal};
 if(!state){const s=classicCandidate(m,books,(k.end-now)/1000,fee);if(!s.side)return {state:null,signal:s};state={slug:k.slug,end:k.end,mode,side:s.side,kind:'classic-v5',at:now,ask:books[s.side][1],fee};return {state,signal:{label:'ENTRY '+s.side,reason:'V5 research setup at '+(state.ask*100).toFixed(1)+'%. '+s.reason}};}
 const side=state.side,bid=books[side][0],net=bid-state.ask-state.fee-fee;
 const next=signal(m,books,(k.end-now)/1000,fee,{side,entry:state.ask,fee:state.fee});
 if(next.label==='PAPER TAKE PROFIT'||next.label==='PAPER EXIT'){
 const label=next.label==='PAPER TAKE PROFIT'?'PROFIT TARGET':net<=-.08?'RISK ALERT':'REVERSAL ALERT';
 const alert={label,reason:next.reason};state={...state,terminal:alert,exitQuote:{at:now,bid,fee}};return {state,signal:alert};}
 if(now-state.at<8000)return {state,signal:{label:'ENTRY '+side,reason:'V5 research setup detected; monitoring the observed quote.'}};
 return {state,signal:{label:'HOLD',reason:'No original V5 exit condition has been reached.'}};
}
function simpleSignal(s,side){
 const label=s.label, dir=side||s.side;
 if(/^(ENTRY|BUY) (UP|DOWN)/.test(label)){const d=label.includes('DOWN')?'DOWN':'UP';return{label:'BUY '+d,level:d==='UP'?'lime':'negative',reason:'The model detected a '+d+' setup. Watching it automatically; not a proven trade.'};}
 if(label==='HOLD'&&dir)return{label:'HOLD POSITION',level:'lime',reason:'The forecast still favors '+(dir||'the detected setup')+'. It can still change.'};
 if(label==='HOLD / RISK'&&dir)return{label:'HOLD POSITION',level:'gold',reason:'The forecast is uncertain or a current sell price is missing.'};
 if(['REVERSAL ALERT','RISK ALERT','PROFIT TARGET'].includes(label)){return{label:dir?'SELL '+dir:'EXIT ALERT',level:label==='PROFIT TARGET'?'lime':'negative',reason:label==='PROFIT TARGET'?'The example profit target was reached in quoted prices, not your actual trade.':label==='REVERSAL ALERT'?'The forecast flipped against the detected setup.':'The tracked quote fell enough to trigger the example risk limit.'};}
 if(label==='STOPPED')return{label,level:'gold',reason:'Market analysis is paused.'};
 let reason=s.reason;
 if(/score minus ask|spread |trend .*disagrees/.test(reason)){const parts=[];if(reason.includes('score minus ask'))parts.push('price is too expensive for the model');if(reason.includes('spread '))parts.push('buy and sell prices are too far apart');if(/trend .*disagrees/.test(reason))parts.push('price direction and forecast disagree');reason='No setup: '+parts.join('; ')+'.';}
 else if(/final 90 seconds/.test(reason))reason='Too little time left for a new setup.';
 else if(/forecast and quotes|contract book|reference forecast|fresh market data|Reference feed stale|Need 61 consecutive|Missing final-minute|Volatility unavailable|official price to beat|valid estimated fee/i.test(reason))return{label:'DATA UNAVAILABLE',level:'gold',reason:'Cannot assess a setup without fresh, valid market data. '+reason};
 else if(/candidate and projected/.test(reason))reason='Price direction and estimated finish disagree.';
 return{label:'NO GOOD ENTRY',level:'gold',reason:reason||'No qualifying setup right now.'};
}
function endPrediction(m,market){if(!m||!market||!Number.isFinite(m.mean)||!Number.isFinite(m.low)||!Number.isFinite(m.high)||!Number.isFinite(market.target)||market.target<=0)return {label:'—',level:'gold',reason:'Waiting for fresh data.',uncertainty:'No current prediction'};const up=m.mean>=market.target;return {label:up?'UP':'DOWN',level:up?'lime':'negative',reason:up?'Estimated finish at or above the price to beat.':'Estimated finish below the price to beat.',uncertainty:m.low<=market.target&&m.high>=market.target?'Uncertain: either result is possible.':'Model range favors this side. Still not guaranteed.'};}
const api={classicCandidate,classicStep,endPrediction,simpleSignal,autoStep,displaySignal,terms,candles,quote,forecast,signal,watchedSignal};if(typeof module!=='undefined')module.exports=api;else root.MM=api;
})(typeof window==='undefined'?globalThis:window);

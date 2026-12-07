'use strict';
// Experimental paper-only second opinion. No settlement direction, strike or future prices.
const Pattern=require('./patterns'), Fusion=require('./fusion47'), PM=require('./patternmodel');
const MONITOR='v1-beta-sell-review', finite=Number.isFinite;
function rescan(rows,now){
 const scan=Pattern.scan(rows,now),local={frames:(scan.frames||[]).filter(f=>f.tf==='1m'||f.tf==='5m')};
 const p=Fusion.patterns(local,null,now,true),i=PM.indicatorEvidence(local,now);
 return {pattern:p.score,indicator:i?.score??null,names:p.details.filter(p=>p.used).map(p=>p.name+' ('+p.tf+')').slice(0,12)};
}
function evaluate(x,bid,at,now,trigger,ticks,scan){
 const a=x.sellReview ||= {quotes:[],checks:0,held:0,watch:null};
 if(!finite(at)||!finite(bid)||bid<0||bid>1||at>now)return null;
 if(!a.quotes.length||at>a.quotes.at(-1).at){a.quotes.push({at,bid});if(a.quotes.length>24)a.quotes.shift();}
 if(trigger&&!a.first)a.first={at,bid,reason:trigger};
 if(!a.first)return null;
 const moves=a.quotes.slice(1).map((v,i)=>Math.abs(v.bid-a.quotes[i].bid));
 const noise=moves.length?moves.reduce((s,v)=>s+v,0)/moves.length:0;
 const band=Math.max(.03,Math.min(.12,noise*2));
 const sign=x.side==='UP'?1:-1;
 const sec=Math.floor(now/1000),ts=(ticks||[]).filter(t=>Number.isInteger(t[0])&&t[0]<sec&&finite(t[4])&&t[4]>0&&t[5]>0).sort((a,b)=>a[0]-b[0]),last=ts.at(-1);
 const back=n=>ts.findLast(t=>t[0]<=last[0]-n&&t[0]>=last[0]-n-5)?.[4];
 const p10=last?back(10):null,p30=last?back(30):null;
 const fresh=last&&now-last[0]*1000<=8000&&[p10,p30].every(finite);
 const delta10=fresh?sign*(last[4]-p10):null,delta30=fresh?sign*(last[4]-p30):null;
 const p=finite(scan?.pattern)?sign*(scan.pattern-.5):null,i=finite(scan?.indicator)?sign*(scan.indicator-.5):null;
 const retreat=x.peak-bid;
 let status='HOLD · conflicting or weak evidence',reason=null;
 const supportive=p!==null&&p>=.025;
 const adverse=fresh&&p!==null&&i!==null&&p<=-.025&&i<=-.025&&delta10<0&&delta30<0&&retreat>=band-1e-9;
 if(!fresh||p===null||i===null){status='HOLD · fresh pattern/momentum evidence unavailable';a.watch=null;}
 else if(supportive){status='HOLD · short-horizon pattern supports called side';a.watch=null;}
 else if(!adverse){a.watch=null;}
 else {const ref=last[0]*1000;if(!a.watch||ref-a.watch.first>15000){a.watch={first:ref,last:ref,count:1};}else if(ref-a.watch.last>=3000){a.watch.last=ref;a.watch.count++;}
  status='HOLD · opposing pattern and momentum; confirmation '+a.watch.count+'/2';
  if(a.watch.count>=2){status='SELL · confirmed adverse short-horizon reversal';reason='Reversal exit · SELL recheck confirmed opposing patterns, momentum and noise-adjusted retreat';}
 }
 a.checks++;if(!reason)a.held++;
 a.latest={at,bid,status,pattern:scan?.pattern??null,indicator:scan?.indicator??null,names:scan?.names||[],delta10,delta30,band,retreat};
 return reason;
}
// Experimental protective hypotheses, not direction predictions or guaranteed fills.
function protection(x,bid){
 if(bid<=x.ask*.65+1e-9)return 'Protective paper exit · 35% relative loss threshold';
 const gain=x.peak-x.ask;
 if(gain>=.10-1e-9&&x.peak-bid>=Math.max(.08,gain*.55)-1e-9)return 'Protective paper exit · substantial profit giveback';
 return null;
}
module.exports={MONITOR,rescan,evaluate,protection};

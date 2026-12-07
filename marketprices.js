'use strict';
// Exact BRTI minute boundaries only. These are observed OHLC prices, not a settlement average.
const good=x=>Number.isFinite(x)&&x>0;
function apply(r,rows,now=Date.now()){
 if(!r||!Number.isFinite(r.start)||!Number.isFinite(r.end)||r.end<=r.start)return false;
 const start=r.start/1000,finish=r.end/1000-60;
 const exact=t=>rows.find(c=>c[0]===t&&c[5]>0&&good(c[3])&&good(c[4])&&c[1]<=c[3]&&c[3]<=c[2]&&c[1]<=c[4]&&c[4]<=c[2]&&now>=(t+60)*1000);
 let changed=false;
 const open=exact(start),close=exact(finish);
 if(!good(r.openPrice)&&open){r.openPrice=open[3];changed=true;}
 if(!good(r.closePrice)&&close){r.closePrice=close[4];changed=true;}
 if(changed)r.priceSource='BRTI exact 1m candle open/close';
 return changed;
}
module.exports={apply,good};

'use strict';
// Read-only aggregation of the saved research ledgers. No changes to signals or storage.
const I=require('./intelligence46'),MD=require('./model-direction-accuracy');
const names=['Asian session','London session','London–NY overlap','New York session','Late US session','Weekend','Off-session'];
const finite=Number.isFinite;
const nyClock=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function classify(t){if(!finite(t))return null;const k=I.session(t);if(k==='Off-session'){const p=Object.fromEntries(nyClock.formatToParts(t).map(x=>[x.type,x.value]));const m=+p.hour*60 + +p.minute;return m>=960&&m<1200?'Late US session':'Off-session';}return ({Asia:names[0],London:names[1],'New York':names[3]})[k]||k;}
function report(legacy,scalp,patterns,intel,errors={},engine){
 const blank=()=>({legacy:{windows:{}},scalp:{n:0,wins:0,losses:0,flat:0,gross:0,incomplete:0,pending:0},fake:{n:0,hits:0},quote:{n:0,hits:0},delay:{eligible:0,n:0,wins:0,gross:0}});
 const groups=Object.fromEntries(['All sessions',...names].map(k=>[k,blank()]));
 const each=(t,fn)=>{const k=classify(t);if(k&&groups[k]){fn(groups[k]);fn(groups['All sessions']);}};
 if(!errors.prediction)for(const [slug,r] of Object.entries(legacy?.windows||{}))each(r.start,a=>{a.legacy.windows[slug]=r;});
 if(!errors.scalp)for(const w of Object.values(scalp?.windows||{}))each(w.end-900000,a=>{for(const x of Object.values(w.events||{})){
  const z=a.scalp;if(x.status==='complete'&&finite(x.grossPnL)){z.n++;z.gross+=x.grossPnL;z.wins+=+(x.grossPnL>0);z.losses+=+(x.grossPnL<0);z.flat+=+(x.grossPnL===0);}else if(x.status==='pending')z.pending++;else z.incomplete++;
  const d=x.execution;if(d){a.delay.eligible++;const v=d.samples?.[5];if(v&&!v.missing&&finite(v.grossPnL)){a.delay.n++;a.delay.wins+=+(v.grossPnL>0);a.delay.gross+=v.grossPnL;}}
 }});
 if(!errors.pattern)for(const r of Object.values(patterns?.windows||{}))each(r.start,a=>{const e=r.entry, f=e?.frames?.find(x=>x.tf==='1m');if(!Array.isArray(f?.patterns)||!finite(e.at)||e.at<r.start+180000||e.at>=r.start+210000)return;a.fake.n++;a.fake.hits+=+f.patterns.some(x=>/liquidity sweep \/ fakeout/i.test(x.name));});
 if(!errors.intel)for(const r of Object.values(intel?.windows||{}))each(r.start,a=>{for(const q of r.samples||[]){a.quote.n++;a.quote.hits+=+(finite(q.spread)&&q.spread>=0&&finite(q.bookAge)&&q.bookAge>=0&&q.bookAge<=12000);}});
 const result={};for(const [k,a] of Object.entries(groups)){const p=MD.report(a.legacy,engine).summaries.entry;result[k]={prediction:p,scalp:a.scalp,fake:a.fake,quote:a.quote,delay:a.delay};}return {names,groups:result,errors:Object.fromEntries(Object.entries(errors).filter(([,v])=>v))};
}
module.exports={names,classify,report};

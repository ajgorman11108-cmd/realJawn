'use strict';
// Prospective paper hypothesis: Bible pp. 133–136, 162–166 (protective stop, planned risk/reward).
// FX chart levels do not map directly to binary quotes. Never assume a fill at a stop.
const MONITOR='v45-paper-risk', STOP_FRACTION=.20;
function plan(c,scan,now){const valid=scan&&Number.isFinite(scan.at)&&now-scan.at>=0&&now-scan.at<=12000;const side=c.side==='UP'?1:0;const frames=valid?(scan.frames||[]):[],candidates=valid?(scan.candidates||[]):[];const local=frames.find(x=>x.tf==='1m');const matching=candidates.filter(x=>x.side===side),opposing=candidates.filter(x=>x.side!==side);const stop=c.ask*(1-STOP_FRACTION);return {stop,plannedLoss:c.contracts*(c.ask-stop),targetReward:c.contracts*(.65-c.ask),plannedRatio:(.65-c.ask)/(c.ask-stop),regime:local?.regime||'UNAVAILABLE',support:local?.support??null,resistance:local?.resistance??null,matching:matching.map(x=>({tf:x.tf,name:x.name,levels:x.levels,extras:x.extras,confirmed:x.confirmed})),opposing:opposing.map(x=>({tf:x.tf,name:x.name,confirmed:x.confirmed})),higher:valid?(scan.higher||[]):[],entryConfirmed:c.confirmed===true};}
function exit(x,bid){return Number.isFinite(x.risk?.stop)&&bid<=x.risk.stop+1e-9?'Protective paper exit · observed bid at/below planned stop':null;}
module.exports={MONITOR,plan,exit};

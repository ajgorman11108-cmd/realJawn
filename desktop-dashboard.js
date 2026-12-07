'use strict';
(()=>{
 const bridge=window.MMDesktop;if(!bridge)return;
 const slot=document.getElementById('desktopPolySlot'),controls=document.getElementById('desktopPolyControls'),pane=document.getElementById('polyPane'),link=document.getElementById('polyOfficialLink'),follow=document.getElementById('desktopFollow'),status=document.getElementById('desktopPolyStatus');
 controls.hidden=false;slot.hidden=false;document.getElementById('polySiteNote').textContent='Native browser view. The website session is separate from the paper engine. Sign-in popups for recognized HTTPS providers are allowed. If sign-in is unsupported, use your normal browser. Recorded quotes remain below.';
 const show=document.getElementById('desktopShow'),mode=document.getElementById('desktopSiteMode');
 try{mode.value=localStorage.getItem('mm-desktop-site-mode')==='desktop'?'desktop':'mobile';}catch{mode.value='mobile';}
 function setMode(){slot.classList.toggle('mm-phone-view',mode.value==='mobile');try{localStorage.setItem('mm-desktop-site-mode',mode.value);}catch{}}
 setMode();mode.addEventListener('change',()=>{setMode();sync();});
 function sync(){const r=slot.getBoundingClientRect(),fs=document.fullscreenElement;const active=!document.hidden&&show.checked&&!pane.hidden&&slot.getClientRects().length>0&&(!fs||fs.contains(slot));bridge.layout({show:active,bounds:{x:r.x,y:r.y,width:r.width,height:r.height},url:link.href,follow:follow.checked,mobile:mode.value==='mobile'});}
 bridge.onStatus(s=>{status.textContent=s;});for(const a of ['current','reload','back'])document.getElementById('desktop-'+a).addEventListener('click',()=>{sync();bridge.action(a);});
 follow.addEventListener('change',sync);show.addEventListener('change',()=>{slot.hidden=!show.checked;sync();});window.addEventListener('scroll',sync,true);window.addEventListener('resize',sync);document.addEventListener('visibilitychange',sync);document.addEventListener('fullscreenchange',sync);new ResizeObserver(sync).observe(slot);new MutationObserver(sync).observe(document.querySelector('main'),{attributes:true,subtree:true,attributeFilter:['hidden','href','aria-selected']});setInterval(sync,400);sync();
})();

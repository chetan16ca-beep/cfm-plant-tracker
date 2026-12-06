/* Read-only visual feedback. This module does not save production or dispatch data. */
(function(){
'use strict';
const stages=[['cut','Cutting','#087f83'],['stitch','Stitching','#6753b6'],['thread','Thread Cut','#a54c7d'],['finish','Gun Finish','#447e45'],['pack','Packing','#a55e16'],['label','Labeling','#725185'],['send','Dispatch','#2366af']];
const frame=(body)=>'<svg viewBox="0 0 104 55" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>';
const art={
 cut:frame('<path d="M10 43H94" class="fm-ground"/><path d="M16 41l6-21h62l-6 21z" class="fm-soft"/><path d="M26 35l46-13M35 40l42-12" class="fm-thread"/><g class="fm-cut"><circle cx="44" cy="14" r="4"/><circle cx="44" cy="25" r="4"/><path d="M48 15l17 10m-17-1 17-10"/></g>'),
 stitch:frame('<path d="M12 45H90" class="fm-ground"/><path d="M26 42h53V14H39v10h22v18" class="fm-soft"/><path d="M68 18h6m-27 4v9M21 38h36" /><path d="M25 37h25" class="fm-thread"/><path d="M42 25v11" class="fm-needle"/>'),
 thread:frame('<path d="M12 44h80" class="fm-ground"/><path d="M26 36h47V26H26z" class="fm-soft"/><path d="M31 31h38m1 0q10 0 9 10" class="fm-thread"/><g class="fm-cut"><circle cx="49" cy="11" r="4"/><circle cx="49" cy="20" r="4"/><path d="M52 12l14 12m-14-5 14-9"/></g>'),
 finish:frame('<path d="M12 44h80" class="fm-ground"/><path d="M20 23h30l9 8H43l-6 10h-9l5-10H20z" class="fm-soft"/><path d="M59 29h12"/><path d="M74 24l7-5m-7 10h10m-10 5 7 5" class="fm-spark"/>'),
 pack:frame('<path d="M13 46H91" class="fm-ground"/><path d="M29 23h46v21H29z" class="fm-soft"/><path d="M52 23v21m8-13h8" /><path d="M29 23l-6-10h21l8 10" class="fm-left"/><path d="M52 23l8-10h21l-6 10" class="fm-right"/>'),
 label:frame('<path d="M12 45H92" class="fm-ground"/><path d="M27 23h49v21H27z" class="fm-soft"/><path d="M27 23l7-7h35l7 7"/><g class="fm-tag"><rect x="43" y="26" width="18" height="11" rx="2" class="fm-soft"/><path d="M47 30h10m-10 3h7"/></g>'),
 send:frame('<path d="M6 45H98" class="fm-ground"/><path d="M83 42V19h12v23m-9-17h2m3 0h2m-7 6h2m3 0h2" class="fm-site"/><g class="fm-truck"><path d="M13 22h28v17H13z" class="fm-soft"/><path d="M41 28h9l6 6v5H41z" class="fm-soft"/><circle cx="23" cy="41" r="4" class="fm-wheel"/><circle cx="48" cy="41" r="4" class="fm-wheel"/><path d="M4 28h5m-3 7h4" class="fm-thread"/></g>')
};
const empty=()=>stages.map(()=>0),num=(n,total)=>Number.isSafeInteger(n)&&n>=0&&n<=total?n:null;
const key=r=>String(r?.workNo??'').trim().toUpperCase().replace(/^CFM[- ]*(?=\d)/,'');
function quantities(rows,entries){
 const count=new Map(),next=new Map(),detail=new Map(),counts=new Map();
 const allowed={'THREAD CUTTING':0,'THREAD CUT':0,'GUN FINISH':1,'GUN FINISHING':1,'GUN':1,'LABELING':2,'LABELLING':2};
 const list=Array.isArray(entries)?entries:[];
 for(const r of list){const stable=String(r?.cfmDailyEntryId??'').trim();if(stable)counts.set(stable,(counts.get(stable)||0)+1);}
 for(const r of list){
  const stable=String(r?.cfmDailyEntryId??'').trim(), id=key(r), proc=String(r?.process||r?.department||'').trim().toUpperCase();
  const n=Number(r?.doneQty);if(!stable||counts.get(stable)!==1||!id||r.reconstructed===true||!Object.prototype.hasOwnProperty.call(allowed,proc)||!Number.isSafeInteger(n)||n<1)continue;
  const q=detail.get(id)||[0,0,0];q[allowed[proc]]+=n;detail.set(id,q);
 }
 for(const x of rows){const id=key(x?.r);if(id)count.set(id,(count.get(id)||0)+1);}
 for(const x of rows){
  const id=key(x?.r);
  if(!id||count.get(id)!==1||!/^[0-9]+[A-Z0-9/-]*$/.test(id)||!Number.isSafeInteger(x.order)||x.order<1)continue;
  const s=x.stage;
  const [thread,finish,label]=detail.get(id)||[0,0,0];
  next.set(id,[num(s?.c,x.order),num(s?.st,x.order),Array.isArray(entries)?num(thread,x.order):null,Array.isArray(entries)?num(finish,x.order):null,num(s?.pk,x.order),Array.isArray(entries)?num(label,x.order):null,num(x.actual,x.order)]);
 }
 return next;
}
function compare(prev,next){
 const deltas=empty();
 if(prev)for(const [id,values] of next){
  const before=prev.get(id);if(!before)continue;
  values.forEach((n,i)=>{if(n!==null&&before[i]!==null&&n>before[i])deltas[i]+=n-before[i];});
 }
 return deltas;
}
let host,scene,traveler,indicator,caption,savedLine,pauseButton,track,tiles=[],baseline=null,ready=false,dayOpen=true,manuallyPaused=false,demoTimer=null,liveTimer=null,demoPos=-1,shown=-1,queue=[],visible=true;
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
const actionText=['Fabric is cut','Panels are stitched into a bag','Loose threads are trimmed','The bag is finished','The bag is boxed','A label goes on the box','The truck leaves the plant'];
const cargo='<svg viewBox="0 0 24 20" focusable="false" aria-hidden="true"><g class="fm-form fabric" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4 12l8-7 8 4-8 7z" fill="#d3fff7"/><path d="M4 14l8 4 8-7M8 11l5 2"/></g><g class="fm-form bag" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M8 6V4a4 4 0 018 0v2M7 6h10l1 11H6z" fill="#d3fff7"/><path d="M9 12h5"/></g><g class="fm-form carton" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4 6l8-4 8 4v10l-8 3-8-3z" fill="#fff0b8"/><path d="M4 6l8 4 8-4m-8 4v9m3-6 2-1"/></g></svg>';
function dock(i){
 const base=scene.getBoundingClientRect(), spot=tiles[i]?.querySelector('.fm-dock')?.getBoundingClientRect();
 if(!spot||!base.width)return null;
 return [spot.left-base.left+spot.width/2,spot.top-base.top+spot.height/2];
}
function cargoAt(i,jump=false){
 shown=i;const pt=dock(i);if(!pt)return;
 traveler.classList.toggle('fm-jump',jump);
 traveler.style.setProperty('--cargo-x',pt[0]+'px');traveler.style.setProperty('--cargo-y',pt[1]+'px');
 traveler.dataset.form=i===0?'fabric':i<4?'bag':'carton';
 traveler.dataset.depart=String(i===6);
 traveler.hidden=false;
 if(jump){traveler.getBoundingClientRect();traveler.classList.remove('fm-jump');}
}
function layTrack(){
 if(!scene)return;
 const b=scene.getBoundingClientRect(),pts=tiles.map((_,i)=>dock(i));
 if(!b.width||pts.some(p=>!p))return;
 track.ownerSVGElement.setAttribute('viewBox','0 0 '+b.width+' '+b.height);
 const path=pts.map((p,i)=>(i===0?'M':'L')+p.join(' ')).join(' ');
 track.setAttribute('d',path);
 const accent=scene.querySelector('.fm-rail-accent');accent.setAttribute('d',path);
 if(shown>=0)cargoAt(shown,true);
}
function clearStations(){
 for(const tile of tiles)tile.classList.remove('fm-working','fm-saved');
}
function idleSchedule(ms){
 clearTimeout(demoTimer);
 demoTimer=null;
 if(!host||manuallyPaused||reduced.matches||!dayOpen||!visible||liveTimer)return;
 demoTimer=setTimeout(demoStep,ms);
}
function demoStep(){
 demoTimer=null;if(manuallyPaused||reduced.matches||!dayOpen||!visible||liveTimer)return;
 demoPos=(demoPos+1)%stages.length;
 clearStations();
 tiles[demoPos].classList.add('fm-working');
 cargoAt(demoPos,demoPos===0);
 caption.textContent=actionText[demoPos];
 idleSchedule(demoPos===6?1750:1280);
}
function realStep(){
 if(liveTimer||!queue.length||!host)return;
 clearTimeout(demoTimer);demoTimer=null;clearStations();
 const {i,n}=queue.shift();
 tiles[i].classList.add('fm-saved');
 savedLine.textContent=stages[i][1]+': +'+new Intl.NumberFormat('en-IN').format(n)+' saved Nos.'+(i===6?' · dispatch recorded, not GPS':'');
 liveTimer=setTimeout(()=>{
  liveTimer=null;tiles[i].classList.remove('fm-saved');
  if(queue.length)realStep();else idleSchedule(280);
 },1250);
}
function update(rows,entries){
 if(!Array.isArray(rows)){unavailable();return;}
 const now=quantities(rows,entries);
 const gains=compare(baseline,now);baseline=now;ready=[...now.values()].some(v=>v.some(n=>n!==null));
 if(indicator){indicator.dataset.live=String(ready);indicator.textContent=ready?'Watching saved work':'Saved quantities unavailable';}
 gains.forEach((n,i)=>{if(n)queue.push({i,n});});
 if(queue.length)realStep();
}
function unavailable(){
 baseline=null;ready=false;
 if(indicator){indicator.dataset.live='false';indicator.textContent='Saved data unavailable';}
}

const launchText={cut:'Cutting Entry',stitch:'Stitching Daily Work',thread:'Thread Cutting Person Work',finish:'Gun Finishing Person Work',pack:'Packing Daily Work',label:'Eagle Label',send:'Actual Dispatch'};
function openStation(id,w=window,d=document){
 const click=sel=>{const b=d.querySelector(sel);if(!b)return false;b.click();return true;};
 if(id==='cut'){
  try{if(w.parent!==w&&w.parent.CFM_ERP_NAV?.open('cutting'))return true;}catch(_){}
  if(typeof w.showView==='function'&&d.getElementById('view-cutting')){w.showView('cutting');return true;}
  return false;
 }
 if(id==='stitch'||id==='pack'){
  const path='./department-dashboard.html?dept='+(id==='stitch'?'Stitching':'Packing');
  try{w.top.location.assign(path);return true;}catch(_){return false;}
 }
 if(id==='thread'||id==='finish'){
  const target=id==='thread'?'Thread Cutting':'Gun Finishing', select=d.getElementById('cfmPersonDashboardDept');
  if(!select||![...select.options].some(option=>option.value===target))return false;
  if(!click('[data-cfm-open="work"]')&&!click('[data-front-shortcut="work"]'))return false;
  select.value=target;select.dispatchEvent(new w.Event('change',{bubbles:true}));
  d.getElementById('cfmPersonDashboard')?.scrollIntoView({block:'start'});return true;
 }
 if(id==='label')return click('#woLabelLaunch');
 if(id==='send')return click('#packSlipOpen');
 return false;
}
function mount(el){
 if(host||!el)return;
 host=document.createElement('section');host.id='cfmFactoryMotion';host.setAttribute('aria-label','Live factory floor');
 host.innerHTML='<header class="fm-header"><div><span class="fm-eyebrow">EAGLE FILTRATION / CFM PLANT</span><h3>Factory Floor</h3><div class="fm-subtitle">Tap any station to open its work screen</div></div><div class="fm-actions"><button type="button" class="fm-pause" aria-pressed="false">Pause</button><button type="button" class="fm-replay" aria-label="Replay bag journey">Replay</button></div></header><div class="fm-scene"><svg class="fm-rail" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="fm-rail-base"/><path class="fm-rail-accent"/></svg><div class="fm-stations">'+stages.map(([id,label,color],i)=>'<div class="fm-bay fm-'+id+'" style="--fm-accent:'+color+'"><span class="fm-step">0'+(i+1)+'</span><button type="button" class="fm-machine fm-entry" data-fm-entry="'+id+'" aria-label="Open '+launchText[id]+'" title="Open '+launchText[id]+'">'+art[id]+'<span class="fm-open-arrow" aria-hidden="true">↗</span></button><span class="fm-dock" aria-hidden="true"></span><strong>'+label+'</strong></div>').join('')+'</div><div class="fm-cargo" hidden aria-hidden="true">'+cargo+'</div></div><div class="fm-nav-note" role="status"></div><div class="fm-foot"><div class="fm-story"><span>DEMO JOURNEY</span><strong class="fm-caption">One bag, from cloth to dispatch</strong></div><div class="fm-save"><span class="fm-indicator" data-live="false">Checking saved work</span><span class="fm-saved-text" role="status">Saved quantities are shown separately.</span></div></div>';
 el.after(host);
 scene=host.querySelector('.fm-scene');traveler=host.querySelector('.fm-cargo');track=host.querySelector('.fm-rail-base');
 indicator=host.querySelector('.fm-indicator');caption=host.querySelector('.fm-caption');savedLine=host.querySelector('.fm-saved-text');
 host.querySelector('.fm-stations').addEventListener('click',e=>{const b=e.target.closest('[data-fm-entry]');if(!b)return;const id=b.dataset.fmEntry;const notice=host.querySelector('.fm-nav-note');notice.textContent='';if(!openStation(id))notice.textContent=launchText[id]+' is still loading. Please try again.';});
 tiles=[...host.querySelectorAll('.fm-bay')];pauseButton=host.querySelector('.fm-pause');
 pauseButton.addEventListener('click',()=>{
  manuallyPaused=!manuallyPaused;pauseButton.textContent=manuallyPaused?'Play':'Pause';pauseButton.setAttribute('aria-pressed',String(manuallyPaused));
  if(manuallyPaused){clearTimeout(demoTimer);demoTimer=null;tiles.forEach(t=>t.classList.remove('fm-working'));caption.textContent='Journey paused';}
  else idleSchedule(40);
 });
 host.querySelector('.fm-replay').addEventListener('click',()=>{
  if(reduced.matches){caption.textContent='Reduced motion is on. Follow the numbered workstations.';return;}
  manuallyPaused=false;pauseButton.textContent='Pause';pauseButton.setAttribute('aria-pressed','false');demoPos=-1;idleSchedule(30);
 });
 const reducedChanged=()=>{
  if(reduced.matches){clearTimeout(demoTimer);demoTimer=null;tiles.forEach(t=>t.classList.remove('fm-working'));traveler.hidden=true;shown=-1;caption.textContent='One bag, from cloth to dispatch';}
  else idleSchedule(80);
 };
 reduced.addEventListener?.('change',reducedChanged);
 document.addEventListener('visibilitychange',()=>{dayOpen=!document.hidden;if(dayOpen)idleSchedule(80);else{clearTimeout(demoTimer);demoTimer=null;}});
 if(typeof ResizeObserver==='function')new ResizeObserver(layTrack).observe(scene);
 if(typeof IntersectionObserver==='function')new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)idleSchedule(150);else{clearTimeout(demoTimer);demoTimer=null;}}).observe(host);
 if(ready){indicator.dataset.live='true';indicator.textContent='Watching saved work';}
 window.requestAnimationFrame(()=>{layTrack();idleSchedule(500);});
}
window.CFM_FACTORY_MOTION=Object.freeze({mount,update,unavailable,quantities,compare,openStation});
})();

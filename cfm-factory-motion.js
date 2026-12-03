/* Read-only visual feedback. This module does not save production or dispatch data. */
(function(){
'use strict';
const mobile=navigator.userAgentData?.mobile===true||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const desktop=window.matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)');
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
let host,indicator,msg,tiles=[],baseline=null,ready=false,queue=[],timer=null,preview=false;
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
function reset(){
 clearTimeout(timer);timer=null;queue=[];
 for(const el of tiles)el.classList.remove('fm-playing');
}
function advance(){
 if(mobile||!desktop.matches||!host||timer||!queue.length)return;
 const {i,n,demo}=queue.shift();
 for(const el of tiles)el.classList.remove('fm-playing');
 const tile=tiles[i];tile.getBoundingClientRect();tile.classList.add('fm-playing');
 if(demo)msg.textContent=stages[i][1]+' preview · no data changed';
 else msg.textContent=stages[i][1]+': +'+new Intl.NumberFormat('en-IN').format(n)+' saved Nos.'+(i===6?' · not delivery tracking':'');
 timer=setTimeout(()=>{timer=null;tile.classList.remove('fm-playing');if(!queue.length&&preview){preview=false;msg.textContent='Preview finished · no data changed';}advance();},1150);
}
function update(rows,entries){
 if(mobile||!desktop.matches){baseline=null;return;}
 if(!Array.isArray(rows)){unavailable();return;}
 const now=quantities(rows,entries),analyzable=[...now.values()].some(v=>v.some(n=>n!==null));
 const gains=compare(baseline,now);
 baseline=now;
 ready=analyzable;
 if(host)host.dataset.live=String(ready);
 if(indicator){indicator.dataset.live=String(ready);indicator.textContent=ready?'Watching saved changes':'Saved quantities unavailable';}
 if(!gains.some(Boolean))return;
 if(preview){reset();preview=false;}
 gains.forEach((n,i)=>{if(n)queue.push({i,n,demo:false});});
 advance();
}
function unavailable(){
 baseline=null;ready=false;if(host)host.dataset.live='false';
 if(indicator){indicator.dataset.live='false';indicator.textContent='Live check paused';}
}
function mount(el){
 if(!el||mobile)return;
 desktop.addEventListener?.('change',()=>{if(desktop.matches){if(!host)mount(el);}else{reset();preview=false;baseline=null;}} ,{once:true});
 if(host||!desktop.matches)return;
 host=document.createElement('section');host.id='cfmFactoryMotion';host.setAttribute('aria-label','Live factory flow');
 host.innerHTML='<div class="fm-head"><div><small>CFM PLANT</small><h3>Live Factory Flow</h3></div><span class="fm-indicator" data-live="false">Checking saved data</span><button type="button" class="fm-preview">▶ Preview motion</button></div><div class="fm-grid">'+stages.map(([key,label,color])=>'<div class="fm-tile fm-'+key+'" style="--fm-accent:'+color+'">'+art[key]+'<strong>'+label+'</strong></div>').join('')+'</div><p class="fm-message" role="status">One continuous production flow · Motion follows saved work, not GPS.</p>';
 el.after(host);host.dataset.live=String(ready);
 msg=host.querySelector('.fm-message');indicator=host.querySelector('.fm-indicator');
 tiles=[...host.querySelectorAll('.fm-tile')];
 function startPreview(){
  if(mobile||!desktop.matches||(timer&&!preview))return;
  reset();preview=true;queue=stages.map((_,i)=>({i,demo:true}));advance();
 }
 host.querySelector('.fm-preview').addEventListener('click',startPreview);
 // Explicit preview link only; never starts a demo on a normal ERP visit.
 try{if(new URLSearchParams(window.top.location.search).get('previewMotion')==='1')setTimeout(startPreview,700);}catch(_){}
 if(ready){indicator.dataset.live='true';indicator.textContent='Watching saved changes';}
}
window.CFM_FACTORY_MOTION=Object.freeze({mount,update,unavailable,quantities,compare});
})();

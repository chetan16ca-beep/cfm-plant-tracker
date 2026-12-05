/* Compact Cutting Batch: part logs, verified separately from cloth and bag handoff. */
(function(){
'use strict';
const $=id=>document.getElementById(id), T=x=>String(x??'').trim(), N=x=>T(x).toUpperCase(), A=x=>Array.isArray(x)?x:[];
const esc=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const whole=(v,max)=>Number.isSafeInteger(Number(v))&&Number(v)>0&&Number(v)<=max;
const dim=v=>/^(?:\d{1,5}(?:\.\d{1,4})?|\.\d{1,4})$/.test(T(v))&&Number(v)>0;
const validDate=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const dateIST=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const closed=r=>r?.archived||r?.deliveredMaterial||r?.dispatchDoneAt||['ARCHIVED','CANCELED','CANCELLED','DISPATCHED','CLOSED'].includes(N(r?.status))||N(r?.dispatchStatus)==='DISPATCHED';
const partKey=v=>{const s=N(v).replace(/[^A-Z0-9]/g,'');return ({COLLAR:'COL',BOTTOM:'BOT',FILTER:'DIWAL',WALL:'DIWAL',FIL:'DIWAL',WALL1:'DIWAL1',WALL2:'DIWAL2'})[s]||s;};
const orderIdentity=r=>JSON.stringify([N(r.workNo),N(r.party),N(r.poNo),N(r.description),N(r.eagleCode),N(r.cloth),Number(r.width)||0]);
const sameRoll=r=>['COUNTED','ESTIMATED'].includes(N(r?._physicalReconStatus))&&!['HOLD','BLOCKED','RESERVED','ZERO','CLOSED'].includes(N(r?.status||r?.excelTrackerStatus));
function transition(payload,req,day,at){
 if(!req?.id||!T(req.supervisor)||req.verified!==true)throw Error('Supervisor and physical verification required.');
 if(!Array.isArray(payload?.cutting)||!Array.isArray(payload?.pending)||!Array.isArray(payload?.store))throw Error('Cloud records unavailable.');
 const matches=payload.pending.filter(r=>N(r.workNo)===N(req.workNo));
 if(matches.length!==1||closed(matches[0])||orderIdentity(matches[0])!==req.workIdentity)throw Error('Work Order changed or is closed. Refresh and check.');
 const wo=matches[0],draft=A(req.rows);
 if(!draft.length||draft.length>40)throw Error('Add 1–40 cutting rows.');
 const prepared=draft.map((x,i)=>{
  const date=T(x.date),person=T(x.operator),part=T(x.part),srl=N(x.srl),note=T(x.note),qty=Number(x.qty),layer=Number(x.layer);
  const fail=(s)=>{throw Error('Row '+(i+1)+': '+s)};
  if(!validDate(date)||date>day)fail('Enter the actual cutting date, no future date.');
  if(!person||person.length>90||!part||part.length>32)fail('Enter operator and part name.');
  if(!dim(x.length)||!dim(x.width)||!whole(qty,10000)||!whole(layer,1000))fail('Check Actual L × W, whole part qty and layers.');
  const stock=payload.store.filter(r=>N(r.srlNo)===srl);
  if(stock.length!==1||!sameRoll(stock[0]))fail('Select the full approved SRL number. Hold or unverified rolls are not eligible.');
  const rollWidth=Number(stock[0].width),length=Number(x.length),height=Number(x.width);
  if(!(rollWidth>0)||Math.min(length,height)>rollWidth+0.1)fail('Actual size cannot fit this roll width. Verify cloth and dimensions.');
  return {date,person,part,srl:stock[0].srlNo,note:note.slice(0,500),qty,layer,length,height};
 });
 const fingerprint=JSON.stringify([req.workIdentity,prepared]);
 const prior=payload.cutting.filter(r=>r._batchCutId===req.id);
 if(prior.length){
  if(prior.length===prepared.length&&prior.every(r=>r._batchCutFingerprint===fingerprint))return {count:prior.length,deduplicated:true};
  throw Error('Batch identity conflict. No changes saved.');
 }
 if(payload.cutting.some(r=>r._batchCutFingerprint===fingerprint))throw Error('This exact batch is already saved. Check Cutting history before entering it again.');
 const added=prepared.map((x,i)=>({
  date:x.date,workNo:wo.workNo,party:wo.party||'',description:wo.description||'',cloth:wo.cloth||'',plannedWidth:wo.width||'',
  entryType:'BATCH CUTTING PARTS',srlNo:x.srl,cutQty:x.qty,length:x.length,height:x.height,layer:x.layer,sizeLine:x.part+' | '+x.length+' × '+x.height,
  cuttingBy:x.person,remark:x.note,wastage:false,_redPenPart:x.part,_redPenPendingStock:true,_autoPendingLinked:false,_trackSrl:false,
  _batchCutId:req.id,_batchCutFingerprint:fingerprint,_batchCutRow:i+1,_batchCutCreatedAt:at,_sopSupervisor:T(req.supervisor),_sopVerifiedAt:at
 }));
 payload.cutting=[...payload.cutting,...added];
 return {count:added.length,fingerprint};
}
window.CFM_COMPACT_CUTTING_BATCH={transition};
async function saveRemote(req){
 if(cloudBusy||cloudDirty||!cloudReady)throw Error('Resolve protected local changes / Sync before taking new entries. Draft stays here.');
 cloudBusy=true;
 try{
  const snapshot=await cloudFetch();
  if(!snapshot||!validState(snapshot.payload)||!Number.isSafeInteger(Number(snapshot.version)))throw Error('Cloud unavailable. Draft is still open.');
  const next=clone(snapshot.payload),done=transition(next,req,dateIST(),new Date().toISOString());
  if(done.deduplicated)return {snapshot,count:done.count};
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),19000),version=Number(snapshot.version);let err=null;
  try{
   const reply=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+version,{method:'PATCH',signal:ctrl.signal,headers:{...cloudHeaders(),Prefer:'return=representation','x-cfm-base-version':String(version)},body:JSON.stringify({payload:next,version:version+1,updated_at:new Date().toISOString()})});if(!reply.ok)throw Error('Cloud refused save: '+reply.status);
  }catch(e){err=e;}finally{clearTimeout(timer);}
  const read=await cloudFetch(),records=A(read?.payload?.cutting).filter(r=>r._batchCutId===req.id);
  if(records.length!==done.count||records.some(r=>r._batchCutFingerprint!==done.fingerprint))throw Error(err?.message||'Save not confirmed or another device changed Cloud. Retry the same batch, not a new one.');
  return {snapshot:read,count:records.length};
 }finally{cloudBusy=false;}
}
function mount(){
 const view=$('view-cutting'),old=$('cuttingList'),head=view?.querySelector('.section-head');if(!old||!head||$('cfmCompactCutGrid'))return;
 const panel=document.createElement('section');panel.id='cfmCompactCutGrid';
 panel.innerHTML='<div class="ccgHead"><div><strong>Compact Batch Grid</strong><small>One Work Order · all saved cuts together · add multiple new rows</small></div><button type="button" class="btn btn-sm" id="ccgRefresh">Refresh Cloud</button></div><label for="ccgWork">Work Order</label><div id="ccgPicker"><div class="ccgPickLine"><input id="ccgWork" type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ccgOptions" placeholder="Type Work No., party or product" autocomplete="off"><button type="button" class="btn btn-sm" id="ccgToggle" aria-label="Show Work Orders" aria-expanded="false" tabindex="-1">▾</button></div><div id="ccgOptions" role="listbox" aria-label="Matching Work Orders" hidden></div></div><p id="ccgStatus" role="status">Reading Cloud…</p><div id="ccgHistory"></div><div id="ccgEntry" hidden><h3>Add new cutting rows</h3><small>Part pieces only. Saving these rows will not deduct stock or advance the Work Order. Verify actual meter separately.</small><div class="ccgScroll"><table aria-label="New cutting entries"><thead><tr><th>Date</th><th>Employee</th><th>Part</th><th>Target L × W</th><th>Actual L</th><th>Actual W</th><th>Qty</th><th>Layers</th><th>Full SRL</th><th>Remark</th><th></th></tr></thead><tbody id="ccgRows"></tbody></table></div><datalist id="ccgParts"></datalist><datalist id="ccgRolls"></datalist><button type="button" class="btn btn-sm" id="ccgAdd">+ Add Row</button><label for="ccgSupervisor">Supervisor</label><input id="ccgSupervisor" autocomplete="name"><label class="ccgVerify"><input type="checkbox" id="ccgVerify"> I checked the actual dates, roll, parts and cutting sizes.</label><button type="button" class="btn btn-primary" id="ccgSave">Review &amp; Save Batch</button></div>';
 head.after(panel);
 const legacy=document.createElement('details');legacy.id='ccgLegacy';const summary=document.createElement('summary');summary.textContent='Original Cutting view / single-entry tools';legacy.append(summary);
 for(const item of [...view.children].filter(x=>x!==head&&x!==panel)){legacy.append(item);}
 view.append(legacy);
 const addSingle=head.querySelector('button[onclick*="openCuttingForm"]');if(addSingle)addSingle.textContent='+ Single Cutting';
 const css=document.createElement('style');css.textContent='#cfmCompactCutGrid{margin:12px 0;padding:12px;background:white;border:1px solid #cbd9e7;border-radius:10px;color:#12324e}.ccgHead,.ccgVerify{display:flex;gap:8px;align-items:center;justify-content:space-between}.ccgHead strong{font-size:18px}.ccgHead small{display:block}.ccgScroll{overflow:auto;margin:6px 0 10px}.ccgScroll table{border-collapse:collapse;width:100%;min-width:700px;font-size:12px}.ccgScroll th,.ccgScroll td{border-bottom:1px solid #dfe8f1;padding:6px;text-align:left;vertical-align:top}.ccgScroll th{background:#edf4fa;white-space:nowrap}.ccgScroll input{width:100%;min-width:58px;padding:5px}.ccgScroll input[type=date],.ccgScroll input[data-k=srl]{min-width:125px}.ccgScroll input[data-k=operator]{min-width:95px}.ccgWarn{color:#80510a;font-weight:700}.ccgVerify{justify-content:flex-start;margin:9px 0}.ccgVerify input{width:auto}#ccgSupervisor,#ccgWork{display:block;margin:5px 0 8px;width:min(100%,450px)}#ccgPicker{position:relative;max-width:650px}.ccgPickLine{display:flex;gap:5px;align-items:center}.ccgPickLine #ccgWork{width:100%;margin:5px 0}#ccgOptions{position:absolute;top:100%;left:0;right:0;z-index:20;max-height:260px;overflow:auto;border:1px solid #b9ccdd;border-radius:8px;padding:4px;background:white;box-shadow:0 8px 20px #12324e26}#ccgOptions[hidden]{display:none}#ccgOptions [role=option]{padding:8px;border-radius:4px;font-size:13px;cursor:pointer;overflow-wrap:anywhere}#ccgOptions [aria-selected=true]{background:#e5f0fa}#ccgOptions strong,#ccgOptions small{display:block}#ccgLegacy{margin:8px 0}#ccgLegacy summary{cursor:pointer;color:#234f73}';document.head.append(css);
 const work=$('ccgWork'),body=$('ccgRows'),entry=$('ccgEntry'),status=$('ccgStatus'),verify=$('ccgVerify'),history=$('ccgHistory');
 let snap=null,current='',busy=false,pending=null,loadId=0;
 function displayWO(){
  if(!snap)return;const key=N(work.value).replace(/^(\d+)$/,'CFM-$1'),order=A(snap.payload.pending).find(r=>N(r.workNo)===key);
  const all=A(snap.payload.cutting).filter(r=>N(r.workNo)===key);
  if(key!==current&&body.children.length){
   if(!confirm('Switch Work Order and discard the unsaved grid rows?')){work.value=current;return;}
   body.replaceChildren();verify.checked=false;pending=null;
  }
  current=key;entry.hidden=!order||closed(order);
  if(!key){history.textContent='Choose Work Order to show its saved Cutting rows.';return;}
  if(!order&&!all.length){history.textContent='Work Order not found in Cloud.';return;}
  const target=targetMap(order);
  const sorted=all.slice().sort((a,b)=>T(b.date).localeCompare(T(a.date)));
  const fmtPair=(l,w)=>l!==''&&l!=null&&w!==''&&w!=null?l+' × '+w:'—';
  history.innerHTML='<h3>'+esc(key)+(order?.party?' · '+esc(order.party):'')+'</h3><p>'+sorted.length+' saved entries. Part quantities are not finished bags.</p>'+
   (sorted.length?'<div class="ccgScroll"><table aria-label="Saved cutting entries"><thead><tr><th>Date</th><th>Employee</th><th>Part</th><th>Target L × W</th><th>Actual L × W</th><th>Qty</th><th>SRL</th><th>Stock / note</th></tr></thead><tbody>'+sorted.map(r=>{
    const part=T(r._redPenPart||r._photoPart||r.part||T(r.sizeLine).split('|')[0]), expected=target.get(partKey(part));
    const actual=fmtPair(r.length,r.height),msg=r._redPenPendingStock?'Meter pending':r._stockDeductedAt?'Verified '+T(r._redPenUsedMtr)+' m':'See record';
    return '<tr><td>'+esc(r.date||'—')+'</td><td>'+esc(r.cuttingBy||'—')+'</td><td>'+esc(part||'—')+'</td><td>'+esc(expected||'—')+'</td><td>'+esc(actual)+'</td><td>'+esc(r.cutQty??'—')+'</td><td>'+esc(r.srlNo||'—')+'</td><td>'+esc(msg)+(r.remark?'<details><summary>Note</summary>'+esc(r.remark)+'</details>':'')+'</td></tr>';
   }).join('')+'</tbody></table></div>':'<p>No saved cutting entries yet.</p>');
  const names=new Set([...(window.CFM_TARGET_SIZES?.partsFor(order)||[]),...A(order?.cuttingTargetSizes).map(x=>x.part)]);
  $('ccgParts').innerHTML=[...names].filter(Boolean).map(x=>'<option value="'+esc(x)+'"></option>').join('');
 }
 function targetMap(wo){return new Map(A(wo?.cuttingTargetSizes).map(x=>[partKey(x.part),x.lengthIn+' × '+x.widthIn]));}
 function renderRefs(){
  $('ccgRolls').innerHTML=A(snap.payload.store).filter(sameRoll).map(x=>'<option value="'+esc(x.srlNo)+'">'+esc(x.quality||'')+'</option>').join('');
 }
 async function load(){
  if(busy)return;
  const id=++loadId;status.textContent='Reading Cloud Cutting…';
  try{const s=await cloudFetch();if(id!==loadId)return;if(!s||!validState(s.payload)||!Array.isArray(s.payload.cutting))throw Error('Cloud unavailable');
   snap=s;renderRefs();work.value=current;closePicker();displayWO();status.textContent='Live Cloud · saved entries are read-only in this grid.';
  }catch(_){if(id===loadId)status.textContent='Could not read Cloud. Refresh before relying on the history.';}
 }
 function fields(tr){return Object.fromEntries([...tr.querySelectorAll('[data-k]')].map(x=>[x.dataset.k,x.value]));}
 function add(){
  if(!snap||!current||busy||pending||body.children.length>=40)return;
  const last=body.lastElementChild?fields(body.lastElementChild):{};
  const tr=document.createElement('tr');
  const inp=(k,label,type='text',attrs='')=>'<input data-k="'+k+'" aria-label="'+label+'" type="'+type+'" '+attrs+'>';
  tr.innerHTML='<td>'+inp('date','Cutting date','date')+'</td><td>'+inp('operator','Employee')+'</td><td>'+inp('part','Part','text','list="ccgParts"')+'</td><td data-target>—</td><td>'+inp('length','Actual length in inches','text','inputmode="decimal"')+'</td><td>'+inp('width','Actual width in inches','text','inputmode="decimal"')+'</td><td>'+inp('qty','Part qty','text','inputmode="numeric"')+'</td><td>'+inp('layer','Layers','text','inputmode="numeric"')+'</td><td>'+inp('srl','Full SRL','text','list="ccgRolls"')+'</td><td>'+inp('note','Remark')+'</td><td><button type="button" class="btn btn-sm" data-remove-cut-row aria-label="Remove cutting row">×</button></td>';
  body.append(tr);
  for(const [key,value] of Object.entries({date:last.date||dateIST(),operator:last.operator||'',srl:last.srl||'',layer:'1'}))tr.querySelector('[data-k='+key+']').value=value;
  verify.checked=false;
 }
 body.addEventListener('input',ev=>{
  if(pending||busy)return;
  const tr=ev.target.closest('tr');if(!tr)return;const val=fields(tr),order=A(snap?.payload.pending).find(r=>N(r.workNo)===current);
  const target=targetMap(order).get(partKey(val.part)),actual=val.length&&val.width?Number(val.length)+' × '+Number(val.width):'';
  const td=tr.querySelector('[data-target]');td.textContent=target||'—';td.classList.toggle('ccgWarn',Boolean(target&&actual&&target.split(' × ').map(Number).join(' × ')!==actual));
  verify.checked=false;
 });
 body.addEventListener('click',ev=>{if(!busy&&!pending&&ev.target.closest('[data-remove-cut-row]')){ev.target.closest('tr').remove();verify.checked=false;}});

 const pick=$('ccgPicker'),choices=$('ccgOptions'),toggle=$('ccgToggle');
 let opts=[],focusIndex=-1;
 function focusOn(i,scroll=false){
  if(focusIndex>=0)choices.children[focusIndex]?.setAttribute('aria-selected','false');
  focusIndex=i;const hit=choices.children[i];
  if(i>=0&&hit){hit.setAttribute('aria-selected','true');work.setAttribute('aria-activedescendant',hit.id);if(scroll)hit.scrollIntoView({block:'nearest'});}
  else work.removeAttribute('aria-activedescendant');
 }
 function closePicker(){choices.hidden=true;work.setAttribute('aria-expanded','false');toggle.setAttribute('aria-expanded','false');focusOn(-1);}
 function showPicker(all=false){
  if(!snap||busy||pending)return;
  const rows=new Map();
  for(const r of A(snap.payload.pending))if(T(r.workNo))rows.set(N(r.workNo),r);
  for(const r of A(snap.payload.cutting))if(T(r.workNo)&&!rows.has(N(r.workNo)))rows.set(N(r.workNo),{...r,archived:true});
  const q=all?'':N(work.value);
  const numeric=q.replace(/^CFM[\s-]*/,'');
  const weight=r=>N(r.workNo).replace(/^CFM[\s-]*/,'')===numeric?0:N(r.workNo).includes(q)?1:2;
  opts=[...rows.values()].filter(r=>!q||weight(r)===0||q.split(/\s+/).every(t=>N([r.workNo,r.party,r.description].join(' ')).includes(t)))
   .sort((a,b)=>weight(a)-weight(b)||T(b.workNo).localeCompare(T(a.workNo),undefined,{numeric:true}));
  choices.innerHTML=opts.map((r,i)=>'<div id="ccgChoice'+i+'" role="option" data-ccg-index="'+i+'" aria-selected="false"><strong>'+esc(r.workNo)+'</strong><small>'+esc([r.party,r.description,closed(r)?'History only':''].filter(Boolean).join(' · '))+'</small></div>').join('')||'<small>No matching Work Order in Cloud.</small>';
  focusIndex=-1;choices.hidden=false;choices.scrollTop=0;work.setAttribute('aria-expanded','true');toggle.setAttribute('aria-expanded','true');focusOn(opts.length?0:-1);
 }
 function choose(i){if(!opts[i]||busy||pending)return;work.value=opts[i].workNo;closePicker();displayWO();}
 work.addEventListener('focus',()=>showPicker());
 work.addEventListener('input',()=>showPicker());
 work.addEventListener('keydown',ev=>{
  if(busy||pending||ev.isComposing)return;
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){
   ev.preventDefault();if(choices.hidden){showPicker(true);return;}
   if(opts.length)focusOn(Math.min(opts.length-1,Math.max(0,focusIndex+(ev.key==='ArrowDown'?1:-1))),true);
  }else if(ev.key==='Enter'&&focusIndex>=0&&!choices.hidden){ev.preventDefault();choose(focusIndex);}
  else if(ev.key==='Escape'&&!choices.hidden){ev.preventDefault();closePicker();work.value=current;}
  else if(ev.key==='Tab'&&!choices.hidden){closePicker();work.value=current;}
 });
 toggle.addEventListener('mousedown',e=>e.preventDefault());
 toggle.onclick=()=>{if(!choices.hidden){closePicker();work.value=current;}else{work.focus();showPicker(true);}};
 choices.addEventListener('mousedown',e=>e.preventDefault());
 choices.addEventListener('click',e=>{const r=e.target.closest('[data-ccg-index]');if(r)choose(Number(r.dataset.ccgIndex));});
 document.addEventListener('pointerdown',e=>{if(!pick.contains(e.target)&&!choices.hidden){closePicker();work.value=current;}});

 $('ccgRefresh').onclick=()=>{if(!busy)void load();};
 $('ccgAdd').onclick=add;
 $('ccgSave').onclick=async()=>{
  if(busy)return;
  try{
   if(!pending){
    const wo=A(snap?.payload.pending).find(r=>N(r.workNo)===current),rows=[...body.children].map(fields);
    const req={id:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),workNo:wo?.workNo,workIdentity:wo?orderIdentity(wo):'',supervisor:T($('ccgSupervisor').value),verified:verify.checked,rows};
    if(!wo)throw Error('Select an active Work Order first.');
    transition(clone(snap.payload),req,dateIST(),new Date().toISOString());
    if(!confirm('Confirm Cutting Batch | WO '+wo.workNo+'\n'+rows.length+' new entries · '+rows.reduce((a,r)=>a+Number(r.qty),0)+' part pieces\nOld rows will not be saved again. Stock meters and completed bag qty will not change.'))return;
    pending=req;
   }
   busy=true;work.disabled=true;$('ccgSave').disabled=true;$('ccgAdd').disabled=true;
   for(const el of entry.querySelectorAll('input, [data-remove-cut-row]'))el.disabled=true;
   status.textContent='Saving batch to Cloud…';
   const result=await saveRemote(pending);
   snap=result.snapshot;pending=null;body.replaceChildren();verify.checked=false;renderRefs();displayWO();
   status.textContent='Cloud saved: '+result.count+' cutting rows. Verify actual meter separately; no automatic stock or bag-count change.';
   try{if(!cloudDirty)void cloudPoll();}catch(_){}
  }catch(e){
   status.textContent=e.message||String(e);
   if(pending&&/before taking new entries|Work Order changed|already saved|identity conflict/.test(status.textContent))pending=null;
  }finally{
   busy=false;$('ccgSave').disabled=false;$('ccgSave').textContent=pending?'Retry same batch / verify':'Review & Save Batch';
   work.disabled=!!pending;$('ccgAdd').disabled=!!pending;for(const el of entry.querySelectorAll('input,[data-remove-cut-row]'))el.disabled=!!pending;
  }
 };
 new MutationObserver(()=>{if(view.classList.contains('active'))void load();}).observe(view,{attributes:true,attributeFilter:['class']});
 if(view.classList.contains('active'))void load();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();

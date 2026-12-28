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
const modes=['ADDITIONAL CUTTING','ORDER + FIRST CUTTING'];
const isFilterPress=r=>/FILTER\s*PRESS/i.test([r?.actualProductType,r?.productType,r?.description,r?.description2].join(' '))||/^EFPPL-4\d{3}-FPC/i.test(T(r?.itemCode));
const running=(l,w,q,width,wo)=>Number(l)*Number(w)*Number(q)*(isFilterPress(wo)?2:1)/Number(width)/39.5;
const orderIdentity=r=>JSON.stringify([N(r.workNo),N(r.party),N(r.poNo),N(r.description),N(r.eagleCode),N(r.cloth),Number(r.width)||0]);
const unavailableRollStates=new Set(['HOLD','BLOCKED','RESERVED','ZERO','CLOSED','ARCHIVED','CANCELLED','CANCELED']);
const rollState=r=>[N(r?.status),N(r?.excelTrackerStatus)].find(x=>unavailableRollStates.has(x))||N(r?.status||r?.excelTrackerStatus);
const shortSerial=s=>/^\d{1,12}$/.test(T(s))?T(s).replace(/^0+(?=\d)/,''):'';
function resolveRoll(input,payload){
 const token=N(input);
 if(!token)return {row:null,usable:false,reason:''};
 const digit=shortSerial(token);
 const hits=A(payload?.store).filter(r=>{
  const key=N(r?.srlNo);
  if(!digit)return key===token;
  // Match the complete numeric suffix, never a partial substring.
  const suffix=key.match(/(?:^|[\/\-])(\d{1,12})$/)?.[1];
  return !!suffix&&shortSerial(suffix)===digit;
 });
 if(!hits.length)return {row:null,usable:false,reason:'SRL not found in Store'};
 if(hits.length!==1)return {row:null,usable:false,reason:'More than one matching roll. Enter its full SRL',matches:hits.slice(0,5).map(x=>T(x.srlNo))};
 const row=hits[0],state=rollState(row),recon=N(row._physicalReconStatus),width=dim(row.width)?Number(row.width):null;
 let balance=null;
 if(['COUNTED','ESTIMATED'].includes(recon)&&typeof srlBalance==='function')try{
  const m=srlBalance(row,payload);if(Number.isFinite(m)&&m>=0)balance=m;
 }catch(_){}
 const reason=unavailableRollStates.has(state)?state:recon==='NOT_PHYSICAL'?'NOT PHYSICAL':
  recon==='METER_PENDING'?'MTR PENDING':!['COUNTED','ESTIMATED'].includes(recon)?'Stock not verified':
  !width?'Roll width missing':balance===0?'ZERO BALANCE':'';
 return {row,width,balance,state:state||'OPEN',estimated:recon==='ESTIMATED',usable:!reason,reason};
}
function transition(payload,req,day,at){
 if(!req?.id)throw Error('Batch identity required.');
 if(!Array.isArray(payload?.cutting)||!Array.isArray(payload?.pending)||!Array.isArray(payload?.store))throw Error('Cloud records unavailable.');
 const matches=payload.pending.filter(r=>N(r.workNo)===N(req.workNo));
 if(matches.length!==1||closed(matches[0])||orderIdentity(matches[0])!==req.workIdentity)throw Error('Work Order changed or is closed. Refresh and check.');
 const wo=matches[0],draft=A(req.rows),mode=modes.includes(req.mode)?req.mode:modes[0];
 if(!draft.length||draft.length>40)throw Error('Add 1–40 cutting rows.');
 const prepared=draft.map((x,i)=>{
  const date=T(x.date),person=T(x.operator),part=T(x.part),srl=N(x.srl),note=T(x.note),qty=Number(x.qty),layer=Number(x.layer);
  const fail=(s)=>{throw Error('Row '+(i+1)+': '+s)};
  if(!validDate(date)||date>day)fail('Enter the actual cutting date, no future date.');
  if(person.length>90||!part||part.length>32)fail('Enter part name.');
  if(!whole(qty,10000)||!whole(layer,1000))fail('Enter whole part qty and layers.');
  if((T(x.length)&&!dim(x.length))||(T(x.width)&&!dim(x.width)))fail('Check entered dimensions.');
  const hit=resolveRoll(srl,payload);
  
  const rollWidth=hit.width,length=dim(x.length)?Number(x.length):null,height=dim(x.width)?Number(x.width):null;
  const usable=hit.usable&&length&&height&&rollWidth>0&&Math.min(length,height)<=rollWidth+0.1;
  if(x.close===true&&!usable)fail('CLOSE needs an exact usable SRL and actual dimensions.');
  return {date,person,part,srl:usable?hit.row.srlNo:'',...(x.close===true?{close:true}:{}),note:[note,srl&&!usable?'SRL review: '+srl:'',!length||!height?'Dimensions pending':''].filter(Boolean).join(' | ').slice(0,500),qty,layer,length,height};
 });
 for(let i=0;i<prepared.length;i++){if(prepared[i].close&&prepared.slice(i+1).some(x=>N(x.srl)===N(prepared[i].srl)))throw Error('Mark CLOSE only on the last cutting line for the same SRL.');}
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
  _cutQtyUnit:'PIECES',...(x.close?{_rollCloseRequested:true}:{}),_manualCutType:mode,_photoSRLReviewRequired:!x.srl,
  _estimatedUsedMtr:x.srl?Number(running(x.length,x.height,x.qty,payload.store.find(r=>N(r.srlNo)===N(x.srl)).width,wo).toFixed(6)):null,
  _batchCutId:req.id,_batchCutFingerprint:fingerprint,_batchCutRow:i+1,_batchCutCreatedAt:at,_sopSupervisor:T(req.supervisor),_sopVerifiedAt:req.verified===true&&T(req.supervisor)?at:null
 }));
 payload.cutting=[...payload.cutting,...added];
 return {count:added.length,fingerprint};
}
window.CFM_COMPACT_CUTTING_BATCH={transition,running,resolveRoll};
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
   const reply=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+version,{method:'PATCH',signal:ctrl.signal,headers:{...cloudHeaders(),Prefer:'return=representation','x-cfm-base-version':String(version)},body:JSON.stringify({payload:next,version:version+1,updated_at:new Date().toISOString()})});if(!reply.ok)throw Error('Cloud refused save: '+reply.status+' '+(await reply.text()).slice(0,400));
  }catch(e){err=e;}finally{clearTimeout(timer);}
  const read=await cloudFetch(),records=A(read?.payload?.cutting).filter(r=>r._batchCutId===req.id);
  if(records.length!==done.count||records.some(r=>r._batchCutFingerprint!==done.fingerprint))throw Error(err?.message||'Save not confirmed or another device changed Cloud. Retry the same batch, not a new one.');
  return {snapshot:read,count:records.length};
 }finally{cloudBusy=false;}
}
function mount(){
 const view=$('view-cutting'),old=$('cuttingList'),head=view?.querySelector('.section-head');if(!old||!head||$('cfmCompactCutGrid'))return;
 const panel=document.createElement('section');panel.id='cfmCompactCutGrid';
 panel.innerHTML=`<div class="ccgHead"><div><small>CFM PLANT ERP / CUTTING</small><strong>Add Cutting Entry</strong></div><button type="button" class="btn btn-sm" id="ccgRefresh">Refresh Cloud</button></div>
 <div class="ccgTop">
  <div><label for="ccgWork">Work Order · Search or select</label><div id="ccgPicker"><div class="ccgPickLine"><input id="ccgWork" type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ccgOptions" placeholder="Type Work No., party or product" autocomplete="off"><button type="button" class="btn btn-sm" id="ccgToggle" aria-label="Show Work Orders" aria-expanded="false" tabindex="-1">▾</button></div><div id="ccgOptions" role="listbox" aria-label="Matching Work Orders" hidden></div></div></div>
  <div><label for="ccgDate">Cut date</label><input id="ccgDate" type="date"></div><div><label for="ccgMode">Entry type</label><select id="ccgMode"><option value="ADDITIONAL CUTTING">Additional Cutting</option><option value="ORDER + FIRST CUTTING">Order + First Cutting</option></select></div>
  <div><label for="ccgOperator">Default operator</label><input id="ccgOperator" autocomplete="off" placeholder="Enter operator"></div>
 </div>
 <p id="ccgStatus" role="status">Reading Cloud…</p><div id="ccgSummary" hidden></div>
 <div id="ccgEntry" hidden><h3>B &nbsp; CUTTING REGISTER</h3><small>Type a short SRL number (e.g. 299) or the full SRL. Tick Roll CLOSE only on the last line if physically empty. Actual MTR must be verified before stock closes.</small>
 <div class="ccgScroll"><table aria-label="New cutting entries"><thead><tr><th>Line</th><th>Part / Operation</th><th>SRL / Roll No.</th><th>Roll W (in)</th><th>Target L × W (in)</th><th>Actual L × W (in)</th><th>Cut Pcs</th><th>Used Mtr</th><th>Roll CLOSE ✓</th><th>Cut By / Remark</th><th></th></tr></thead><tbody id="ccgRows"></tbody></table></div>
 <datalist id="ccgParts"></datalist><datalist id="ccgRolls"></datalist>
 <div class="ccgBetween"><button type="button" class="btn btn-sm" id="ccgAdd">+ Add Row</button><strong id="ccgTotal" aria-live="polite"></strong></div>
 <p>No SRL? Save the cutting details. Stock will stay on hold.</p>
 <div class="ccgFooter"><div><label for="ccgSupervisor">Supervisor (optional)</label><input id="ccgSupervisor" autocomplete="name"><label class="ccgVerify"><input type="checkbox" id="ccgVerify"> I checked these cutting details (optional).</label></div><button type="button" class="btn btn-primary" id="ccgSave">Review &amp; Save Batch</button></div></div>
 <details id="ccgSaved"><summary>Saved cutting history</summary><div id="ccgHistory"></div></details>`;
 head.after(panel);
 const legacy=document.createElement('details');legacy.id='ccgLegacy';const summary=document.createElement('summary');summary.textContent='Original Cutting view / single-entry tools';legacy.append(summary);
 for(const item of [...view.children].filter(x=>x!==head&&x!==panel)){legacy.append(item);}
 view.append(legacy);
 const addSingle=head.querySelector('button[onclick*="openCuttingForm"]');if(addSingle)addSingle.textContent='+ Add Cutting Entry';
 const originalOpen=window.openCuttingForm;
 if(typeof originalOpen==='function'){
  const legacyEntry=document.createElement('button');legacyEntry.type='button';legacyEntry.className='btn btn-sm';legacyEntry.textContent='Open original single-entry form';legacyEntry.onclick=()=>originalOpen.call(window);legacy.insertBefore(legacyEntry,summary.nextSibling);
  window.openCuttingForm=function(i=null,preset=null){
   if(i!=null)return originalOpen.apply(this,arguments);
   if(typeof showView==='function')showView('cutting');
   if(preset?.workNo){work.value=preset.workNo;if(snap)displayWO();else queued=preset.workNo;}
   panel.scrollIntoView({block:'start'});work.focus();
  };
 }
 if(addSingle){addSingle.removeAttribute('onclick');addSingle.onclick=()=>{panel.scrollIntoView({block:'start'});work.focus();};}
 const css=document.createElement('style');css.textContent='#cfmCompactCutGrid{margin:12px 0;padding:12px;background:white;border:1px solid #cbd9e7;border-radius:10px;color:#12324e}.ccgHead,.ccgVerify{display:flex;gap:8px;align-items:center;justify-content:space-between}.ccgHead strong{font-size:18px}.ccgHead small{display:block}.ccgScroll{overflow:auto;margin:6px 0 10px}.ccgScroll table{border-collapse:collapse;width:100%;min-width:700px;font-size:12px}.ccgScroll th,.ccgScroll td{border-bottom:1px solid #dfe8f1;padding:6px;text-align:left;vertical-align:top}.ccgScroll th{background:#edf4fa;white-space:nowrap}.ccgScroll input{width:100%;min-width:58px;padding:5px}.ccgScroll input[type=date],.ccgScroll input[data-k=srl]{min-width:125px}.ccgScroll input[data-k=operator]{min-width:95px}.ccgWarn{color:#80510a;font-weight:700}.ccgVerify{justify-content:flex-start;margin:9px 0}.ccgVerify input{width:auto}#ccgSupervisor,#ccgWork{display:block;margin:5px 0 8px;width:min(100%,450px)}#ccgPicker{position:relative;max-width:650px}.ccgPickLine{display:flex;gap:5px;align-items:center}.ccgPickLine #ccgWork{width:100%;margin:5px 0}#ccgOptions{position:absolute;top:100%;left:0;right:0;z-index:20;max-height:260px;overflow:auto;border:1px solid #b9ccdd;border-radius:8px;padding:4px;background:white;box-shadow:0 8px 20px #12324e26}#ccgOptions[hidden]{display:none}#ccgOptions [role=option]{padding:8px;border-radius:4px;font-size:13px;cursor:pointer;overflow-wrap:anywhere}#ccgOptions [aria-selected=true]{background:#e5f0fa}#ccgOptions strong,#ccgOptions small{display:block}#ccgLegacy{margin:8px 0}#ccgLegacy summary{cursor:pointer;color:#234f73}';document.head.append(css);
 const extra=document.createElement('style');extra.textContent=`
 #cfmCompactCutGrid{padding:0 16px 16px;scroll-margin-top:65px}
 .ccgHead{background:#122437;color:white;padding:15px 16px;margin:0 -16px 14px;border-radius:9px 9px 0 0}.ccgHead small{color:#c7dbe8}.ccgHead strong{font-size:23px}
 .ccgTop{display:grid;grid-template-columns:minmax(210px,2fr) repeat(3,minmax(130px,1fr));gap:11px;align-items:start}
 .ccgTop label{display:block;margin-bottom:4px}.ccgTop input,.ccgTop select{width:100%;box-sizing:border-box;margin:0;min-height:37px}.ccgTop .ccgPickLine #ccgWork{margin:0}
 #ccgSummary h3,#ccgEntry h3{margin:13px 0 6px;color:#122437}.ccgOrder{display:grid;grid-template-columns:2fr 1.2fr .7fr .7fr .7fr 1fr;gap:10px;background:#eef3f7;border:1px solid #d3dce6;padding:10px;border-radius:7px}.ccgOrder span{display:block;font-size:11px;color:#53667a}.ccgOrder b{overflow-wrap:anywhere}
 #ccgEntry .ccgScroll th{background:#122437;color:white}.ccgScroll tr:nth-child(odd) td{background:#f7f9fc}
 #ccgEntry .ccgScroll input{box-sizing:border-box}.ccgDims{display:flex;align-items:center;gap:4px}.ccgDims input{width:64px;color:#922e26}
 .ccgDerived{font-weight:700;color:#096d68;white-space:nowrap}.ccgBetween,.ccgFooter{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.ccgFooter{border-top:1px solid #dce3e9;padding:8px 0}.ccgFooter label{margin:4px 0}#ccgSaved{padding-top:8px}#ccgSaved summary{cursor:pointer}#ccgRows input[data-k=part]{min-width:114px}
 .ccgRollMeta{display:block;margin-top:4px;min-width:132px;max-width:265px;font:600 11px/1.4 system-ui;color:#245366;overflow-wrap:anywhere}.ccgRollMeta.ccgWarn{color:#8b2d19}.ccgRollMeta:empty{display:none}
 @media(max-width:760px){.ccgTop,.ccgOrder{grid-template-columns:repeat(2,minmax(0,1fr))}.ccgTop>div:first-child{grid-column:span 2}}
 `;document.head.append(extra);
 const work=$('ccgWork'),body=$('ccgRows'),entry=$('ccgEntry'),status=$('ccgStatus'),verify=$('ccgVerify'),history=$('ccgHistory');
 let snap=null,current='',busy=false,pending=null,loadId=0,queued='';
 $('ccgDate').value=dateIST();
 function displayWO(){
  if(!snap)return;const key=N(work.value).replace(/^(\d+)$/,'CFM-$1'),order=A(snap.payload.pending).find(r=>N(r.workNo)===key);
  const all=A(snap.payload.cutting).filter(r=>N(r.workNo)===key);
  const switched=key!==current;
  if(switched&&[...body.children].some(isFilled)){
   if(!confirm('Switch Work Order and discard the unsaved grid rows?')){work.value=current;return;}
  }
  if(switched){body.replaceChildren();verify.checked=false;pending=null;}
  current=key;entry.hidden=!order||closed(order);
  const sum=$('ccgSummary');sum.hidden=!order;
  if(order){const remaining=Math.max(0,(Number(order.orderQty)||0)-(Number(order.cutQty)||0));sum.innerHTML='<h3>A &nbsp; WORK ORDER SUMMARY</h3><div class="ccgOrder">'+
   [['Party / Product',[order.party,order.description].filter(Boolean).join(' / ')],['EFPPL Code',order.itemCode||order.eagleCode],['Cloth',order.cloth],['Order Qty',order.orderQty],['Prev. Cut',order.cutQty],['Cutting Balance',remaining]].map(([k,v])=>'<div><span>'+esc(k)+'</span><b>'+esc(v??'—')+'</b></div>').join('')+'</div>';}
  if(entry.hidden)updatePreview();
  if(!key){history.textContent='Choose Work Order to show its saved Cutting rows.';return;}
  if(!order&&!all.length){history.textContent='Work Order not found in Cloud.';return;}
  const target=targetMap(order);
  const sorted=all.slice().sort((a,b)=>T(b.date).localeCompare(T(a.date)));
  const fmtPair=(l,w)=>l!==''&&l!=null&&w!==''&&w!=null?l+' × '+w:'—';
  history.innerHTML='<h3>'+esc(key)+(order?.party?' · '+esc(order.party):'')+'</h3><p>'+sorted.length+' saved entries. Part quantities are not finished bags.</p>'+
   (sorted.length?'<div class="ccgScroll"><table aria-label="Saved cutting entries"><thead><tr><th>Date</th><th>Employee</th><th>Part</th><th>Target L × W</th><th>Actual L × W</th><th>Qty</th><th>SRL</th><th>Roll CLOSE</th><th>Stock / note</th></tr></thead><tbody>'+sorted.map(r=>{
    const part=T(r._redPenPart||r._photoPart||r.part||T(r.sizeLine).split('|')[0]), expected=target.get(partKey(part));
    const actual=fmtPair(r.length,r.height),msg=r._redPenPendingStock?'Meter pending':r._stockDeductedAt?'Verified '+T(r._redPenUsedMtr)+' m':'See record';
    return '<tr><td>'+esc(r.date||'—')+'</td><td>'+esc(r.cuttingBy||'—')+'</td><td>'+esc(part||'—')+'</td><td>'+esc(expected||'—')+'</td><td>'+esc(actual)+'</td><td>'+esc(r.cutQty??'—')+'</td><td>'+esc(r.srlNo||'—')+'</td><td>'+esc(r._rollCloseV1?'CLOSED · Short '+Number(r._rollCloseV1.shortageMtr||0).toFixed(2)+' m':r._rollCloseRequested?'Close marked · meter verify':'—')+'</td><td>'+esc(msg)+(r.remark?'<details><summary>Note</summary>'+esc(r.remark)+'</details>':'')+'</td></tr>';
   }).join('')+'</tbody></table></div>':'<p>No saved cutting entries yet.</p>');
  if(order&&sorted.length&&window.CFM_CUTTING_COMPLETION_FORM){
   const pdf=document.createElement('button');pdf.type='button';pdf.className='btn btn-sm';pdf.textContent='Eagle Cutting PDF (saved)';
   pdf.onclick=async()=>{try{await window.CFM_CUTTING_COMPLETION_FORM.fromHistory(key)}catch(e){alert(e.message||String(e))}};
   history.prepend(pdf);
  }
  const names=new Set([...(window.CFM_TARGET_SIZES?.partsFor(order)||[]),...A(order?.cuttingTargetSizes).map(x=>x.part)]);
  const parts=[...new Map([...names].filter(Boolean).map(x=>[partKey(x),x])).values()];
  $('ccgParts').innerHTML=parts.map(x=>'<option value="'+esc(x)+'"></option>').join('');
  if(!entry.hidden&&!body.children.length)for(const part of (parts.length?parts.slice(0,40):['']))add(part);
  updatePreview();
 }
 function targetMap(wo){return new Map(A(wo?.cuttingTargetSizes).map(x=>[partKey(x.part),x.lengthIn+' × '+x.widthIn]));}
 function renderRefs(){
  $('ccgRolls').innerHTML=A(snap.payload.store).filter(x=>resolveRoll(x.srlNo,snap.payload).usable).map(x=>'<option value="'+esc(x.srlNo)+'">'+esc(x.quality||'')+'</option>').join('');
 }
 async function load(){
  if(busy)return;
  const id=++loadId;status.textContent='Reading Cloud Cutting…';
  try{const s=await cloudFetch();if(id!==loadId)return;if(!s||!validState(s.payload)||!Array.isArray(s.payload.cutting))throw Error('Cloud unavailable');
   snap=s;renderRefs();work.value=queued||current;queued='';closePicker();displayWO();status.textContent='Live Cloud · saved entries are read-only in this grid.';
  }catch(_){if(id===loadId)status.textContent='Could not read Cloud. Refresh before relying on the history.';}
 }
 function fields(tr){return {date:$('ccgDate').value,operator:T(tr.querySelector('[data-k=operator]').value)||$('ccgOperator').value,layer:'1',...Object.fromEntries([...tr.querySelectorAll('[data-k]:not([data-k=operator])')].map(x=>[x.dataset.k,x.type==='checkbox'?x.checked:x.value]))};}
 function isFilled(tr){return tr.querySelector('[data-k=close]')?.checked||['qty','length','width','srl','note'].some(k=>T(tr.querySelector('[data-k="'+k+'"]')?.value));}
 function updatePreview(){
  const wo=A(snap?.payload.pending).find(r=>N(r.workNo)===current),map=targetMap(wo);
  let total=0,missing=0,shown=0;
  [...body.children].forEach((tr,i)=>{
   const f=fields(tr),target=map.get(partKey(f.part)),actual=dim(f.length)&&dim(f.width)?Number(f.length)+' × '+Number(f.width):'';
   const hit=resolveRoll(f.srl,snap?.payload),width=hit.width||0;
   const meta=tr.querySelector('[data-roll-meta]');
   const details=hit.row?[hit.row.srlNo,T(hit.row.quality||hit.row.cloth),T(hit.row.supplier),
     hit.usable?(hit.estimated?'ESTIMATED OPEN':hit.state):hit.reason,
     hit.usable&&hit.balance!=null?(hit.estimated?'Est. balance ':'Balance ')+hit.balance.toFixed(2)+' running m':'',
     hit.usable?'':'Do not use for new cutting'].filter(Boolean):[hit.reason,...A(hit.matches)].filter(Boolean);
   const hint=details.join(' · ');
   if(meta.textContent!==hint)meta.textContent=hint;
   meta.classList.toggle('ccgWarn',!!T(f.srl)&&!hit.usable);
   const input=tr.querySelector('[data-k=srl]');
   if(T(f.srl)&&!hit.usable)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
   tr.querySelector('[data-line]').textContent=String(i+1).padStart(2,'0');
   tr.querySelector('[data-width]').textContent=width>0?width+'″':'—';
   const td=tr.querySelector('[data-target]');td.textContent=target||'—';td.classList.toggle('ccgWarn',!!(target&&actual&&target.split(' × ').map(Number).join(' × ')!==actual));
   const m=hit.usable&&width>0&&actual&&Math.min(Number(f.length),Number(f.width))<=width+0.1&&whole(f.qty,10000)?running(f.length,f.width,f.qty,width,wo):null;
   tr.querySelector('[data-meter]').textContent=m==null?'—':m.toFixed(2);
   if(m!=null){total+=m;shown++;}else if(isFilled(tr))missing++;
  });
  $('ccgTotal').textContent=(shown?'Estimated total: '+total.toFixed(2)+' running m'+(isFilterPress(wo)?' · Filter Press ×2':''):'')+(missing?(shown?' · ':'')+missing+' row(s) without meter':'');
 }
 function add(part=''){
  if(!snap||!current||busy||pending||body.children.length>=40)return;
  const tr=document.createElement('tr');
  const inp=(k,label,attrs='')=>'<input data-k="'+k+'" aria-label="'+label+'" '+attrs+'>';
  tr.innerHTML='<td data-line></td><td>'+inp('part','Part / Operation','list="ccgParts"')+'</td><td>'+inp('srl','Short or full SRL','list="ccgRolls" placeholder="Enter SRL no." autocomplete="off"')+'<small class="ccgRollMeta" data-roll-meta aria-live="polite"></small></td><td class="ccgDerived" data-width>—</td><td data-target>—</td><td><div class="ccgDims">'+inp('length','Actual length in inches','inputmode="decimal" placeholder="L"')+' × '+inp('width','Actual width in inches','inputmode="decimal" placeholder="W"')+'</div></td><td>'+inp('qty','Cut pieces','inputmode="numeric"')+'</td><td class="ccgDerived" data-meter>—</td><td><input type="checkbox" data-k="close" aria-label="Roll physically empty after this line" title="Tick only the last cutting line if physically empty"></td><td>'+inp('operator','Cut by','placeholder="Default operator"')+inp('note','Remark','placeholder="Remark"')+'</td><td><button type="button" class="btn btn-sm" data-remove-cut-row aria-label="Remove cutting row">×</button></td>';
  body.append(tr);tr.querySelector('[data-k=part]').value=part;verify.checked=false;updatePreview();
 }
 body.addEventListener('input',()=>{if(!pending&&!busy){updatePreview();verify.checked=false;}});
 function commitSRL(input){
  if(pending||busy||input.dataset.k!=='srl')return;
  const hit=resolveRoll(input.value,snap?.payload);
  // Never expand on input: 29 might be the start of 299. Details update live.
  if(shortSerial(input.value)&&hit.usable)input.value=hit.row.srlNo;
  updatePreview();
 }
 body.addEventListener('change',ev=>commitSRL(ev.target));
 body.addEventListener('keydown',ev=>{
  if(ev.key!=='Enter'||ev.isComposing||ev.target.dataset.k!=='srl')return;
  ev.preventDefault();commitSRL(ev.target);
  if(resolveRoll(ev.target.value,snap?.payload).usable)ev.target.closest('tr').querySelector('[data-k=length]').focus();
 });
 body.addEventListener('click',ev=>{if(!busy&&!pending&&ev.target.closest('[data-remove-cut-row]')){ev.target.closest('tr').remove();verify.checked=false;updatePreview();}});
 for(const id of ['ccgDate','ccgOperator','ccgMode'])$(id).addEventListener('input',()=>{if(!busy&&!pending)verify.checked=false;});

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
 $('ccgAdd').onclick=()=>add();
 $('ccgSave').onclick=async()=>{
  if(busy)return;
  try{
   if(!pending){
    const wo=A(snap?.payload.pending).find(r=>N(r.workNo)===current),rows=[...body.children].filter(isFilled).map(fields);
    const req={id:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),workNo:wo?.workNo,workIdentity:wo?orderIdentity(wo):'',supervisor:T($('ccgSupervisor').value),verified:verify.checked,mode:$('ccgMode').value,rows};
    if(!wo)throw Error('Select an active Work Order first.');
    transition(clone(snap.payload),req,dateIST(),new Date().toISOString());
    if(!confirm('Confirm Cutting Batch | WO '+wo.workNo+'\n'+rows.length+' new entries · '+rows.reduce((a,r)=>a+Number(r.qty),0)+' part pieces\nOld rows will not be saved again. Stock meters and completed bag qty will not change.'))return;
    pending=req;
   }
   busy=true;work.disabled=true;$('ccgSave').disabled=true;$('ccgAdd').disabled=true;
   for(const el of panel.querySelectorAll('input, select, [data-remove-cut-row]'))el.disabled=true;
   status.textContent='Saving batch to Cloud…';
   const savedRequest=pending;const result=await saveRemote(savedRequest);
   snap=result.snapshot;pending=null;body.replaceChildren();verify.checked=false;renderRefs();displayWO();
   status.textContent='Cloud saved: '+result.count+' cutting rows. Verify actual meter separately; no automatic stock or bag-count change.';
   // A PDF presentation error never changes or retries the verified cutting save.
   try{window.CFM_CUTTING_COMPLETION_FORM?.present(result.snapshot,savedRequest.workNo,{batch:savedRequest.id});}catch(e){status.textContent+=' PDF preview unavailable; use saved history.';}

   try{if(!cloudDirty)void cloudPoll();}catch(_){}
  }catch(e){
   status.textContent=e.message||String(e);
   window.alert('Cutting not confirmed: '+status.textContent+'\nYour rows are retained. Do not create a duplicate batch.');
   if(pending&&/before taking new entries|Work Order changed|already saved|identity conflict/.test(status.textContent))pending=null;
  }finally{
   busy=false;$('ccgSave').disabled=false;$('ccgSave').textContent=pending?'Retry same batch / verify':'Review & Save Batch';
   work.disabled=!!pending;$('ccgAdd').disabled=!!pending;for(const el of panel.querySelectorAll('input,select,[data-remove-cut-row]'))el.disabled=!!pending;
   if(!pending&&!body.children.length&&current&&!entry.hidden)displayWO();
  }
 };
 new MutationObserver(()=>{if(view.classList.contains('active'))void load();}).observe(view,{attributes:true,attributeFilter:['class']});
 if(view.classList.contains('active'))void load();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();


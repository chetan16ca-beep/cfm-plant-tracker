/* Approved cutting dimensions, published from explicitly reviewed, Cloud-saved Fast Work Orders. */
(function(global){
'use strict';
const text=x=>String(x??'').trim();
const norm=x=>text(x).replace(/\s+/g,' ').toUpperCase();
const party=x=>{const s=norm(x);return /^(ALIVUS|ALIVUS LIFE SCIENCES?(?: (?:PVT )?(?:LTD|LIMITED))?)$/.test(s)?'ALIVUS LIFE SCIENCES':s};
const ignored=o=>!o||/^(?:CFM-)?75[56]$/i.test(text(o.workNo))||o.dummy===true||o.isDummy===true||['CANCELLED','CANCELED','DUMMY','DELETED'].includes(norm(o.status));
function key(o){
 const code=norm(o?.eagleCode), customer=party(o?.party), raw=norm(o?.description);
 const matches=raw.match(/^(\d{5,12})\s*[-:]?\s+(?=\S)/), desc=matches?raw.slice(matches[0].length):raw;
 const extra=norm(o?.description2).split('|').map(s=>s.trim()).filter(s=>s&&!/^BUYER PO CODE\s*:/i.test(s)).join(' | ');
 const buyer=norm(o?.buyerItemCode||o?.partyProductCode||matches?.[1]);
 const cloth=norm(o?.cloth),width=Number(o?.width);
 if(!code||!customer||!desc||!cloth||!Number.isFinite(width)||width<=0)return '';
 if(o?.buyerItemCode&&matches&&norm(o.buyerItemCode)!==matches[1])return '';
 return JSON.stringify([code,customer,buyer,desc,extra,cloth,width]);
}
function validRows(raw){
 try{
  const rows=global.CFM_TARGET_SIZES?.normalizeRows(raw,{strict:true})||[];
  return Array.isArray(raw)&&rows.length===raw.length&&new Set(rows.map(x=>norm(x.part))).size===rows.length?rows:[];
 }catch(_){return []}
}
const signature=rows=>JSON.stringify(rows.map(x=>[norm(x.part),Number(x.lengthIn),Number(x.widthIn)]).sort((a,b)=>a[0].localeCompare(b[0])));
function makeApproval(o,raw,ref){
 const rows=validRows(raw), k=key(o), reference=text(ref);
 if(!k)throw Error('To approve Master sizes, enter the exact Eagle Code, product, cloth and roll width.');
 if(!rows.length)throw Error('To approve Master sizes, enter all required parts and their Length × Width in inches.');
 if(reference.length<2||reference.length>120)throw Error('Enter the approved drawing or measurement reference (2–120 characters).');
 return {v:1,key:k,reference,signature:signature(rows)};
}
function build(history){
 const grouped=new Map(),invalid=new Set();
 for(const o of Array.isArray(history)?history:[]){
  const a=o?.cuttingMasterApproval;
  if(a?.v!==1||ignored(o)||!o.workNo)continue;
  const k=key(o),rows=validRows(o.cuttingTargetSizes);
  if(!k||a.key!==k||!rows.length||a.signature!==signature(rows)||text(a.reference).length<2||text(a.reference).length>120){
   if(typeof a.key==='string'&&a.key)invalid.add(a.key);
   if(k)invalid.add(k);
   continue;
  }
  if(!grouped.has(k))grouped.set(k,[]);
  grouped.get(k).push({workNo:text(o.workNo),code:text(o.eagleCode),customer:text(o.party),product:text(o.description),rows,reference:text(a.reference),signature:a.signature});
 }
 const result=new Map();
 for(const [k,list] of grouped){
  list.sort((a,b)=>b.workNo.localeCompare(a.workNo,'en',{numeric:true}));
  result.set(k,invalid.has(k)||new Set(list.map(x=>x.signature)).size>1
   ?{...list[0],status:'conflict',workNos:list.map(x=>x.workNo)}
   :{...list[0],status:'ready'});
 }
 for(const k of invalid)if(!result.has(k))result.set(k,{status:'conflict',workNos:[]});
 return result;
}
function missing(history,master){
 return (Array.isArray(history)?history:[]).filter(o=>{
  if(ignored(o)||o.archived||o.dispatchDoneAt||norm(o.dispatchStatus)==='DISPATCHED'||norm(o.status)!=='PENDING')return false;
  const qty=Number(o.orderQty),cut=Number(o.cutQty);
  return Number.isFinite(qty)&&qty>0&&text(o.cutQty)!==''&&Number.isFinite(cut)&&cut>=0&&qty>cut&&!validRows(o.cuttingTargetSizes).length;
 }).map(o=>{const m=master.get(key(o));return {wo:text(o.workNo),customer:text(o.party),code:text(o.eagleCode)||text(o.buyerItemCode)||text(o.description).match(/^\d{5,12}\b/)?.[0]||'',balance:Number(o.orderQty)-Number(o.cutQty),status:m?.status==='ready'?'Approved size exists · not saved on this WO':m?.status==='conflict'?'Verify conflicting Master sizes':'Measurement Required'};});
}
global.CFM_MEASUREMENT_MASTER={key,validRows,signature,makeApproval,build,missing};

const canonical=(p,id)=>p?.pending?.filter(o=>norm(o.workNo)===id)||[];
const fields=(o)=>JSON.stringify([norm(o.workNo),text(o.party),text(o.description),text(o.description2),text(o.buyerItemCode),text(o.eagleCode),text(o.cloth),Number(o.width),o.cuttingTargetSizes??null,o.cuttingMasterApproval??null]);
function canEdit(o){
 return typeof o?.workNo==='string'&&!ignored(o)&&!o.archived&&!o.cutEntryPending&&!o._photoCuttingQtyReview&&!o.dispatchDoneAt&&norm(o.dispatchStatus)!=='DISPATCHED'&&norm(o.status)==='PENDING'&&text(o.cutQty)!==''&&Number.isFinite(Number(o.cutQty))&&Number(o.cutQty)===0;
}
function updateExisting(p, original, code, raw, reference){
 const matches=canonical(p,norm(original?.workNo)),o=matches[0];
 if(matches.length!==1||!canEdit(o)||fields(o)!==fields(original))throw Error('Order or its dimensions changed, or cutting already started. Close and refresh before editing.');
 if(text(o.eagleCode)&&norm(o.eagleCode)!==norm(code))throw Error('Existing Eagle Code cannot be changed here.');
 if(!/^[A-Z0-9][A-Z0-9._/-]{1,39}$/i.test(text(code)))throw Error('Enter the verified Eagle Item Code.');
 const rows=validRows(raw), variant={...o,eagleCode:norm(code)}, approval=makeApproval(variant,rows,reference);
 const directory=build(p.pending.filter(x=>x!==o));
 const current=directory.get(approval.key);
 if(current?.status==='conflict'||current?.status==='ready'&&current.signature!==approval.signature)throw Error('Other approved sizes disagree for this exact variant. No change saved.');
 return {...variant,cuttingTargetSizes:rows,cuttingMasterApproval:approval};
}
global.CFM_MEASUREMENT_MASTER.updateExisting=updateExisting;
async function saveExisting(original, code, rows, reference){
 if(typeof cloudFetch!=='function'||typeof cloudHeaders!=='function'||typeof CLOUD_URL==='undefined')throw Error('Verified Cloud write is unavailable.');
 if(typeof cloudBusy!=='undefined'&&cloudBusy||typeof cloudDirty!=='undefined'&&cloudDirty)throw Error('Save or finish other pending ERP edits before this change.');
 const start=await cloudFetch(), base=Number(start?.version);
 if(!Number.isSafeInteger(base)||!Array.isArray(start?.payload?.pending))throw Error('Cannot read current ERP Cloud version.');
 const next=updateExisting(start.payload,original,code,rows,reference);
 const expected=fields(next),payload={...start.payload,pending:start.payload.pending.map(x=>norm(x.workNo)===norm(next.workNo)?next:x)};
 if(typeof cloudDirty!=='undefined'&&cloudDirty)throw Error('Save or finish other pending ERP edits before this change.');
 let responded=false;
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),15000);
 try{
  const r=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+base,{method:'PATCH',signal:ctrl.signal,
   headers:{...cloudHeaders(),Prefer:'return=representation','x-cfm-base-version':String(base)},
   body:JSON.stringify({payload,version:base+1,updated_at:new Date().toISOString()})});
  responded=r.ok&&(await r.json()).length===1;
 }catch(_){}finally{clearTimeout(timeout)}
 let verified;try{verified=await cloudFetch()}catch(_){}
 const found=canonical(verified?.payload,norm(original.workNo));
 if(found.length!==1||fields(found[0])!==expected)throw Error(responded?'Save could not be verified. Close and refresh to check the WO; do not resubmit.':'Save was not confirmed. Close and refresh to check the WO; do not resubmit.');
 if(typeof global.cfmPendingVerifyCloud==='function')Promise.resolve().then(()=>global.cfmPendingVerifyCloud()).catch(()=>{});
 return found[0];
}
function openExisting(o){
 if(!canEdit(o)||document.getElementById('cfmMMEdit'))return;
 const dialog=node('dialog');dialog.id='cfmMMEdit';dialog.style.cssText='width:min(95vw,590px);max-height:88dvh;overflow:auto;border:1px solid #b5ccdf;border-radius:12px;color:#16395a;background:#fff;padding:16px';
 const title=node('h2','Approve measurements · '+text(o.workNo));
 const line=node('p',[o.party,o.description,o.cloth,[o.width,'in roll width (not cutting size)'].join(' ')].filter(Boolean).join(' · '));
 const form=node('form'),message=node('p');message.setAttribute('role','status');
 function field(label, cap){const wrap=node('label',label+' '),el=node('input');el.maxLength=cap;el.required=true;wrap.style.cssText='display:block;margin:10px 0';wrap.append(el);form.append(wrap);return el}
 const eagle=field('Verified Eagle Item Code',40);eagle.value=text(o.eagleCode);eagle.readOnly=!!eagle.value;
 const reference=field('Approved drawing / measurement reference',120);reference.value=text(o.cuttingMasterApproval?.reference);
 const host=node('div');form.append(host);
 const target=global.CFM_TARGET_SIZES;target.mount(host);target.suggest(host,o);
 for(const r of validRows(o.cuttingTargetSizes)){
  const el=host.querySelector('[data-ct-line="'+r.slot+'"]');
  el.querySelector('[data-ct-part]').value=r.part;el.querySelector('[data-ct-length]').value=r.lengthIn;el.querySelector('[data-ct-width]').value=r.widthIn;
 }
 for(const el of host.querySelectorAll('[data-ct-line]'))el.style.cssText='display:grid;grid-template-columns:2fr 1fr 1fr;gap:6px;margin:6px 0';
 for(const el of host.querySelectorAll('input'))el.style.minWidth='0';
 const suggestion=node('button','Load exact approved sizes');suggestion.type='button';
 suggestion.onclick=()=>{
  if(host.querySelectorAll('[data-ct-length], [data-ct-width]').length&&Array.from(host.querySelectorAll('[data-ct-length], [data-ct-width]')).some(x=>x.value.trim())){message.textContent='Existing entries were kept. Clear size fields before loading a different suggestion.';return}
  const m=build(liveRows||[]).get(key({...o,eagleCode:eagle.value}));
  if(m?.status!=='ready'){message.textContent='No approved exact match. Use the approved drawing to enter sizes manually.';return}
  target.applyEagle(host,o,{code:eagle.value,status:'READY',historyRows:m.rows,historyWorkNo:m.workNo,approvedReference:m.reference});
  reference.value=m.reference;message.textContent='Loaded from '+m.workNo+'. Review all parts and inches before saving.';
 };
 const check=node('label',' I checked the exact item, all required parts and both sizes in inches. '), box=node('input');box.type='checkbox';box.required=true;check.prepend(box);check.style.display='block';
 const save=node('button','Save only these measurements');save.type='submit';const close=node('button','Close');close.type='button';
 let busy=false;close.onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 form.append(suggestion,check,save,close,message);dialog.append(title,line,form);document.body.append(dialog);dialog.showModal();
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||save.disabled||!box.checked)return;
  let rows;try{rows=target.collect(host);makeApproval({...o,eagleCode:eagle.value},rows,reference.value)}catch(err){message.textContent=err.message;return}
  busy=true;save.disabled=close.disabled=suggestion.disabled=true;message.textContent='Saving only this Work Order’s target sizes…';
  try{const confirmed=await saveExisting(o,eagle.value,rows,reference.value);liveRows=(liveRows||[]).map(x=>norm(x.workNo)===norm(o.workNo)?confirmed:x);message.textContent='Cloud verified. This work order’s next cutting print will use these saved target sizes.'}
  catch(err){message.textContent=err.message}
  finally{busy=false;close.disabled=false}
 });
}

if(!global.document)return;
let panel,drawn,activeCloud=null,liveRows=[];
function node(tag,str){const el=document.createElement(tag);if(str)el.textContent=str;return el}
function makeList(rows, cols, headings){
 const box=node('div');box.className='cfmMMscroll';const table=node('table');const thead=node('thead'), tr=node('tr');
 headings.forEach(h=>{const th=node('th',h);th.scope='col';tr.append(th)});thead.append(tr);table.append(thead);
 const body=node('tbody');rows.forEach(r=>{const line=node('tr');cols.forEach(fn=>{const v=fn(r),td=node('td');if(v instanceof Node)td.append(v);else td.textContent=String(v??'');line.append(td)});body.append(line)});table.append(body);box.append(table);return box;
}
function tick(){
 const dash=document.getElementById('view-dashboard');
 if(!dash||!dash.classList.contains('active')&&getComputedStyle(dash).display==='none')return;
 const front=dash.querySelector('#cfmFinalFront');
 const shortcuts=front?.querySelector('#cfmFrontShortcuts');
 if(front&&!shortcuts)return; // Wait for the visible shortcut row, not the hidden legacy dashboard.
 if(!panel?.isConnected){
  panel=node('details');panel.id='cfmMeasurementMaster';panel.className='cfmMM';panel.hidden=true;
  panel.append(node('summary','Measurement Master · Checking Cloud…'),node('div'));
  panel.addEventListener('toggle',()=>{
   const shortcut=document.getElementById('cfmMeasurementLaunch');
   shortcut?.setAttribute('aria-expanded',String(panel.open));
   if(!panel.open){panel.hidden=true;return}
   if(typeof global.cfmPendingVerifyCloud==='function')Promise.resolve().then(()=>global.cfmPendingVerifyCloud()).then(tick).catch(()=>{});
  });
 }
 if(shortcuts){if(panel.parentNode!==front)shortcuts.after(panel);}
 else if(!panel.isConnected){const pos=dash.querySelector(':scope > .section-head');if(pos)pos.after(panel);else dash.prepend(panel);}
 const target=shortcuts||dash;
 let launch=document.getElementById('cfmMeasurementLaunch');
 if(!launch){
  launch=node('button','Measurement Master');
  launch.type='button';launch.id='cfmMeasurementLaunch';launch.className='cfmMMButton';
  launch.setAttribute('aria-controls',panel.id);
  launch.setAttribute('aria-expanded',String(panel.open));
  launch.onclick=()=>{
   if(panel.open){panel.open=false;panel.hidden=true;launch.setAttribute('aria-expanded','false');return}
   panel.hidden=false;panel.open=true;launch.setAttribute('aria-expanded','true');
   if(typeof panel.scrollIntoView==='function')panel.scrollIntoView({block:'nearest'});
  };
 }
 if(launch.parentNode!==target){
  if(shortcuts){
   const first=shortcuts.querySelector('[data-front-shortcut="departments"]');
   if(first)first.after(launch);else shortcuts.prepend(launch);
  }else panel.before(launch);
 }

 let all=null, stale=false;
 try{all=typeof cfmPendingCloudRows!=='undefined'?cfmPendingCloudRows:null;stale=typeof cfmPendingCloudError!=='undefined'&&!!cfmPendingCloudError}catch(_){}
 if(!Array.isArray(all)){
  panel.firstElementChild.textContent='Measurement Master · Cloud not confirmed';
  if(drawn!=='offline'){drawn='offline';panel.lastElementChild.replaceChildren(node('p','No Cloud figures are shown until the ERP snapshot is available.'))}
  if(!activeCloud&&typeof global.cfmPendingVerifyCloud==='function'){
   activeCloud=Promise.resolve().then(()=>global.cfmPendingVerifyCloud()).catch(()=>{}).finally(()=>setTimeout(()=>{activeCloud=null},30000));
  }
  return;
 }
 liveRows=all;
 const master=build(all), queue=missing(all,master);
 const entries=[...master.values()].filter(m=>m.workNo),approved=entries.filter(m=>m.status==='ready').length;
 const summary='Measurement Master · '+queue.length+' need size on WO · '+approved+' approved'+(stale?' · last verified':'');
 panel.firstElementChild.textContent=summary;
 const now=JSON.stringify([summary,queue,entries]);if(now===drawn)return;drawn=now;
 const host=panel.lastElementChild;host.replaceChildren();
 const warning=node('p',stale?'Last verified Cloud snapshot. Refresh ERP before cutting.':'Do not start cutting from this list until the work order shows the verified sizes.');
 const edit=x=>{const o=liveRows.find(r=>norm(r.workNo)===norm(x.wo||x.workNo));if(stale||!canEdit(o))return '';const b=node('button',validRows(o.cuttingTargetSizes).length?'Review / approve':'Enter approved size');b.type='button';b.onclick=()=>openExisting(o);return b};
 const link=node('a','Open Fast Work Order');link.href='./fast-work-order.html';
 host.append(warning,node('h3','Measurement Required'),queue.length?makeList(queue,[x=>x.wo,x=>x.customer,x=>x.code,x=>x.balance,x=>x.status,edit],['WO','Customer','Item code','Cutting balance','Target status','Action']):node('p','No pending cutting work orders without recorded targets in this snapshot.'),node('h3','Approved Master'));
 if(entries.length)host.append(makeList(entries,[x=>x.code,x=>x.customer,x=>x.product,x=>x.workNo,x=>x.status==='ready'?x.reference+' · '+x.rows.map(y=>y.part+' '+y.lengthIn+' × '+y.widthIn+' in').join('; '):'Conflict · '+x.workNos.join(', ')],['Eagle code','Customer','Exact item','Source WO','Approved cutting size']));
 else host.append(node('p','No approved Master record yet. Verify the required parts against a drawing or approved measurement before publishing.'));
 const unapproved=all.filter(o=>canEdit(o)&&validRows(o.cuttingTargetSizes).length&&!o.cuttingMasterApproval).map(o=>({wo:o.workNo,customer:o.party,product:o.description}));
 if(unapproved.length)host.append(node('h3','Recorded targets · not yet Master approved'),makeList(unapproved,[x=>x.wo,x=>x.customer,x=>x.product,edit],['WO','Customer','Product','Action']));
 host.append(link);
}
function boot(){
 const css=node('style','.cfmMM{margin:12px 0;padding:11px 14px;border:1px solid #cbdce9;border-radius:12px;background:#f5f9fd;color:#16395a}.cfmMM[hidden]{display:none!important}.cfmMM summary{cursor:pointer;font-weight:750}.cfmMMButton{min-height:40px;font-weight:750}.cfmMMButton[aria-expanded=true]{outline:2px solid #0d699a;outline-offset:-2px}.cfmMM h3{margin:14px 0 5px;font-size:15px}.cfmMM p,.cfmMM a{font-size:13px}.cfmMM a{display:inline-block;margin:10px 0 4px;color:#07569a}.cfmMMscroll{overflow:auto;max-height:328px}.cfmMM table{width:100%;min-width:520px;border-collapse:collapse;background:#fff;font-size:12px;text-align:left}.cfmMM th,.cfmMM td{padding:7px 8px;border-bottom:1px solid #d8e3ed}.cfmMM th{position:sticky;top:0;background:#e8f2fa}');
 if(document.getElementById('view-dashboard'))document.head.append(css);
 tick();if(document.getElementById('view-dashboard')){
  let n=0;const launchTimer=setInterval(()=>{tick();if(document.querySelector('#cfmFrontShortcuts #cfmMeasurementLaunch')||++n>=40)clearInterval(launchTimer)},250);
  setInterval(tick,5000);
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(typeof window==='undefined'?globalThis:window);
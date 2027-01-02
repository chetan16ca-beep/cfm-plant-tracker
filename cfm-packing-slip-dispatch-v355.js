/* CFM V381 — Unified single landscape white packing print for Cloud and historical reprints.
 * Opt-in manual shipment confirmation. Never assumes dispatched status equals quantity.
 * Uses the existing CFM versioned Cloud save. Does not change stock, cutting, or status.
 */
(function(){
'use strict';
const $=id=>document.getElementById(id),up=x=>String(x||'').trim().toUpperCase();
const qty=x=>Number(x), fmt=x=>String(Number(x)),esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
let remote=null,selected=null,verifiedSlip=null,busy=false,addressBusy=false,allCloudHistory=false;
function say(s,err=false){const el=$('packSlipMsg');if(el){el.textContent=s;el.style.color=err?'#a12626':'#24567a'}}
function slips(){return Array.isArray(remote?.payload?.packingSlips)?remote.payload.packingSlips:[]}
function manualFor(row){return window.CFM_BILL_DISPATCH_LEDGER.manual(row||{});}
function forWork(wo){return slips().filter(x=>up(x.workNo)===up(wo)||(Array.isArray(x.items)&&x.items.some(i=>up(i.workNo)===up(wo))))}
function shipped(rows,wo){
 return rows.reduce((a,x)=>{
  const multi=Array.isArray(x.items)&&x.items.some(i=>up(i.workNo)===up(wo));
  if(multi){const i=x.items.find(i=>up(i.workNo)===up(wo));return a+(Number(i.qty)||0)+(Number(i.manualPreviousBaseline)||0)}
  return a+(up(x.workNo)===up(wo)?(Number(x.thisDispatched)||0)+(Number(x.manualPreviousBaseline)||0):0);
 },0);
}
function current(){
 const no=$('packSlipWO')?.value;
 return remote?.payload?.pending?.find(x=>String(x.workNo||'')===no)||null;
}
// Source fields only: no guessed postal address or manufactured PO item numbers.
const field=(row,names)=>{
 for(const name of names){const v=row?.[name];if(typeof v==='string'&&v.trim())return v.trim()}
 return '';
};
const customerItem=row=>field(row,['buyerItemCode','customerItemCode','customerItemNo','buyerItemNo','poItemNo','itemNo']);
// V405: one field mapping shared by Packing Slip, print preview and Packing Label.
// Extract only explicit values from Work Order; never invent PO date, party address or micron.
function packingWOFields(row){
 if(!row)return {};
 const readValue=(keys)=>{
  for(const key of keys){
   const value=row[key];
   if(typeof value==='string'&&value.trim())return value.trim();
   if(typeof value==='number'&&Number.isFinite(value))return String(value);
  }
  return '';
 };
 const product=field(row,['description','productName','product'])||'';
 const specification=field(row,['description2','specification','productDetails'])||'';
 const code=field(row,['itemCode','efpplCode','eagleCode'])||window.CFM_EFPPL?.codeForRow?.(row)?.code||'';
 const rawSize=readValue(['size','sizeInch','dimensions','productSize']);
 const sizeMatch=String(product+' '+specification).match(/\b(?:CF(?:\s+BAG)?|CENTRIFUGE)\s*[-/_ ]\s*(24|36|48|60)\b/i)||
  String(code).match(/\bCF[-/_ ](24|36|48|60)(?:[-/_ ]|$)/i)||
  String(product+' '+specification).match(/\bSIZE\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(?:INCH(?:ES)?|IN|["″])/i);
 const rawMicron=readValue(['micron','micronRating']);
 const micronMatch=String(product+' '+specification).match(/\b(\d+(?:\.\d+)?)\s*(?:MICRON(?:S)?|µM|UM)\b/i);
 return {
  workNo:field(row,['workNo']),
  party:field(row,['party','companyName']),
  poNo:field(row,['poNo','customerPoNo']),
  poDate:field(row,['poDate','purchaseOrderDate']),
  partyAddress:field(row,['shipToAddress','deliveryAddress','dispatchAddress','partyAddress','customerAddress','consigneeAddress','address']),
  customerItemNo:customerItem(row),
  efpplCode:code,
  description:product,
  description2:specification,
  size:rawSize||(sizeMatch?sizeMatch[1]+'"':''),
  micron:rawMicron||(micronMatch?micronMatch[1]:''),
  orderQty:row.orderQty??'',
  cutQty:row.cutQty??''
 };
}
window.CFM_PACKING_WO_FIELDS_V405=packingWOFields;
const addressText=v=>typeof v==='string'?v.replace(/\\r\\n|\\n|\\r/g,'\n').trim():'';
const addressKey=v=>up(addressText(v)).replace(/[\s,.;]+/g,' ').trim();
const partyKey=v=>up(v).replace(/\s+/g,' ');
const woKey=v=>up(v).replace(/^CFM[ /-]*(?=\d)/,'').replace(/^0+(?=\d+$)/,'');
const realPO=v=>{const t=up(v);return t&&!/^(?:VERY|VERBAL|VERBLE|VERBEL|ORAL)(?:\s*PO)?$|^PENDING$|^NA$|^N\/A$|^[-—]+$/.test(t)?t.replace(/\s+/g,''):'';};
const isRealAddress=v=>{const a=addressText(v);return a.length>=12&&/[a-zA-Z\u0900-\u0d7f]/.test(a)&&!/\b(?:no address|not available|not recorded|verify address|address pending|unknown|same as above)\b/i.test(a);};
const isSpecificParty=k=>k.length>=3&&!/^(?:PURCHASE(?: DEPT)?|\(?BILL TO\)?|\(?SHIP TO\)?|CUSTOMER|UNKNOWN|NA|N\/A|VERBAL|PARTY)$/i.test(k);
const sourceSet=new Set(['MANUAL CONFIRMED SHIPMENT','MANUAL CONFIRMED COMBINED SHIPMENT','MANUAL CONFIRMED NO-WO SHIPMENT']);
const isFinalSlip=s=>s&&sourceSet.has(up(s.source))&&!['1','TRUE'].includes(up(s.draft))&&String(s.slipNo||'').trim()&&isRealAddress(s.partyAddress);
const directShip=row=>addressText(field(row,['shipToAddress','deliveryAddress','dispatchAddress','consigneeAddress','shipTo','partyAddress','customerAddress','address']));
function uniqueShip(list){
 const uniq=new Map();
 for(const item of list)if(isRealAddress(item.address)&&!uniq.has(addressKey(item.address)))uniq.set(addressKey(item.address),{...item,address:addressText(item.address)});
 return [...uniq.values()];
}
const publicShipDirectory=Object.fromEntries([[["ALEX PHARMACHEM PRIVATE LIMITED","ALEX PHARMACHEM PVT. LTD."],"Alex Pharmachem, Plot 9109/4-5-8, Kanoria Chemical Road, near ION Exchange, GIDC Industrial Estate, Ankleshwar, Bharuch, Gujarat 393002","https://www.alexpcpl.com/"],[["ACUTAAS CHEMICALS LIMITED, UNIT-II 127-1, GIDC IND ESTATE, ANKLESHWAR","ACUTAAS CHEMICALS LIMITED, UNIT-II","ACUTAAS CHEMICALS LIMITED UNIT-II"],"Acutaas Chemicals Limited, Unit II, Plot 127/1, GIDC Industrial Estate, Ankleshwar, Gujarat 393002","https://acutaas.com/contact-us"],[["NASIT PHARMCHEM","NASIT PHARMACHEM"],"Nasit Pharmachem, Plot 621/13/14, near Ganeshanand Choukadi, GIDC Panoli, Bharuch, Gujarat 394115","https://nasitpharmachem.com/contact/"],[["AMINISHA ORGANIC","AMINISHA ORGANICS LLP"],"Aminisha Organics LLP, Plot DP/123, GIDC Saykha, Taluka Vagra, Bharuch, Gujarat 392140","https://www.aminishaorganics.com/contact"]].flatMap(([names,address,url])=>names.map(n=>[n,{address,url,public:true,ref:'Online address · verify PO'}])));
const shipToField='cfmPackingShipToV1';
const shipPo=row=>realPO(row?.poNo||row?.customerPoNo)||up(row?.poNo||row?.customerPoNo);
const shipScope=row=>JSON.stringify([woKey(row?.workNo),partyKey(row?.party||row?.companyName),shipPo(row)]);
function savedShip(row){
 const s=row?.[shipToField];
 return s?.scope===shipScope(row)&&isRealAddress(s.address)?addressText(s.address):'';
}
function validShipOrder(row){return !!woKey(row?.workNo)&&isSpecificParty(partyKey(row?.party||row?.companyName))&&!row?.archived&&!['ARCHIVED','CANCELLED','CANCELED'].includes(up(row?.status));}
function addressOnlyPatch(payload,source,address){
 if(!validShipOrder(source)||!isRealAddress(address)||address.length>800)throw Error('Select a Work Order and enter the exact PO Ship-to address (12–800 characters).');
 const rows=Array.isArray(payload?.pending)?payload.pending:[],matches=rows.filter(r=>woKey(r.workNo)===woKey(source.workNo));
 if(matches.length!==1||!validShipOrder(matches[0])||shipScope(matches[0])!==shipScope(source))throw Error('Work Order, company or PO changed. Refresh and verify the Ship-to address.');
 const latest=matches[0],current=savedShip(latest);
 if(current===address)return {already:true,row:latest};
 if(current!==savedShip(source))throw Error('Another device changed this Ship-to address. Refresh and review before replacing it.');
 const changed={...latest,[shipToField]:{scope:shipScope(latest),address,updatedAt:new Date().toISOString()}};
 return {payload:{...payload,pending:rows.map(r=>r===latest?changed:r)},row:changed};
}
function pickShip(row,payload,companyFallback=true){
 if(!row)return {source:'',options:[]};
 const stored=savedShip(row);
 if(stored)return {source:'saved Ship-to for this Work Order',options:[{address:stored,ref:'Saved for '+String(row.workNo||'')}]};
 const direct=directShip(row);
 if(isRealAddress(direct))return {source:'Work Order address',options:[{address:direct,ref:''}]};
 const party=partyKey(row.party||row.companyName),wo=woKey(row.workNo),po=realPO(row.poNo||row.customerPoNo);
 if(!party)return {source:'',options:[]};
 const history=[];
 for(const slip of (Array.isArray(payload?.packingSlips)?payload.packingSlips:[])){
  if(!isFinalSlip(slip)||partyKey(slip.party)!==party)continue;
  const lines=Array.isArray(slip.items)&&slip.items.length?slip.items:[slip];
  const exact=wo&&lines.some(i=>woKey(i.workNo)===wo&&shipPo(i)===shipPo(row));
  const samePO=po&&lines.some(i=>realPO(i.poNo)===po);
  history.push({address:slip.partyAddress,ref:slip.slipNo,exact,samePO});
 }
 const exact=uniqueShip(history.filter(x=>x.exact));
 if(exact.length)return {source:'saved Packing Slip for this Work Order',options:exact};
 const samePO=uniqueShip(history.filter(x=>x.samePO).concat((Array.isArray(payload?.pending)?payload.pending:[])
  .filter(r=>po&&realPO(r.poNo||r.customerPoNo)===po&&partyKey(r.party||r.companyName)===party&&validShipOrder(r)&&savedShip(r))
  .map(r=>({address:savedShip(r),ref:r.workNo}))));
 if(samePO.length)return {source:'saved Packing Slip for this PO',options:samePO};
 if(!companyFallback||!isSpecificParty(party))return {source:'',options:[]};
 const candidates=uniqueShip(history);
 if(candidates.length)return {source:'previously saved address for this company / unit',options:candidates,choose:true};
 const online=Object.hasOwn(publicShipDirectory,party)?publicShipDirectory[party]:null;
 return online?{source:'public company site',options:[online]}:{source:'',options:[]};
}
function showShipChoices(el,result,{keep=false,selected=true}={}){
 const picker=$(el.id+'Choices'),note=$(el.id+'Source'),options=result.options,online=options.some(x=>x.public),choose=!!result.choose||online;
 const visibleSaved=el.id==='packSlipPartyAddress'&&options.length>0;
 const maps=$(el.id+'Maps'),source=$(el.id+'PublicSource');
 const firm=el.id==='cfm408Address'?$('cfm408Company')?.value:current()?.party;
 if(maps){
  maps.hidden=!selected||!isSpecificParty(partyKey(firm));
  if(!maps.hidden)maps.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(String(firm).slice(0,140));
 }
 if(source){source.hidden=!online;if(online)source.href=options.find(x=>x.public).url;}
 if(!keep)el.value=options.length===1&&!choose?options[0].address:'';
 if(picker){
  picker.replaceChildren(new Option('Select saved Ship-to Address',''));
  for(const x of options)picker.add(new Option((x.ref?x.ref+' · ':'')+x.address.replace(/\s+/g,' '),x.address));
  picker.hidden=!visibleSaved&&options.length<2&&!choose;
  picker.value=options.find(x=>addressKey(x.address)===addressKey(el.value))?.address||'';
  picker.onchange=()=>{if(!picker.value)return;el.value=picker.value;el.dataset.addressEdited='1';el.dispatchEvent(new Event('input',{bubbles:true}));if(note)note.textContent=online?'Online address selected. Confirm the receiving unit against the PO before release.':'Saved address selected. Verify against the customer PO.';};
 }
 if(note)note.textContent=!selected?'':online?'Online company address. Select only if it matches the PO Ship-to.':choose?'Select a saved address only if it matches this PO.':options.length>1?'Multiple saved addresses. Select the correct destination.':options.length===1?'From '+result.source+'. Verify Ship-to against the PO.':'No saved address for this selection. Copy the PO Ship-to address and tap Paste Address.';
}
window.CFM_PACK_SHIP_ADDRESS={resolve:pickShip,unique:uniqueShip,key:addressKey,show:showShipChoices};
const partyShipAddress=(row,companyFallback=false)=>{
 const result=pickShip(row,remote?.payload,companyFallback);return result.options.length===1?result.options[0].address:'';
};
function setOrderAddress(){
 const row=current(),el=$('packSlipPartyAddress');
 if(!el)return;
 const scope=JSON.stringify([row?.workNo||'',row?.party||'',row?.poNo||'']);
 const same=el.dataset.addressScope===scope,keep=same&&el.dataset.addressEdited==='1';
 if(!same)el.dataset.addressEdited='0';
 el.dataset.addressScope=scope;
 showShipChoices(el,pickShip(row,remote?.payload),{keep,selected:!!row});
 updateShipSaveButton();
}
function updateShipSaveButton(){
 const el=$('packSlipPartyAddress'),btn=$('packSlipShipSave'),picker=$('packSlipPartyAddressChoices'),r=current();
 if(!el||!btn)return;
 const address=addressText(el.value);
 btn.disabled=busy||addressBusy||!validShipOrder(r)||!isRealAddress(address)||address.length>800||address===savedShip(r);
 if(picker)picker.value=[...picker.options].find(o=>addressKey(o.value)===addressKey(address))?.value||'';
}
async function saveShipToOnly(){
 const r=current(),el=$('packSlipPartyAddress'),status=$('packSlipShipSaveStatus'),address=addressText(el?.value);
 if(busy||addressBusy||!validShipOrder(r)||!isRealAddress(address)||address.length>800)return;
 const scoped=shipScope(r);
 if(savedShip(r)&&savedShip(r)!==address&&!window.confirm('Replace the saved Ship-to for '+r.workNo+'? Verify it against the customer PO.'))return;
 if(cloudBusy){status.textContent='Another save is running. Try again shortly.';return}
 addressBusy=true;cloudBusy=true;updateShipSaveButton();status.textContent='Saving Ship-to only…';
 try{
  const latest=await cloudFetch();
  if(!validState(latest?.payload)||!Number.isSafeInteger(Number(latest.version)))throw Error('Live Cloud unavailable.');
  const next=addressOnlyPatch(latest.payload,r,address);
  let checked=latest;
  if(!next.already){
   const base=Number(latest.version),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
   let failure;
   try{
    const res=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+base,{method:'PATCH',signal:controller.signal,
     headers:{...cloudHeaders(),Prefer:'return=representation','x-cfm-base-version':String(base)},
     body:JSON.stringify({payload:next.payload,version:base+1,updated_at:new Date().toISOString()})});
    if(!res.ok)throw Error('HTTP '+res.status);
   }catch(e){failure=e;}finally{clearTimeout(timer);}
   checked=await cloudFetch();
   const hits=(checked?.payload?.pending||[]).filter(x=>woKey(x.workNo)===woKey(r.workNo));
   if(hits.length!==1||shipScope(hits[0])!==scoped||savedShip(hits[0])!==address)
    throw Error('Ship-to save not verified. Refresh and check before retrying.'+(failure?' '+failure.message:''));
  }
  remote=checked;
  if(shipScope(current())===scoped){
   if(addressText(el.value)===address)el.dataset.addressEdited='0';
   setOrderAddress();
   status.textContent='Ship-to saved for '+r.workNo+'. No dispatch recorded.';
  }
  try{if(!cloudDirty)setTimeout(()=>cloudPoll(),0);}catch(_){}
 }catch(e){if(shipScope(current())===scoped)status.textContent=String(e.message||e);}
 finally{cloudBusy=false;addressBusy=false;updateShipSaveButton();}
}
// Native text selection plus explicit clipboard read on a user tap.
function installAddressPaste(id,scope){
 const el=$(id);if(!el||el.dataset.pasteBound)return;
 el.dataset.pasteBound='1';
 el.style.setProperty('user-select','text','important');
 el.style.setProperty('-webkit-user-select','text','important');
 el.style.setProperty('-webkit-touch-callout','default','important');
 el.style.setProperty('touch-action','auto','important');
 el.style.setProperty('font-size','16px','important');
 el.style.setProperty('min-height','85px');
 el.addEventListener('input',()=>{el.dataset.addressEdited='1'});
 const bar=document.createElement('div');bar.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 8px';
 const btn=document.createElement('button');btn.type='button';btn.textContent='Paste Address';
 const status=document.createElement('small');status.setAttribute('role','status');status.style.cssText='font:12px/1.4 Arial;color:#36566e';
 bar.append(btn,status);el.insertAdjacentElement('afterend',bar);
 btn.addEventListener('click',async()=>{
  const original=el.value,context=scope();btn.disabled=true;
  try{
   if(typeof navigator.clipboard?.readText!=='function')throw Error('Clipboard unavailable');
   const value=await navigator.clipboard.readText();
   if(!el.isConnected||scope()!==context||el.value!==original){status.textContent='Selection changed. Tap Paste again.';return}
   if(!value.trim()){status.textContent='Clipboard is empty. Copy the address first.';return}
   if(original.trim()&&original!==value&&!window.confirm('Replace the current address with the copied address?'))return;
   el.value=value;el.dataset.addressEdited='1';el.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent='Address pasted. Verify against customer PO.';
  }catch(e){el.focus();status.textContent='Touch and hold inside the address box, then choose Paste from your keyboard/menu.'}
  finally{btn.disabled=false}
 });
}
window.CFM_ADDRESS_PASTE_V440=installAddressPaste;
// Optional dispatch metadata is captured on each new slip, never inferred from remarks.
const packingMetaFields=[['invoiceNo','Invoice / Bill No.'],['challanNo','Delivery Challan No.'],['transporter','Transporter / Courier'],['lrNo','LR / AWB No.'],['vehicleNo','Vehicle No.'],['packageType','Packing Type'],['grossWeightKg','Gross Weight (kg)'],['netWeightKg','Net Weight (kg)']];
function installPackingMeta(dialogId,anchorId){
 const dialog=$(dialogId),anchor=$(anchorId);if(!dialog||!anchor||dialog.querySelector('[data-pack-meta]'))return;
 const block=document.createElement('details');block.dataset.packMeta='1';block.style.cssText='border:1px solid #b2cbdf;border-radius:7px;padding:8px;margin:8px 0;background:white';
 const head=document.createElement('summary');head.textContent='Additional Dispatch Details (Optional)';head.style.cssText='font-weight:700;cursor:pointer';block.append(head);
 const fields=document.createElement('div');fields.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:5px 8px';
 for(const [key,title] of packingMetaFields){
  const label=document.createElement('label');label.textContent=title;
  const input=document.createElement('input');input.dataset.packMetaField=key;input.type=key.endsWith('WeightKg')?'number':'text';input.maxLength=100;if(input.type==='number'){input.min='0';input.step='0.001'}label.append(input);fields.append(label);
 }
 block.append(fields);(anchor.closest('label')||anchor).after(block);
}
function readPackingMeta(dialogId){
 const result={};for(const el of $(dialogId)?.querySelectorAll('[data-pack-meta-field]')||[]){
  const v=String(el.value||'').trim();if(!v)continue;
  if(el.dataset.packMetaField.endsWith('WeightKg')&&(!Number.isFinite(Number(v))||Number(v)<=0))throw Error('Enter a positive shipment weight in kg.');
  result[el.dataset.packMetaField]=v;
 }
 if(result.grossWeightKg&&result.netWeightKg&&Number(result.netWeightKg)>Number(result.grossWeightKg))throw Error('Net weight cannot exceed gross weight.');
 return result;
}
function clearPackingMeta(dialogId){for(const el of $(dialogId)?.querySelectorAll('[data-pack-meta-field]')||[])el.value=''}
window.CFM_PACK_META_V441={install:installPackingMeta,read:readPackingMeta,clear:clearPackingMeta};
function legacy(row){return !!row&&(
 up(row.status)==='DISPATCHED'||!!row.dispatchDoneAt||
 up(row.dispatchStatus)==='DISPATCHED'||!!row.dispatchDate||
 (row.dispatchQty!==''&&row.dispatchQty!=null&&Number(row.dispatchQty)>0)
)}
function packingPrintDate(value){
 const raw=String(value??'').trim();
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return raw;
 const d=new Date(raw);
 if(!Number.isFinite(d.getTime()))return '';
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);
 const part=k=>parts.find(p=>p.type===k)?.value;
 return [part('year'),part('month'),part('day')].join('-');
}
function packingSlipQuantityView(row,history,rawNow,rawPrior){
 const manual=manualFor(row);
 const baselineNeeded=legacy(row)&&!history.length&&!manual.verified;
 const entered=String(rawPrior??'').trim();
 const extra=baselineNeeded?Number(entered):0;
 const earlier=baselineNeeded&&(!entered||!Number.isSafeInteger(extra)||extra<0)?null:shipped(history,row.workNo)+manual.qty+extra;
 const ordered=qty(row.orderQty),now=qty(rawNow);
 const invalidQty=!Number.isSafeInteger(now)||now<0;
 const total=earlier===null||invalidQty?null:earlier+now;
 return {baselineNeeded,ordered,earlier,now,total,balance:total===null||!Number.isSafeInteger(ordered)||ordered<1?null:ordered-total};
}

const quickPackActive=r=>!!r&&!r.archived&&!['ARCHIVED','CANCELLED','CANCELED','DISPATCHED','DELIVERED','CLOSED'].includes(up(r.status));
function quickPackingMatches(rows,raw){
 const q=up(raw).replace(/\s+/g,' ');if(!q)return [];
 const tokens=q.split(' '), numeric=/^(?:CFM[ /-]*)?\d+$/.test(q),exact=numeric?woKey(q):'';
 const counts=new Map();
 for(const r of rows){const k=woKey(r?.workNo);if(k)counts.set(k,(counts.get(k)||0)+1)}
 return rows.flatMap(r=>{
  const wo=woKey(r?.workNo);if(!wo||counts.get(wo)!==1||!quickPackActive(r))return [];
  const text=up([r.workNo,r.party,r.poNo,r.description].join(' '));
  const rank=exact&&wo===exact?0:exact&&wo.startsWith(exact)?1:tokens.every(t=>text.includes(t))?2:3;
  return rank<3?[{r,rank}]:[];
 }).sort((a,b)=>a.rank-b.rank||String(b.r.workNo).localeCompare(String(a.r.workNo),undefined,{numeric:true})).slice(0,8).map(x=>x.r);
}
function quickRemaining(x){
 if(!x||!Number.isSafeInteger(x.ordered)||!Number.isSafeInteger(x.earlier)||x.earlier<0||x.earlier>x.ordered)return null;
 return x.ordered-x.earlier;
}
function renderPackQuickSearch(){
 const field=$('packSlipQuickFind'),box=$('packSlipQuickMatches');
 if(!field||!box)return;
 const q=field.value.trim();box.hidden=!q;box.replaceChildren();
 if(!q)return;
 for(const r of quickPackingMatches(remote?.payload?.pending||[],q)){
  const b=document.createElement('button');b.type='button';b.dataset.packQuickWo=r.workNo;
  b.style.cssText='text-align:left;width:100%;white-space:normal;margin:2px 0';
  b.textContent=r.workNo+' · '+String(r.party||'').slice(0,75)+(r.poNo?' · PO '+String(r.poNo).slice(0,45):'');
  box.append(b);
 }
 if(!box.childElementCount)box.textContent=remote?'No matching open Work Order. Use the dropdown to view other records.':'Refresh Cloud to search orders.';
}
function renderPackQuickQty(x){
 const n=quickRemaining(x),one=$('packSlipQuickOne'),full=$('packSlipQuickFull'),note=$('packSlipQuickQtyNote');
 if(!one||!full||!note)return;
 one.disabled=full.disabled=!(n>0);
 full.textContent=n>0?'Full Balance ('+n+')':'Full Balance';
 note.textContent=n===null?(x?.baselineNeeded?'Verify earlier dispatched Qty first.':''):n===0?'No balance to dispatch.':'Available: '+n+' Nos.';
}
function fillPackQuickQty(full){
 const r=current(),input=$('packSlipThis');
 if(!quickPackActive(r)||!input||busy)return;
 const n=quickRemaining(packingSlipQuantityView(r,forWork(r.workNo),'0',$('packSlipPrior')?.value));
 if(!(n>0))return;
 input.value=String(full?n:1);input.dispatchEvent(new Event('input',{bubbles:true}));
}
function choosePackQuick(wo){
 const el=$('packSlipWO'),box=$('packSlipQuickFind');if(!el||busy||![...el.options].some(o=>o.value===wo))return;
 el.value=wo;if(box)box.value='';renderPackQuickSearch();el.dispatchEvent(new Event('change',{bubbles:true}));
}
window.CFM_PACK_QUICK_ENTRY={matches:quickPackingMatches,remaining:quickRemaining};
function isSavedBillSlip(s){
 return !!s?.id&&!!s?.slipNo&&!['TRUE','1'].includes(up(s.draft))&&['MANUAL CONFIRMED SHIPMENT','MANUAL CONFIRMED COMBINED SHIPMENT'].includes(up(s.source));
}
function showPackingBill(s,scroll=false){
 if(scroll&&busy)return;
 if(!isSavedBillSlip(s)){say('Save the Packing Slip first to open Bill Request.',true);return}
 const host=$('packSlipAccountRequest'),api=window.CFM_ADV_BILL_V444;
 if(!api?.mountPackingRequest){say('Bill Request not loaded. Refresh ERP and try again.',true);return}
 api.mountPackingRequest(host,s);
 if(scroll||matchMedia('(max-width:680px)').matches){host.scrollIntoView({block:'nearest'});if(scroll)host.querySelector('summary')?.focus({preventScroll:true});}
}
// Search exact saved Cloud slips without needing a selected/unfinished WO.
function cloudHistoryRows(records,row,all,q=''){
 const term=up(q);
 return records.filter(x=>(all?isSavedBillSlip(x):row&&up(x.party)===up(row.party))&&
  (!term||up([x.slipNo,x.party,x.workNo,x.poNo,...(Array.isArray(x.items)?x.items:[]).map(i=>i.workNo)].join(' ')).includes(term)))
  .slice().sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))||Number(b.packingSlipSerial||0)-Number(a.packingSlipSerial||0));
}
function renderCloudHistory(row=current()){
 const historyPanel=$('packSlipHistory');
 const search=$('packSlipHistorySearch');
 if(search)search.hidden=!allCloudHistory;
 const q=allCloudHistory?up(search?.value):'';
 const company=cloudHistoryRows(slips(),row,allCloudHistory,q);
 const scope=allCloudHistory?'ALL SAVED CLOUD PACKING SLIPS':'COMPANY SAVED CLOUD PACKING SLIPS';
 historyPanel.innerHTML=company.length?
  '<strong>☁ '+scope+' · Bill Request per slip</strong>'+
  company.map(x=>'<div class="entry"><b>'+esc(x.slipNo)+' • '+esc(x.party)+' • '+esc(x.workNo)+'</b> · Sent '+esc(x.thisDispatched)+
   ' · Previous '+esc(x.previousDispatched)+' · Balance '+esc(x.balanceAfter)+
   '<small>'+esc((x.createdAt||'').slice(0,19).replace('T',' '))+'</small>'+
   '<button type="button" data-pack-id="'+esc(x.id)+'" data-kind="slip">🖨 Reprint Slip + '+esc(x.bundleCount||x.packages||1)+' Bundle Label(s)</button> '+
   (isSavedBillSlip(x)?'<button type="button" data-pack-id="'+esc(x.id)+'" data-kind="bill">Bill Request</button> <button type="button" data-pack-id="'+esc(x.id)+'" data-kind="bill-copy" title="Copy the saved Bill Request for this exact slip">Copy Bill Request</button> ':'')+
   (x.id&&isSavedBillSlip(x)?'<button type="button" data-edit-pack-note="'+esc(x.id)+'">Edit Remark</button> ':'')+
   '<button type="button" data-pack-id="'+esc(x.id)+'" data-kind="delete" class="pack-delete-row" title="Delete only this dummy/test Packing Slip">🗑 Delete</button></div>').join(''):
  '<small>'+(!remote?'Refresh Cloud to see saved packing slips.':allCloudHistory?'No matching confirmed Cloud packing slips.':'No confirmed packing slips in Cloud history for this company yet.')+'</small>';
}
async function openCloudHistory(){
 if(busy)return;
 allCloudHistory=true;
 const search=$('packSlipHistorySearch');
 if(search)search.value='';
 renderCloudHistory();
 await load();
 $('packSlipHistoryTools')?.scrollIntoView({block:'nearest'});
 search?.focus({preventScroll:true});
}
function summary(){
 const row=current(),panel=$('packSlipSummary');
 verifiedSlip=null;window.CFM_ADV_BILL_V444?.mountPackingRequest?.($('packSlipAccountRequest'),null);$('packSlipPrint').disabled=true;$('packSlipA4').disabled=true;$('packSlipCarton').disabled=true;
 $('packSlipBillNow').disabled=busy||!row||!forWork(row.workNo).some(isSavedBillSlip);
 if(!row){renderPackQuickQty(null);panel.textContent='Choose a Work Order, or use Saved Slips / Bill Request.';renderCloudHistory(null);return}
 selected=row;
 const history=forWork(row.workNo),data=packingWOFields(row),nowDate=packingPrintDate(new Date().toISOString());
 const x=packingSlipQuantityView(row,history,$('packSlipThis').value,$('packSlipPrior').value);
 renderPackQuickQty(quickPackActive(row)?x:null);
 $('packSlipBaselineWrap').hidden=!x.baselineNeeded;
 if(!x.baselineNeeded)$('packSlipPrior').value='';
 const view=(v,missing='Not recorded')=>esc(v===null||v===undefined||String(v).trim()===''?missing:v);
 const cell=(label,value,missing)=>'<div><small>'+esc(label)+'</small><b>'+view(value,missing)+'</b></div>';
 const auto=(label,value)=>'<div><b>'+esc(label)+':</b> '+view(value)+'</div>';
 panel.innerHTML='<div class="pack-wo-fields"><b>Shipment Details · Auto from Work Order</b>'+
  auto('Slip No.','Assigned on save')+auto('Date',nowDate)+auto('Work Order',data.workNo)+auto('Customer PO',data.poNo)+
  auto('PO Date',data.poDate)+auto('Customer Item Code',data.customerItemNo)+auto('Ship To',data.party)+
  auto('Address',$('packSlipPartyAddress')?.value)+auto('EFPPL Code',data.efpplCode)+auto('Product',data.description)+
  auto('Specification',data.description2)+auto('Micron',data.micron)+auto('Size',data.size)+'</div>'+
  '<p><strong>Shipment Summary</strong> · All bundles · Nos</p><div class="packgrid">'+
  cell('ORDER QTY',row.orderQty)+cell('PREVIOUS SENT',x.earlier,'Verify previous')+
  cell('THIS DISPATCH',x.now||null,'Enter qty')+cell('TOTAL SENT',x.total,'—')+cell('ORDER BALANCE',x.balance,'—')+'</div>'+
  (history.length?'<p>Verified recorded slips: '+history.length+'</p>':'')+
  (x.baselineNeeded?'<p class="warning">Verify the previously sent quantity from old records. Enter 0 only if none was sent.</p>':'')+
  (x.balance!==null&&x.balance<0?'<p class="warning">Over-dispatch: Qty exceeds the remaining order quantity.</p>':'');
 renderCloudHistory(row);
}
async function load(){
 if(busy)return;
 say('Checking live Cloud Work Orders and saved packing slips…');
 try{
  if(typeof cloudFetch!=='function')throw Error('Cloud connection unavailable');
  const snap=await cloudFetch();
  if(!snap||!Array.isArray(snap.payload?.pending)||!Number.isFinite(Number(snap.version)))throw Error('Invalid Cloud response');
  remote=snap;
  const sel=$('packSlipWO'),old=sel.value;sel.replaceChildren(new Option('Select Work Order',''));
  const list=[...snap.payload.pending].sort((a,b)=>Number(String(b.workNo||'').match(/\d+$/)?.[0]||0)-Number(String(a.workNo||'').match(/\d+$/)?.[0]||0));
  const seen=new Set();
  for(const r of list){
   const no=String(r.workNo||'').trim();if(!no||seen.has(no))continue;seen.add(no);
   sel.add(new Option(no+' · '+String(r.party||'').slice(0,30),no));
  }
  if(seen.has(old))sel.value=old;
  setOrderAddress();renderPackQuickSearch();
  say('Live Cloud verified · '+seen.size+' Work Orders · '+slips().length+' packing slips tracked');
  summary();
 }catch(e){remote=null;selected=null;verifiedSlip=null;renderPackQuickSearch();summary();say('Cloud unavailable: '+String(e.message||e)+'. No shipment save possible.',true)}
}
function uuid(){return typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'pack-'+Date.now()+'-'+Math.random().toString(36).slice(2)}
function compareOrder(a,b){
 return !!a&&!!b&&up(a.workNo)===up(b.workNo)&&up(a.party)===up(b.party)&&
 up(a.poNo)===up(b.poNo)&&String(a.orderQty)===String(b.orderQty)&&
 up(a.description)===up(b.description);
}
// Direct packing-only append. Preserve every unrelated server field and local draft.
async function directPackingAppend(latest,record,docNo,newOrders=[]){
 if(cloudBusy)throw Error('Another save is running. Retry after it finishes.');
 if(!latest||!validState(latest.payload)||!Number.isSafeInteger(Number(latest.version)))throw Error('Invalid database snapshot');
 const base=Number(latest.version),payload=clone(latest.payload);
 const check=window.CFM_MORNING_V445?.checkWorkBalanceDispatch;
 const lines=Array.isArray(record.items)&&record.items.length?record.items:[record];
 const physicalReady=record.cfmPhysicalReadyV1===true&&
  ['MANUAL CONFIRMED SHIPMENT','MANUAL CONFIRMED COMBINED SHIPMENT'].includes(up(record.source))&&
  !record.draft&&!!record.physicalReadyConfirmedAt&&
  Number(record.physicalReadyConfirmedQty)===lines.reduce((sum,i)=>sum+Number(i.thisDispatched??i.qty),0);
 if(physicalReady&&typeof check!=='function')throw Error('Packing validation unavailable. Refresh ERP before saving.');
 if(typeof check==='function')for(const item of lines){
  const actual=(latest.payload.pending||[]).filter(w=>up(w.workNo)===up(item.workNo));
  if(physicalReady&&actual.length!==1)throw Error(item.workNo+': Verify unique live Work Order before packing.');
  if(actual.length===1)check(latest.payload,actual[0],Number(item.thisDispatched??item.qty),Number(item.previousDispatched??0),physicalReady);
 }
 const log=Array.isArray(payload.packingSlips)?payload.packingSlips:[];
 if(log.some(x=>x.id===record.id||x.slipNo===record.slipNo))throw Error('Packing Slip identity already exists');
 payload.packingSlips=[...log,record];payload.packingSlipGlobalSequence=docNo.serial;
 if(newOrders.length)payload.packingManualOrders=[...(payload.packingManualOrders||[]),...newOrders];
 cloudBusy=true;
 let failure=null;
 try{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{
   const response=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+base,{
    method:'PATCH',signal:controller.signal,headers:{...cloudHeaders(),'Prefer':'return=representation','x-cfm-base-version':String(base)},
    body:JSON.stringify({payload,version:base+1,updated_at:new Date().toISOString()})});
   if(!response.ok)throw Error('Database refused save HTTP '+response.status);
   const result=await response.json();
   if(!Array.isArray(result)||result.length!==1)throw Error('Another device saved first');
  }catch(e){failure=e}finally{clearTimeout(timer)}
  let verified=null;
  // A slow phone can time out after the PATCH reached Cloud. Read again only;
  // never submit a second PATCH or create another slip.
  for(let attempt=0;attempt<3;attempt++){
   try{
    const live=await cloudFetch();
    if(live?.payload){verified=live;if((live.payload.packingSlips||[]).some(x=>x.id===record.id))break;}
   }catch(e){failure=failure||e;}
   if(attempt<2)await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
  }
  const hits=(verified?.payload?.packingSlips||[]).filter(x=>x.id===record.id);
  const got=hits[0];
  if(hits.length!==1||got.slipNo!==record.slipNo||Number(got.thisDispatched)!==Number(record.thisDispatched)||
     !newOrders.every(o=>(verified.payload.packingManualOrders||[]).some(x=>x.id===o.id)))
    throw Error('Packing save not verified'+(failure?': '+failure.message:'')+'. Check history before sending again.');
  window.CFM_PACK_UNIQUE_V414.verify(verified.payload,docNo);
  if(typeof cfmPendingAcceptBalanceSnapshot==='function')try{cfmPendingAcceptBalanceSnapshot(verified)}catch(_){}
  // Do not advance a stale local version or replace unrelated phone records.
  return verified;
 }finally{cloudBusy=false;try{if(!cloudDirty)setTimeout(()=>cloudPoll(),0)}catch(_){}}
}
window.CFM_DIRECT_PACK_APPEND_V436=directPackingAppend;
async function saveSlip(){
 if(busy)return;
 const wo=$('packSlipWO').value;const original=current(),amount=qty($('packSlipThis').value);
 if(!original||!remote){say('Select live Work Order first.',true);return}
 if(!Number.isSafeInteger(amount)||amount<=0){say('This Dispatch Qty must be a positive whole number.',true);return}
 let bundleData;
 try{
  if(!window.CFM_PACK_COMBINED_V407?.collect)throw Error('Bundle print module not loaded. Refresh ERP and retry.');
  bundleData=window.CFM_PACK_COMBINED_V407.collect(amount,true);
 }catch(e){say(String(e.message||e),true);return}
 const history=forWork(wo),requiresBaseline=legacy(original)&&history.length===0&&!manualFor(original).verified;
 const baselineValue=$('packSlipPrior').value.trim(),baseline=requiresBaseline?Number(baselineValue):0;
 if(requiresBaseline&&baselineValue===''){say('Previous dispatched qty must be verified for this older dispatch order.',true);return}
 if(!Number.isSafeInteger(baseline)||baseline<0){say('Earlier dispatched qty must be a whole number (0 or more).',true);return}
 const address=String($('packSlipPartyAddress')?.value||'').trim();
 if(!address){say('Ship-to / Party Address missing. Enter and verify it against the customer PO before saving.',true);return}
 const ordered=Number(original.orderQty);
 if(!Number.isSafeInteger(ordered)||ordered<=0||shipped(history,wo)+manualFor(original).qty+baseline+amount>ordered){say('Dispatch exceeds Work Order Qty, or order quantity is invalid.',true);return}
 if(typeof cloudFetch!=='function'||typeof cloudHeaders!=='function'){say('Database connection not available.',true);return}
 if(cloudBusy){say('Another save is running. Retry when finished.',true);return}
 if(!confirm('Confirm '+amount+' Nos for '+wo+' are PHYSICALLY READY, packed and releasing for dispatch?\nOnly confirm actual material. Cutting, stitching, finishing and packing entries can be logged in the evening. This saves the numbered slip; no automatic stage or stock entry.'))return;
 busy=true;$('packSlipSave').disabled=true;
 let record=null;
 try{
  const latest=await cloudFetch();
  if(!latest||!Array.isArray(latest.payload?.pending))throw Error('Live Cloud cannot be verified');
  if(!Number.isSafeInteger(Number(latest.version)))throw Error('Invalid database version');
  const liveRow=latest.payload.pending.find(r=>r.workNo===wo);
  if(!compareOrder(original,liveRow)||!!liveRow.archived||legacy(original)!==legacy(liveRow))throw Error('Work Order details changed. No dispatch recorded');
  const liveLog=Array.isArray(latest.payload.packingSlips)?latest.payload.packingSlips:[];
  const rows=liveLog.filter(x=>up(x.workNo)===up(wo)||(Array.isArray(x.items)&&x.items.some(i=>up(i.workNo)===up(wo))));
  if(typeof window.CFM_PACK_UNIQUE_V414?.next!=='function')throw Error('Unique Packing Slip number service unavailable. Refresh ERP V414.');
  const documentNo=window.CFM_PACK_UNIQUE_V414.next(latest.payload);
  if(JSON.stringify(rows)!==JSON.stringify(history))throw Error('This shipment history changed. Refresh and check remaining quantity.');
  if(JSON.stringify(manualFor(liveRow))!==JSON.stringify(manualFor(original)))throw Error('Manual dispatch balance changed. Refresh.');
  const prev=shipped(rows,wo)+manualFor(liveRow).qty+baseline,balance=ordered-prev-amount;
  if(balance<0)throw Error('New shipment exceeds remaining Work Order Qty');
  record={
   id:uuid(),slipNo:documentNo.slipNo,packingSlipSerial:documentNo.serial,
   workNo:wo,party:liveRow.party||'',partyAddress:address,poNo:liveRow.poNo||'',dispatchMeta:readPackingMeta('packSlipDialog'),
   poDate:field(liveRow,['poDate','purchaseOrderDate']),orderDate:liveRow.orderDate||'',
   customerItemNo:packingWOFields(liveRow).customerItemNo,size:packingWOFields(liveRow).size,
   micron:packingWOFields(liveRow).micron,
   description:packingWOFields(liveRow).description,description2:packingWOFields(liveRow).description2,
   efpplCode:packingWOFields(liveRow).efpplCode,
   orderQty:ordered,previousDispatched:prev,manualPreviousBaseline:baseline,
   thisDispatched:amount,totalDispatched:prev+amount,balanceAfter:balance,
   bundleCount:bundleData.bundleCount,bundleQtys:bundleData.bundleQtys,packages:bundleData.packages,
   createdAt:new Date().toISOString(),notes:String($('packSlipRemarks').value||'').trim(),
   source:'MANUAL CONFIRMED SHIPMENT',operator:typeof deviceLabel==='function'?deviceLabel():'',
   cfmPhysicalReadyV1:true,physicalReadyConfirmedAt:new Date().toISOString(),physicalReadyConfirmedQty:amount
  };
  const confirmed=await directPackingAppend(latest,record,documentNo);
  remote=confirmed;verifiedSlip=record;clearPackingMeta('packSlipDialog');
  $('packSlipThis').value='';$('packSlipPrior').value='';
  summary();
  say('✓ SAVED TO LIVE CLOUD: '+record.slipNo+' · This dispatch '+amount+' · Total sent '+record.totalDispatched+' · Balance '+record.balanceAfter);
  verifiedSlip=record;$('packSlipPrint').disabled=false;$('packSlipA4').disabled=false;$('packSlipCarton').disabled=false;
  showPackingBill(record);
 }catch(e){
  verifiedSlip=null;
  say('⚠ '+String(e.message||e)+'. If save may have reached Cloud, press Refresh and inspect history. Do not duplicate dispatch.',true);
 }finally{busy=false;$('packSlipSave').disabled=false;$('packSlipBillNow').disabled=!forWork($('packSlipWO').value).some(isSavedBillSlip);updateShipSaveButton()}
}

function printSafe(v){return esc(v===null||v===undefined||v===''?'—':v)}
function logoHtml(color='#153968',width=92,height=72){
 const brand=window.CFM_EAGLE_BRAND;
 return brand?.logoSvg?.(width,height,color)||'<strong style="font-size:38px;color:'+color+'">E</strong>';
}
function originalWordmarkHtml(){
 const brand=window.CFM_EAGLE_BRAND;
 return brand?.wordmarkPath?
 '<svg class="eagle-wordmark" viewBox="0 0 465 80" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="EAGLE" preserveAspectRatio="xMinYMid meet"><path d="'+brand.wordmarkPath+'" fill="#111" fill-rule="evenodd"/></svg>':
 '<span>EAGLE</span>';
}
// Print from the saved dispatch snapshot; drafts are explicitly marked and
// never save to Cloud or change order/cutting/stock data.
// V381: one print layout for Cloud dispatch, its reprints, and legacy packing
// records. Pure rendering: it never records a dispatch or mutates the ERP.
function printSlip(a4=false,record=null){
 const r=record||verifiedSlip;
 if(!r){say('Choose a Work Order, saved slip or legacy packing record.',true);return}
 // V407: one A4 Landscape print job = one Slip + one label per physical Bundle.
 if(window.CFM_PACK_COMBINED_V407?.open){
  const wo=remote?.payload?.pending?.find(x=>up(x.workNo)===up(r.workNo)&&up(x.party)===up(r.party)&&up(x.poNo)===up(r.poNo));
  window.CFM_PACK_COMBINED_V407.open(r,{workOrder:wo||{}});
  return;
 }
 // V401 uses the exact Cloud-confirmed snapshot, or a clearly marked read-only draft.
 // This only opens a print preview; it NEVER records dispatch or alters stock.
 if(window.CFM_PACKING_PREVIEW_V401?.open){
  const wo=remote?.payload?.pending?.find(x=>up(x.workNo)===up(r.workNo)&&up(x.party)===up(r.party)&&up(x.poNo)===up(r.poNo));
  window.CFM_PACKING_PREVIEW_V401.open(r,{a4:true,workOrder:wo||null});
  return;
 }
 const w=window.open('','_blank');if(!w){say('Enable pop-ups for Packing Slip print.',true);return}
 const wo=remote?.payload?.pending?.find(x=>up(x.workNo)===up(r.workNo)&&up(x.party)===up(r.party)&&up(x.poNo)===up(r.poNo));
 const pick=(stored,work)=>String(stored??'').trim()||String(work??'').trim();
 const address=pick(r.partyAddress,wo?partyShipAddress(wo):'');
 const item=pick(r.customerItemNo,wo?customerItem(wo):'');
 const code=pick(r.efpplCode,wo?.itemCode||wo?.efpplCode||'');
 const size=pick(r.size,packingWOFields(wo).size);
 const micron=pick(r.micron,packingWOFields(wo).micron);
 const poDate=pick(r.poDate,field(wo,['poDate','purchaseOrderDate']));
 const draft=!!r.draft,legacy=!!r.legacy;
 const fmt=x=>x===null||x===undefined||String(x).trim()===''?'—':String(x);
 const items=Array.isArray(r.items)&&r.items.length?r.items:[{
  workNo:r.workNo,customerItemNo:item,efpplCode:code,
  description:pick(r.description,wo?.description||''),
  description2:pick(r.description2,wo?.description2||''),size,micron,
  qty:r.thisDispatched
 }];
 const cell=(name,v)=>'<div class="meta-cell"><small>'+esc(name)+'</small><strong>'+printSafe(fmt(v))+'</strong></div>';
 const page=a4?'@page{size:A4 landscape;margin:10mm}':'@page{size:A5 landscape;margin:7mm}';
 const title=draft?'DRAFT / NOT DISPATCHED':legacy?'LEGACY PACKING RECORD':'PACKING SLIP';
 const head='<div class="header"><div class="brand">'+
 '<div class="logo">'+logoHtml('#000',78,65)+'</div><div class="brand-text">'+
 '<div class="brandname">'+originalWordmarkHtml()+'</div>'+
 '<div class="company">FILTRATION PRODUCT PVT. LTD.</div>'+
 '<div class="iso">An ISO 9001:2015 Certified Company</div></div></div>'+
 '<div class="header-right"><div class="doc-title">PACKING SLIP</div>'+
 '<div class="doc-sub">EAGLE · ORIGINAL WORK ORDER REFERENCE</div>'+
 '<div class="doc-status">'+(draft?'DRAFT / NOT DISPATCHED':legacy?'LEGACY PACKING RECORD':'')+'</div>'+
 '<div class="doc-ref">'+printSafe(r.slipNo)+'</div></div></div>'+
 '<div class="tagline">Mfg. of All Types of Industrial Filters, Bag Filters, & Automobile Filters.</div>';
 const refs='<div class="refs">'+cell('PACKING SLIP NO.',r.slipNo)+
 cell('SLIP DATE',String(r.createdAt||r.date||'').slice(0,10))+
 cell('CUSTOMER PO NO.',r.poNo)+cell('CUSTOMER PO DATE',poDate)+'</div>';
 const party='<div class="party-grid"><section><div class="section-title">CUSTOMER / PARTY</div>'+
 '<div class="party-name">'+printSafe(r.party)+'</div>'+
 '<div class="address-title">SHIP TO / DELIVERY ADDRESS</div>'+
 '<div class="address">'+(address?esc(address):'<i>Not available in the Work Order — verify against customer PO.</i>')+'</div></section>'+
 '<section><div class="section-title">ORDER REFERENCE</div>'+
 '<div class="ref-line"><span>WORK ORDER</span><b>'+printSafe(r.workNo||items.map(x=>x.workNo).join(', '))+'</b></div>'+
 '<div class="ref-line"><span>PO NO.</span><b>'+printSafe(r.poNo)+'</b></div>'+
 '<div class="ref-line"><span>CUSTOMER ITEM</span><b>'+printSafe(item||items[0]?.customerItemNo)+'</b></div>'+
 '<div class="ref-line"><span>EFPPL CODE</span><b>'+printSafe(code||items[0]?.efpplCode)+'</b></div>'+
 '</section></div>';
 const row=(x,i)=>'<tr><td class="center">'+(i+1)+'</td>'+
 '<td>'+printSafe(x.workNo)+'</td><td>'+printSafe(x.customerItemNo)+'</td>'+
 '<td>'+printSafe(x.efpplCode)+'</td><td class="desc">'+printSafe(x.description)+'</td>'+
 '<td class="desc">'+printSafe(x.description2)+'</td>'+
 '<td class="center">'+printSafe(x.size)+'</td><td class="center">'+printSafe(x.micron)+'</td>'+
 '<td class="center strong">'+printSafe(fmt(x.qty))+'</td></tr>';
 const tab='<div class="section-heading">PRODUCT DETAILS · AS PER WORK ORDER / CUSTOMER PO</div>'+
 '<table><colgroup><col style="width:4%"><col style="width:10%"><col style="width:10%">'+
 '<col style="width:15%"><col style="width:20%"><col style="width:20%">'+
 '<col style="width:7%"><col style="width:8%"><col style="width:6%"></colgroup>'+
 '<thead><tr><th>SR.</th><th>WORK ORDER</th><th>CUSTOMER ITEM</th><th>EFPPL CODE</th>'+
 '<th>PRODUCT DESCRIPTION</th><th>TECHNICAL SPECIFICATION</th><th>SIZE</th><th>MICRON</th>'+
 '<th>'+(legacy?'PACKED':'DISPATCH')+' QTY</th></tr></thead>'+
 '<tbody>'+items.map(row).join('')+'</tbody></table>';
 const metrics=legacy?
  '<div class="metrics legacy-metrics">'+cell('TOTAL PACKED QTY',r.thisDispatched)+
   cell('TOTAL PACKAGES',r.packages)+
   cell('PREVIOUS DISPATCH','Not verified')+
   cell('DISPATCH STATUS','Historical packing record')+'</div>':
  '<div class="metrics">'+cell('ORDER QTY',r.orderQty)+
  cell('PREVIOUS SENT',r.previousDispatched)+cell('THIS DISPATCH',r.thisDispatched)+
  cell('TOTAL SENT',r.totalDispatched)+cell('BALANCE',r.balanceAfter)+'</div>';
 const tail='<div class="footer">'+
 '<div class="remarks"><span>DISPATCH / LR / COURIER REMARKS</span><b>'+printSafe(r.notes)+'</b></div>'+
 '<div class="signatures"><div>PREPARED BY<strong>'+printSafe(r.operator)+'</strong></div>'+
 '<div>PACKED BY<strong>'+printSafe(r.packedBy||'____________')+'</strong></div>'+
 '<div>CHECKED BY<strong>____________</strong></div>'+
 '<div>RECEIVED BY<strong>____________</strong></div></div>'+
 '<div class="disclaimer">'+(draft?'DRAFT — NO GOODS DISPATCHED BY THIS PREVIEW':
  legacy?'HISTORICAL PACKING RECORD — previous dispatch quantities have not been verified':
  'CONFIRMED DISPATCH · REPRINT DOES NOT SAVE ANOTHER SHIPMENT')+
 '</div></div>';
 const css=page+[
 '*{box-sizing:border-box}html,body{margin:0;color:#111;background:#fff;font:11px/1.3 Arial,Helvetica,sans-serif}',
 '.sheet{width:100%;margin:0 auto;max-width:100%;background:#fff}',
 '.header{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #111;padding-bottom:6px;gap:18px}',
 '.brand{display:flex;gap:10px;align-items:center;width:60%;min-width:0}.brand .logo{width:70px;flex:none}.brand .logo svg{max-width:100%;height:auto}',
 '.brand-text{min-width:0}.brandname{height:36px;max-width:270px}.brandname .eagle-wordmark{height:34px;width:100%;display:block}',
 '.company{font-size:13px;font-weight:800;letter-spacing:.1px}.iso{font-size:9px;font-weight:700}',
 '.header-right{text-align:right;min-width:0}.doc-title{font:800 25px Arial;letter-spacing:1px}.doc-sub{font:700 9px Arial;letter-spacing:.5px}',
 '.doc-ref{font:bold 13px Arial;padding-top:5px}.doc-status{font:bold 10px Arial;letter-spacing:.4px;margin-top:3px}.tagline{font:bold 10px Arial;padding:5px 1px;border-bottom:1px solid #111}',
 '.refs,.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid #111;border-right:0;margin-top:9px}',
 '.meta-cell{border-right:1px solid #111;padding:6px 8px;min-width:0;overflow-wrap:anywhere}',
 '.meta-cell small{font-size:8.5px;font-weight:800;display:block;letter-spacing:.3px;margin-bottom:4px}',
 '.meta-cell strong{font-size:12px;font-weight:800;display:block;white-space:pre-wrap}',
 '.party-grid{display:grid;grid-template-columns:1.12fr 1fr;border:1px solid #111;margin-top:9px}',
 '.party-grid section{padding:9px 11px;min-width:0;overflow-wrap:anywhere}.party-grid section+section{border-left:1px solid #111}',
 '.section-title{font:bold 10px Arial;border-bottom:1px solid #aaa;padding-bottom:4px;margin-bottom:7px;letter-spacing:.4px}',
 '.party-name{font:800 15px Arial;margin-bottom:7px}.address-title{font:bold 9px Arial;color:#333;margin-bottom:2px}',
 '.address{font:bold 11px/1.4 Arial;white-space:pre-wrap;min-height:24px}.address i{font-weight:400;color:#555}',
 '.ref-line{display:grid;grid-template-columns:92px 1fr;gap:7px;padding:3px 0;border-bottom:1px solid #ddd;overflow-wrap:anywhere}',
 '.ref-line span{font:800 9px Arial}.ref-line b{font:800 11px Arial}',
 '.section-heading{font:bold 10px Arial;letter-spacing:.4px;margin:11px 0 5px}',
 'table{width:100%;border-collapse:collapse;table-layout:fixed;font:10px/1.25 Arial}',
 'td,th{border:1px solid #111;padding:8px 5px;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}',
 'th{font:800 8px Arial;text-align:center;background:#fff}.desc{font-weight:700}.center{text-align:center}.strong{font-weight:800}',
 '.metrics{grid-template-columns:repeat(5,minmax(0,1fr));margin-top:10px}.metrics .meta-cell{text-align:center}',
 '.metrics .meta-cell strong{font:bold 17px Arial}.legacy-metrics{grid-template-columns:repeat(4,1fr)}',
 '.footer{margin-top:8px}.remarks{border:1px solid #111;padding:7px 9px;min-height:32px}',
 '.remarks span{display:block;font-size:8px;font-weight:800;margin-bottom:4px}.remarks b{display:block;white-space:pre-wrap}',
 '.signatures{display:grid;grid-template-columns:repeat(4,1fr);gap:18px;margin-top:24px}',
 '.signatures>div{border-top:1px solid #111;padding-top:5px;font:800 9px Arial}.signatures strong{display:block;font-size:10px;margin-top:4px}',
 '.disclaimer{border-top:1px solid #ccc;margin-top:12px;padding:5px 0;font:bold 8px Arial;letter-spacing:.2px}',
 '@media print{.sheet{break-inside:avoid}html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}'
 ].join('');
 const html='<!doctype html><html><head><meta charset="utf-8"><title>'+printSafe(r.slipNo)+'</title>'+
 '<style>'+css+'</style></head><body><main class="sheet">'+head+refs+party+tab+metrics+tail+
 '</main><script>addEventListener("load",function(){focus();print()})<\/script></body></html>';
 w.document.open();w.document.write(html);w.document.close();
}
function previewFromWorkOrder(){
 const row=current();
 if(!row){say('Choose a Work Order to preview the Packing Slip.',true);return}
 // A draft preview must work even when the optional combined-bundle renderer is offline.
 // Dispatch confirmation still uses the strict production checks; this fallback only prints.
 let bundleData={bundleCount:1,bundleQtys:[Number($('packSlipThis')?.value)||0],packages:[]};
 if(typeof window.CFM_PACK_COMBINED_V407?.collect==='function'){
  try{bundleData=window.CFM_PACK_COMBINED_V407.collect(Number($('packSlipThis')?.value)||0,false)}
  catch(e){say(String(e.message||e),true);return}
 }
 let meta;try{meta=readPackingMeta('packSlipDialog')}catch(e){say(e.message,true);return}
 const history=forWork(row.workNo),data=packingWOFields(row);
 const x=packingSlipQuantityView(row,history,$('packSlipThis')?.value,$('packSlipPrior')?.value);
 if(x.earlier===null){say('Verify the previously sent quantity before preview.',true);return}
 if(!Number.isSafeInteger(x.now)||x.now<=0||x.balance===null||x.balance<0){say('Enter a valid dispatch quantity within the order balance.',true);return}
 printSlip(true,{
  draft:true,slipNo:'PREVIEW ONLY',workNo:data.workNo,party:data.party,
  partyAddress:String($('packSlipPartyAddress')?.value||'').trim(),
  poNo:data.poNo,poDate:data.poDate,
  customerItemNo:data.customerItemNo,efpplCode:data.efpplCode,
  size:data.size,micron:data.micron,description:data.description,description2:data.description2,
  orderQty:x.ordered,previousDispatched:x.earlier,thisDispatched:x.now,
  totalDispatched:x.total,balanceAfter:x.balance,
  bundleCount:bundleData.bundleCount,bundleQtys:bundleData.bundleQtys,packages:bundleData.packages,
  createdAt:new Date().toISOString(),
  notes:$('packSlipRemarks')?.value||'',dispatchMeta:meta,operator:'',source:'DRAFT — READ ONLY'
 });
}
function printCartonLabel(record=null){
 const r=record||verifiedSlip;if(!r){say('Select a saved Packing Slip or confirm dispatch first.',true);return}
 // Legacy button redirects to the SAME combined Packing Slip + Bundle Label print.
 if(window.CFM_PACK_COMBINED_V407?.open){
  const wo=remote?.payload?.pending?.find(x=>up(x.workNo)===up(r.workNo)&&up(x.party)===up(r.party)&&up(x.poNo)===up(r.poNo));
  window.CFM_PACK_COMBINED_V407.open(r,{workOrder:wo||{}});
  return;
 }
 // V404: Use one clear 4×4 label preview for confirmed/reprint records.
 // Label preview NEVER records another shipment or changes production data.
 if(window.CFM_PACKING_LABEL_V404?.open){
  const wo=remote?.payload?.pending?.find(x=>up(x.workNo)===up(r.workNo)&&up(x.party)===up(r.party)&&up(x.poNo)===up(r.poNo));
  window.CFM_PACKING_LABEL_V404.open(r,wo||{});return;
 }
 const w=window.open('','_blank');if(!w){say('Enable pop-ups for Packing Label print.',true);return}
 const header='<header><div class="mark">'+logoHtml('#000',70,55)+'</div><div>'+originalWordmarkHtml()+'<small>FILTRATION PRODUCT PVT. LTD.</small></div>'+
 '<div class="kind">PACKING LABEL</div></header>';
 const main='<div class="cell party"><small>SHIP TO / PARTY</small><strong>'+printSafe(r.party)+'</strong></div>'+
 '<div class="twocol"><div class="cell"><small>PACKING SLIP NO.</small><b>'+printSafe(r.slipNo)+'</b></div>'+
 '<div class="cell"><small>WORK ORDER NO.</small><b>'+printSafe(r.workNo)+'</b></div></div>'+
 '<div class="twocol"><div class="cell"><small>PO NO.</small><b>'+printSafe(r.poNo)+'</b></div>'+
 '<div class="cell"><small>DATE</small><b>'+printSafe(String(r.createdAt||'').slice(0,10))+'</b></div></div>'+
 '<div class="cell"><small>ITEM / DESCRIPTION</small><b>'+printSafe(r.description)+'</b></div>'+
 '<div class="cell"><small>SPECIFICATION / DESCRIPTION 2</small><b>'+printSafe(r.description2)+'</b></div>'+
 '<div class="cell"><small>EFPPL PRODUCT CODE</small><b>'+printSafe(r.efpplCode)+'</b></div>'+
 '<div class="qty"><div><small>THIS DISPATCH QTY</small><b>'+printSafe(r.thisDispatched)+'</b></div>'+
 '<div><small>ORDER QTY</small><b>'+printSafe(r.orderQty)+'</b></div>'+
 '<div><small>BALANCE</small><b>'+printSafe(r.balanceAfter)+'</b></div></div>';
 const css=[
 '@page{size:101.6mm 101.6mm;margin:0}*{box-sizing:border-box}html,body{width:101.6mm;height:101.6mm;margin:0;font-family:Arial,sans-serif;color:#111;background:#fff}',
 '.label{width:101.6mm;height:101.6mm;padding:4mm;overflow:hidden}.sheet{border:1px solid #111;padding:2mm;height:100%}',
 'header{display:flex;align-items:center;gap:2mm;border-bottom:2px solid #111;padding-bottom:1mm;margin-bottom:2mm}',
 '.mark svg{width:15mm;height:11mm}header .eagle-wordmark{display:block;width:78px;height:17px}header small{display:block;font:bold 7px Arial}',
 '.kind{margin-left:auto;font:bold 10px Arial;border:1px solid #111;padding:2px;white-space:nowrap}',
 '.cell{padding:1mm;border-bottom:1px solid #aaa;overflow-wrap:anywhere;min-height:7mm}',
 '.cell small,.qty small{display:block;font-size:7px;color:#555;margin-bottom:1mm}.cell b,.cell strong{font-size:10px;line-height:1.15}.party strong{font-size:12px}',
 '.twocol{display:grid;grid-template-columns:1fr 1fr}.twocol .cell:first-child{border-right:1px solid #aaa}',
 '.qty{display:grid;grid-template-columns:1.2fr 1fr 1fr;border:1px solid #111;margin-top:2mm}',
 '.qty>div{padding:1mm;text-align:center}.qty>div+div{border-left:1px solid #111}.qty b{font:bold 17px Arial;display:block}',
 '@media print{html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}'
 ].join('');
 const html='<!doctype html><html><head><meta charset="utf-8"><title>Carton Label '+printSafe(r.slipNo)+'</title><style>'+
 css+'</style></head><body><div class="label"><div class="sheet">'+header+main+'</div></div>'+
 '<script>window.addEventListener("load",function(){window.focus();window.print()})<\/script></body></html>';
 w.document.open();w.document.write(html);w.document.close();
}
function build(){
 const style=document.createElement('style');style.textContent=
 '#packSlipTop{display:flex!important;align-items:center;gap:8px;margin:9px 0;padding:8px;border:1px solid #171717;border-radius:9px;background:#fff}'+
 '#packSlipOpen{background:#171717;color:#fff;border:0;border-radius:7px;padding:11px 14px;font:bold 13px Arial;cursor:pointer}'+
 '#packSlipDialog{width:min(850px,96vw);max-height:94dvh;overflow:auto;border:1px solid #9eb3c8;border-radius:12px;padding:0;background:#f9fcff;color:#153b58}'+
 '#packSlipDialog::backdrop{background:#102638aa}#packSlipDialog *{box-sizing:border-box;font-family:Arial,sans-serif}'+
 '#packSlipDialog .phead{background:#123e6b;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px}'+
 '#packSlipDialog .pbody{padding:12px;display:grid;grid-template-columns:1fr 1fr;gap:14px}'+
 '#packSlipDialog label{display:block;margin:9px 0;font-size:12px;font-weight:700}'+
 '#packSlipDialog input,#packSlipDialog select,#packSlipDialog textarea{display:block;width:100%;padding:9px;border-radius:7px;border:1px solid #b2cbdf;background:white;color:#153952;margin:5px 0;font-size:13px}'+
 '#packSlipHistorySearch[hidden]{display:none!important}'+
 '#packSlipDialog button{border:1px solid #9fbed8;border-radius:8px;padding:9px 11px;background:#fff;color:#194b73;font:bold 12px Arial;cursor:pointer}'+
 '#packSlipDialog button.action{background:#105c96;color:#fff}#packSlipDialog button:disabled{opacity:.5;cursor:not-allowed}'+
 '#packSlipDialog .packgrid{display:grid;grid-template-columns:1fr 1fr;gap:7px}#packSlipDialog .packgrid div{padding:10px;border:1px solid #b5c6d9;background:#fff;border-radius:8px}'+
 '#packSlipDialog .packgrid small{font-size:10px;display:block;color:#4a6780}#packSlipDialog .packgrid b{font-size:20px}'+
 '#packSlipDialog .pack-wo-fields{border:1px solid #bfd6e8;background:#eef7fd;border-radius:8px;padding:10px;margin-top:8px;font:600 11px/1.6 Arial;color:#1b4565}'+
 '#packSlipDialog .packdesc,#packSlipDialog .warning{font-size:12px;line-height:1.5}#packSlipDialog .warning{color:#a12626;font-weight:700}'+
 '#packSlipDialog .entry{border-bottom:1px solid #d6e2ed;padding:8px 0;font-size:12px}#packSlipDialog .entry small{display:block;color:#527083;margin-top:3px}'+
 '#packSlipDialog .pfoot{position:sticky;bottom:0;background:#fff;border-top:1px solid #d3e2ee;padding:10px;display:flex;gap:7px;flex-wrap:wrap}'+
 '#packSlipMsg{font-size:12px;line-height:1.5;padding:8px 12px}'+
 '#packSlipHistory .pack-delete-row{background:#fff1f1!important;border-color:#e7a3a3!important;color:#a52b32!important;margin-left:4px}'+
 '@media(max-width:680px){#packSlipDialog .pbody{grid-template-columns:1fr;padding:9px}}';
 document.head.append(style);
 const d=document.createElement('dialog');d.id='packSlipDialog';
 d.innerHTML='<div class="phead"><div><strong>Packing Slip</strong><div class="cfmPackingSub">Eagle Filtration · Packing & Dispatch</div></div><button id="packSlipClose">✕ Close</button></div>'+
 '<div class="pbody"><div><h3 class="cfmPackingSection">1. Order &amp; Packing</h3><label>Find Work Order<input id="packSlipQuickFind" type="search" autocomplete="off" placeholder="WO number, company or PO"></label><div id="packSlipQuickMatches" aria-label="Matching Work Orders" hidden></div><label>Work Order<select id="packSlipWO"><option value="">Select Work Order</option></select></label><button id="packSlipReload">↻ Refresh Cloud</button>'+
 '<label>Ship-to / Party Address *<textarea id="packSlipPartyAddress" rows="3" placeholder="Auto from Work Order; otherwise exact customer PO shipping address" spellcheck="false"></textarea></label><select id="packSlipPartyAddressChoices" hidden aria-label="Saved ship-to addresses"></select><button type="button" id="packSlipShipSave" disabled>Save Ship-to Address</button> <small id="packSlipShipSaveStatus" role="status"></small> <small id="packSlipPartyAddressSource" role="status"></small> <a id="packSlipPartyAddressPublicSource" target="_blank" rel="noopener noreferrer" hidden>Company address source</a> <a id="packSlipPartyAddressMaps" target="_blank" rel="noopener noreferrer" hidden>Find on Google Maps</a>'+
 '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px"><button type="button" id="packSlipQuickOne" disabled>1 Pc</button><button type="button" id="packSlipQuickFull" disabled>Full Balance</button><small id="packSlipQuickQtyNote" role="status"></small></div>'+
 '<label>THIS Dispatch Qty (actual nos)<input id="packSlipThis" type="number" inputmode="numeric" min="1" step="1" placeholder="Qty sent today"></label>'+
 '<div id="packSlipBaselineWrap" hidden><label>Earlier Dispatched Qty (verify old dispatch)<input id="packSlipPrior" type="number" min="0" step="1" placeholder="Enter from old challan; 0 only if none"></label></div>'+
 '<label>Dispatch Remark / LR (optional)<input id="packSlipRemarks" placeholder="Courier / LR / dispatch notes"></label>'+
 '<p style="font-size:11px">Physically ready material only: confirm actual packed quantity and save the numbered slip at dispatch. Evening stage entries are separate. Reprint does not record another shipment.</p>'+
 '</div><div><h3 class="cfmPackingSection">2. Quantities &amp; History</h3><div id="packSlipSummary">Select Work Order.</div><section id="packSlipAccountRequest" hidden></section><div id="packSlipHistoryTools" style="margin-top:10px"><button type="button" id="packSlipCloudHistory">📄 Saved Slips / Bill Request</button><input id="packSlipHistorySearch" type="search" hidden placeholder="Find slip number, company, WO or PO" aria-label="Search saved Cloud packing slips"></div><div id="packSlipHistory" style="margin-top:8px;max-height:420px;overflow:auto"></div></div></div>'+
 '<div id="packSlipMsg" role="status">Load live Cloud to begin.</div>'+
 '<div class="pfoot"><button id="packSlipDeleteOne" type="button">🗑 Delete Single</button><button id="packSlipDeleteAll" type="button">🗑 Delete All Demo Slips</button><button id="packSlipPreview">👁 A4 Preview (No Save)</button><button id="packSlipSave" class="action">✓ Confirm Ready &amp; Save Slip</button><button id="packSlipPrint" disabled>👁 Saved Slip Preview</button><button id="packSlipBillList" type="button">📄 Saved Slips / Bill Request</button><button id="packSlipBillNow" type="button" disabled title="For the latest saved slip of this Work Order. Use History for an older slip.">📄 Bill Request</button><button id="packSlipA4" disabled>🖨 A4 Landscape Preview & Print</button><button id="packSlipCarton" disabled>📦 Print Packing Label 4×4</button></div>';
 document.body.append(d);
 installAddressPaste('packSlipPartyAddress',()=>JSON.stringify([$('packSlipWO')?.value,current()?.party,current()?.poNo]));
 installPackingMeta('packSlipDialog','packSlipRemarks');
 $('packSlipClose').onclick=()=>d.close();
 $('packSlipDeleteOne').onclick=()=>deletePackingSlips(false);
 $('packSlipDeleteAll').onclick=()=>deletePackingSlips(true);
 // Reprint saved history without creating a second shipment or touching stock.
 $('packSlipHistory').onclick=e=>{
  const note=e.target?.closest?.('[data-edit-pack-note]');
  if(note){void window.CFM_RECORD_EDIT_V1?.open('packing',note.dataset.editPackNote,read=>{remote=read;summary();});return;}
  const b=e.target?.closest?.('button[data-pack-id]');
  if(!b)return;
  const item=slips().find(x=>String(x.id)===String(b.dataset.packId));
  if(!item){say('Slip not present in live Cloud history. Refresh first.',true);return}
  if(b.dataset.kind==='bill'){showPackingBill(item,true);return}
  if(b.dataset.kind==='bill-copy'){
   if(b.disabled||busy)return;
   const api=window.CFM_ADV_BILL_V444;
   if(!api?.copyPackingRequest){say('Bill Request not loaded. Refresh ERP and try again.',true);return;}
   b.disabled=true;say('Checking saved Bill Request for '+item.slipNo+'…');
   void api.copyPackingRequest(item,m=>say(m)).then(result=>{if(result===false)showPackingBill(item,true)}).finally(()=>{b.disabled=false});
   return;
  }
  if(b.dataset.kind==='delete'){deletePackingSlips(false,String(item.id));return}
  if(b.dataset.kind==='carton')printCartonLabel(item);
  else printSlip(true,item);
 };
 $('packSlipCloudHistory').onclick=$('packSlipBillList').onclick=openCloudHistory;
 $('packSlipHistorySearch').oninput=()=>renderCloudHistory();
 $('packSlipQuickFind').addEventListener('input',renderPackQuickSearch);
 $('packSlipQuickFind').addEventListener('keydown',e=>{
  if(e.key!=='Enter')return;e.preventDefault();
  const q=e.target.value,rows=quickPackingMatches(remote?.payload?.pending||[],q);
  const exact=/^(?:CFM[ /-]*)?\d+$/i.test(q.trim())?rows.find(r=>woKey(r.workNo)===woKey(q)):null;
  if(exact||rows.length===1)choosePackQuick((exact||rows[0]).workNo);
 });
 $('packSlipQuickMatches').onclick=e=>{const wo=e.target.closest('button[data-pack-quick-wo]')?.dataset.packQuickWo;if(wo)choosePackQuick(wo);};
 $('packSlipQuickOne').onclick=()=>fillPackQuickQty(false);$('packSlipQuickFull').onclick=()=>fillPackQuickQty(true);
 $('packSlipWO').onchange=()=>{$('packSlipQuickFind').value='';renderPackQuickSearch();clearPackingMeta('packSlipDialog');$('packSlipThis').value='';$('packSlipPrior').value='';$('packSlipShipSaveStatus').textContent='';setOrderAddress();summary()};
 $('packSlipPartyAddress').oninput=()=>{updateShipSaveButton();summary()};
 $('packSlipShipSave').onclick=saveShipToOnly;
 $('packSlipPreview').onclick=previewFromWorkOrder;
 $('packSlipReload').onclick=load;
 $('packSlipBillNow').onclick=()=>showPackingBill(forWork($('packSlipWO').value).filter(isSavedBillSlip).at(-1),true);
 $('packSlipThis').oninput=summary;$('packSlipPrior').oninput=summary;
 $('packSlipSave').onclick=saveSlip;$('packSlipPrint').onclick=()=>printSlip(false);$('packSlipA4').onclick=()=>printSlip(true);$('packSlipCarton').onclick=()=>printCartonLabel();
}

// V405: Cloud-first item deletion. Never pre-save a local snapshot and then
// try to sync it: this caused a deleted slip to reappear when Cloud push failed.
// Atomic version check preserves every other Cloud field byte-for-byte.
async function deletePackingSlips(all,specificId=null){
 if(busy)return;
 if(!remote){say('Refresh Cloud before deleting.',true);return}
 const existing=slips();
 if(!existing.length){say('No saved Packing Slips found in verified Cloud.');return}
 let selected=[];
 if(all){selected=existing.slice()}
 else if(specificId!==null){
  const one=existing.find(x=>String(x.id)===String(specificId));
  if(!one){say('Selected slip no longer exists in Cloud history. Refresh.',true);return}
  selected=[one];
 }else{
  const wo=$('packSlipWO')?.value||'';
  const choices=existing.filter(x=>!wo||up(x.workNo)===up(wo)||(Array.isArray(x.items)&&x.items.some(i=>up(i.workNo)===up(wo))));
  const input=prompt('Enter exact Cloud Packing Slip No.:\n'+choices.map(x=>x.slipNo||x.id).join('\n'));
  if(input===null)return;
  selected=choices.filter(x=>String(x.slipNo||'')===input.trim()||String(x.id)===input.trim());
  if(selected.length!==1){say('Slip number missing or ambiguous. Nothing deleted.',true);return}
 }
 const ids=selected.map(x=>String(x.id)),labels=selected.map(x=>String(x.slipNo||x.id));
 if(new Set(ids).size!==ids.length||ids.some(x=>!x)){say('Missing/duplicate Slip IDs. No deletion.',true);return}
 if(!confirm('DELETE '+ids.length+' Packing Slip(s) from LIVE Cloud?\n'+labels.join('\n')+
   '\nOnly selected slip ledger entries will be removed. Work Orders, Cutting, Stock and Dispatch status stay unchanged.'))return;
 if(!confirm('Final confirmation: delete exactly '+ids.length+' dummy/test Slip(s)?\n'+labels.join(', ')))return;
 if(typeof cloudFetch!=='function'||typeof cloudHeaders!=='function'||
    typeof CLOUD_URL==='undefined'||typeof safeStorage==='undefined'||
    typeof state==='undefined'||!cloudReady||cloudBusy||cloudDirty){
  say('Cloud/phone sync is not ready. Refresh Cloud and resolve pending sync before deleting. Nothing deleted.',true);return;
 }
 const mutationAtStart=localMutationSeq;
 busy=true;$('packSlipReload').disabled=true;
 let patched=false;
 try{
  const latest=await cloudFetch();
  if(!latest||!Number.isSafeInteger(Number(latest.version))||!Array.isArray(latest.payload?.pending))
   throw Error('Cloud snapshot could not be verified');
  if(Number(latest.version)!==Number(remote.version)||Number(latest.version)!==Number(cloudVersion))
   throw Error('Cloud has changed on another device. Press Refresh Cloud and try again');
  if(localMutationSeq!==mutationAtStart||cloudBusy||cloudDirty)
   throw Error('Another ERP save is in progress. Wait for Cloud Sync first');
  const live=Array.isArray(latest.payload.packingSlips)?latest.payload.packingSlips:[];
  const remaining=live.filter(x=>!ids.includes(String(x.id)));
  if(live.length-remaining.length!==ids.length)
   throw Error('Selected slip already changed/removed on Cloud. Refresh before retrying');
  const deletedIds=[...new Set([...(Array.isArray(latest.payload.packingSlipDeletedIds)?latest.payload.packingSlipDeletedIds:[]).map(String),...ids])];
  // Download a complete pre-delete Cloud history backup.
  const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),cloudVersion:latest.version,packingSlips:live},null,2)],{type:'application/json'});
  const backupUrl=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=backupUrl;a.download='CFM-Packing-Slips-Before-Delete-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(backupUrl),30000);
  const nextVersion=Number(latest.version)+1;
  const deletedRefs=Array.isArray(latest.payload.packingSlipDeletedRefs)?latest.payload.packingSlipDeletedRefs:[];
  const nextDeletedRefs=[...deletedRefs,...selected.filter(x=>!deletedRefs.some(y=>String(y.id)===String(x.id)))
   .map(x=>({id:String(x.id),slipNo:String(x.slipNo||''),workNo:String(x.workNo||''),deletedAt:new Date().toISOString()}))];
  const nextPayload={...latest.payload,packingSlips:remaining,packingSlipDeletedIds:deletedIds,packingSlipDeletedRefs:nextDeletedRefs};
  cloudBusy=true;
  let response;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{
   response=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+latest.version,{
    method:'PATCH',signal:controller.signal,
    headers:{...cloudHeaders(),'Prefer':'return=representation','x-cfm-base-version':String(latest.version)},
    body:JSON.stringify({payload:nextPayload,version:nextVersion,updated_at:new Date().toISOString()})
   });
  }finally{clearTimeout(timer)}
  if(!response.ok)throw Error('Cloud rejected Slip deletion (HTTP '+response.status+'). No local history has been changed');
  const acknowledgment=await response.json();
  if(!Array.isArray(acknowledgment)||acknowledgment.length!==1||
     Number(acknowledgment[0].version)!==nextVersion)
   throw Error('No atomic Cloud acknowledgment. Refresh to check whether deletion completed');
  patched=true;
  const confirmed=await cloudFetch();
  if(!confirmed||!Array.isArray(confirmed.payload?.packingSlips)||
     ids.some(id=>confirmed.payload.packingSlips.some(x=>String(x.id)===id))||
     ids.some(id=>!(confirmed.payload.packingSlipDeletedIds||[]).map(String).includes(id)))
   throw Error('Cloud receipt failed recheck. Refresh Cloud; do NOT repeat delete blindly');
  remote=confirmed;
  // Update local cache AFTER the committed Cloud snapshot is independently checked.
  // Never call save() here: save() queues a second upload of stale local data.
  state.packingSlips=confirmed.payload.packingSlips.slice();
  state.packingSlipDeletedIds=(confirmed.payload.packingSlipDeletedIds||[]).slice();
  state.packingSlipDeletedRefs=(confirmed.payload.packingSlipDeletedRefs||[]).slice();
  cloudVersion=Number(confirmed.version);
  cloudUpdatedAt=confirmed.updated_at||new Date().toISOString();
  if(localMutationSeq===mutationAtStart)cloudDirty=false;
  try{safeStorage.setItem(STORAGE_KEY,JSON.stringify(state))}
  catch(e){console.warn('Cloud delete confirmed but device storage full',e)}
  verifiedSlip=null;
  summary();
  setCloudBadge('☁️ Slip deletion verified · Cloud LIVE','green');
  say('✓ CLOUD VERIFIED: '+labels.join(', ')+' permanently removed from Packing Slip History. Backup downloaded.');
 }catch(e){
  say((patched?'Cloud received the delete request. ':'Delete NOT confirmed. ')+String(e.message||e)+
    ' · Press Refresh Cloud to verify; never assume deletion succeeded.',true);
 }finally{
  cloudBusy=false;busy=false;$('packSlipReload').disabled=false;
 }
}

function mount(){
 const dash=$('view-dashboard');if(!dash)return;
 if(!$('packSlipDialog'))build();
 let wrap=$('packSlipTop');
 if(!wrap){
  wrap=document.createElement('section');wrap.id='packSlipTop';
  const btn=document.createElement('button');btn.id='packSlipOpen';btn.type='button';
  btn.textContent='📦 Packing Slip · Dispatch Balance';
  btn.onclick=()=>{$('packSlipDialog').showModal();load()};
  wrap.append(btn);
 }
 const target=dash.querySelector('#v167Pack')||
  [...dash.querySelectorAll('details.cfm-mini-section')].find(x=>/packing\s*slip\s*(?:&|and)\s*label/i.test(x.querySelector('summary')?.textContent||''))?.querySelector('.cfm-mini-body');
 if(target&&wrap.parentElement!==target)target.append(wrap);
}
function init(){
 let attempts=0;const poll=setInterval(()=>{
  if($('view-dashboard')){mount();if($('v167Pack')?.contains($('packSlipTop')))clearInterval(poll)}
  if(++attempts>45)clearInterval(poll);
 },500);
 if($('view-dashboard'))mount();
 // Watch Dashboard-only structural changes, not every input edit.
 const dash=$('view-dashboard');
 if(dash){let queued=false;new MutationObserver(()=>{
   if(queued)return;queued=true;
   requestAnimationFrame(()=>{queued=false;const target=$('v167Pack');
    if(target&&$('packSlipTop')?.parentElement!==target)mount()
   })
 }).observe(dash,{childList:true,subtree:false})}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
/* V444: quantity-specific accounts requests, not invoice or physical delivery records. */
(function(){
'use strict';
const $=id=>document.getElementById(id),T=x=>String(x??'').trim(),N=x=>T(x).toUpperCase(),A=x=>Array.isArray(x)?x:[],E=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ID=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
const identity=r=>JSON.stringify([N(r.workNo),N(r.party),N(r.poNo),N(r.description),Number(r.orderQty)]);
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const types=t=>t==='BOTH'?['BILL','CHALLAN']:[t];
const packingKey=v=>N(v).replace(/^CFM[ /-]*(?=\d)/,'').replace(/^0+(?=\d+$)/,'');
function packingProof(p,r){
 const found=new Map(),key=packingKey(r.workNo);
 for(const slip of A(p.packingSlips)){
  if(!slip||['TRUE','1'].includes(N(slip.draft))||!['MANUAL CONFIRMED SHIPMENT','MANUAL CONFIRMED COMBINED SHIPMENT'].includes(N(slip.source)))continue;
  const ref=T(slip.slipNo);
  for(const i of A(slip.items).length?slip.items:[slip]){
   if(packingKey(i.workNo)!==key)continue;
   const raw=T(i.thisDispatched??i.qty),q=Number(raw);
   if(!ref||!T(slip.id)||found.has(ref)||!/^\d{1,9}$/.test(raw)||q<=0)throw Error(r.workNo+' Packing Slip quantity or identity needs review.');
   found.set(ref,q);
  }
 }
 const qty=[...found.values()].reduce((a,b)=>a+b,0);
 if(qty>Number(r.orderQty))throw Error(r.workNo+' Packing Slip total exceeds order quantity. Review first.');
 return {qty,refs:[...found.keys()]};
}
function summary(p,r,t){
 const order=Number(r.orderQty);if(!Number.isSafeInteger(order)||order<=0)throw Error('Invalid order quantity');
 const ledger=A(p.accountsQtyRequests),count={BILL:0,CHALLAN:0},seen=new Set();
 for(const req of ledger){if(!req.id||seen.has(req.id))throw Error('Duplicate request identity');seen.add(req.id);
  for(const line of A(req.items)){if(N(line.workNo)!==N(r.workNo))continue;if(line.identity!==identity(r))throw Error('Work Order identity changed; reconcile request history');
   if(!Number.isSafeInteger(line.qty)||line.qty<=0)throw Error('Invalid saved request quantity');
   for(const kind of types(req.type)){if(!(kind in count))throw Error('Unknown request type');count[kind]+=line.qty}
  }
 }
 for(const k of Object.keys(count))if(count[k]>order)throw Error('Request exceeds order quantity');
 const previous=Math.max(...types(t).map(k=>count[k]));
 const packing=packingProof(p,r);
 const legacy=types(t).some(k=>count[k]===0&&(
 ['REQUESTED','DONE','READY'].includes(N(r[k==='BILL'?'billStatus':'challanStatus']))||T(r[k==='BILL'?'billNo':'challanNo'])||
 T(r[k==='BILL'?'billRequestedAt':'challanRequestedAt'])));
 const dispatch=window.CFM_BILL_DISPATCH_LEDGER.summarize(r,A(p.packingSlips));
 const ambiguousDispatch=dispatch.needsLegacyReview||(!dispatch.manualVerified&&!dispatch.confirmedDispatchQty&&(!!r.deliveredMaterial||!!r.dispatchDate||Number(r.dispatchQty)>0));
 return {order,bill:count.BILL,challan:count.CHALLAN,previous,remaining:Math.max(0,packing.qty-previous),packed:packing.qty,packingRefs:packing.refs,legacy,actual:ambiguousDispatch?null:dispatch.confirmedDispatchQty,dispatchPending:ambiguousDispatch?null:dispatch.balanceQty};
}
function transition(p,req){
 if(!['BILL','CHALLAN','BOTH'].includes(req.type)||!req.id||!T(req.actor)||!A(req.items).length)throw Error('Request type, operator and selected items required');
 const log=A(p.accountsQtyRequests),existing=log.find(x=>x.id===req.id);
 if(existing){if(!equal(existing.items,req.items)||existing.type!==req.type)throw Error('Request identity conflict');return existing}
 const source=req.sourcePackingSlip?savedPackingReceipt(p,req.sourcePackingSlip):null;
 const sourceLines=source?packingRequestLines(p,source):null;
 if(req.sourcePackingSlip?.shipToAddress&&(!source||packingShipAddress(source)!==req.sourcePackingSlip.shipToAddress))throw Error('Saved Packing Slip Ship-to changed. Review the address before saving.');
 if(source&&sameSlipAlreadyUsed(log,source,req.type))throw Error('This Packing Slip already has a saved request for that type.');
 const seen=new Set();
 for(const i of req.items){
  if(seen.has(N(i.workNo)))throw Error('Duplicate Work Order in request');seen.add(N(i.workNo));
  const r=A(p.pending).find(x=>N(x.workNo)===N(i.workNo));
  if(!r||identity(r)!==i.identity||r.archived||N(r.status)==='ARCHIVED')throw Error('Work Order changed; refresh');
  if(i.rateBasis==='WO BASIC RATE'&&basicRatePaise(r.rate)!==basicRatePaise(i.basicRate))throw Error(r.workNo+' basic rate changed. Refresh preview.');
  if(source&&(!sourceLines.has(packingKey(i.workNo))||i.qty>sourceLines.get(packingKey(i.workNo)).q))throw Error('Request exceeds the selected Packing Slip quantity.');
  const s=summary(p,r,req.type);
  if(!s.packed)throw Error(r.workNo+' needs a saved Packing Slip before Bill/Challan Request.');
   if(s.legacy)throw Error(r.workNo+' has older Bill/Challan history with unknown quantity; reconcile before creating a new request.');
  if(!Number.isSafeInteger(i.qty)||i.qty<1||i.qty>s.remaining)throw Error(r.workNo+' request exceeds available '+s.remaining+' Nos.');
 }
 const no=1+Math.max(0,...log.map(x=>Number(T(x.requestNo).match(/^REQ-(\d+)$/)?.[1])||0));
 const rec={...req,requestNo:'REQ-'+String(no).padStart(5,'0'),createdAt:new Date().toISOString()};
 p.accountsQtyRequests=[...log,rec];return rec;
}
async function commit(req){
 if(cloudBusy)throw Error('Another database save is running. Retry shortly.');cloudBusy=true;
 try{for(let attempt=0;attempt<3;attempt++){
  const s=await cloudFetch();if(!s||!validState(s.payload)||!Number.isSafeInteger(Number(s.version)))throw Error('Database unavailable');
  if(A(s.payload.accountsQtyRequests).some(x=>x.id===req.id)){transition(clone(s.payload),req);return s}
  const payload=clone(s.payload),rec=transition(payload,req),base=Number(s.version);
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);let ack,error;
  try{const res=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+base,{method:'PATCH',signal:ctrl.signal,headers:{...cloudHeaders(),Prefer:'return=representation','x-cfm-base-version':String(base)},body:JSON.stringify({payload,version:base+1,updated_at:new Date().toISOString()})});if(!res.ok)throw Error('HTTP '+res.status);ack=await res.json()}catch(e){error=e}finally{clearTimeout(timer)}
  const read=await cloudFetch(),hit=A(read?.payload?.accountsQtyRequests).find(x=>x.id===rec.id);
  if(hit&&hit.requestNo===rec.requestNo&&equal(hit.items,rec.items))return read;
  if(error)throw Error('Save not confirmed. Retry same request: '+error.message);
  if(Array.isArray(ack)&&ack.length===0)continue;
  throw Error('Database receipt not verified; retry same request.');
 }throw Error('Concurrent database changes. Retry.')}finally{cloudBusy=false}
}
let snap=null,busy=false,attempt=null,selected=new Map(),saved=null;
const kind=()=>$('abrType').value;
function msg(t){$('abrStatus').textContent=t}
function productCode(r){const stored=T(r.itemCode||r.efpplCode);return /^EFPPL[- ]/i.test(stored)?stored:window.CFM_EFPPL?.codeForRow?.(r)?.code||'VERIFY CODE'}
function makeReq(){const items=[];for(const [id,q] of selected){const r=A(snap?.payload.pending).find(x=>N(x.workNo)===id);if(!r)throw Error('Work Order missing');const s=summary(snap.payload,r,kind()),qty=Number(q);
 if(s.legacy||!Number.isSafeInteger(qty)||qty<1||qty>s.remaining)throw Error('Verify '+r.workNo+' quantity');
 items.push({identity:identity(r),workNo:r.workNo,party:r.party,poNo:r.poNo||'',poDate:r.poDate||r.purchaseOrderDate||'',code:productCode(r),description:r.description,specification:r.description2||'',orderQty:s.order,qty,requestBalance:s.remaining-qty,previousBill:s.bill,previousChallan:s.challan,actualDispatch:s.actual,dispatchPending:s.dispatchPending,packingSlipNos:s.packingRefs,...rateSnapshot(r)});}
 if(!items.length)throw Error('Select at least one Work Order');return {id:ID(),type:kind(),actor:T($('abrActor').value),remark:T($('abrRemark').value),items};}
const requestText=v=>T(v).replace(/\s+/g,' ');
const requestDate=v=>{
 const value=T(v);if(!value)return '';
 const d=new Date(value);
 return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric'}).format(d):'';
};
// Only this exact sales-order field is accepted; no cloth/cost/master or previous-order prices.
function basicRatePaise(v){
 const raw=T(v);if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(raw))return null;
 const n=Math.round(Number(raw)*100);return Number.isSafeInteger(n)&&n>0?n:null;
}
function rateSnapshot(r){const q=basicRatePaise(r.rate);return q===null?{}:{basicRate:q/100,rateBasis:'WO BASIC RATE'};}
function matchedWork(p,i){
 const hits=A(p?.pending).filter(r=>packingKey(r.workNo)===packingKey(i.workNo));
 if(hits.length!==1||hits[0].archived||['ARCHIVED','CANCELLED','CANCELED','DELETED'].includes(N(hits[0].status)))return null;
 const r=hits[0];
 if(i.identity&&i.identity!==identity(r))return null;
 if(N(r.party)!==N(i.party)||N(r.poNo)!==N(i.poNo)||N(r.description)!==N(i.description)||N(r.description2||r.specification)!==N(i.specification??i.description2??''))return null;
 return r;
}
function displayRate(i,p,preview){
 if(i.rateBasis==='WO BASIC RATE')return basicRatePaise(i.basicRate);
 if(p){const r=matchedWork(p,i);return r?basicRatePaise(r.rate):null;}
 if(preview&&i.identity==null)return basicRatePaise(i.rate);
 return null;
}
function poLabel(po){
 const v=requestText(po);
 if(/^(?:verbl|verbal|verble|verbel|oral)(?:\s+po)?$/i.test(v))return 'VERBL';
 if(!v||/^(?:without po|no po|po awaited|awaited|pending|n\/?a|[-–])$/i.test(v))return 'WITHOUT PO';
 return v;
}
function refsFor(i,meta,p){
 if(T(meta?.sourcePackingSlip?.slipNo))return [T(meta.sourcePackingSlip.slipNo)];
 if(A(i.packingSlipNos).length)return [...new Set(i.packingSlipNos.map(T).filter(Boolean))];
 if(p){const r=matchedWork(p,i)||(!i.identity?i:null);if(r)try{return packingProof(p,r).refs}catch(_){}}
 return [];
}
function challansFor(i,refs,p){
 if(!p||refs.length!==1)return '—';
 const docs=A(p.billChallanDocumentsV1),hits=[];
 for(const d of docs.filter(d=>d.kind==='CHALLAN'&&N(d.party)===N(i.party)&&T(d.no))){
  if(A(d.allocations).some(a=>packingKey(a.wo)===packingKey(i.workNo)&&refs.includes(T(a.slipNo))&&A(p.packingSlips).some(s=>T(s.id)===T(a.slipId)&&T(s.slipNo)===T(a.slipNo))))hits.push(T(d.no));
 }
 // Exact packing-line references only; a WO-level reference cannot establish slip allocation.
 for(const ref of refs){const slips=A(p.packingSlips).filter(s=>T(s.slipNo)===ref&&T(s.id)&&!s.draft&&!s.deleted&&['MANUAL CONFIRMED SHIPMENT','MANUAL CONFIRMED COMBINED SHIPMENT'].includes(N(s.source)));
  if(slips.length!==1)continue;const s=slips[0],lines=(A(s.items).length?s.items:[s]).filter(l=>packingKey(l.workNo)===packingKey(i.workNo));
  if(lines.length===1&&N(s.party)===N(i.party)){const actual=T(lines[0].challanNo||s.challanNo);if(actual)hits.push(actual);}
 }
 return [...new Set(hits)].join(', ')||'—';
}
const rupee=paise=>'₹'+(paise/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
function formatRequestCompact(rows,type,remark,date,qtyFor,meta={},p=null){
 if(!rows.length)return 'Select Work No.';
 const title=type==='BOTH'?'BILL + CHALLAN REQUEST':type==='CHALLAN'?'CHALLAN REQUEST':'BILL REQUEST';
 const lines=['*'+title+(T(meta.requestNo)?' | '+requestText(meta.requestNo):'')+'*','EAGLE FILTRATION PRODUCT PVT. LTD.','Request Date: '+(requestText(date)||requestDate(new Date().toISOString()))+' | Requested By: '+(requestText(meta.actor)||'Not recorded')];
 const grouped=new Map();let qtyTotal=0,amountTotal=0,allQty=true,allRates=true,legacyRate=false;
 for(const i of rows){
  const refs=refsFor(i,meta,p),party=requestText(i.party)||'COMPANY NOT RECORDED',po=poLabel(i.poNo),dc=challansFor(i,refs,p);
  const key=JSON.stringify([party,refs,po,dc]);
  if(!grouped.has(key))grouped.set(key,{party,refs,po,dc,items:[]});
  grouped.get(key).items.push(i);
 }
 for(const group of grouped.values()){
  lines.push('','*Company: '+group.party+'*','*PO: '+(group.po==='VERBL'?'Verbal (no written PO)':group.po)+'*','Packing Slip No.: '+((group.refs.join(', ')+(group.refs.length>1?' (allocation not recorded)':''))||'Not recorded'));
  if(group.dc!=='—')lines.push('Challan No.: '+group.dc);
  for(const i of group.items){
   const raw=requestText(qtyFor(i)),q=Number(raw),order=Number(i.orderQty),valid=raw!==''&&Number.isSafeInteger(q)&&q>0&&Number.isSafeInteger(order)&&q<=order;
   const rate=displayRate(i,p,!meta.requestNo),amount=valid&&rate!==null&&Number.isSafeInteger(q*rate)?q*rate:null;
   if(valid)qtyTotal+=q;else allQty=false;
   if(amount!==null&&Number.isSafeInteger(amountTotal+amount))amountTotal+=amount;else allRates=false;
   if(rate!==null&&i.rateBasis!=='WO BASIC RATE'&&meta.requestNo)legacyRate=true;
   const desc=requestText(i.description)||'Description pending',spec=requestText(i.specification||i.description2||i.productDetails);
   const recordedBalance=requestText(i.requestBalance),balance=Number(recordedBalance),validBalance=recordedBalance!==''&&Number.isSafeInteger(balance)&&balance>=0&&balance<=order;
   lines.push('','*WO '+(requestText(i.workNo)||'VERIFY')+' | Request Qty: '+(valid?q+' Nos.':'VERIFY')+'*','Product: '+desc+(spec?' | Specification: '+spec:''));
   const savedCode=requestText(i.code||i.itemCode||i.efpplCode),currentCode=requestText(matchedWork(p,i)?.itemCode||matchedWork(p,i)?.efpplCode);
   const shownCode=/^EFPPL[- ]\S/i.test(savedCode)?savedCode:/^EFPPL[- ]\S/i.test(currentCode)?currentCode:'VERIFY CODE';
   lines.push('EFPPL Code: '+shownCode);
   lines.push('Order Qty: '+(Number.isSafeInteger(order)&&order>0?order+' Nos.':'VERIFY')+' | Qty left to request: '+(validBalance?balance+' Nos.':'VERIFY'),'Rate: '+(rate===null?'Rate Pending':rupee(rate))+' | Amount: '+(amount===null?'Pending':rupee(amount)));
  }
 }
 lines.push('','*Total Request Qty: '+(allQty?qtyTotal+' Nos.':'VERIFY QTY')+' | Total Basic: '+(allQty&&allRates?rupee(amountTotal):'RATE / QTY PENDING')+'*');
 if(legacyRate)lines.push('Rate source: Current matching WO (older request).');
 if(requestText(remark))lines.push('Remark: '+requestText(remark));
 lines.push('Internal request only. This is not an invoice or a challan.');
 return lines.join('\n');
}
function packingShipAddress(s){
 const a=T(s?.partyAddress).replace(/\r\n?/g,'\n');
 return a.length>=12&&a.length<=800&&!/[\u0000-\u0009\u000b-\u001f\u007f]/.test(a)&&!/\b(?:no address|not available|not recorded|verify address|address pending|unknown|same as above)\b/i.test(a)?a:'';
}
function format(req,p=null){
 return formatRequestCompact(A(req.items),req.type,req.remark,requestDate(req.createdAt),r=>r.qty,req,p);
}

function preview(){try{$('abrPreview').textContent=format(makeReq(),snap?.payload)}catch(e){$('abrPreview').textContent=e.message}}
function draw(){
 if(!snap)return;const p=snap.payload,party=N($('abrParty').value),search=N($('abrSearch').value),filter=$('abrFilter').value;let data=[];
 for(const r of A(p.pending)){if(!r.workNo||r.archived||N(r.status)==='ARCHIVED'||!N(r.party))continue;if(party&&N(r.party)!==party)continue;if(search&&!N([r.workNo,r.party,r.poNo,r.description].join(' ')).includes(search))continue;try{const s=summary(p,r,kind());data.push({r,s})}catch(e){data.push({r,error:e.message})}}
 $('abrMetrics').textContent='Request pending: '+data.filter(x=>x.s&&!x.s.legacy&&x.s.remaining>0).length+' WO · Actual dispatch pending: '+data.filter(x=>x.s&&x.s.dispatchPending>0).length+' WO · Review: '+data.filter(x=>x.error||x.s?.legacy||x.s?.dispatchPending===null).length+' WO';
 $('abrRows').innerHTML=data.filter(x=>filter==='ALL'||filter==='DISPATCH'&&x.s?.dispatchPending>0||filter==='REQUEST'&&x.s&&!x.s.legacy&&x.s.remaining>0||filter==='REVIEW'&&(x.error||x.s?.legacy||x.s?.dispatchPending===null)).map(({r,s,error})=>{const id=N(r.workNo),checked=selected.has(id),blocked=error||s.legacy||s.remaining<=0;return '<article><div><b>'+E(r.workNo)+' · '+E(r.party)+'</b><small>PO '+E(r.poNo||'AWAITED')+' · '+E(productCode(r))+'</small><p>'+E(r.description)+'</p></div>'+(error?'<p>REVIEW: '+E(error)+'</p>':'<div class="abrGrid">'+[['Order Qty',s.order],['Bill Requested',s.bill],['Challan Requested',s.challan],['Request Pending',s.remaining],['Actual Sent',s.actual??'VERIFY'],['Dispatch Pending',s.dispatchPending??'VERIFY']].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div><label><input data-pick="'+E(id)+'" type="checkbox" '+(checked?'checked ':'')+(blocked?'disabled':'')+'> Select · Request Qty <input data-qty="'+E(id)+'" type="number" min="1" max="'+s.remaining+'" step="1" value="'+E(selected.get(id)??'')+'" '+(!checked||blocked?'disabled':'')+'></label>'+(s.legacy?'<p>Older request quantity not recorded — review before new request.</p>':''))+'</article>'}).join('')||'<p>No matching records.</p>';
 $('abrHistory').innerHTML=A(p.accountsQtyRequests).slice().reverse().map(r=>'<article><b>'+E(r.requestNo)+' · '+E(r.type)+'</b><small>'+E(r.createdAt)+' · '+E(r.actor)+'</small><p>'+E(r.items.map(i=>i.workNo+' / '+i.qty+' Nos.').join(', '))+'</p><button data-copy="'+E(r.id)+'">Copy / Share saved request</button></article>').join('')||'<p>No quantity requests recorded yet.</p>';preview();
}
async function refresh(){if(busy)return;try{snap=await cloudFetch();if(!snap||!validState(snap.payload))throw Error('Invalid database snapshot');$('abrParties').innerHTML=[...new Set(A(snap.payload.pending).map(r=>T(r.party)).filter(Boolean))].sort().map(x=>'<option value="'+E(x)+'"></option>').join('');draw();msg('Live database · actual dispatch is based on confirmed packing records.')}catch(e){msg(e.message)}}
async function share(req){const t=format(req);try{if(navigator.share){await navigator.share({text:t});return}await navigator.clipboard.writeText(t);msg('Copied request. Send to Accounts.')}catch(e){if(e.name!=='AbortError')prompt('Copy request:',t)}}
/* V455: retain verified request ledger behind the original form; no advanced dialog. */
let simpleBusy=false,simpleAttempt=null,lastSimple=null;
function simpleItems(p,rows,type,qtyFor){
 const seen=new Set();
 return rows.map(local=>{
  const id=N(local.workNo),matches=A(p.pending).filter(w=>N(w.workNo)===id);
  if(seen.has(id)||matches.length!==1)throw Error('Work Order missing or duplicated. Refresh.');
  seen.add(id);const r=matches[0];
  if(identity(r)!==identity(local)||r.archived||['ARCHIVED','CANCELLED','CANCELED'].includes(N(r.status)))throw Error(r.workNo+' changed. Refresh ERP.');
  const s=summary(p,r,type),raw=T(qtyFor(local)),q=Number(raw);
  if(!s.packed)throw Error(r.workNo+' needs a saved Packing Slip before Bill/Challan Request.');
   if(s.legacy)throw Error(r.workNo+' has older request history without a recorded quantity. Review before sending a new request.');
  if(!raw||!Number.isSafeInteger(q)||q<1||q>s.remaining)throw Error(r.workNo+' request balance '+s.remaining+' Nos. Enter valid quantity.');
  return {identity:identity(r),workNo:r.workNo,party:r.party,poNo:r.poNo||'',poDate:r.poDate||r.purchaseOrderDate||'',code:productCode(r),description:r.description,specification:r.description2||r.specification||'',orderQty:s.order,qty:q,requestBalance:s.remaining-q,previousBill:s.bill,previousChallan:s.challan,actualDispatch:s.actual,dispatchPending:s.dispatchPending,packingSlipNos:s.packingRefs,...rateSnapshot(r)};
 });
}
function simpleFormat(req){return format(req)}
const simpleStatus=t=>{$('abrStatus').textContent=t};
async function simpleShare(req,mode,report=simpleStatus,source=null,compactSlip=null){
 if(mode==='save')return;
 let sharePayload;
 try{
  const live=await cloudFetch(),p=live?.payload;sharePayload=p;
  const requests=A(p?.accountsQtyRequests),idx=requests.findIndex(x=>x.id===req.id);
  if(idx<0)throw Error('Saved request not found on Cloud. Refresh before sharing.');
  req=requests[idx];
  if(source&&copyRequestForSlip(p,source)?.id!==req.id)throw Error('Saved request changed. Open Bill Request again.');
  for(const item of A(req.items)){
   const rows=A(p.pending).filter(w=>packingKey(w.workNo)===packingKey(item.workNo));
   if(rows.length!==1)throw Error(item.workNo+' · verify Work Order before sharing.');
   const proof=packingProof(p,rows[0]);
   for(const kind of types(req.type)){
    const used=requests.slice(0,idx+1).filter(x=>types(x.type).includes(kind)).flatMap(x=>A(x.items)).filter(x=>packingKey(x.workNo)===packingKey(item.workNo)).reduce((sum,x)=>sum+Number(x.qty),0);
    if(!proof.qty||!Number.isSafeInteger(used)||used>proof.qty)throw Error(item.workNo+' · save a Packing Slip covering this request before copying or sharing.');
   }
  }
 }catch(e){report(e.message);return;}
 const text=source||compactSlip?formatPackingCopy(req,source||compactSlip,sharePayload):format(req,sharePayload);
 if(mode==='share'){
  try{if(navigator.share){await navigator.share({text});return}}catch(e){if(e.name==='AbortError'){report('Request saved. Share cancelled; use saved history to send again.');return}}
 }
 try{await navigator.clipboard.writeText(text);report('Saved '+req.requestNo+' · copied. Paste into Accounts group.')}catch(_){prompt('Copy saved request:',text)}
}
function showHistory(p){
 const box=$('abrHistory');if(!box)return;
 box.innerHTML=A(p.accountsQtyRequests).slice().reverse().map(r=>'<p><b>'+E(r.requestNo)+' · '+E(r.type)+'</b> · '+E(A(r.items).map(i=>i.workNo+' / '+i.qty+' Nos.').join(', '))+' <button type="button" data-simple-copy="'+E(r.id)+'">Copy</button> <button type="button" data-simple-share="'+E(r.id)+'">Share</button> <button type="button" data-edit-account-note="'+E(r.id)+'">Edit Remark</button></p>').join('')||'No saved quantity requests.';
}
async function simpleAction(mode){
 if(simpleBusy)return;
 const actor=T($('abrActor').value),rows=selectedBillRequests(),type=$('billRequestType')?.value||'BILL',remark=T($('billRequestRemark')?.value);
 const sig=JSON.stringify([type,remark,rows.map(r=>[identity(r),T(cfmBillQtyValue442(r))])]);
 if(lastSimple?.sig===sig&&!simpleAttempt){simpleStatus('Already saved · '+lastSimple.record.requestNo+' · use New Request for another quantity.');await simpleShare(lastSimple.record,mode);return}
 if(!simpleAttempt&&(!actor||!rows.length)){simpleStatus(!actor?'Enter Requested By.':'Select Company and Work Order.');if(!actor)$('abrActor').focus();return}
 simpleBusy=true;
 try{
  if(!simpleAttempt){
   simpleStatus('Checking live request balance…');const fresh=await cloudFetch();if(!fresh||!validState(fresh.payload))throw Error('Database unavailable.');
   const items=simpleItems(fresh.payload,rows,type,cfmBillQtyValue442);
   if(!confirm('Save '+type+' request for '+items.reduce((a,r)=>a+r.qty,0)+' Nos.? This does not mark material dispatched.')){simpleStatus('Cancelled. No changes.');return}
   simpleAttempt={sig,req:{id:ID(),type,actor,remark,items}};
  }
  simpleStatus('Saving request…');const live=await commit(simpleAttempt.req);
  const rec=A(live.payload.accountsQtyRequests).find(r=>r.id===simpleAttempt.req.id);if(!rec)throw Error('Receipt not verified.');
  lastSimple={sig:simpleAttempt.sig,record:rec};simpleAttempt=null;showHistory(live.payload);snap=live;
  simpleStatus('SAVED · '+rec.requestNo);try{if(!cloudDirty)setTimeout(()=>cloudPoll(),0)}catch(_){}
  await simpleShare(rec,mode);
 }catch(e){simpleStatus('NOT CONFIRMED · '+e.message);alert(e.message)}finally{simpleBusy=false}
}

function installBillQuick(anchor){
 const grid=anchor.closest('.bill-request-grid'),left=grid?.firstElementChild,works=$('billRequestWork');
 if(!left||!works||$('billQuickFind'))return;
 const type=$('billRequestType'),remark=$('billRequestRemark'),buttons=left.querySelector('.bill-request-actions');
 const search=document.createElement('section');search.id='billQuickEntry';
 search.innerHTML='<label for="billQuickFind"><b>1. Find Work Order</b></label><div class="billQuickSearchLine"><input id="billQuickFind" autocomplete="off" type="search" placeholder="Type WO no., company or PO"><button type="button" class="btn btn-sm" id="billQuickToggle" aria-expanded="false" aria-label="Show Work Orders dropdown" aria-controls="billQuickResults">▾</button></div><div id="billQuickResults" aria-label="Matching Work Orders"></div><p id="billQuickSelected" aria-live="polite"></p><div id="billQuickBalance" role="status"></div><div id="billQuickActor"></div><details id="billQuickOptions"><summary>More: Challan, Bill + Challan, or remark</summary><label for="billRequestType">Request type</label><label for="billRequestRemark">Remark (optional)</label></details><div id="billQuickButtons"></div>';
 const legacy=document.createElement('div');legacy.hidden=true;legacy.id='billQuickLegacy';
 while(left.firstChild)legacy.append(left.firstChild);
 left.append(search,legacy);
 $('billQuickOptions').querySelector('label[for="billRequestType"]').after(type);
 $('billQuickOptions').querySelector('label[for="billRequestRemark"]').after(remark);
 $('billQuickButtons').append(buttons);
 const [shareBtn,copyBtn,saveBtn]=[...buttons.querySelectorAll('button')];
 saveBtn.textContent='Save Bill Request';copyBtn.textContent='Save & Copy';shareBtn.textContent='Save & Share';
 buttons.prepend(saveBtn);
 const actor=$('abrActor')?.closest('label');if(actor)$('billQuickActor').append(actor);
 const subtitle=grid.closest('.bill-request-panel')?.querySelector('.section-head p');if(subtitle)subtitle.textContent='Packing Slip first → Check remaining qty → Save request';
 const title=anchor.parentElement?.querySelector('label');if(title)title.textContent='3. Check the request';
 const style=document.createElement('style');style.textContent='#billQuickEntry{display:grid;gap:6px;min-width:0}#billQuickEntry .billQuickSearchLine{display:flex;gap:5px;align-items:center}#billQuickEntry .billQuickSearchLine input{flex:1;min-width:0;width:auto}#billQuickResults{display:grid;gap:4px;max-height:222px;overflow:auto}#billQuickResults button{width:100%;text-align:left;white-space:normal;padding:8px;color:#1a456b;background:#f4f8fc;border:1px solid #cbdce9;border-radius:6px;cursor:pointer}#billQuickResults button strong,#billQuickResults button small{display:block;overflow-wrap:anywhere}#billQuickResults button[aria-pressed=true]{background:#e4f2ed;border-color:#81b2a3}#billQuickEntry #billQuickSelected,#billQuickEntry #billQuickBalance{margin:0;font-size:12px;color:#3a5871}#billQuickOptions{margin:4px 0;padding:6px;border:1px solid #d5e2ec;border-radius:7px}#billQuickOptions summary{cursor:pointer;font-weight:600}#billQuickEntry #billQuickActor label{display:block}#billQuickEntry .bill-request-actions{display:flex;flex-wrap:wrap;gap:6px}';document.head.append(style);
 let serial=0,lastSelection='',listOpen=false;const edited=new Set(),suggested=new Map();
 const field=$('billQuickFind'), results=$('billQuickResults'), selection=$('billQuickSelected'), balance=$('billQuickBalance');
 const oldPreview=window.updateBillRequestPreview;
 function selectedIds(){return new Set([...works.selectedOptions].map(x=>N(x.value)))}
 function rowCandidates(){
  const q=N(field.value), all=A(state.pending).filter(r=>r.workNo&&!r.archived&&!r.deliveredMaterial&&!['ARCHIVED','CANCELLED','CANCELED'].includes(N(r.status)));
  if(!q)return listOpen?all.slice().sort((a,b)=>T(b.workNo).localeCompare(T(a.workNo),undefined,{numeric:true})).slice(0,12):[];
  const tokens=q.split(/\s+/).filter(Boolean),id=q.replace(/^CFM[\s-]*/,'');
  const rank=r=>N(r.workNo).replace(/^CFM[\s-]*/,'')===id?0:N(r.workNo).includes(q)?1:2;
  return all.filter(r=>{const s=N([r.workNo,r.party,r.poNo,r.description].join(' '));return tokens.every(t=>s.includes(t))||rank(r)===0})
   .sort((a,b)=>rank(a)-rank(b)||T(b.workNo).localeCompare(T(a.workNo),undefined,{numeric:true})).slice(0,12);
 }
 function paintSearch(){
  const q=T(field.value),picked=selectedIds(),rows=rowCandidates();
  $('billQuickToggle').setAttribute('aria-expanded',String(listOpen||!!q));
  results.innerHTML=(q||listOpen)?rows.map(r=>'<button type="button" data-bill-quick-wo="'+E(r.workNo)+'" aria-pressed="'+picked.has(N(r.workNo))+'"><strong>'+E(r.workNo)+' · '+E(r.party)+'</strong><small>'+E(r.description||'')+' · PO '+E(r.poNo||'—')+'</small></button>').join('')||'<small>No matching Work Order.</small>':'<small>Open ▼ or type a Work Order number.</small>';
  selection.replaceChildren(document.createTextNode(picked.size?picked.size+' selected · ':''));
  [...works.selectedOptions].forEach(o=>{const b=document.createElement('button');b.type='button';b.className='btn btn-sm';b.dataset.billQuickRemove=o.value;b.textContent=o.value+' ×';b.setAttribute('aria-label','Remove '+o.value);selection.append(b);});
 }
 function redrawQty(){const panel=$('cfmBillQtyPanel442');if(panel)delete panel.dataset.signature;oldPreview?.();decorateQty();}
 function decorateQty(){
  const requestName=kindSafe()==='BOTH'?'Bill + Challan':kindSafe()==='CHALLAN'?'Challan':'Bill';
  saveBtn.textContent='Save '+requestName+' Request';
  const panel=$('cfmBillQtyPanel442');if(!panel)return;
  if(panel.parentElement!==search)$('billQuickActor').before(panel);
  const heading=panel.querySelector('b');if(heading)heading.textContent='2. Check Request Qty (Nos.)';
  for(const [i,input] of [...panel.querySelectorAll('input[type=number]')].entries()){
   const row=selectedBillRequests()[i],data=row&&suggested.get(cfmBillKey442(row));
   if(!row||!data)continue;
   const caption=input.parentElement?.querySelector('span');if(caption)caption.textContent=row.workNo+' · '+(data.blocked?(data.reason||'Needs review'):data.remaining+' left to request');
   if(!data.blocked)input.max=String(data.remaining);
   if(!edited.has(cfmBillKey442(row)))input.value=cfmBillQtyValue442(row);
  }
 }
 async function limits(){
  const ticket=++serial,rows=selectedBillRequests(),requestType=kindSafe();
  if(!rows.length){balance.textContent='';return;}
  balance.textContent='Checking live request balance…';
  try{
   const s=await cloudFetch();if(ticket!==serial)return;
   if(!s||!validState(s.payload))throw Error('Cloud balance unavailable.');
   snap=s;
   let review=0;
   for(const r of rows){
    const key=cfmBillKey442(r),live=A(s.payload.pending).filter(x=>N(x.workNo)===N(r.workNo));let d;
    try{if(live.length!==1||identity(live[0])!==identity(r))throw Error('Changed');const v=summary(s.payload,live[0],requestType);d={blocked:v.legacy||v.remaining<=0,remaining:v.remaining,reason:!v.packed?'Save Packing Slip first':v.remaining<=0?'No Packing Slip qty left to request':'Needs review'};}catch(_){d={blocked:true};}
    suggested.set(key,d);if(d.blocked)review++;
    if(!edited.has(key))cfmBillQty442.set(key,d.blocked?'':String(d.remaining));
   }
   balance.textContent=review?review+' selected Work Order(s) need review before saving.':'Live request balance checked. Change the qty if needed.';
   const qtyPanel=$('cfmBillQtyPanel442');
   if(!qtyPanel?.contains(document.activeElement))redrawQty();else decorateQty();
  }catch(_){if(ticket===serial)balance.textContent='Could not check the balance. Use Refresh or try again before saving.';}
 }
 function kindSafe(){return $('billRequestType')?.value||'BILL'}
 function select(id,remove=false){
  const current=selectedIds(),k=N(id),r=A(state.pending).find(x=>N(x.workNo)===k);
  if((!r||r.archived||r.deliveredMaterial)&&!remove)return;
  if(remove||current.has(k))current.delete(k);
  else{current.add(k);const k2=cfmBillKey442(r);edited.delete(k2);suggested.delete(k2);cfmBillQty442.set(k2,'');}
  const co=$('billRequestCompany'),cs=$('billRequestCompanySearch');if(co)co.value='';if(cs)cs.value='';
  populateBillRequestWork();
  [...works.options].forEach(x=>x.selected=current.has(N(x.value)));
  field.value='';listOpen=false;window.updateBillRequestPreview();
 }
 $('billQuickToggle').onclick=()=>{listOpen=!listOpen;if(!listOpen)field.value='';paintSearch();};
 field.addEventListener('input',()=>{listOpen=!!T(field.value);paintSearch();});
 field.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();const top=rowCandidates()[0];if(top)select(top.workNo);}});
 results.addEventListener('click',e=>{const id=e.target.closest('[data-bill-quick-wo]')?.dataset.billQuickWo;if(id)select(id);});
 selection.addEventListener('click',e=>{const id=e.target.closest('[data-bill-quick-remove]')?.dataset.billQuickRemove;if(id)select(id,true);});
 grid.addEventListener('input',e=>{
  const panel=$('cfmBillQtyPanel442');if(!panel?.contains(e.target))return;
  const row=selectedBillRequests()[[...panel.querySelectorAll('input[type=number]')].indexOf(e.target)];
  if(row)edited.add(cfmBillKey442(row));
 },true);
 window.updateBillRequestPreview=function(){
  const fingerprint=JSON.stringify([kindSafe(),[...selectedIds()].sort()]);
  const changed=fingerprint!==lastSelection;
  if(changed){
   lastSelection=fingerprint;suggested.clear();
   for(const row of selectedBillRequests()){const key=cfmBillKey442(row);if(!edited.has(key))cfmBillQty442.set(key,'');}
   const panel=$('cfmBillQtyPanel442');if(panel)delete panel.dataset.signature;
  }
  oldPreview?.();paintSearch();decorateQty();
  if(changed)void limits();
 };
 window.updateBillRequestPreview();
}


function savedPackingReceipt(p,source){
 const matches=A(p.packingSlips).filter(s=>T(s.id)===T(source?.id)&&T(s.slipNo)===T(source?.slipNo));
 const s=matches[0];
 if(matches.length!==1||!T(s?.id)||!T(s?.slipNo)||['TRUE','1'].includes(N(s.draft))||!['MANUAL CONFIRMED SHIPMENT','MANUAL CONFIRMED COMBINED SHIPMENT'].includes(N(s.source)))throw Error('This Packing Slip is not confirmed on Cloud. Save it first.');
 return s;
}
function packingRequestLines(p,s){
 const items=A(s.items).length?s.items:[s],rows=new Map();
 for(const i of items){
  const w=A(p.pending).filter(r=>packingKey(r.workNo)===packingKey(i.workNo));
  const q=Number(i.thisDispatched??i.qty),k=packingKey(i.workNo),r=w[0];
  if(!k||w.length!==1||!Number.isSafeInteger(q)||q<=0||rows.has(k)||r.archived||['CANCELLED','CANCELED','ARCHIVED'].includes(N(r.status)))throw Error('The saved slip needs Work Order or quantity review.');
  rows.set(k,{r,q});
 }
 return rows;
}
function sameSlipAlreadyUsed(log,s,type){
 return A(log).some(r=>T(r.sourcePackingSlip?.id)===T(s.id)&&types(r.type).some(k=>types(type).includes(k)));
}
function buildPackingRequest(p,source,type,actor){
 if(!['BILL','CHALLAN','BOTH'].includes(type)||!T(actor))throw Error('Choose a request type and enter Requested By.');
 const s=savedPackingReceipt(p,source);
 if(sameSlipAlreadyUsed(p.accountsQtyRequests,s,type))throw Error('This slip already has a request for that type. Use its saved request; do not send a duplicate.');
 const lines=packingRequestLines(p,s),chosen=[],skipped=[];
 for(const [k,{r,q}] of lines){
  const availability=summary(p,r,type);
  if(availability.legacy)throw Error(r.workNo+' older accounts request needs review before a new request.');
  const n=Math.min(q,availability.remaining);
  if(n>0)chosen.push({r,n});else skipped.push(r.workNo);
 }
 if(!chosen.length)throw Error('No unrequested Packing Slip quantity is available for '+type+'.');
 const items=simpleItems(p,chosen.map(x=>x.r),type,r=>chosen.find(x=>x.r===r).n).map(i=>({...i,packingSlipNos:[s.slipNo]}));
 return {req:{id:ID(),type,actor:T(actor),remark:'',sourcePackingSlip:{id:s.id,slipNo:s.slipNo,...(packingShipAddress(s)?{shipToAddress:packingShipAddress(s)}:{})},items},skipped};
}
function findSavedSlipRequest(p,s,type){
 const requests=A(p.accountsQtyRequests).filter(r=>T(r.id)&&T(r.requestNo)&&(r.type===type||r.type==='BOTH'));
 const exact=requests.find(r=>T(r.sourcePackingSlip?.id)===T(s.id)&&T(r.sourcePackingSlip?.slipNo)===T(s.slipNo));
 if(exact||type==='BOTH')return exact;
 const lines=packingRequestLines(p,s);
 // Older general requests have no source slip. Only reuse an unambiguous full-slip match.
 return requests.find(r=>!r.sourcePackingSlip&&[...lines].every(([k,{q}])=>A(r.items).some(i=>
  packingKey(i.workNo)===k&&Number(i.qty)===q&&A(i.packingSlipNos).length===1&&T(i.packingSlipNos[0])===T(s.slipNo))));
}
function formatPackingCopy(req,receipt,p=null){
 const slipNo=T(receipt?.slipNo),items=A(req?.items);
 if(!slipNo||!items.length||!items.every(i=>A(i.packingSlipNos).length===1&&T(i.packingSlipNos[0])===slipNo))return format(req,p);
 return format({...req,sourcePackingSlip:{...req.sourcePackingSlip,slipNo}},p);
}
// Direct history copy is read-only: exact verified receipt plus one saved request.
function copyRequestForSlip(p,source){
 const s=savedPackingReceipt(p,source),lines=packingRequestLines(p,s);
 const valid=A(p.accountsQtyRequests).filter(r=>T(r.id)&&T(r.requestNo)&&['BILL','CHALLAN','BOTH'].includes(r.type));
 const exact=valid.filter(r=>T(r.sourcePackingSlip?.id)===T(s.id)&&T(r.sourcePackingSlip?.slipNo)===T(s.slipNo));
 const seen=new Set();
 const eligible=r=>{
  seen.clear();const items=A(r.items);
  return items.length>0&&items.every(i=>{
   const k=packingKey(i.workNo),line=lines.get(k),q=Number(i.qty);
   if(!line||seen.has(k)||!Number.isSafeInteger(q)||q<=0||q>line.q||N(i.party)!==N(line.r.party)||N(i.poNo)!==N(line.r.poNo)||i.identity!==identity(line.r)||A(i.packingSlipNos).length!==1||T(i.packingSlipNos[0])!==T(s.slipNo))return false;
   seen.add(k);return true;
  });
 };
 if(exact.length){
  if(exact.length!==1)throw Error('Multiple saved requests for this slip. Open Bill Request to choose the type.');
  if(!eligible(exact[0]))throw Error('Saved request does not match this Packing Slip. Verify before copying.');
  return exact[0];
 }
 const older=valid.filter(r=>!r.sourcePackingSlip&&eligible(r)&&A(r.items).length===lines.size&&A(r.items).every(i=>Number(i.qty)===lines.get(packingKey(i.workNo)).q));
 if(older.length>1)throw Error('Multiple saved requests for this slip. Open Bill Request to choose the type.');
 return older[0]||null;
}
async function copyPackingRequest(source,report=simpleStatus){
 try{
  const live=await cloudFetch();if(!validState(live?.payload))throw Error('Cloud unavailable. Refresh first.');
  const r=copyRequestForSlip(live.payload,source);
  if(!r){report('No saved Bill Request for this slip. Open Bill Request and save the preview first.');return false;}
  await simpleShare(r,'copy',report,source);
  return true;
 }catch(e){report(e.message);return null;}
}

function mountPackingRequest(host,receipt){
 if(!host)return;
 host.replaceChildren();host.hidden=!receipt;
 if(!receipt)return;
 host.style.cssText='margin:8px 0;padding:10px;border:1px solid #abc7d4;border-radius:8px;background:#eff8fa';
 host.innerHTML='<details open><summary style="cursor:pointer;font-weight:700">📄 Bill Request · Auto from Saved Packing Slip</summary><p data-slip-status role="status"></p><label>Request Type <select data-slip-kind><option value="BILL">Bill</option><option value="CHALLAN">Challan</option><option value="BOTH">Bill + Challan</option></select></label><label>Requested By <input data-slip-actor autocomplete="name" maxlength="100"></label><button type="button" data-slip-prepare hidden>Retry Preview</button> <button type="button" data-slip-save hidden>Save &amp; Copy Request</button> <button type="button" data-slip-share hidden>Copy / Share Saved Request</button><pre data-slip-preview hidden style="white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.4 system-ui;max-height:360px;overflow:auto;border:1px solid #c8dbe7;background:#fff;padding:10px;border-radius:8px"></pre></details>';
 const get=k=>host.querySelector('[data-slip-'+k+']'), type=get('kind'),actor=get('actor'),prep=get('prepare'),save=get('save'),share=get('share'),status=get('status'),preview=get('preview');
 const livePanel=()=>host.contains(status);
 actor.value=T(receipt.operator||$('abrActor')?.value||(typeof deviceLabel==='function'?deviceLabel():''));
 status.textContent='Packing Slip '+receipt.slipNo+' · request preview prepares automatically. Nothing is sent automatically.';
 let draft=null,record=null,busy=false,attempted=false;
 const result=v=>{if(livePanel()) status.textContent=v;};
 const lock=v=>{busy=v;type.disabled=actor.disabled=prep.disabled=save.disabled=share.disabled=v;};
 function clear(){if(attempted)return;draft=null;record=null;save.hidden=share.hidden=preview.hidden=true;}
 actor.oninput=clear;
 async function prepare(){
  if(busy||attempted||!livePanel())return;
  clear();prep.hidden=true;
  lock(true);result('Checking saved slip and request balance…');
  try{
   const live=await cloudFetch();if(!validState(live?.payload))throw Error('Cloud unavailable. Try again.');
   const slip=savedPackingReceipt(live.payload,receipt);
   if(!livePanel())return;
   const existing=findSavedSlipRequest(live.payload,slip,type.value);
   if(existing){
    record=existing;preview.textContent=formatPackingCopy(existing,slip,live.payload);preview.hidden=false;share.hidden=false;
    result('Already saved · '+existing.requestNo+' · use Copy / Share. No new request needed.');
    return;
   }
   if(!T(actor.value)){result('Enter Requested By to prepare the preview.');return;}
   const made=buildPackingRequest(live.payload,slip,type.value,actor.value);
   draft=made.req;preview.textContent=formatPackingCopy(draft,slip,live.payload);preview.hidden=false;save.hidden=false;
   result('READY · Quantity and details auto-filled. Tap Save & Copy Request.'+(made.skipped.length?' Already covered: '+made.skipped.join(', ')+'.':''));
  }catch(e){result(e.message);prep.hidden=false;}finally{lock(false)}
 }
 prep.onclick=prepare;
 type.onchange=actor.onchange=()=>{void prepare();};
 save.onclick=async()=>{
  if(busy||!draft||record)return;
  lock(true);attempted=true;result('Saving and checking the request…');
  try{
   const live=await commit(draft);const hit=A(live?.payload?.accountsQtyRequests).find(x=>x.id===draft.id);
   if(!hit)throw Error('Save not confirmed. Retry the same request.');
   if(!livePanel())return;
   snap=live;if($('abrHistory'))showHistory(live.payload);
   record=hit;attempted=false;preview.textContent=formatPackingCopy(hit,receipt,live.payload);save.hidden=true;share.hidden=false;
   try{
    await navigator.clipboard.writeText(formatPackingCopy(hit,receipt,live.payload));result('Saved and copied '+hit.requestNo+'. Paste into Accounts when ready.');
   }catch(_){result('Saved '+hit.requestNo+'. If you want to send it, tap Copy / Share Saved Request.');}
  }catch(e){result(e.message);if(!/^Save not confirmed|receipt not verified|Concurrent database/i.test(e.message)){attempted=false;save.hidden=true;prep.hidden=false;}}
  finally{lock(false);if(attempted){type.disabled=actor.disabled=prep.disabled=true;}}
 };
 share.onclick=async()=>{
  if(!record||busy)return;
  lock(true);
  try{await simpleShare(record,'share',result,null,receipt);}finally{lock(false);}
 };
 void prepare();
}
const mainPreviewFormat=(rows,type,remark,date,qtyFor,codeFor)=>formatRequestCompact(rows,type,remark,date,qtyFor,codeFor,{},snap?.payload||null);
function mount(){
 // The existing plain form uses this global formatter for its live preview.
 if(typeof window.cfmBillRequestFormat442==='function'&&window.cfmBillRequestFormat442!==mainPreviewFormat)window.cfmBillRequestFormat442=mainPreviewFormat;
 const anchor=$('billRequestPreview');if(!anchor||$('abrStatus'))return;
 const panel=document.createElement('div');panel.style.cssText='margin:8px 0;padding:8px;border:1px solid #c0d3e2;border-radius:8px';
 panel.innerHTML='<label>Requested By <input id="abrActor" autocomplete="name" placeholder="Name"></label><p id="abrStatus" role="status" aria-live="polite">Select Work Order and quantity, then use existing Copy / WhatsApp / Save buttons.</p><button id="abrNew" type="button">New Request</button> <details><summary>Saved Request History</summary><button id="abrHistoryRefresh" type="button">Load / Refresh History</button><div id="abrHistory"></div></details>';
 anchor.before(panel);
 $('abrNew').onclick=()=>{if(simpleBusy||simpleAttempt){simpleStatus('Resolve the unverified save first.');return}lastSimple=null;simpleStatus('New request ready. Verify quantity before saving.')};
 $('abrHistoryRefresh').onclick=async()=>{try{const s=await cloudFetch();if(!s||!validState(s.payload))throw Error('Database unavailable');snap=s;showHistory(s.payload)}catch(e){simpleStatus(e.message)}};
 $('abrHistory').onclick=e=>{const edit=e.target.closest?.('[data-edit-account-note]');if(edit){void window.CFM_RECORD_EDIT_V1?.open('accounts',edit.dataset.editAccountNote,read=>{snap=read;showHistory(read.payload)});return}const id=e.target.dataset.simpleCopy||e.target.dataset.simpleShare,r=A(snap?.payload.accountsQtyRequests).find(x=>x.id===id);if(r)simpleShare(r,e.target.dataset.simpleShare?'share':'copy')};
 installBillQuick(anchor);
 window.CFM_ADV_BILL_V444.open=()=>simpleAction('save');
 window.CFM_ADV_BILL_V444.simpleAction=simpleAction;
 try{window.updateBillRequestPreview?.()}catch(_){}
}
window.CFM_ADV_BILL_V444={summary,transition,format,mount,simpleItems,simpleFormat,packingProof,mountPackingRequest,buildPackingRequest,copyRequestForSlip,copyPackingRequest,formatPackingCopy,basicRatePaise,poLabel,rateSnapshot};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();let n=0;const timer=setInterval(()=>{mount();if($('abrStatus')||++n>120)clearInterval(timer)},500);
})();
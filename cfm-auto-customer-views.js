/* Read-only history and bill-request reconciliation; never creates requests or writes stock. */
(function(root){
'use strict';
const T=x=>String(x??'').trim(),N=x=>T(x).toUpperCase(),A=x=>Array.isArray(x)?x:[],E=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const W=x=>N(x).replace(/^CFM[ /-]*(?=\d+$)/,'').replace(/^0+(?=\d+$)/,'');
const validQty=x=>T(x)!==''&&Number.isSafeInteger(Number(x))&&Number(x)>=0;
const id=o=>JSON.stringify([N(o.workNo),N(o.party),N(o.poNo),N(o.description),Number(o.orderQty)]);
const removed=o=>!o||o.archived||o.deleted||o.voided||o.cancelled||o.canceled||['ARCHIVED','DELETED','VOIDED','VOID','CANCELLED','CANCELED','DRAFT','PREVIEW'].includes(N(o.status));
const fields=['equipmentNo','equipmentCode','equipmentNumber','buyerItemCode','partyProductCode','customerItemCode','customerItemNo','buyerItemNo','poItemNo'];
function equipment(o){
 const values=fields.map(f=>T(o[f])).filter(Boolean);
 // Extract only explicit equipment labels or identifier tokens, not dimensions or microns.
 const desc=[o.description,o.description2].map(T).join(' | ');
 for(const m of desc.matchAll(/\b(?:EQUIPMENT(?:\s+(?:NO|CODE))?|(?:CF|FBD|SCF|ICFG|CFG|IFBD|NF|RNF|SNF)\s*NO)\s*[.:#-]?\s*([A-Za-z0-9][A-Za-z0-9/-]{1,35})(?=\s|$|[|,.)])/gi))values.push(T(m[1]));
 for(const m of desc.matchAll(/\b(?:SCF|ICFG|CFG|IFBD|MCF|CF|FBD|RNF|SNF|NF)[-\/]\d{2,7}(?![A-Za-z0-9/-])/gi))values.push(T(m[0]));
 return [...new Map(values.map(x=>[N(x),x])).values()];
}
function measurement(o,master){
 if(!master||N(o.measurementStatus)==='VERIFY')return null;
 const m=master.directory.get(master.api.key(o));
 if(m?.status!=='ready'||!A(m.rows).length)return null;
 const saved=master.api.validRows(o.cuttingTargetSizes);
 if(A(o.cuttingTargetSizes).length&&(!saved.length||master.api.signature(saved)!==m.signature))return null;
 return {text:m.rows.map(x=>T(x.part)+' '+T(x.lengthIn)+' × '+T(x.widthIn)+' in').join('; '),source:m.reference,workNo:m.workNo};
}
function indexed(list,key){const map=new Map();for(const x of list){const k=key(x);if(!map.has(k))map.set(k,[]);map.get(k).push(x)}return map}
function build(payload,balances=root.CFM_PENDING_BALANCES,masterApi=root.CFM_MEASUREMENT_MASTER){
 if(!Array.isArray(payload?.pending)||!Array.isArray(payload?.packingSlips)||!Array.isArray(payload?.accountsQtyRequests))throw Error('Order, packing slip or request history unavailable');
 const orders=payload.pending.filter(x=>x&&typeof x==='object'),b=(root.CFM_VERIFIED_AUTO_DATA?.balances(payload)||balances.assess(payload)),byWO=indexed(orders,o=>W(o.workNo));
 const master=masterApi?{api:masterApi,directory:masterApi.build(orders.filter(o=>!removed(o)))}:null;
 const rows=orders.filter(o=>!removed(o)&&!o.isDummy&&!o.dummy).map(o=>{
  const v=b.get(o),unique=!!W(o.workNo)&&byWO.get(W(o.workNo))?.length===1;
  return {o,wo:T(o.workNo),party:T(o.party),po:T(o.poNo),code:T(o.efpplCode||o.eagleCode||o.itemCode),equipment:equipment(o),description:T(o.description),extra:T(o.description2),order:unique&&validQty(o.orderQty)&&Number(o.orderQty)>0?Number(o.orderQty):null,sent:unique&&!v?.dispatchReview&&v?.sent!==null&&v?.sent!==undefined?v.sent:null,review:!unique?'Duplicate or missing WO':v?.dispatchReview||((v?.sent==null)?'Dispatch not verified':''),measurement:unique?measurement(o,master):null};
 });
 const slips=payload.packingSlips.filter(s=>!removed(s)&&!['TRUE','1'].includes(N(s.draft))&&['MANUAL CONFIRMED SHIPMENT','MANUAL CONFIRMED COMBINED SHIPMENT'].includes(N(s.source)));
 const slipNos=indexed(slips,s=>N(s.slipNo)),slipIds=indexed(slips,s=>T(s.id)),requests=payload.accountsQtyRequests.filter(r=>!removed(r)&&['BILL','BOTH'].includes(N(r.type)));
 const reqIds=indexed(requests,r=>T(r.id)),reqNos=indexed(requests,r=>N(r.requestNo)),byLine=indexed(requests.flatMap(r=>A(r.items).filter(i=>i&&typeof i==='object').map(i=>({r,i}))),x=>W(x.i.workNo));
 const packingRows=[];
 for(const s of slips){
  const items=A(s.items).length?s.items:[s],counts=indexed(items,i=>W(i.workNo));
  for(const i of items){
   const k=W(i.workNo),hits=byWO.get(k)||[],o=hits[0],raw=i.thisDispatched??i.qty,q=validQty(raw)&&Number(raw)>0?Number(raw):null;
   const r={wo:T(i.workNo),party:T(s.party||o?.party),po:T(i.poNo||o?.poNo),code:T(o?.efpplCode||o?.eagleCode||o?.itemCode),description:T(o?.description||i.description),ref:T(s.slipNo),qty:q,requested:null,unrequested:null,requests:[],invoiceRef:'',reason:''};
   packingRows.push(r);
   if(!T(s.id)||!T(s.slipNo)||/^ASSIGNED ON SAVE$/i.test(T(s.slipNo))||slipNos.get(N(s.slipNo))?.length!==1||slipIds.get(T(s.id))?.length!==1||!k||hits.length!==1||removed(o)||counts.get(k)?.length!==1||!q||!validQty(o.orderQty)||q>Number(o.orderQty)||(s.party&&o.party&&N(s.party)!==N(o.party))||(i.poNo&&o.poNo&&N(i.poNo)!==N(o.poNo))||(i.orderQty!=null&&Number(i.orderQty)!==Number(o.orderQty))){r.reason='Saved slip / PO line identity or quantity needs review';continue}
   const vb=b.get(o);
   if(!vb||vb.dispatchReview||vb.sent==null||vb.sent<q){r.reason='Dispatch ledger needs review';continue}
   let linked=0,unallocated=false,total=0,invalid=false,sourceHits=0;
   const related=byLine.get(k)||[];
   for(const {r:req,i:line} of related){
    if(!T(req.id)||!T(req.requestNo)||reqIds.get(T(req.id))?.length!==1||reqNos.get(N(req.requestNo))?.length!==1||A(req.items).filter(x=>W(x.workNo)===k).length!==1||line.identity!==id(o)||!Number.isSafeInteger(line.qty)||line.qty<=0){invalid=true;continue}
    total+=line.qty;
    const refs=A(line.packingSlipNos).map(N),source=req.sourcePackingSlip;
    if(source){
     // Exact slip ID and number; conflicting line references are not guessed.
     const saved=slips.filter(x=>T(x.id)===T(source.id)&&N(x.slipNo)===N(source.slipNo));
     if(saved.length!==1||refs.length!==1||refs[0]!==N(source.slipNo)){invalid=true;continue}
     const li=(A(saved[0].items).length?saved[0].items:[saved[0]]).filter(x=>W(x.workNo)===k);if(li.length!==1||!validQty(li[0].thisDispatched??li[0].qty)||line.qty>Number(li[0].thisDispatched??li[0].qty)){invalid=true;continue}
     if(T(source.id)===T(s.id)&&N(source.slipNo)===N(s.slipNo)){sourceHits++;linked+=line.qty;r.requests.push(T(req.requestNo))}
    }else if(refs.length===1&&slipNos.get(refs[0])?.length===1){
     const match=slipNos.get(refs[0])[0],li=(A(match.items).length?match.items:[match]).filter(x=>W(x.workNo)===k);if(li.length!==1||!validQty(li[0].thisDispatched??li[0].qty)||line.qty>Number(li[0].thisDispatched??li[0].qty)){invalid=true;continue}
     if(refs[0]===N(s.slipNo)){linked+=line.qty;r.requests.push(T(req.requestNo))}
    }else unallocated=true;
   }
   const actualRef=T(i.invoiceNo||i.billNo||s.invoiceNo||s.billNo);
   const woRef=T(o.billNo);
   r.invoiceRef=actualRef?actualRef+' (slip reference)':woRef?woRef+' (WO reference; allocation unknown)':'Not recorded';
   const legacy=total===0&&(['REQUESTED','DONE','READY','BILLED','ISSUED'].includes(N(o.billStatus))||woRef||o.billRequestedAt);
   if(invalid||sourceHits>1||total>Number(o.orderQty)||linked>q||total>vb.sent){r.reason='Duplicate, changed line or excess request quantity';continue}
   r.requested=linked;
   if(unallocated||legacy||((actualRef||woRef)&&linked<q)){r.reason='Bill history not allocated to this slip; verify before any new request';continue}
   r.unrequested=q-linked;r.reason=r.unrequested?'Unrequested saved-slip quantity':'Request recorded (not an invoice)';
  }
 }
 return {history:rows,packing:packingRows,parties:[...new Set(rows.map(x=>x.party).concat(packingRows.map(x=>x.party)).filter(Boolean))].sort((a,b)=>a.localeCompare(b))};
}
function filterRows(m,party,code){const p=N(party),c=N(code),matches=r=>(!p||N(r.party)===p)&&(!c||N(r.wo)===c||N(r.code)===c||N(r.po)===c||A(r.equipment).some(x=>N(x)===c));const history=m.history.filter(matches);const set=new Set(history.map(x=>W(x.wo)));return {history,packing:m.packing.filter(x=>(!p||N(x.party)===p)&&(!c||set.has(W(x.wo))))}}
const historyHeads=['WO','Party','PO','EFPPL / item','Equipment / buyer code','Product & detail','Ordered Nos','Verified sent Nos','Approved measurement','Dispatch note'];
const billHeads=['Slip','WO','Party','PO','EFPPL / item','Product','Saved slip Nos','Exact bill request Nos','Unrequested Nos','Request ref','Invoice ref only','Status'];
const show=x=>x===null||x===undefined?'Verify':T(x)||'—';
const historyCells=r=>[r.wo,r.party,r.po,r.code,r.equipment.join(', '),[r.description,r.extra].filter(Boolean).join(' | '),show(r.order),show(r.sent),r.measurement?r.measurement.text+' · '+r.measurement.source+' ('+r.measurement.workNo+')':'Not approved / verify',r.review||'Verified'];
const billCells=r=>[r.ref,r.wo,r.party,r.po,r.code,r.description,show(r.qty),show(r.requested),show(r.unrequested),r.requests.join(', '),r.invoiceRef||'Not verified',r.reason];
function reportHtml(data,stamp,mode='all'){
 const grid=(title,heads,rows)=>'<h2>'+E(title)+'</h2><table><thead><tr>'+heads.map(h=>'<th>'+E(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+E(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 return '<!doctype html><html><head><meta charset="utf-8"><title>Eagle CFM Customer History</title><style>@page{size:A4 landscape;margin:9mm}body{font:10pt Arial;color:#203746;margin:0}h1{font-size:17pt;margin:0}h2{font-size:12pt;margin:10px 0 5px}table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:8pt}td,th{border:1px solid #aab8c1;text-align:left;padding:4px;overflow-wrap:anywhere}th{background:#eaf1f5}tr{break-inside:avoid}thead{display:table-header-group}small{font-size:8pt}@media print{.print{display:none}}</style></head><body><h1>EAGLE FILTRATION PRODUCT PRIVATE LIMITED</h1><h2>Customer history / Bill request match</h2><small>Verified Cloud snapshot: '+E(stamp)+' · Read-only. Request is not invoice; billed quantity not verified. No source-line allocation is guessed.</small><p class="print"><button onclick="window.print()">Print / Save PDF</button></p>'+
 (mode!=='bill'?grid('Customer work orders / exact equipment history',historyHeads,data.history.map(historyCells)):'')+(mode!=='history'?grid('Confirmed packing slips and bill requests',billHeads,data.packing.map(billCells)):'')+'</body></html>'
}
root.CFM_AUTO_CUSTOMER_VIEWS={build,equipment,filterRows,reportHtml};
if(typeof document==='undefined')return;
let box,model,latest,checked=0,problem='',filters={party:'',code:''};
const el=(tag,text)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;return x};
const time=()=>new Date(checked).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});
function mount(){
 if(box?.isConnected)return true;const anchor=document.getElementById('cfmFrontShortcuts');if(!anchor)return false;
 box=el('section');box.id='cfmAutoCustomerViews';box.style.cssText='margin:8px 12px;padding:10px 12px;border:1px solid #d8e3ed;background:white;border-radius:12px;color:#172b40';
 const h=el('h3','Customer history · Equipment · Bill Match');h.style.margin='0 0 4px';
 const note=el('small','Read-only · Exact equipment or buyer code · Saved slip required · Print A4 / save PDF');note.style.color='#475569';
 const status=el('p','Checking Cloud…');status.id='cfmCustomerAutoStatus';status.style.cssText='margin:6px 0;font-size:12px';
 const d=el('details'),s=el('summary','Customer history and bill request match');d.append(s);
 const controls=el('div');controls.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin:8px 0';
 const sel=el('select');sel.id='cfmCustomerParty';sel.setAttribute('aria-label','Party');sel.append(el('option','All parties'));sel.options[0].value='';sel.onchange=()=>{filters.party=sel.value;paintDetails()};
 const input=el('input');input.type='search';input.placeholder='Exact equipment / buyer code / WO';input.setAttribute('aria-label','Exact code or WO');input.style.maxWidth='100%';input.oninput=()=>{filters.code=input.value;paintDetails()};
 const print=el('button','Print / Save A4 PDF');print.type='button';print.onclick=()=>{if(!model||problem)return;const page=window.open('','_blank');if(!page){status.textContent='Allow pop-up to open print preview';return}page.document.write(reportHtml(filterRows(model,filters.party,filters.code),time()));page.document.close()};
 controls.append(sel,input,print);const body=el('div');body.id='cfmCustomerAutoBody';body.style.cssText='overflow:auto;max-height:460px';d.append(controls,body);d.ontoggle=()=>{if(d.open)paintDetails()};
 box.append(h,note,status,d);anchor.before(box);return true;
}
function table(heads,rows){const out=el('table');out.style.cssText='font-size:12px;min-width:1000px;width:100%;border-collapse:collapse';const tr=el('tr');for(const h of heads){const th=el('th',h);th.style.cssText='padding:5px;background:#edf4fa;text-align:left';tr.append(th)}out.append(tr);for(const row of rows){const tr=el('tr');for(const c of row){const td=el('td',show(c));td.style.cssText='border-bottom:1px solid #e2e8f0;padding:5px;overflow-wrap:anywhere';tr.append(td)}out.append(tr)}return out}
function status(){if(!box)return;const n=box.querySelector('#cfmCustomerAutoStatus');if(problem){n.textContent=problem;return}if(!model)return;const pending=model.packing.filter(x=>x.unrequested>0),review=model.packing.filter(x=>x.unrequested===null);n.textContent=(!navigator.onLine||Date.now()-checked>90000?'Last verified · ':'Live Cloud · ')+model.history.length+' WO history · '+pending.length+' slip lines with known unrequested Nos · '+review.length+' slip lines need review. Invoice reference is not a billed quantity.'}
function paintDetails(){if(!model||!box?.querySelector('details').open)return;const body=box.querySelector('#cfmCustomerAutoBody'),data=filterRows(model,filters.party,filters.code);body.replaceChildren(el('p',data.history.length+' WO · '+data.packing.length+' confirmed slip lines (exact filter; no fuzzy code match)'));body.append(el('h4','Customer history'),table(historyHeads,data.history.map(historyCells)),el('h4','Bill Request Match — not actual billing'),table(billHeads,data.packing.map(billCells)))}
function accept(payload){if(model&&latest===payload&&!problem){checked=Date.now();status();return}latest=payload;try{model=build(payload);checked=Date.now();problem='';if(!mount()){model=null;return}const sel=box.querySelector('#cfmCustomerParty');sel.replaceChildren(new Option('All parties',''),...model.parties.map(x=>new Option(x,x)));sel.value=filters.party;if(!sel.value)filters.party='';status();paintDetails()}catch(_){model=null;problem='History unavailable — no bill availability inferred';if(mount()){status();box.querySelector('#cfmCustomerAutoBody').replaceChildren()}}}
root.addEventListener('cfm:pending-balances-updated',e=>accept(e.detail));
setInterval(()=>{if(mount()&&!model){if(latest)accept(latest);else if(typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload)accept(cfmPendingBalanceSnapshot.payload);}status()},5000);
})(typeof window==='undefined'?globalThis:window);

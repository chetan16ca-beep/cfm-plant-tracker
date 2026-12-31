/* CFM document evidence tracker: confirmed shipment lines only, no stock/order/request mutation.
 * OCR runs in browser. Save only checked, exact, unique document allocations. */
(function(root){
'use strict';
const A=x=>Array.isArray(x)?x:[],T=x=>String(x??'').trim(),N=x=>T(x).toUpperCase().replace(/\s+/g,' '),W=x=>N(x).replace(/^CFM[ -]?(\d+)$/,'CFM-$1');
const qty=x=>Number.isSafeInteger(Number(x))&&Number(x)>0&&T(x)!=='';
const active=x=>x&&!['ARCHIVED','CANCELLED','CANCELED','DELETED','DRAFT','VOID','VOIDED'].includes(N(x.status))&&!x.archived&&!x.cancelled&&!x.deleted&&!x.draft&&!x.voided;
const poClass=x=>!N(x)||/^(?:N\/?A|NO PO|WITHOUT PO|PO AWAITED|PENDING|[-–])$/.test(N(x))?'WITHOUT PO':/\bVERB(?:AL|LE|EL|L)?\b/.test(N(x))?'VERBAL':'PO AVAILABLE';
const docKey=d=>[N(d.kind),Number(T(d.date).slice(0,4))-(Number(T(d.date).slice(5,7))<4?1:0),N(d.no)].join('|');
const rowKey=(id,wo)=>JSON.stringify([id,W(wo)]);
const CLOUD_DOCUMENT_SAVE_VERIFIED=false; // Activate only after database preservation guard and real document format validation.
const dateOK=x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
function lines(p){
 if(!Array.isArray(p?.pending)||!Array.isArray(p?.packingSlips))throw Error('Verified packing data unavailable');
 const rows=[];
 const orders=A(p.pending),slips=A(p.packingSlips).filter(s=>active(s)&&['MANUAL CONFIRMED SHIPMENT','MANUAL CONFIRMED COMBINED SHIPMENT'].includes(N(s.source)));
 for(const s of slips){
  const items=A(s.items).length?s.items:[s];
  for(const i of items){
   const wo=W(i.workNo),hit=orders.filter(o=>W(o.workNo)===wo),o=hit[0],q=i.thisDispatched??i.qty,po=T(i.poNo),poKnown=Object.prototype.hasOwnProperty.call(i,'poNo')&&i.poNo!=null,currentPO=T(o?.poNo),party=T(s.party||o?.party);
   const valid=!!T(s.id)&&!!T(s.slipNo)&&slips.filter(x=>T(x.id)===T(s.id)).length===1&&slips.filter(x=>N(x.slipNo)===N(s.slipNo)).length===1&&/^CFM-\d+$/.test(wo)&&hit.length===1&&active(o)&&items.filter(x=>W(x.workNo)===wo).length===1&&qty(q)&&qty(o.orderQty)&&Number(q)<=Number(o.orderQty)&&!!party&&N(party)===N(o.party)&&poKnown&&!(poClass(po)==='PO AVAILABLE'&&poClass(currentPO)==='PO AVAILABLE'&&N(po)!==N(currentPO));
   rows.push({key:rowKey(T(s.id),wo),id:T(s.id),slip:T(s.slipNo),wo,party,po,currentPO,dispatchCategory:poKnown?poClass(po):'PO SOURCE UNKNOWN',category:poKnown?poClass(po):'PO SOURCE UNKNOWN',code:T(i.efpplCode||o?.efpplCode||o?.eagleCode),product:T(i.description||o?.description),qty:qty(q)?Number(q):null,valid,legacy:!!T(i.billNo||i.invoiceNo||s.billNo||s.invoiceNo||o?.billNo||i.challanNo||s.challanNo||o?.challanNo)});
  }
 }
 // A work order with an inconsistent verified dispatch ledger is never closed by a document.
 const b=root.CFM_VERIFIED_AUTO_DATA?.balances(p)||root.CFM_PENDING_BALANCES?.assess(p);
 if(b)for(const r of rows){const o=orders.find(o=>W(o.workNo)===r.wo),v=b.get(o);if(!v||v.dispatchReview||v.sent==null||rows.filter(x=>x.wo===r.wo).reduce((n,x)=>n+(x.qty||0),0)>v.sent)r.valid=false}
 return rows;
}
function tracker(p){
 const rows=lines(p),docs=A(p.billChallanDocumentsV1),docKeys=new Set(),hashes=new Set(),bad=new Set();
 for(const d of docs){if(!['BILL','CHALLAN'].includes(d.kind)||!T(d.no)||!dateOK(d.date)||!A(d.allocations).length||docKeys.has(docKey(d))||hashes.has(d.hash))for(const a of A(d.allocations))bad.add(rowKey(a.slipId,a.wo));docKeys.add(docKey(d));hashes.add(d.hash)}
 return rows.map(r=>{
  const found=docs.flatMap(d=>A(d.allocations).filter(a=>rowKey(a.slipId,a.wo)===r.key).map(a=>({d,a})));
  let bill=0,challan=0;const refs=[],po=new Set();
  const requests=A(p.accountsQtyRequests).filter(x=>active(x)&&['BILL','CHALLAN','BOTH'].includes(N(x.type))&&T(x.sourcePackingSlip?.id)===r.id&&N(x.sourcePackingSlip?.slipNo)===N(r.slip)&&A(x.items).some(i=>W(i.workNo)===r.wo&&qty(i.qty)&&Number(i.qty)<=r.qty));
  const requestType=[...new Set(requests.map(x=>N(x.type)))].join(', ');
  const challanRequested=requests.some(x=>['CHALLAN','BOTH'].includes(N(x.type)));
  if(r.category==='PO AVAILABLE')po.add(N(r.po));
  for(const {d,a} of found){
   if(!qty(a.qty)||N(a.slipNo)!==N(r.slip)||N(d.party)!==N(r.party))bad.add(r.key);
   if(d.kind==='BILL')bill+=Number(a.qty);else if(d.kind==='CHALLAN')challan+=Number(a.qty);
   if(poClass(a.po)==='PO AVAILABLE')po.add(N(a.po));
   refs.push(d.kind+' '+d.no+' ('+a.qty+')');
  }
  const held=!r.valid||r.legacy||bad.has(r.key)||bill>r.qty||challan>r.qty||po.size>1||(po.size===1&&poClass(r.currentPO)==='PO AVAILABLE'&&![...po].includes(N(r.currentPO)));
  const status=held?'VERIFY SOURCE':bill===r.qty?'BILLED':bill>0?'PART BILLED':challan>0?'CHALLAN / BILL NOT RECORDED':challanRequested?'CHALLAN REQUESTED / DOCUMENT NOT RECORDED':'DOCUMENT NOT RECORDED';
  // An invoice on a packing slip is not automatically an invoice against a particular challan.
  const linked=found.filter(x=>x.d.kind==='BILL'&&x.a.challanKey).reduce((n,x)=>n+Number(x.a.qty),0),challanBalance=held||linked>challan||bill>linked&&challan>0?null:challan-linked;
  return {...r,requestType,challanRequested,challanBalance,category:po.size===1?'PO AVAILABLE':r.category,trackedPO:po.size===1?[...po][0]:r.po,bill:held?null:bill,challan:held?null:challan,unrecorded:held?null:r.qty-bill,refs,status,held};
 });
}
function parse(text){
 const raw=T(text).replace(/\r/g,'').slice(0,120000),ls=raw.split('\n').map(T).filter(Boolean),unique=xs=>[...new Set(xs.map(N).filter(Boolean))];
 const pick=re=>unique(ls.flatMap(l=>[...l.matchAll(re)].map(m=>m[1])));
 if(/\b(?:BILL REQUEST|CHALLAN REQUEST|PROFORMA|QUOTATION|PACKING SLIP ONLY)\b/i.test(raw))throw Error('Request or quotation is not an issued bill/challan.');
 const bill=pick(/\b(?:TAX\s+INVOICE|INVOICE|BILL)\s*(?:NO\.?|NUMBER|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9/.-]{0,39})/gi);
 const challan=pick(/\b(?:DELIVERY\s+CHALLAN|CHALLAN|D\.?C\.?)\s*(?:NO\.?|NUMBER|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9/.-]{0,39})/gi);
 const isBill=/\b(?:TAX INVOICE|SALES INVOICE|INVOICE NO\.?|BILL NO\.?)\b/i.test(raw);
 const kind=isBill?'BILL':challan.length?'CHALLAN':'',no=(isBill?bill:challan);
 const dates=pick(/(?:^|\b(?:INVOICE|BILL|CHALLAN|DOCUMENT)\s+)DATE\s*[:.-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4})\b/gi).map(s=>{if(/^\d{4}-/.test(s))return s;const [d,m,y]=s.split(/[/.\-]/);return y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')});
 const party=pick(/^(?:PARTY(?: NAME)?|CUSTOMER(?: NAME)?|BILL TO|BUYER(?: NAME)?|CONSIGNEE)\s*[:\-]\s*([^|]+)$/gi);
 const po=pick(/\b(?:P\.?O\.?|PURCHASE ORDER)\s*(?:NO\.?|NUMBER|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9/.-]{0,55})/gi);
 const slips=unique([...raw.matchAll(/\bPK\/[A-Z0-9/-]+/gi)].map(m=>m[0]));
 const allocations=[];let unread=0;
 const totals=pick(/\bTOTAL\s+(?:QTY|QUANTITY)\s*[:=]?\s*(\d+)\b/gi);
 // Require positive quantities explicitly marked or with a Nos/PCS/UOM token,
 // never use invoice rates, amounts, total or micron values as quantity.
 for(const l of ls){
  const ws=unique([...l.matchAll(/\bCFM[- ]?\d+\b/gi)].map(m=>W(m[0])));
  const codes=unique([...l.matchAll(/\bEFPPL-[A-Z0-9-]+\b/gi)].map(m=>m[0]));
  const qs=unique([...l.matchAll(/\b(?:QTY|QUANTITY)\s*[:=]?\s*(\d+)\b|\b(\d+)\s*(?:NOS?\.?|PCS?\.?)(?![A-Z])/gi)].map(m=>m[1]||m[2]));
  const refs=unique([...l.matchAll(/\bPK\/[A-Z0-9/-]+/gi)].map(m=>m[0]));
  if(/^TOTAL\b/i.test(l))continue;
  if(qs.length&&(ws.length===1||codes.length===1)&&ws.length<=1&&codes.length<=1&&qs.length===1&&qty(qs[0])&&refs.length<=1)allocations.push({wo:ws[0]||'',code:codes[0]||'',qty:Number(qs[0]),slip:refs[0]||'',po:po.length===1?po[0]:''});
  else if(qs.length)unread++;
 }
 return {kind,no:no.length===1?no[0]:'',date:new Set(dates).size===1?dates[0]:'',party:party.length===1?party[0]:'',po:po.length===1?po[0]:'',slips,challanRefs:isBill?challan:[],allocations,conflict:po.length>1||party.length>1||no.length!==1||new Set(dates).size!==1||unread>0||totals.length>1||(allocations.length>1&&!totals.length)||(totals.length===1&&Number(totals[0])!==allocations.reduce((n,x)=>n+x.qty,0))};
}
function match(p,d){
 if(d.conflict||!['BILL','CHALLAN'].includes(d.kind)||!T(d.no)||!dateOK(d.date)||!T(d.party)||!A(d.allocations).length)throw Error('Document number/date, exact customer and Work Order/item code + Qty must be readable. Not saved.');
 const rows=tracker(p),docs=A(p.billChallanDocumentsV1);
 if(docs.some(x=>docKey(x)===docKey(d)||x.hash===d.hash))throw Error('This bill/challan number or file is already recorded.');
 const a=[],used=new Set();
 for(const x of d.allocations){
  let hits=rows.filter(r=>(!x.wo||r.wo===W(x.wo))&&(!x.code||N(r.code)===N(x.code))&&(x.wo||x.code)&&N(r.party)===N(d.party)&&!r.held);
  if(x.slip)hits=hits.filter(r=>N(r.slip)===N(x.slip));
  else if(d.slips.length)hits=hits.filter(r=>d.slips.includes(N(r.slip)));
  if(d.challanRefs.length)hits=hits.filter(r=>docs.some(z=>z.kind==='CHALLAN'&&d.challanRefs.includes(N(z.no))&&N(z.party)===N(d.party)&&A(z.allocations).some(v=>rowKey(v.slipId,v.wo)===r.key)));
  if(!x.slip&&!d.slips.length&&!d.challanRefs.length&&poClass(x.po||d.po)==='PO AVAILABLE')hits=hits.filter(r=>r.category==='PO AVAILABLE'&&N(r.trackedPO)===N(x.po||d.po));
  else if(!x.slip&&!d.slips.length&&!d.challanRefs.length)throw Error('No packing slip, saved challan or exact PO reference; cannot safely allocate '+(x.wo||x.code));
  if(hits.length!==1)throw Error('No unique confirmed shipment for '+x.wo+'; no quantities saved.');
  const r=hits[0],poref=T(x.po||d.po);if(used.has(r.key)||!qty(x.qty)||Number(x.qty)>r.qty-(d.kind==='BILL'?r.bill:r.challan))throw Error('Duplicate or excess '+d.kind+' qty for '+r.wo);
  if(poClass(poref)==='PO AVAILABLE'&&((r.category==='PO AVAILABLE'&&N(poref)!==N(r.trackedPO))||(poClass(r.currentPO)==='PO AVAILABLE'&&N(poref)!==N(r.currentPO))))throw Error('PO differs from recorded shipment; review source.');
  let challanKey='';
  if(d.kind==='BILL'&&d.challanRefs.length){
   const source=docs.filter(z=>z.kind==='CHALLAN'&&d.challanRefs.includes(N(z.no))&&N(z.party)===N(d.party)&&A(z.allocations).some(v=>rowKey(v.slipId,v.wo)===r.key));
   if(source.length!==1)throw Error('Multiple or missing saved challans for '+r.wo);
   challanKey=docKey(source[0]);const original=source[0].allocations.find(v=>rowKey(v.slipId,v.wo)===r.key);
   const covered=docs.filter(z=>z.kind==='BILL').flatMap(z=>A(z.allocations)).filter(v=>rowKey(v.slipId,v.wo)===r.key&&v.challanKey===challanKey).reduce((n,v)=>n+Number(v.qty),0);
   if(Number(x.qty)+covered>Number(original.qty))throw Error('Bill qty exceeds this challan balance');
  }
  used.add(r.key);a.push({slipId:r.id,slipNo:r.slip,wo:r.wo,qty:Number(x.qty),po:poClass(poref)==='PO AVAILABLE'?poref:'',...(challanKey?{challanKey}:{})});
 }
 return a;
}
function prepare(p,d,at,day){
 if(d.checked!==true||!(/^[a-f0-9]{64}$/i.test(d.hash||''))||!dateOK(d.date)||d.date>day)throw Error('Original document check required; date cannot be in future.');
 const allocations=match(p,d);
 const record={kind:d.kind,no:N(d.no),date:d.date,party:N(d.party),hash:d.hash.toLowerCase(),savedAt:at,allocations};
 const next=JSON.parse(JSON.stringify(p));next.billChallanDocumentsV1=[...A(next.billChallanDocumentsV1),record];return {next,record};
}
root.CFM_BILL_CHALLAN_INBOX={lines,tracker,parse,match,prepare,docKey,poClass};
if(typeof document==='undefined')return;
const e=(tag,txt)=>{const x=document.createElement(tag);if(txt!=null)x.textContent=txt;return x},button=(txt,fn)=>{const b=e('button',txt);b.type='button';b.onclick=fn;return b};
let card,detail,body,status,filter,stageFilter,search,dialog,receipt,preview,save,check,upload,payload,rows=[],checkedAt=0,draft=null,file=null,seq=0,busy=false;
const label=x=>x==null?'Verify':String(x),heads=['Packing slip','WO','Customer / product','Dispatch PO type','Tracked PO type','Recorded PO number','Current WO PO','Dispatched','Accounts request','Challan recorded','Billed recorded','Challan bill balance','Qty without recorded bill','Document refs','Status'];
const rowCells=r=>[r.slip,r.wo,r.party+' / '+r.product,r.dispatchCategory,r.category,r.trackedPO||'—',r.currentPO||'—',r.qty,r.requestType||'—',r.challan,r.bill,r.challanBalance,r.unrecorded,r.refs.join(', '),r.status];
function selected(){const q=N(search?.value);return rows.filter(r=>(!filter?.value||r.dispatchCategory===filter.value)&&(!stageFilter?.value||(stageFilter.value==='CHALLAN'&&(r.challanRequested||r.challan>0))||(stageFilter.value==='UNRECORDED'&&r.unrecorded>0)||(stageFilter.value==='BILLED'&&r.status==='BILLED')||(stageFilter.value==='REVIEW'&&r.held))&&(!q||N([r.party,r.slip,r.wo,r.trackedPO,r.currentPO,r.product,r.refs.join(' ')].join(' ')).includes(q)))}
function tab(data){const t=e('table');t.style.cssText='border-collapse:collapse;width:100%;min-width:1100px;font-size:12px';const tr=e('tr');for(const h of heads){const th=e('th',h);th.style.cssText='background:#edf4fa;padding:6px;text-align:left';tr.append(th)}t.append(tr);for(const r of data){const tr=e('tr');for(const c of rowCells(r)){const td=e('td',label(c));td.style.cssText='padding:6px;border-bottom:1px solid #dbe5ee';tr.append(td)}t.append(tr)}return t}
function paint(){
 if(!card||!payload)return;
 const fresh=navigator.onLine&&Date.now()-checkedAt<120000;
 status.textContent=(fresh?'Live Cloud':'Last verified')+' · '+rows.length+' dispatch lines · '+rows.filter(x=>x.dispatchCategory==='PO AVAILABLE').length+' PO · '+rows.filter(x=>x.dispatchCategory==='VERBAL').length+' verbal · '+rows.filter(x=>x.dispatchCategory==='WITHOUT PO').length+' without PO · '+A(payload.billChallanDocumentsV1).length+' checked documents · '+rows.filter(x=>x.challanRequested).length+' exact challan-request lines. Unrecorded does not mean unpaid.';
 if(detail.open){const data=selected();body.replaceChildren(e('p',data.length+' matching lines'),tab(data))}
}
function accept(p){try{rows=tracker(p);payload=p;checkedAt=Date.now();paint()}catch(_){payload=null;rows=[];if(status)status.textContent='Verified Cloud data unavailable; no billing status inferred';if(body)body.replaceChildren()}}
function print(){
 if(!payload)return;const w=window.open('','_blank');if(!w){status.textContent='Allow print preview popup';return}
 const d=w.document;d.title='CFM Bill / Challan Tracker';const style=d.createElement('style');style.textContent='@page{size:A4 landscape;margin:8mm}body{font:11px Arial;color:#163249}table{font-size:8pt!important;min-width:0!important;width:100%!important}tr{break-inside:avoid}th,td{border:1px solid #b6c7d4;overflow-wrap:anywhere}@media print{button{display:none}}';d.head.append(style);
 d.body.append(e('h2','EAGLE FILTRATION PRODUCT PRIVATE LIMITED'),e('h3','Challan to Bill Tracker'),e('p','Original dispatch PO type is preserved. Current WO PO is not proof of a bill or challan. No recorded bill is not proof of unpaid status.'),button('Print A4 / Save PDF',()=>w.print()),tab(selected()));
}
function mount(){
 if(card?.isConnected)return true;const anchor=document.getElementById('cfmFrontShortcuts');if(!anchor)return false;
 card=e('section');card.id='cfmBillChallanTracker';card.style.cssText='margin:8px 12px;padding:12px;background:white;border:1px solid #d8e3ed;border-radius:12px;color:#172b40';
 status=e('p','Checking Cloud…');status.style.fontSize='12px';const title=e('h3','Bill / Challan Tracker');title.style.margin='0';
 detail=e('details');detail.append(e('summary','PO / verbal / without PO — dispatch & document history'));
 const controls=e('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:8px 0';
 filter=e('select');for(const v of ['','PO AVAILABLE','VERBAL','WITHOUT PO','PO SOURCE UNKNOWN'])filter.append(new Option(v||'All original PO types',v));filter.onchange=paint;
 stageFilter=e('select');for(const [v,l] of [['','All dispatch'],['CHALLAN','Challan requested / recorded'],['UNRECORDED','No recorded bill balance'],['BILLED','Billed'],['REVIEW','Needs source review']])stageFilter.append(new Option(l,v));stageFilter.onchange=paint;
 search=e('input');search.type='search';search.placeholder='Party / WO / PO / slip';search.oninput=paint;
 controls.append(filter,stageFilter,search,button('Print A4',print));body=e('div');body.style.cssText='overflow:auto;max-height:480px';detail.append(controls,body);detail.ontoggle=paint;
 card.append(title,status,button('Bill / Challan Photo or PDF',open),detail);anchor.before(card);return true;
}
const loaders=new Map();
function load(name,url){if(root[name])return Promise.resolve(root[name]);if(!loaders.has(name))loaders.set(name,new Promise((resolve,reject)=>{const s=e('script');s.src=url;s.onload=()=>root[name]?resolve(root[name]):reject(Error('Reader unavailable'));s.onerror=()=>reject(Error('Reader could not load'));document.head.append(s)}));return loaders.get(name).catch(err=>{loaders.delete(name);throw err})}
const timeout=(p,ms)=>Promise.race([p,new Promise((_,reject)=>setTimeout(()=>reject(Error('Document reading timed out. Try a clearer single-page file.')),ms))]);
async function ocr(input){
 const lib=await load('Tesseract','https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');let w;
 try{w=await timeout(lib.createWorker('eng',1,{logger:p=>{if(p.status==='recognizing text')receipt.textContent='Reading photo '+Math.round(p.progress*100)+'%'}}),90000);return (await timeout(w.recognize(input),110000)).data.text}
 finally{if(w)await w.terminate()}
}
async function read(f){
 if(f.type==='application/pdf'||/\.pdf$/i.test(f.name)){
  const pdfjs=await load('pdfjsLib','https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');pdfjs.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const pdf=await timeout(pdfjs.getDocument({data:await f.arrayBuffer()}).promise,45000);
  try{if(pdf.numPages>8)throw Error('Upload one bill/challan at a time (maximum 8 pages).');let all='';
   for(let i=1;i<=pdf.numPages;i++){receipt.textContent='Reading PDF page '+i+' / '+pdf.numPages;const p=await pdf.getPage(i),tc=await p.getTextContent(),map=new Map();
    for(const x of tc.items){if(!T(x.str))continue;const y=Math.round(x.transform[5]/3)*3;if(!map.has(y))map.set(y,[]);map.get(y).push(x)}
    let page=[...map.entries()].sort((a,b)=>b[0]-a[0]).map(([,v])=>v.sort((a,b)=>a.transform[4]-b.transform[4]).map(x=>x.str).join(' ')).join('\n');
    if(page.replace(/\W/g,'').length<100){const vp=p.getViewport({scale:1.5}),canvas=e('canvas');canvas.width=vp.width;canvas.height=vp.height;await p.render({canvasContext:canvas.getContext('2d'),viewport:vp}).promise;page=await ocr(canvas)}all+=page+'\n';
   }return all;
  }finally{await pdf.destroy()}
 }
 if(!/^image\/(?:jpeg|png|webp)$/i.test(f.type))throw Error('Choose a PDF, JPG, PNG or WebP.');return ocr(f)
}
function open(){
 if(!dialog){dialog=e('dialog');dialog.style.cssText='width:min(95vw,780px);max-height:85vh;margin:auto;padding:12px;border:1px solid #b3c9d8;border-radius:12px;color:#18344b';
  upload=e('input');upload.type='file';upload.accept='application/pdf,image/jpeg,image/png,image/webp';upload.onchange=review;
  receipt=e('p','Choose one issued Bill or Challan PDF/photo.');receipt.setAttribute('role','status');
  preview=e('pre');preview.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;background:#eef5fb;padding:8px;max-height:40vh;overflow:auto;font-size:12px';
  check=e('input');check.type='checkbox';check.disabled=true;check.onchange=()=>save.disabled=!CLOUD_DOCUMENT_SAVE_VERIFIED||!check.checked||!draft||busy;
  const l=e('label');l.append(check,document.createTextNode(' I checked the auto-read bill/challan number, date, customer, PO, slip, WO and quantities against my original.'));
  save=button(CLOUD_DOCUMENT_SAVE_VERIFIED?'Save verified document in Cloud':'Cloud save pending safety approval',post);save.disabled=true;
  dialog.append(e('h3','Auto Entry Inbox • Bill / Challan'),e('p','No typing required. Original stays on your device. Auto-read and exact source matching preview are available. Cloud save is held until database protection and original document format are verified. Unmatched documents are never posted.'),upload,receipt,preview,l,e('br'),save,button('Close',()=>dialog.close()));document.body.append(dialog);
 }if(!dialog.open)dialog.showModal();
}
async function review(){
 const f=upload.files[0],ticket=++seq;file=f;draft=null;check.checked=false;check.disabled=true;save.disabled=true;preview.textContent='';if(!f)return;
 if(f.size>15*1024*1024){receipt.textContent='Choose a document smaller than 15 MB.';return}
 try{receipt.textContent='Reading document on this device…';const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join(''),raw=await read(f);if(ticket!==seq)return;
  const parsed={...parse(raw),hash};preview.textContent=[parsed.kind+' '+parsed.no,parsed.date,parsed.party,'PO: '+(parsed.po||'Not read'),'Refs: '+parsed.slips.join(', '),...parsed.allocations.map(x=>(x.wo||x.code)+' · '+x.qty+' Nos')].join('\n');
  if(!navigator.onLine||!payload||Date.now()-checkedAt>120000)throw Error('Refresh the ERP for a verified Cloud snapshot.');
  const matched=match(payload,parsed);preview.textContent+='\n\nExact source match:\n'+matched.map(x=>x.slipNo+' · '+(x.wo||x.code)+' · '+x.qty+' Nos').join('\n');
  draft=parsed;receipt.textContent=CLOUD_DOCUMENT_SAVE_VERIFIED?'Exact match found. Compare the original before saving.':'Exact match preview found. Cloud save is not enabled yet.';check.disabled=false;
 }catch(err){if(ticket===seq){receipt.textContent=String(err.message||err)+' No record saved.';draft=null}}
}
async function post(){
 if(!CLOUD_DOCUMENT_SAVE_VERIFIED||busy||!draft||!file||!check.checked)return;
 if(!navigator.onLine||!cloudReady||cloudBusy||cloudDirty){receipt.textContent='Cloud busy/offline. Wait or refresh; no record saved.';return}
 busy=true;cloudBusy=true;save.disabled=true;upload.disabled=true;check.disabled=true;const d={...draft,checked:true};let attempted=false;
 try{
  const snap=await cloudFetch();if(!validState(snap?.payload)||!Number.isSafeInteger(Number(snap.version)))throw Error('Fresh Cloud unavailable.');
  const now=new Date(),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(now),r=prepare(snap.payload,d,now.toISOString(),day),version=Number(snap.version);
  if(cloudDirty)throw Error('Local edits appeared. Sync first.');
  attempted=true;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),19000);
  try{const resp=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+version,{method:'PATCH',signal:controller.signal,headers:{...cloudHeaders(),Prefer:'return=representation','x-cfm-base-version':String(version)},body:JSON.stringify({payload:r.next,version:version+1,updated_at:now.toISOString()})});if(!resp.ok)throw Error('Cloud refused save (HTTP '+resp.status+')');await resp.json()}finally{clearTimeout(timer)}
  const saved=await cloudFetch(),hits=A(saved?.payload?.billChallanDocumentsV1).filter(x=>docKey(x)===docKey(r.record));
  if(hits.length!==1||hits[0].hash!==r.record.hash||JSON.stringify(hits[0].allocations.map(x=>[x.slipId,x.slipNo,x.wo,x.qty,x.po]))!==JSON.stringify(r.record.allocations.map(x=>[x.slipId,x.slipNo,x.wo,x.qty,x.po])))throw Error('Save receipt not verified.');
  try{cfmPendingAcceptBalanceSnapshot(saved)}catch(_){}accept(saved.payload);receipt.textContent='Cloud VERIFIED: '+r.record.kind+' '+r.record.no+' saved once. Stock, dispatch and request history unchanged.';draft=null;check.checked=false;
 }catch(err){receipt.textContent=String(err.message||err)+(attempted?' Check Cloud history before retrying.':' No record saved.');if(attempted)draft=null}
 finally{busy=false;cloudBusy=false;upload.disabled=false;check.disabled=!draft;save.disabled=!CLOUD_DOCUMENT_SAVE_VERIFIED||!draft||!check.checked;try{if(!cloudDirty)void cloudPoll()}catch(_){}}
}
root.CFM_BILL_CHALLAN_INBOX.open=open;
root.addEventListener('cfm:pending-balances-updated',ev=>accept(ev.detail));
setInterval(()=>{if(mount()){if(!payload&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload)accept(cfmPendingBalanceSnapshot.payload);paint()}},2500);
})(typeof window==='undefined'?globalThis:window);

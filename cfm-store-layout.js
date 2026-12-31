(function(){
'use strict';
const S=x=>String(x??'').trim(), norm=x=>S(x).toUpperCase();
const esc=x=>S(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rateAliases=Object.freeze({
 'EFPPL-333-AS-PR':'EFPPL-333-PRAS',
 'EFPPL-8036-PL':'EFPPL-8036-P'
});
const knownRateCodes=new Set('8036-P 8036-AS 333-UNPRP 333-PRP 333-UNPRAS 333-PRAS 222-P 222-AS 9024-P 9024-AS 770-P 770-SINGLEWYRE 770-PBT MONO-P MONO-AS 929-P 929-AS 938-P 938-AS'.split(' ').map(x=>'EFPPL-'+x));
function clothRateLabelCode(row){
 const saved=norm(row?.clothRateCode), code=norm(row?.efpplCode);
 return (knownRateCodes.has(saved)?saved:'')||rateAliases[code]||(knownRateCodes.has(code)?code:'');
}
function shortSupplierLabel(row){
 const explicit=norm(row?.supplierLabelShort);
 if(/^[A-Z0-9]{1,5}$/.test(explicit))return explicit==='DFR'?'D':explicit;
 const words=(norm(row?.supplier||row?.vendor||row?.party).match(/[A-Z0-9]+/g)||[]).filter(x=>!['PVT','PRIVATE','LTD','LIMITED','LLP','LLC','CO','COMPANY','AND','THE'].includes(x));
 if(!words.length)return '';
 if(words[0]==='DFR')return 'D';
 return words.length===1?words[0].slice(0,3):words.slice(0,4).map(x=>x[0]).join('');
}
function labelHtml(row, demo=false){
 const text=(x,unit='')=>S(x)?esc(x)+unit:'—';
 const logo=window.CFM_EAGLE_BRAND?.logoSvg?.(34,28,'#111')||'';
 const raw=S(row.entryDate), date=/^\d{4}-\d{2}-\d{2}$/.test(raw)?raw.split('-').reverse().join('/') : raw;
 const detail=(key,value)=>'<div><small>'+key+'</small><b>'+value+'</b></div>';
 const invoice=S(row.supplierInvoiceNo),challan=S(row.deliveryNoteNo);
 const rollStatus=norm(row.status||row.excelTrackerStatus),marked=demo?'SAMPLE · NOT FOR USE':row._physicalReconStatus==='NOT_PHYSICAL'?'NOT IN STOCK':['HOLD','BLOCKED','CLOSED','ZERO'].includes(rollStatus)?(rollStatus==='ZERO'?'CLOSED':rollStatus)+' · DO NOT ISSUE':'MATERIAL / ROLL';
 const references=(invoice?detail('BILL / INVOICE NO.',text(invoice)):detail('BILL / DOC NO.',text(row.billNo)))+(challan?detail('DELIVERY CHALLAN NO.',text(challan)):'');
 return '<article class="srlLabel"><div class="srlLabelBrand">'+logo+'<div><strong>EAGLE FILTRATION</strong><span>PRODUCT PVT. LTD. · SINCE 1992</span></div><em>'+esc(marked)+'</em></div>'+
 '<div class="srlLabelSerial"><div><small>SRL NO.</small><strong>'+esc(row.srlNo)+'</strong></div>'+(!demo&&window.CFM_CLOTH_QR&&canonicalScan(row.srlNo)?window.CFM_CLOTH_QR.svg(rollLink(row.srlNo)):"")+'</div>'+
 '<div class="srlLabelMain">'+detail('CLOTH / QUALITY',text(row.quality||row.description))+detail('STORE CLOTH CODE',text(row.efpplCode))+detail('WIDTH',text(row.width,'″'))+detail('OPENING MTR',text(row.openingMtr,' MTR'))+(clothRateLabelCode(row)?detail('CLOTH RATE MASTER CODE',text(clothRateLabelCode(row))):'')+'</div>'+
 '<div class="srlLabelRefs">'+detail('ROLL NO.',text(row.rollNo))+references+detail('SUPPLIER (SHORT)',text(shortSupplierLabel(row)))+detail('ENTRY DATE',text(date))+'</div></article>';
}
const labelCss=`
.srlLabel,.srlLabel *{box-sizing:border-box}
.srlLabel{width:90mm;max-width:100%;height:85mm;padding:3.3mm;border:1px solid #171717;border-radius:2mm;background:#fff;color:#101010;font:10px Arial,sans-serif;display:flex;flex-direction:column;overflow:hidden}
.srlLabelBrand{display:flex;align-items:center;gap:2mm;padding-bottom:2mm;border-bottom:1px solid #161616;min-height:9mm}
.srlLabelBrand svg{flex:none}.srlLabelBrand strong{font-size:11px;display:block}.srlLabelBrand span{font-size:7px;display:block}.srlLabelBrand em{margin-left:auto;text-align:right;font-size:7px;font-style:normal;font-weight:bold;max-width:19mm}
.srlLabelSerial{padding:.6mm 0;display:flex;align-items:center;justify-content:space-between;gap:1mm;min-height:19mm}.srlLabelSerial>div{min-width:0;flex:1}.srlLabelSerial .qr{width:19mm;height:19mm;flex:none}.srlLabelSerial strong{display:block;font-size:25px;letter-spacing:.15px;overflow-wrap:anywhere;line-height:1.08}
.srlLabel small{display:block;font-size:8px;color:#343434;font-weight:700;letter-spacing:.3px;margin-bottom:.4mm}
.srlLabelMain,.srlLabelRefs{display:grid;grid-template-columns:1.18fr 1fr;border-top:1px solid #222}
.srlLabelMain>div,.srlLabelRefs>div{padding:.65mm 1mm .65mm 0;min-width:0;border-bottom:1px solid #c3c3c3;overflow-wrap:anywhere}
.srlLabelMain>div:nth-child(even),.srlLabelRefs>div:nth-child(even){padding-left:2mm;border-left:1px solid #c3c3c3}
.srlLabelMain b{font-size:11px}.srlLabelRefs b{font-size:9px}.srlLabelRefs{margin-top:1mm}
.srlSheet{display:grid;grid-template-columns:repeat(2,minmax(0,90mm));gap:5mm;justify-content:start;margin:0 auto;width:fit-content;max-width:100%}.srlSheet>.srlLabel{margin:0}.srlSheet>.srlLabel{min-width:0}@page{size:A4 portrait;margin:10mm}@media screen and (max-width:740px){.srlSheet{grid-template-columns:minmax(0,90mm)}}@media print{html,body{margin:0!important;padding:0!important;background:#fff!important}.srlSheet{grid-template-columns:repeat(2,90mm);grid-auto-rows:85mm;gap:5mm;width:185mm;max-width:none!important;margin:0;break-inside:avoid}.srlSheet>.srlLabel{width:90mm;max-width:none!important;break-inside:avoid}.srlSheet+.srlSheet{break-before:page;page-break-before:always}} @media screen{.srlSheet+.srlSheet{margin-top:12px}} 
#cfmAllSRL{margin:10px 0 14px;border:1px solid #b9ccd4;border-radius:10px;padding:8px;background:#fff;color:#173b4b}
#cfmAllSRL summary{font:750 15px system-ui;cursor:pointer;padding:5px}
#cfmAllSRL .cfmSRLPickerTools{display:flex;gap:7px;align-items:end;margin:7px 0;flex-wrap:wrap}
#cfmAllSRL .cfmSRLPickerTools label{display:flex;flex:1;min-width:140px;flex-direction:column;font:650 12px system-ui;gap:3px}
#cfmAllSRL .cfmSRLPickerTools input,#cfmAllSRL .cfmSRLPickerTools select{min-height:36px;border:1px solid #b9ccd4;border-radius:6px;padding:5px}
#cfmAllSRL .cfmSRLPickerScroll{max-height:50vh;min-height:48px;overflow:auto;border:1px solid #dce5e7;border-radius:6px}
#cfmAllSRL table{width:100%;border-collapse:collapse;table-layout:fixed;font:12px system-ui}
#cfmAllSRL th,#cfmAllSRL td{text-align:left;padding:6px 5px;border-bottom:1px solid #e0eaed;overflow-wrap:anywhere}
#cfmAllSRL th{background:#eaf3f6;position:sticky;top:0}#cfmAllSRL th:first-child{width:49px}
#cfmAllSRL td input{width:18px;height:18px;vertical-align:middle;cursor:pointer}
#cfmAllSRL small{display:block;color:#425e6b;font-size:10px}#cfmAllSRL .cfmSrlSheetBar{margin:7px 0 0}
`;
const LABELS_PER_PAGE=6, selected=new Map();
function sheetHtml(rows,demo=false){
 const pages=[];
 for(let i=0;i<rows.length;i+=LABELS_PER_PAGE)pages.push('<div class="srlSheet">'+rows.slice(i,i+LABELS_PER_PAGE).map(r=>labelHtml(r,demo)).join('')+'</div>');
 return pages.join('');
}
function allSerials(payload){
 const by=new Map();
 for(const row of Array.isArray(payload?.store)?payload.store:[]){
  const serial=S(row?.srlNo),k=norm(serial); if(!k)continue;
  if(by.has(k))by.get(k).duplicate=true;
  else by.set(k,{serial,k,row,duplicate:false});
 }
 return [...by.values()].sort((a,b)=>b.serial.localeCompare(a.serial,undefined,{numeric:true,sensitivity:'base'}));
}
const NO_DATE='undated';
function recordDate(row){
 const value=S(row?.entryDate);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return NO_DATE;
 const d=new Date(value+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value?value:NO_DATE;
}
function dateCaption(key){return key===NO_DATE?'No saved entry date':key.split('-').reverse().join('/');}
function dateChoices(records){
 const counts=new Map();
 for(const r of records){const k=recordDate(r.row);counts.set(k,(counts.get(k)||0)+1);}
 return [...counts.entries()].sort(([a],[b])=>a===NO_DATE?1:b===NO_DATE?-1:b.localeCompare(a));
}
function matchingRecords(records,date,query){
 const needle=norm(query);
 return records.filter(({row,serial})=>(!date||recordDate(row)===date)&&(!needle||norm([serial,row.quality,row.description,row.width,row.efpplCode,row.billNo,row.supplierInvoiceNo,row.deliveryNoteNo,row.rollNo,row.supplier].join(' ')).includes(needle)));
}
function rowsForPreview(payload,ids,entryDate){
 return ids.map(id=>{const row=verifiedRecord(payload,id);return row&&(!entryDate||recordDate(row)===entryDate)?row:null;});
}
function selectionLabel(n){const pages=Math.ceil(n/LABELS_PER_PAGE);return n+' selected'+(n?' · '+pages+' A4 '+(pages===1?'page':'pages'):'');}
function verifiedRecord(payload, serial){
 const rows=Array.isArray(payload?.store)?payload.store.filter(x=>norm(x.srlNo)===norm(serial)):[];
 return rows.length===1&&S(rows[0].srlNo)?rows[0]:null;
}
window.CFM_STORE_LABEL=Object.freeze({html:labelHtml,css:labelCss,verifiedRecord,sheetHtml,allSerials,selectionLabel,dateChoices,matchingRecords,rowsForPreview});
const $=id=>document.getElementById(id);
function button(text,cls,fn){
 const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.addEventListener('click',fn);return b;
}
let revision=0;
function showLabel(serials,entryDate){
 const ids=[...new Map((Array.isArray(serials)?serials:[serials]).filter(id=>S(id)).map(id=>[norm(id),id])).values()];
 const serial=ids.join(', ');
 const dlg=$('cfmSrlPreview'),body=$('cfmSrlPreviewBody'),print=$('cfmSrlPrint');
 if(!dlg||!S(serial))return;
 const request=++revision;
 print.disabled=true;print.onclick=null;
 body.replaceChildren();body.textContent=ids.length===1?'Checking saved SRL '+S(serial)+'…':'Checking '+ids.length+' saved SRLs…';
 if(!dlg.open)dlg.showModal();
 (async()=>{
  try{
   const payload=(await cloudFetch())?.payload;
   const rows=rowsForPreview(payload,ids,entryDate);
   if(revision!==request||!dlg.open)return;
   const missing=ids.filter((_,idx)=>!rows[idx]);
   if(missing.length){body.textContent=(entryDate?'Saved entries changed for this date: ':'Could not uniquely verify: ')+missing.join(', ')+'. Refresh the list before printing.';return}
   const html=sheetHtml(rows);
   body.innerHTML=html; print.disabled=false;
   print.onclick=()=>{
    const w=window.open('','_blank');
    if(!w){alert('Allow pop-ups for CFM ERP to print the SRL label.');return}
    w.document.open();
    w.document.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SRL Label – '+esc(ids.length===1?ids[0]:'A4 sheet')+'</title><style>'+labelCss+'body{background:white}</style></head><body>'+html+'</body></html>');
    w.document.close();w.focus();w.setTimeout(()=>w.print(),150);
   };
  }catch(_){if(revision===request&&dlg.open)body.textContent='Live Store could not be verified. Reopen the label when the ERP is online.';}
 })();
}
function updateSelection(){
 document.querySelectorAll('.cfmSrlSheetBar').forEach(bar=>{
  bar.querySelector('.cfmSrlSelectedCount').textContent=selectionLabel(selected.size);
  bar.querySelector('.cfmSrlSelectedNames').textContent=selected.size?[...selected.values()].slice(0,4).join(' · ')+(selected.size>4?' + '+(selected.size-4)+' more':''):'Select the SRLs you want to print.';
  bar.querySelectorAll('button').forEach(b=>b.disabled=!selected.size);
 });
 document.querySelectorAll('.cfmSrlSelectBtn').forEach(b=>{
  const on=selected.has(b.dataset.serialKey);
  b.textContent=on?'Remove from A4':'Add to A4';
  b.setAttribute('aria-pressed',String(on));
 });
 document.querySelectorAll('[data-cfm-srl-check]').forEach(b=>{b.checked=selected.has(b.dataset.cfmSrlCheck);});
}
function decorate(list){
 list.querySelectorAll('.data-card').forEach(card=>{
  if(card.dataset.srlLayout)return;
  const title=card.querySelector('.work'),serial=S(title?.textContent);
  if(!serial||serial==='SRL')return;
  card.dataset.srlLayout='1';
  for(const chip of card.querySelectorAll('.chips > .chip')){
   const m=S(chip.textContent).match(/^Live Balance\s+(.+)$/i);
   if(m){
    chip.classList.add('cfmSrlBalance');
    const caption=document.createElement('small'),value=document.createElement('strong');
    caption.textContent='LIVE BALANCE';value.textContent=m[1];
    chip.replaceChildren(caption,value);
    chip.parentNode.prepend(chip);
    break;
   }
  }
  let actions=card.querySelector('.card-actions');
  if(!actions){actions=document.createElement('div');actions.className='card-actions';card.append(actions);}
  const b=button('Print SRL Label','btn btn-sm cfmSrlLabelBtn',()=>showLabel(serial));
  b.setAttribute('aria-label','Print SRL Label '+serial);
  const add=button('Add to A4','btn btn-sm cfmSrlSelectBtn',()=>{
   const k=norm(serial);
   if(selected.has(k))selected.delete(k);
   else selected.set(k,serial);
   updateSelection();
  });
  add.dataset.serialKey=norm(serial);
  add.setAttribute('aria-label','Include SRL '+serial+' on A4 sheet');
  actions.prepend(b,add);
 });
 updateSelection();
}
function mountAllSRL(view, before){
 const section=document.createElement('details');
 section.open=true;section.id='cfmAllSRL';
 section.innerHTML='<summary>All SRL Numbers · A4 Labels</summary><div class="cfmSRLPickerTools"><label>Stock Entry Date<select id="cfmAllSRLDate"><option value="">All dates</option></select></label><label>Find SRL, cloth, bill or roll<input type="search" id="cfmAllSRLQuery"></label><button type="button" class="btn btn-sm" data-srl-reload>Refresh List</button></div><small role="status" data-srl-picker-status></small><div class="cfmSRLPickerScroll"><table aria-label="All saved serial numbers"><thead><tr><th scope="col">Select</th><th scope="col">SRL No. / Roll</th><th scope="col">Cloth / Status</th></tr></thead><tbody></tbody></table></div><div class="cfmSRLPickerTools"><button type="button" class="btn btn-primary" data-srl-date-print disabled>Print This Date</button><small>Prints matching SRLs for the selected date, separately from checked SRLs below.</small></div><div class="cfmSrlSheetBar"><div><strong>A4 Labels</strong> <span class="cfmSrlSelectedCount" aria-live="polite"></span><small class="cfmSrlSelectedNames"></small></div></div>';
 before.before(section);
 const body=section.querySelector('tbody'), input=section.querySelector('input[type="search"]'), status=section.querySelector('[data-srl-picker-status]'), reload=section.querySelector('[data-srl-reload]'), footer=section.querySelector('.cfmSrlSheetBar'),date=section.querySelector('#cfmAllSRLDate'),datePrint=section.querySelector('[data-srl-date-print]');
 footer.append(button('Print A4 Labels','btn btn-primary',()=>{if(selected.size)showLabel([...selected.values()]);}),button('Clear selection','btn',()=>{selected.clear();updateSelection();}));
 let records=null,last=0,busy=false,failed=false;
 function draw(){
  const matching=matchingRecords(records||[],date.value,input.value);
   date.disabled=!records;
   datePrint.disabled=!date.value||busy||failed||!matching.length||matching.some(r=>r.duplicate);
  const f=document.createDocumentFragment();
  for(const {row,serial,k,duplicate} of matching){
   const tr=document.createElement('tr'), pick=document.createElement('td'), id=document.createElement('td'), descr=document.createElement('td'), check=document.createElement('input');
   check.type='checkbox';check.dataset.cfmSrlCheck=k;check.checked=selected.has(k);check.disabled=duplicate;
   check.setAttribute('aria-label','Select SRL '+serial);
   check.addEventListener('change',()=>{if(check.checked)selected.set(k,serial);else selected.delete(k);updateSelection();});
   pick.append(check);id.textContent=serial;const meta=document.createElement('small');meta.textContent=dateCaption(recordDate(row))+(S(row.rollNo)?' · Roll '+S(row.rollNo):'');id.append(meta);
   descr.textContent=S(row.quality||row.description)||'—';const badge=document.createElement('small');
   badge.textContent=duplicate?'Duplicate SRL · verify before printing':row._physicalReconStatus==='NOT_PHYSICAL'?'Not in physical stock':S(row.status||row.excelTrackerStatus)||'Saved';
   descr.append(badge);tr.append(pick,id,descr);f.append(tr);
  }
  body.replaceChildren(f);
  status.textContent=busy?'Reading all saved SRLs…':failed?'Could not refresh the live SRL list. Press Refresh List to retry.':records?matching.length+' of '+records.length+' saved SRLs'+(date.value?' · '+dateCaption(date.value):'')+(date.value&&matching.some(r=>r.duplicate)?' · Resolve duplicate SRLs before printing this date.':''):'Open Store to load the live SRL list.';
  updateSelection();
 }
 async function refresh(force=false){
  if(busy||!force&&(!view.classList.contains('active')||!section.open||Date.now()-last<20000))return;
  busy=true;failed=false;reload.disabled=true;draw();
  try{
   const payload=(await cloudFetch())?.payload;
   if(!Array.isArray(payload?.store))throw Error('Live rows unavailable');
   records=allSerials(payload);last=Date.now();
    const prior=date.value, options=dateChoices(records);
    date.replaceChildren(new Option('All dates',''),...options.map(([key,n])=>new Option(dateCaption(key)+' ('+n+')',key)));
    if(prior&&!options.some(([k])=>k===prior))date.append(new Option(dateCaption(prior)+' (0)',prior));
    date.value=prior;
   const available=new Set(records.filter(r=>!r.duplicate).map(r=>r.k));
   for(const k of selected.keys())if(!available.has(k))selected.delete(k);
  }catch(_){failed=true;}
  finally{busy=false;reload.disabled=false;draw();}
 }
 date.addEventListener('change',draw);
  datePrint.addEventListener('click',()=>{
   const key=date.value, matching=matchingRecords(records||[],key,input.value);
   if(key&&!busy&&!failed&&matching.length&&!matching.some(r=>r.duplicate))showLabel(matching.map(r=>r.serial),key);
  });
  input.addEventListener('input',draw);reload.addEventListener('click',()=>{void refresh(true)});
 section.addEventListener('toggle',()=>{void refresh()});
 new MutationObserver(()=>{void refresh()}).observe(view,{attributes:true,attributeFilter:['class']});
 window.addEventListener('cfm:store-srl-confirmed',()=>{if(view.classList.contains('active'))void refresh(true);});
 draw();void refresh();
}

function stockRegisterRead(source){
 const rows=Array.isArray(source?.store)?source.store:[];
 const cloudRows=window.CFM_LIVE_STOCK_DASH.readRows(source);
 const bySerial=new Map(cloudRows.map(r=>[norm(r.serial),r]));
 const keys=new Map();
 for(const row of rows){const k=norm(row?.srlNo);if(k)keys.set(k,(keys.get(k)||0)+1);}
 const result={live:[],hold:[],history:[]};
 for(const row of rows){
  if(!row)continue;
  const serial=S(row.srlNo), key=norm(serial), recon=norm(row._physicalReconStatus);
  const status=norm(row.status||row.excelTrackerStatus);
  const info={serial:serial||'No SRL',party:shortSupplierLabel(row)||'—',code:norm(row.efpplCode||row.clothRateCode)||'—',quality:S(row.quality||row.description),width:S(row.width)};
  const liveRow=bySerial.get(key);
  const eligible=liveRow?.included&&liveRow.qty>0&&liveRow.badge!=='review';
  if(!key||keys.get(key)>1||(!eligible&&(['HOLD','BLOCKED'].includes(status)||['METER_PENDING','METER_NOT_CONFIRMED'].includes(recon)))){
   result.hold.push({...info,reason:!key?'SRL missing':keys.get(key)>1?'Duplicate SRL · verify':recon.includes('METER')?'Meter to verify':'On hold'});continue;
  }
  if(!liveRow?.included){
   result.history.push({...info,reason:recon==='NOT_PHYSICAL'?'Not in physical stock':'Old record · live balance not verified'});continue;
  }
  const balance=liveRow.qty;
  if(balance>0&&liveRow.badge==='review'){
   result.hold.push({...info,reason:liveRow.status});continue;
  }
  if(!(Number.isFinite(balance)&&balance>0)){
   result.history.push({...info,reason:'No available balance'});continue;
  }
  result.live.push({...info,balance,estimated:liveRow.badge!=='measured',used:physicalStockPostCountUsed(row,source)});
 }
 for(const rows of Object.values(result))rows.sort((a,b)=>a.serial.localeCompare(b.serial,undefined,{numeric:true}));
 return result;
}
const stockFmt=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
function mountStockRegister(view,before=null){
 if(!view||view.querySelector('.cfmStockRegister'))return;
 const box=document.createElement('section');
 box.className='cfmStockRegister';
 box.setAttribute('aria-label','Stock Calculator and SRL records');
 box.innerHTML='<div class="cfmStockTotal"><div><small>STOCK CALCULATOR</small><h3>Total Available Stock</h3><span data-stock-rolls>Checking Live Cloud…</span></div><strong data-stock-total aria-live="polite">—</strong></div><div class="cfmStockSubHead"><p class="cfmStockNote" data-stock-breakdown></p><button class="btn btn-sm" type="button" data-stock-refresh>Refresh Cloud Stock</button></div>'+
 '<details data-stock-panel="live"><summary>Stock Breakdown <span data-stock-count></span></summary><div class="cfmStockFilters"><label>Party<select data-stock-party aria-label="Filter by party"></select></label><label>Cloth Code<select data-stock-code aria-label="Filter by cloth code"></select></label><label>Roll Status<select data-stock-type><option value="">All available</option><option value="running">Running</option><option value="low">Up to 10 m left</option><option value="unused">No cutting logged since baseline</option></select></label></div><p data-stock-subtotal aria-live="polite"></p><div class="cfmStockRows" data-stock-rows></div></details>'+
 '<details data-stock-panel="hold"><summary>Hold / Verify <span data-stock-count></span></summary><div class="cfmStockRows" data-stock-rows></div></details>'+
 '<details data-stock-panel="history"><summary>Purane SRL / History <span data-stock-count></span></summary><div class="cfmStockRows" data-stock-rows></div></details>';
 if(before)before.before(box);else view.prepend(box);
 const get=sel=>box.querySelector(sel), party=get('[data-stock-party]'), code=get('[data-stock-code]'), type=get('[data-stock-type]');
 const panels=[...box.querySelectorAll('[data-stock-panel]')];
 let data, seen=null, readyAt=0, busy=false;
 function paintRows(panel){
  if(!panel.open||!data)return;
  const key=panel.dataset.stockPanel;
  let rows=data[key];
  if(key==='live'){
   rows=rows.filter(r=>(!party.value||party.value===r.party)&&(!code.value||code.value===r.code)&&(!type.value||(type.value==='running'?r.used>0:type.value==='low'?r.balance>0&&r.balance<=10:r.used===0)));
   get('[data-stock-subtotal]').hidden=!(party.value||code.value||type.value);
   get('[data-stock-subtotal]').textContent='Filtered balance: '+stockFmt.format(rows.reduce((a,r)=>a+r.balance,0))+' running m · '+rows.length+' rolls';
  }
  panel.querySelector('[data-stock-rows]').innerHTML=rows.map(r=>'<div class="cfmStockRow"><div><b>'+esc(r.serial)+'</b><small>'+esc([r.party,r.code,r.width?r.width+'″':'',r.quality].filter(Boolean).join(' · '))+'</small></div><div>'+(key==='live'?'<b>'+stockFmt.format(r.balance)+' m</b><small>'+(r.estimated?'Estimated':'Measured')+'</small>':esc(r.reason))+'</div></div>').join('')||'<p>No matching rolls.</p>';
 }
 function choices(select, values, all){
  const saved=select.value;
  select.replaceChildren(new Option(all,''),...[...new Set(values)].sort().map(v=>new Option(v,v)));
  if(values.includes(saved))select.value=saved;
 }
 function paint(){
  if(!data)return;
  const measured=data.live.reduce((a,r)=>a+(r.estimated?0:r.balance),0);
  const estimated=data.live.reduce((a,r)=>a+(r.estimated?r.balance:0),0);
  const val=stockFmt.format(measured+estimated)+' running m';
  if(get('[data-stock-total]').textContent!==val)get('[data-stock-total]').textContent=val;
  get('[data-stock-rolls]').textContent=data.live.length+' available rolls · Live Cloud';
  get('[data-stock-breakdown]').textContent='Measured '+stockFmt.format(measured)+' m + Estimated '+stockFmt.format(estimated)+' m. Hold and old records excluded.';
  choices(party,data.live.map(r=>r.party),'All parties');choices(code,data.live.map(r=>r.code),'All codes');
  for(const panel of panels){
   panel.querySelector('[data-stock-count]').textContent=data[panel.dataset.stockPanel].length;
   paintRows(panel);
  }
 }
 async function refresh(force=false){
  if(busy||!box.isConnected||!view.classList.contains('active')||document.hidden||(!force&&Date.now()-readyAt<45000))return;
  const btn=get('[data-stock-refresh]');
  busy=true;btn.disabled=true;
  if(!seen)get('[data-stock-rolls]').textContent='Checking Live Cloud…';
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),10000);
  try{
   const remote=await cloudFetch(ctrl.signal), source=remote?.payload;
   if(!Array.isArray(source?.store)||!Array.isArray(source?.cutting))throw Error('No complete Cloud stock snapshot');
   const v=Number(remote.version);
   if(!seen||!Number.isFinite(v)||v>=seen.version){
    data=stockRegisterRead(source);
    seen={version:Number.isFinite(v)?v:0, at:new Date()};
    paint();
   }
   readyAt=Date.now();
  }catch(_){
   get('[data-stock-rolls]').textContent=seen
    ?data.live.length+' rolls · Last Cloud check '+seen.at.toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})+' IST · refresh failed'
    :'Live Cloud stock unavailable · refresh to retry';
  }finally{clearTimeout(timer);busy=false;btn.disabled=false;}
 }
 for(const panel of panels)panel.addEventListener('toggle',()=>paintRows(panel));
 for(const field of [party,code,type])field.addEventListener('change',()=>paintRows(panels[0]));
 get('[data-stock-refresh]').addEventListener('click',()=>{void refresh(true);});
 new MutationObserver(()=>{void refresh(true);}).observe(view,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
 window.setInterval(()=>{void refresh();},60000);
 const livePanel=document.getElementById('cfmPhysicalStockDashboard');
 if(livePanel){
  function onStockUpdate(){
   if(view.id==='view-dashboard'){
    const labels=livePanel.getElementsByTagName('div');
    for(const label of labels)if(label.childElementCount===0&&label.textContent==='TOTAL AVAILABLE'){
     label.parentElement.style.display='none';break;
    }
   }
   void refresh();
  }
  new MutationObserver(onStockUpdate).observe(livePanel,{childList:true});
  onStockUpdate();
 }
 window.addEventListener('cfm:store-srl-confirmed',()=>{void refresh(true);});
 void refresh();
}
const stockRegisterCss=`
#view-store #storeWorkbookKpis{display:none!important}
.cfmStockSubHead{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px;margin:6px 0}
.cfmStockRegister{margin:12px 0;padding:12px;border:1px solid #cad8e6;border-radius:12px;background:#fff;color:#152e48}
.cfmStockTotal{padding:13px;border-radius:10px;background:#f0f6fc;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:7px 15px}
.cfmStockTotal h3{margin:2px 0;font-size:17px}.cfmStockTotal small,.cfmStockTotal span,.cfmStockNote{font-size:12px;color:#445c74}
.cfmStockTotal strong{font-size:clamp(19px,4.5vw,28px);color:#113e69}.cfmStockNote{margin:7px 2px 10px}
.cfmStockRegister details{border-top:1px solid #dce5ee}.cfmStockRegister summary{padding:10px 3px;font-weight:700;cursor:pointer}.cfmStockRegister summary span{margin-left:6px;border-radius:10px;background:#ebf1f7;padding:2px 7px;font-size:11px}
.cfmStockFilters{display:flex;flex-wrap:wrap;gap:6px}.cfmStockFilters label{flex:1 1 120px;min-width:0;font-size:12px;font-weight:600}.cfmStockFilters select{display:block;width:100%;min-height:34px;color:#183652;background:white}
.cfmStockRows{max-height:330px;overflow:auto}.cfmStockRow{display:flex;justify-content:space-between;gap:8px;padding:7px 3px;border-bottom:1px solid #e8eef5;font-size:12px;overflow-wrap:anywhere}.cfmStockRow>div:last-child{text-align:right;max-width:45%}.cfmStockRow small{display:block;color:#445c74}.cfmStockRegister [data-stock-subtotal]{font-size:12px;font-weight:700;margin:8px 0}
`;

/* CFM stock register: same cloud rows and cutting calculation as Store. */
const rollHeaders=['SRL No.','Open Date','Cloth Code','EFPPL Code','Description','W (in)','Mtr','Short','Open Work No.','Close Work No.','Close Date'];
const registerDate=value=>S(value).match(/^\d{4}-\d{2}-\d{2}(?=$|T)/)?.[0]||'';
function registerRows(payload){
 const norms=new Map(),firstCut=new Map(),usedSerials=new Set(),archive=new Map();
 // The imported Open/Close register retains exact work refs; it is not part of the Cloud stock payload.
 for(const row of (Array.isArray(payload.srlOpenClose)?payload.srlOpenClose:(typeof state!=='undefined'&&Array.isArray(state.srlOpenClose)?state.srlOpenClose:[]))){
  const id=norm(row?.srlNo);if(!id)continue;
  const ref={openWork:S(row.openingWorkNo),closeWork:S(row.closingWorkNo),closeDate:registerDate(row.closingDate)};
  if(!archive.has(id))archive.set(id,ref);
  else if(JSON.stringify(archive.get(id))!==JSON.stringify(ref))archive.set(id,null);
 }
 for(const c of payload.cutting){
  const key=norm(c?.srlNo),dt=registerDate(c?.date||c?.cutDate),wo=S(c?.workNo);
  if(!key||key==='W'||c.wastage||c._redPenPendingStock===true)continue;
  const usedMtr=cuttingUsedMtr(c,payload);
  if(usedMtr>0||Number(c.cutQty)>0)usedSerials.add(key);
  if(dt&&wo&&usedMtr>0&&(!firstCut.has(key)||dt<firstCut.get(key).dt))firstCut.set(key,{dt,wo});
 }
 for(const r of payload.store){const k=norm(r?.srlNo);if(k&&!norms.has(k))norms.set(k,r);}
 return window.CFM_LIVE_STOCK_DASH.readRows(payload).map(d=>{
  const r=norms.get(norm(d.serial));const blocked=['HOLD','BLOCKED','RESERVED'].includes(norm(r.status||r.excelTrackerStatus));
  const qty=d.qty;
  const status=blocked||d.badge==='review'||qty===null
    ?'Verify':qty===0?'Closed':qty<=10?'Low':'Open';
  const used=d.included&&qty!==null?physicalStockPostCountUsed(r,payload):null;
  const old=archive.get(norm(d.serial)),closeDate=registerDate(r.closeDate||r.closingDate);
  const validArchiveClose=old?.closeDate&&(!closeDate||old.closeDate===closeDate);
  const historicUsed=S(r.excelLiveBalanceMtr)!==''&&S(r.openingMtr)!==''&&Number(r.openingMtr)>Number(r.excelLiveBalanceMtr)+0.001;
  const unused=['Open','Low'].includes(status)&&used===0&&!historicUsed&&!usedSerials.has(norm(d.serial));
  return {...d,status,unused,reason:d.status,party:S(r.party||r.supplier||r.vendor),used,
    shortage:r._rollCloseV1&&Number.isFinite(Number(r._rollCloseV1.shortageMtr))?Number(r._rollCloseV1.shortageMtr):used===null?null:Math.max(0,used-physicalStockBaseline(r)),
    rollClose:r._rollCloseV1||null,
    openDate:registerDate(r.entryDate||r.openingDate),closeDate:status==='Closed'?(closeDate||(validArchiveClose?old.closeDate:'')):'',
    planningCode:clothRateLabelCode(r),clothCode:S(r.quality||d.cloth),efpplCode:S(r.efpplCode||r.clothRateCode),description:S(r.description),
    openWork:S(r.openWorkNo||r.openingWorkNo||r.assignedWorkNo||old?.openWork||firstCut.get(norm(d.serial))?.wo),
    closeWork:status==='Closed'?S(r._rollCloseV1?.workNo||r.closeWorkNo||r.closingWorkNo||(validArchiveClose?old.closeWork:'')):'',
    manual:Array.isArray(r._stockManualLedger)?r._stockManualLedger:[]};
 });
}
function stockAdjustment(payload,srl,delta,reason,id,at,by){
 if(!Number.isFinite(delta)||delta===0||Math.abs(delta)>10000||
    Math.abs(delta*100-Math.round(delta*100))>1e-7||!S(reason)||S(reason).length>140)throw Error('Enter a meter amount (2 decimals max) and a reason.');
 const matches=payload.store.filter(r=>norm(r?.srlNo)===norm(srl));
 if(matches.length!==1)throw Error('SRL missing or duplicated. No stock changed.');
 const r=matches[0],log=Array.isArray(r._stockManualLedger)?r._stockManualLedger:[];
 if(r._rollCloseV1)throw Error('Audited roll closure: verify a correction before adjusting.');
 const existing=log.find(a=>a.id===id);
 if(existing)return existing;
 const kind=r._physicalReconStatus;
 const key=kind==='COUNTED'?'_physicalCountMtr':kind==='ESTIMATED'?'_physicalEstimateMtr':'';
 if(!key||['HOLD','BLOCKED','RESERVED'].includes(norm(r.status||r.excelTrackerStatus))||
   (['CLOSED','ZERO'].includes(norm(r.status||r.excelTrackerStatus))&&!r._autoClosed))
    throw Error('Verify the roll and its baseline in Store before adjusting.');
 const raw=Number(r[key]??r.openingMtr), used=physicalStockPostCountUsed(r,payload), before=raw-used;
 if(!Number.isFinite(before)||before < -1e-7)throw Error('Existing meter difference needs physical verification first.');
 // An input equal to the entire displayed balance closes exactly. Cutting can
 // have sub-cent fractions, but the form only exposes two decimal places.
 const fullClose=delta<0&&Math.round(Math.max(0,before)*100)===Math.round(-delta*100);
 const next=before+delta;
 if(next<-1e-7&&!fullClose)throw Error('Minus cannot exceed current balance.');
 if(!Object.hasOwn(r,'_stockManualOriginalBaselineMtr'))r._stockManualOriginalBaselineMtr=raw;
 r[key]=fullClose||Math.abs(next)<1e-7?used:raw+delta;
 const after=srlBalance(r,payload);
 if(after===0){r.status='CLOSED';r.closeDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));r._autoClosed=true;}
 else if(r._autoClosed){r.status='OPEN';r.closeDate='';r._autoClosed=false;}
 const entry={id,at,by,delta:fullClose?-before:delta,reason:S(reason),before:Math.max(before,0),after};
 r._stockManualLedger=[...log,entry];r.updatedAt=at;r.updatedBy=by;
 return entry;
}
async function postRegisterAdjustment(srl,delta,reason,id){
 if(!cloudReady||cloudBusy||cloudDirty)throw Error('Wait for Cloud Connected and other saves to finish.');
 const seq=localMutationSeq;
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000);
 cloudBusy=true;
 try{
  const remote=await cloudFetch(ctrl.signal);
  if(!remote?.payload||!Number.isSafeInteger(Number(remote.version)))throw Error('Cloud snapshot unavailable.');
  const r=remote.payload.store?.find(x=>norm(x.srlNo)===norm(srl));
  const existing=r?._stockManualLedger?.find(x=>x.id===id);
  if(existing)return existing;
  if(cloudDirty||seq!==localMutationSeq||Number(remote.version)!==cloudVersion)
    throw Error('Cloud has another change. Close this register, let ERP sync, then reopen.');
  const payload=JSON.parse(JSON.stringify(remote.payload)), v=Number(remote.version);
  const entry=stockAdjustment(payload,srl,delta,reason,id,new Date().toISOString(),deviceLabel());
  let patchOK=false;
  try{
   const response=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+v,{
    method:'PATCH',signal:ctrl.signal,cache:'no-store',
    headers:{...cloudHeaders(),Prefer:'return=representation','x-cfm-base-version':String(v)},
    body:JSON.stringify({payload,version:v+1,updated_at:entry.at})
   });
   if(response.ok)patchOK=(await response.json())?.some(x=>x.payload?.store?.some(y=>norm(y.srlNo)===norm(srl)&&y._stockManualLedger?.some(a=>a.id===id)))===true;
  }catch(_){}
  const checked=await cloudFetch(AbortSignal.timeout(9000)).catch(()=>null);
  const committed=checked?.payload?.store?.find(x=>norm(x.srlNo)===norm(srl))?._stockManualLedger?.find(a=>a.id===id);
  if(!committed&&!patchOK)throw Error('Save not verified. Refresh this register before retrying; use the same form to check the original entry.');
  return committed||entry;
 }finally{clearTimeout(timer);cloudBusy=false;setTimeout(()=>{if(!cloudDirty)void cloudPoll();},0);}
}
function stockMatrixQuality(r){return norm(r.code&&r.code!=='—'?r.code:r.cloth)||'UNKNOWN CLOTH';}
function stockMatrixWidth(r){
 const w=S(r.width).replace(/\s*(?:in(?:ches)?|["″])$/i,'').trim(), n=Number(w);
 return w&&Number.isFinite(n)&&n>0?String(n):w||'Not set';
}
function buildStockMatrix(rows){
 const map=new Map(),widths=new Set(),metrics=()=>({qty:0,rolls:0,low:0,estimated:0});
 const grand=metrics(),col=new Map();
 const add=(x,r)=>{x.qty+=r.qty;x.rolls++;if(r.status==='Low')x.low++;if(r.badge==='estimate')x.estimated++;};
 for(const r of rows){
  if(!['Open','Low'].includes(r.status)||!Number.isFinite(r.qty)||r.qty<=0)continue;
  const q=stockMatrixQuality(r),w=stockMatrixWidth(r);widths.add(w);
  if(!map.has(q))map.set(q,{q,cells:new Map(),total:metrics()});
  if(!col.has(w))col.set(w,metrics());
  const g=map.get(q);if(!g.cells.has(w))g.cells.set(w,metrics());
  add(g.cells.get(w),r);add(g.total,r);add(grand,r);add(col.get(w),r);
 }
 const sort=(a,b)=>a.localeCompare(b,undefined,{numeric:true});
 return {groups:[...map.values()].sort((a,b)=>sort(a.q,b.q)),widths:[...widths].sort(sort),grand,col};
}


/* Planning only: stock and cut progress are live; confirmed demand and minimums are separate. */
const purchaseKey='cfm-next-purchase-plan-v1', purchaseMinimum=50;
const purchaseWO=x=>{const m=norm(x).match(/^(?:CFM[- ]?)?0*([1-9]\d{0,7})$/);return m?m[1]:'';};
const purchaseQuality=x=>{
 const c=norm(x);if(!c||c==='—'||c==='UNKNOWN CLOTH')return '';
 const clean=c.replace(/^EFPPL[- ]/,'').replace(/[^A-Z0-9]/g,'');
 for(const known of knownRateCodes){if(known.slice(6).replace(/-/g,'')===clean)return known;}
 return rateAliases[c]||c;
};
function purchasePair(quality,width){
 const q=purchaseQuality(quality),w=stockMatrixWidth({width}),n=Number(w);
 return q&&q.length<=80&&Number.isFinite(n)&&n>0&&n<=300?{q,w,id:JSON.stringify([q,w])}:null;
}
const purchaseNum=x=>{const s=S(x);return /^\d{1,7}(?:\.\d{1,2})?$/.test(s)?Number(s):null;};
function purchaseOrders(rows){
 const found=new Map(),dups=new Set(),bad=[];
 for(const r of rows){
  const k=purchaseWO(r?.workNo);if(!k)continue;
  if(found.has(k))dups.add(k);
  found.set(k,r);
 }
 const active=[];
 for(const [k,r] of found){
  const status=norm(r.status);
  if(dups.has(k)){bad.push(k+' duplicate');continue;}
  if(r.archived===true||r.cancelled===true||/^(ARCHIVED|CANCELLED|CANCELED|DISPATCHED|CLOSED)$/.test(status)||r.dispatchDoneAt)continue;
  const total=Number(r.orderQty),done=Number(r.cutQty??0);
  if(!Number.isSafeInteger(total)||total<=0||!Number.isSafeInteger(done)||done<0||done>total){bad.push(k+' quantity review');continue;}
  if(total>done)active.push({k,n:total-done,label:'CFM-'+k+' · '+S(r.party)+' · '+(total-done)+' pcs to cut', sig:JSON.stringify([total,done,norm(r.itemCode||r.eagleCode),norm(r.cloth||r.quality),norm(r.description),norm(r.description2)])});
 }
 return {active:active.sort((a,b)=>Number(b.k)-Number(a.k)),bad};
}
function purchaseModel(rows,orders,saved){
 const groups=new Map();
 const make=p=>{if(!groups.has(p.id))groups.set(p.id,{...p,avail:0,estimated:0,verify:0,need:0,wo:[],min:purchaseMinimum,incoming:0,ref:''});return groups.get(p.id);};
 let unclassified=0;
 for(const r of rows){
  const p=purchasePair(r.planningCode||r.clothCode||r.cloth||r.code,r.width);
  if(!p){if(['Open','Low'].includes(r.status))unclassified++;continue;}
  const g=make(p);
  if(r.status==='Verify')g.verify++;
  if(!['Open','Low'].includes(r.status)||!Number.isFinite(r.qty)||r.qty<=0)continue;
  g.avail+=r.qty;
  if(r.badge!=='measured')g.estimated+=r.qty;
 }
 for(const cfg of Object.values(saved.cfg)){
  const p=purchasePair(cfg.q,cfg.w);if(!p)continue;
  const g=make(p);g.incoming=purchaseNum(cfg.incoming)??0;g.ref=S(cfg.ref);
 }
 const missing=[];
 for(const o of orders.active){
  const r=saved.wo[o.k],fresh=r?.sig===o.sig;
  if(!fresh||!r.complete)missing.push({k:o.k,stale:!!r&&!fresh});
  if(!fresh)continue;
  for(const item of Object.values(r.lines||{})){
   const p=purchasePair(item.q,item.w),m=purchaseNum(item.m);
   if(!p||!m)continue;
   const g=make(p);g.need+=m;g.wo.push(o.k);
  }
 }
 const globalReview=missing.length>0||orders.bad.length>0||unclassified>0;
 for(const g of groups.values()){
  g.buy=Math.max(0,Math.ceil((g.need+g.min-g.avail-g.incoming)*100-1e-8)/100);
  g.review=globalReview||g.verify>0||g.estimated>0||g.incoming>0;
  g.low=g.avail+1e-8<g.min;
  g.cutGap=Math.max(0,Math.ceil((g.need-g.avail-g.incoming)*100-1e-8)/100);
  g.waiting=g.cutGap===0&&g.need>g.avail+1e-8;
  g.rank=g.cutGap>0?4:g.waiting?3:g.buy>0?2:g.low?1:0;
 }
 return {rows:[...groups.values()].sort((a,b)=>b.rank-a.rank||b.cutGap-a.cutGap||b.buy-a.buy||a.q.localeCompare(b.q,undefined,{numeric:true})||Number(a.w)-Number(b.w)),missing,unclassified};
}
function openPurchasePlan(){
 let dlg=$('cfmNextPurchasePlan');
 if(dlg){if(!dlg.open)dlg.showModal();void dlg.refreshPlan();return;}
 dlg=document.createElement('dialog');dlg.id='cfmNextPurchasePlan';dlg.setAttribute('aria-label','Next Purchase Plan');
 dlg.style.cssText='width:min(96vw,1040px);box-sizing:border-box;max-height:90dvh;overflow:auto;border:1px solid #bfccd8;border-radius:14px;padding:14px;color:#15334b;background:#fff';
 dlg.innerHTML='<style>#cfmNextPurchasePlan .cpp-form{display:flex;flex-wrap:wrap;align-items:end;gap:8px;padding:8px}#cfmNextPurchasePlan label{display:grid;gap:3px;font-size:12px;font-weight:600}#cfmNextPurchasePlan input,#cfmNextPurchasePlan select{box-sizing:border-box;max-width:min(260px,79vw);min-height:34px}#cfmNextPurchasePlan td,#cfmNextPurchasePlan th{padding:6px;border-bottom:1px solid #d4e0ea;text-align:left}#cfmNextPurchasePlan small{display:block;color:#52637a}#cfmNextPurchasePlan summary{cursor:pointer;padding:8px;font-weight:700}#cfmNextPurchasePlan .cpp-low td{background:#fff1f2}#cfmNextPurchasePlan .cpp-low td.cpp-stock{background:#ffe1e4;border-left:3px solid #b42332;color:#8b1924}#cfmNextPurchasePlan .cpp-low td.cpp-stock small.cpp-flag{color:#8b1924;font-weight:750}#cfmNextPurchasePlan .cpp-urgent{color:#8b1924;font-weight:750}#cfmNextPurchasePlan .cpp-wait{color:#744203;font-weight:750}#cfmNextPurchasePlan .cpp-actions{display:flex;flex-wrap:wrap;align-items:end;gap:8px;margin:10px 0}</style>'+
 '<div style="display:flex;gap:8px;align-items:center;justify-content:space-between"><h2 style="margin:0">Next Purchase Plan</h2><button type="button" class="btn" data-pp="close">Close</button></div>'+
 '<p>Suggest purchase by cloth quality + roll width: pending cutting need + 50 m minimum stock − usable stock − confirmed incoming (minimum 0).</p>'+
 '<p><small>Only stock and pending Work Orders come from Cloud. Planning entries stay on this browser. No stock changes and no order is placed. Verify roll balance, exact cloth grade and supplier delivery before ordering.</small></p>'+
 '<button type="button" class="btn" data-pp="refresh">Refresh Cloud Stock &amp; WO</button> <span data-pp="cloud" role="status"></span><p data-pp="review" role="status"></p><p data-pp="message" role="status"></p>'+
 '<details><summary>1. Pending WO: enter remaining cloth need</summary><form class="cpp-form" data-pp="demand"><label>Work Order<select data-pp="wo" required><option value="">Select WO</option></select></label><label>Quality / Cloth Code<input required maxlength="80" list="cfmPurchaseQualities" data-pp="dq"></label><label>Roll width (in)<input required type="number" min="0.01" max="300" step="0.01" data-pp="dw"></label><label>Remaining running m<input required type="number" min="0" max="9999999" step="0.01" data-pp="dm"></label><button class="btn">Save WO line</button></form>'+
 '<small>Enter remaining running metres only, not piece count or total order fabric. Enter 0 to remove a line. Add all qualities/widths separately, then confirm this WO is fully reviewed. Cutting progress changes require rechecking its saved metres.</small><p data-pp="wo-lines"></p><button class="btn" type="button" data-pp="confirmed">Confirm all cloth lines for this WO</button></details>'+
 '<details><summary>2. Incoming supplier order</summary><form class="cpp-form" data-pp="settings"><label>Quality / Cloth Code<input required maxlength="80" list="cfmPurchaseQualities" data-pp="sq"></label><label>Roll width (in)<input required type="number" min="0.01" max="300" step="0.01" data-pp="sw"></label><label>Minimum per quality + width (m)<input type="number" value="50" readonly aria-label="Fixed minimum stock in metres"></label><label>Confirmed to arrive in time (m)<input required type="number" min="0" max="9999999" step="0.01" value="0" data-pp="si"></label><label>Pending PO reference(s)<input maxlength="120" data-pp="sr"></label><button class="btn">Save plan row</button></form><small>Minimum is 50 m for every quality + width. Enter 0 if no confirmed incoming applies. Count open, unreceived metres only; reduce this amount when a roll is received or delivery slips. Tap Edit on a row to update it.</small></details>'+
 '<datalist id="cfmPurchaseQualities" data-pp="qualities"></datalist><div class="cpp-actions"><label>Search quality or width<input type="search" data-pp="query"></label><label>Show<select data-pp="filter"><option value="all">All stock groups</option><option value="action">Action needed</option><option value="low">Low stock only</option><option value="cut">Cutting shortage only</option></select></label></div><p data-pp="priority" role="status"></p>'+
 '<div style="overflow:auto"><table style="border-collapse:collapse;min-width:690px;width:100%;font-size:13px"><thead><tr><th>Quality / Width</th><th>Usable m</th><th>Pending WO m</th><th>Min m</th><th>Incoming m</th><th>Suggested order m</th><th>Incoming settings</th></tr></thead><tbody data-pp="rows"></tbody></table></div>';
 document.body.append(dlg);
 const get=k=>dlg.querySelector('[data-pp="'+k+'"]'), val=k=>get(k).value;
 const blank=()=>({cfg:{},wo:{}});
 let saved,storageOK=true,rows=[],orders={active:[],bad:[]},model,ready=false,busy=false;
 try {saved=JSON.parse(localStorage.getItem(purchaseKey)||'null')||blank();if(!saved.cfg||!saved.wo)throw Error();}catch(_){saved=blank();storageOK=false;}
 const f=n=>stockFmt.format(n), msg=s=>{get('message').textContent=s;}, ord=()=>orders.active.find(o=>o.k===val('wo'));
 function persist(next){
  if(!storageOK){msg('Planning storage unavailable. No entries were saved.');return false;}
  try{localStorage.setItem(purchaseKey,JSON.stringify(next));saved=next;return true;}
  catch(_){msg('Could not save planning entries on this browser.');return false;}
 }
 function paintWO(){
  const o=ord(),r=o&&saved.wo[o.k],fresh=o&&r?.sig===o.sig;
  get('confirmed').disabled=!ready||!o||!fresh||!Object.keys(r.lines||{}).length||r.complete;
  get('wo-lines').textContent= !r?'No cloth lines saved for selected WO.':(!fresh?'Cutting or WO changed. Previous lines are shown for reference only. Re-enter remaining metres. ':r.complete?'Reviewed · ':'Not yet fully reviewed · ')+Object.values(r.lines||{}).map(i=>i.q+' '+i.w+'″: '+f(Number(i.m))+' m').join(' · ');
 }
 function paint(){
  if(!ready){get('rows').innerHTML='';get('priority').textContent='';get('review').textContent='No purchase suggestion without fresh Cloud data.';paintWO();return;}
  model=purchaseModel(rows,orders,saved);
  const {missing,unclassified}=model;
  get('review').textContent=(missing.length?missing.length+' pending WO need review: '+missing.slice(0,12).map(x=>'CFM-'+x.k+(x.stale?' (changed)':'')).join(', ')+(missing.length>12?' …':'')+'. Suggestions cover known metres only. ':'All listed pending WO cloth lines reviewed on this browser. ')+(orders.bad.length?orders.bad.length+' WO records excluded for review. ':'')+(unclassified?unclassified+' available rolls missing cloth or width. ':'')+'Estimated stock and confirmed incoming can make suggestions provisional.';
  const q=norm(val('query')),filter=val('filter'), totals=model.rows;
  get('priority').textContent=totals.filter(x=>x.cutGap>0).length+' cutting shortages · '+totals.filter(x=>x.waiting).length+' waiting on incoming · '+totals.filter(x=>x.low).length+' stock groups below 50 m. Counts may overlap; provisional figures need checking.';
  const matches=totals.filter(x=>norm(x.q+' '+x.w).includes(q)&&(filter==='low'?x.low:filter==='cut'?x.cutGap>0:filter==='action'?x.rank>0:true));
  get('rows').innerHTML=matches.map(x=>'<tr'+(x.low?' class="cpp-low"':'')+'><td><b>'+esc(x.q)+'</b><small>'+esc(x.w)+'″</small></td><td class="cpp-stock">'+f(x.avail)+(x.low?'<small class="cpp-flag">Low stock</small>':'')+(x.estimated?'<small>'+f(x.estimated)+' estimated</small>':'')+(x.verify?'<small>'+x.verify+' roll(s) excluded</small>':'')+'</td><td>'+f(x.need)+(x.wo.length?'<small>WO '+esc(x.wo.join(', '))+'</small>':'')+'</td><td>'+f(x.min)+'</td><td>'+f(x.incoming)+(x.ref?'<small>'+esc(x.ref)+'</small>':'')+'</td><td>'+'<b>'+f(x.buy)+'</b>'+(x.cutGap>0?'<small class="cpp-urgent">Cutting short '+f(x.cutGap)+' m</small>':x.waiting?'<small class="cpp-wait">Cutting depends on incoming</small>':x.buy>0?'<small>Refill to minimum</small>':'')+(x.review?'<small>Provisional</small>':'')+'</td><td><button type="button" class="btn btn-sm" data-pp-i="'+model.rows.indexOf(x)+'">Edit</button></td></tr>').join('')||'<tr><td colspan="7">No matching plan rows.</td></tr>';
  get('qualities').replaceChildren(...[...new Set(model.rows.map(x=>x.q))].map(q=>new Option(q,q)));
  paintWO();
 }
 dlg.refreshPlan=async()=>{
  if(busy)return;
  busy=true;ready=false;get('refresh').disabled=true;get('cloud').textContent='Reading Cloud…';paint();
  try{
   const result=await cloudFetch(AbortSignal.timeout(10000)),p=result?.payload;
   if(!Array.isArray(p?.pending)||!Array.isArray(p.store)||!Array.isArray(p.cutting))throw Error();
   rows=registerRows(p);orders=purchaseOrders(p.pending);
   const old=val('wo');get('wo').replaceChildren(new Option('Select pending WO ('+orders.active.length+')',''),...orders.active.map(o=>new Option(o.label,o.k)));
   if(orders.active.some(o=>o.k===old))get('wo').value=old;
   ready=true;get('cloud').textContent='Live Cloud · '+new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})+' IST';
  }catch(_){get('cloud').textContent='Cloud unavailable. Refresh to try again.';}
  finally{busy=false;get('refresh').disabled=false;paint();}
 };
 get('close').onclick=()=>dlg.close();get('refresh').onclick=dlg.refreshPlan;get('query').oninput=get('filter').onchange=paint;get('wo').onchange=paintWO;
 get('demand').onsubmit=e=>{
  e.preventDefault();const o=ord(),p=purchasePair(val('dq'),val('dw')),m=purchaseNum(val('dm'));
  if(!ready||!o||!p||m===null){msg('Select a live pending WO and enter valid quality, width and metres.');return;}
  const old=saved.wo[o.k],lines={...(old?.sig===o.sig?old.lines:{})};
  if(m===0)delete lines[p.id];else lines[p.id]={q:p.q,w:p.w,m};
  if(persist({...saved,wo:{...saved.wo,[o.k]:{sig:o.sig,lines,complete:false}}})){msg('WO line saved on this browser. Confirm after adding all required cloth.');paint();}
 };
 get('confirmed').onclick=()=>{
  const o=ord(),r=o&&saved.wo[o.k];if(!ready||!o||r?.sig!==o.sig||!Object.keys(r.lines||{}).length)return;
  if(persist({...saved,wo:{...saved.wo,[o.k]:{...r,complete:true}}})){msg('WO cloth review confirmed.');paint();}
 };
 get('settings').onsubmit=e=>{
  e.preventDefault();const p=purchasePair(val('sq'),val('sw')),incoming=purchaseNum(val('si')),ref=S(val('sr'));
  if(!p||incoming===null||(incoming>0&&!ref)){msg('Enter cloth quality, width and incoming metres. Positive incoming needs a PO reference.');return;}
  if(persist({...saved,cfg:{...saved.cfg,[p.id]:{...saved.cfg[p.id],q:p.q,w:p.w,incoming,ref}}})){msg('Incoming saved on this browser. Minimum stays 50 m.');paint();}
 };
 get('rows').onclick=e=>{
  const target=e.target.closest('[data-pp-i]'),x=target&&model?.rows[Number(target.dataset.ppI)];if(!x)return;
  get('settings').closest('details').open=true;
  for(const [k,v] of Object.entries({sq:x.q,sw:x.w,si:x.incoming,sr:x.ref}))get(k).value=v;
  get('sq').focus();
 };
 dlg.showModal();void dlg.refreshPlan();
}

function openFullStockRegister(){
 let dlg=$('cfmFullStockRegister');if(dlg){if(!dlg.open)dlg.showModal();dlg.refreshStock();return;}
 dlg=document.createElement('dialog');dlg.id='cfmFullStockRegister';dlg.setAttribute('aria-label','CFM Stock Register');
 const matrixStyle=document.createElement('style');
 matrixStyle.textContent=`
 #cfmFullStockRegister .cm-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
 #cfmFullStockRegister .cm-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:end;padding:10px;background:#eaf4f2;border-radius:8px;margin:8px 0;color:#1d4843}
 #cfmFullStockRegister .cm-toolbar label{display:grid;gap:3px;font-size:11px;font-weight:700}
 #cfmFullStockRegister .cm-toolbar select{max-width:190px}
 #cfmFullStockRegister .cm-view[aria-pressed=true]{background:#235a55;color:white}
 #cfmFullStockRegister .cm-scroll{overflow:auto;max-height:54vh;isolation:isolate;border:1px solid #d7e4e4;border-radius:8px}
 #cfmFullStockRegister .cm-table{border-collapse:separate;border-spacing:0;width:100%;text-align:right;font-size:12px;background:white}
 #cfmFullStockRegister .cm-table th,#cfmFullStockRegister .cm-table td{padding:6px 8px;border-bottom:1px solid #e4eded;min-width:70px}
 #cfmFullStockRegister .cm-table th:first-child{position:sticky;left:0;text-align:left;background:#f1f7f6;z-index:1;min-width:125px;max-width:170px;overflow-wrap:anywhere}
 #cfmFullStockRegister .cm-table thead th{position:sticky;top:0;background:#dcece9;color:#1c4d47;z-index:2}
 #cfmFullStockRegister .cm-table thead th:first-child{z-index:3}
 #cfmFullStockRegister .cm-table button{border:0;background:transparent;color:#205853;cursor:pointer;text-align:inherit;padding:3px;width:100%;font-weight:700}
 #cfmFullStockRegister .cm-table .cm-low{background:#fff3dc;color:#854b07}
 #cfmFullStockRegister .cm-table small{display:block;color:#556476;font-size:10px}
 #cfmFullStockRegister .cm-table tfoot th,#cfmFullStockRegister .cm-table tfoot td{background:#eaf4f2;font-weight:700}
 #cfmFullStockRegister .sr-rolls{max-height:54vh;overflow:auto;isolation:isolate;border:1px solid #d7e4e4;border-radius:8px}
 #cfmFullStockRegister .sr-table{min-width:1080px;width:100%;text-align:left;border-collapse:separate;border-spacing:0;font:12px system-ui;color:#20333b}
 #cfmFullStockRegister .sr-table th,#cfmFullStockRegister .sr-table td{padding:7px 8px;border-bottom:1px solid #dbe4e7;vertical-align:top}
 #cfmFullStockRegister .sr-table thead th{position:sticky;top:0;background:#173c43;color:white;z-index:2;white-space:nowrap}
 #cfmFullStockRegister .sr-table tr[data-status=open]{--row:#eef7f4}
 #cfmFullStockRegister .sr-table tr[data-status=low]{--row:#fff4e1}
 #cfmFullStockRegister .sr-table tr[data-status=closed]{--row:#edf0f5}
 #cfmFullStockRegister .sr-table tr[data-status=verify]{--row:#f9f6f2}
 #cfmFullStockRegister .sr-table td{background:var(--row,#fff)}
 #cfmFullStockRegister .sr-table td:first-child{position:sticky;left:0;z-index:1;white-space:nowrap}
 #cfmFullStockRegister .sr-table th:first-child{left:0;z-index:3}
 #cfmFullStockRegister .sr-table td:nth-child(5){min-width:132px;overflow-wrap:anywhere}
 #cfmFullStockRegister .sr-table td:not(:nth-child(5)){white-space:nowrap}
 #cfmFullStockRegister .sr-table small{display:block;color:#475862}
 #cfmFullStockRegister .sr-table button{margin-top:4px;font-size:11px}
 #cfmFullStockRegister .sr-tag{display:inline-block!important;margin:3px 4px 0 0;padding:2px 5px;border:1px solid currentColor;border-radius:4px;color:#21624b;background:#e0f2e9;font-weight:700;font-size:10px}
 #cfmFullStockRegister .sr-tag.low{color:#7e4b07;background:#ffebbc}
 #cfmFullStockRegister .sr-tag.closed{color:#813a3a;background:#f9e4e4}
 #cfmFullStockRegister .sr-tag.verify{color:#4e5460;background:#eceef2}
 #cfmFullStockRegister .sr-tag.unused{color:#1b4e83;background:#ddecff}
 `;dlg.append(matrixStyle);
 dlg.style.cssText='box-sizing:border-box;width:min(97vw,1450px);max-height:90vh;border:1px solid #d5e2ed;border-radius:14px;padding:14px;color:#142c46;background:#fff';
 dlg.insertAdjacentHTML('beforeend','<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2>SRL Stock Register</h2><div class="cm-bar"><button type="button" class="btn btn-primary" data-sr="new">+ New SRL</button><button type="button" class="btn" data-sr="close">Close</button></div></div>'+
 '<p data-sr="summary" aria-live="polite">Reading Cloud stock…</p>'+
 '<div class="cm-bar" aria-label="Register view"><button type="button" class="btn btn-sm cm-view" data-sr="matrix-view" aria-pressed="false">Cloth &amp; Width Matrix</button><button type="button" class="btn btn-sm cm-view" data-sr="roll-view" aria-pressed="true">SRL List / Adjust</button></div>'+
 '<div class="cm-toolbar"><label>Supplier<select data-sr="party"><option value="">All suppliers</option></select></label><label>Width<select data-sr="width"><option value="">All widths</option></select></label><label>Cloth Code<select data-sr="cloth"><option value="">All cloth codes</option></select></label><label>EFPPL Code<select data-sr="efppl"><option value="">All EFPPL codes</option></select></label><label>Open Date<input type="date" data-sr="open-date"></label><label>Close Date<input type="date" data-sr="close-date"></label><button type="button" class="btn btn-sm" data-sr="reset">Clear filters</button><span data-sr="scope" role="status"></span></div>'+
 '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><input type="search" data-sr="query" aria-label="Search stock" placeholder="Search SRL, code, description or work no."><select data-sr="filter" aria-label="Stock status"><option selected>All</option><option>Available</option><option>Open</option><option value="Low">Low Stock (up to 10 m)</option><option>Unused</option><option>Closed</option><option>Verify</option></select><button class="btn btn-sm" data-sr="refresh">Refresh</button><button class="btn btn-sm" data-sr="print" disabled>Print A4</button></div>'+
 '<p><small>Auto +: new SRL receipt. Auto −: saved cutting meters. Low: above 0 through 10 m. Short = recorded cutting exceeds the stock baseline. Unused = available, with no cutting or prior usage recorded in ERP. Verify rows are excluded from available stock.</small></p>'+
 '<form data-sr="form" hidden style="border:1px solid #cad7e5;padding:8px;margin:8px 0"><strong data-sr="target"></strong> <select data-sr="direction" aria-label="Adjustment direction"><option value="1">+ Add meter</option><option value="-1">− Deduct meter</option></select> <input type="number" min="0.01" max="10000" step="0.01" required placeholder="Meter" aria-label="Meter" data-sr="meter" style="width:90px"> <input required maxlength="140" placeholder="Reason" aria-label="Reason" data-sr="reason"> <button class="btn btn-sm" data-sr="save">Save adjustment</button><div data-sr="audit"></div></form>'+
 '<p data-sr="message" role="status"></p><section data-sr="matrix"><p><small>Tap a meter cell to open matching SRLs. Amber = includes a low-stock roll. Estimated stock is marked.</small></p><div class="cm-scroll" data-sr="matrix-table"></div></section><div data-sr="rolls" class="sr-rolls"><table class="sr-table" aria-label="Roll-wise stock register"><thead><tr>'+rollHeaders.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody data-sr="rows"></tbody></table></div>');
 const el=k=>dlg.querySelector('[data-sr="'+k+'"]');
 let data=[],readAt='',target='',op='',busy=false,reading=false,fresh=false,view='rolls',drillQ='',drillW='',shownMatrix=null;
 const fm=n=>n==null?'—':stockFmt.format(n);
 function filtered(){const q=norm(el('query').value),f=el('filter').value;
  return data.filter(r=>(f==='All'||(f==='Available'||f==='Open'?['Open','Low'].includes(r.status):f==='Unused'?r.unused:r.status===f))&&
   (!el('party').value||el('party').value===(r.party||'Not set'))&&
   (!el('width').value||el('width').value===stockMatrixWidth(r))&&
   (!drillQ||drillQ===stockMatrixQuality(r))&&(!drillW||drillW===stockMatrixWidth(r))&&
   (!el('cloth').value||el('cloth').value===r.clothCode)&&
   (!el('efppl').value||el('efppl').value===r.efpplCode)&&
   (!el('open-date').value||el('open-date').value===r.openDate)&&
   (!el('close-date').value||el('close-date').value===r.closeDate)&&
   q.split(/\s+/).every(part=>norm([r.serial,r.clothCode,r.description,r.party,r.efpplCode,r.width,r.openWork,r.closeWork].join(' ')).includes(part)));}
 function chooseView(next){
  if(busy)return;view=next;el('form').hidden=true;
  el('matrix-view').setAttribute('aria-pressed',String(view==='matrix'));el('roll-view').setAttribute('aria-pressed',String(view==='rolls'));
  if(view==='matrix'){drillQ='';drillW='';if(['Closed','Verify'].includes(el('filter').value))el('filter').value='Available';}
  paint();
 }
 function matrixHTML(model,interactive,widths=model.widths){
  const wh=w=>Number.isFinite(Number(w))?w+' in':w;
  const pill=(g,k,m)=>m?'<td'+(m.low?' class="cm-low"':'')+'>'+
   (interactive?'<button type="button" data-cm-q="'+esc(g.q)+'" data-cm-w="'+esc(k)+'" aria-label="'+esc(g.q+' / '+(k?wh(k):'all widths')+' / '+fm(m.qty)+' m')+'">':'')+
   fm(m.qty)+' m<small>'+m.rolls+' roll'+(m.rolls===1?'':'s')+(m.low?' · '+m.low+' low':'')+(m.estimated?' · '+m.estimated+' est.':'')+'</small>'+(interactive?'</button>':'')+'</td>':'<td>—</td>';
  return '<table class="cm-table" aria-label="Cloth width balance matrix"><thead><tr><th scope="col">Cloth / Quality</th>'+widths.map(w=>'<th scope="col">'+esc(wh(w))+'</th>').join('')+'<th scope="col">Total</th></tr></thead><tbody>'+
   model.groups.map(g=>'<tr><th scope="row">'+esc(g.q)+'</th>'+widths.map(w=>pill(g,w,g.cells.get(w))).join('')+pill(g,'',g.total)+'</tr>').join('')+
   '</tbody><tfoot><tr><th scope="row">Total</th>'+widths.map(w=>'<td>'+fm(model.col.get(w)?.qty)+' m</td>').join('')+'<td>'+fm(model.grand.qty)+' m</td></tr></tfoot></table>';
 }
 function options(ctrl,values,label){
  const prev=ctrl.value;
  ctrl.replaceChildren(new Option(label,''),...[...new Set(values)].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))
   .map(x=>new Option(ctrl===el('width')&&Number.isFinite(Number(x))?x+' in':x,x)));
  if(values.includes(prev))ctrl.value=prev;
 }
 function markup(rows,interactive){
  const cell=v=>'<td>'+esc(v||'—')+'</td>',date=v=>v?dateCaption(v):'—';
  return rows.map(r=>{
   const action=interactive&&fresh&&r.status!=='Verify'?'<br><button type="button" class="btn btn-sm" data-sr-adjust="'+esc(r.serial)+'">'+(r.manual.length?'Adjust / log':'+ / −')+'</button>':'';
   const caution=r.status==='Verify'?'<small>'+esc(r.reason)+'</small>':'';
   const tag='<br><small class="sr-tag '+r.status.toLowerCase()+'">'+esc(r.status==='Low'?'Low Stock':r.status)+'</small>'+(r.unused?'<small class="sr-tag unused">Unused</small>':'');
   return '<tr data-status="'+r.status.toLowerCase()+'"><td><strong>'+esc(r.serial)+'</strong>'+tag+action+'</td>'+
    cell(date(r.openDate))+cell(r.clothCode)+cell(r.efpplCode)+cell(r.description)+cell(r.width)+
    '<td><b>'+fm(r.qty)+'</b>'+(r.badge==='estimate'?'<small>Estimated</small>':'')+caution+'</td>'+
    '<td>'+esc(r.shortage==null?'—':fm(r.shortage))+(r.rollClose?'<small>Verified close shortage</small>':'')+'</td>'+cell(r.openWork)+cell(r.closeWork)+cell(date(r.closeDate))+'</tr>';
  }).join('');
 }
 function counts(rows=data){
  const open=rows.filter(r=>r.status==='Open'||r.status==='Low'),low=open.filter(r=>r.status==='Low');
  const close=rows.filter(r=>r.status==='Closed').length, verify=rows.filter(r=>r.status==='Verify').length, unused=rows.filter(r=>r.unused).length;
  return 'Open '+open.length+'  |  Closed '+close+'  |  Low '+low.length+' (of Open)  |  Unused '+unused+' (of Open)  |  Verify '+verify+'  |  Available '+fm(open.reduce((a,r)=>a+r.qty,0))+' m  |  Verified close shortage '+fm(rows.reduce((a,r)=>a+(r.rollClose?Number(r.rollClose.shortageMtr)||0:0),0))+' m';
 }
 function paint(){
  el('summary').textContent=readAt?counts()+'  •  '+(fresh?'Cloud ':'Last Cloud check ')+readAt:'No Cloud stock loaded';
  const matches=filtered(),matrix=view==='matrix';
  el('matrix').hidden=!matrix;el('rolls').hidden=matrix;
  el('print').textContent=matrix?'Print matrix A4':'Print A4';
  el('print').disabled=!fresh;
  if(matrix){
   shownMatrix=buildStockMatrix(matches);
   el('matrix-table').innerHTML=shownMatrix.grand.rolls?matrixHTML(shownMatrix,true):'<p style="padding:0 10px">No available rolls match these filters.</p>';
   el('scope').textContent=shownMatrix.grand.rolls+' rolls · '+fm(shownMatrix.grand.qty)+' m'+(shownMatrix.grand.estimated?' · '+shownMatrix.grand.estimated+' estimated rolls':'');
  }else{
   el('rows').innerHTML=markup(matches,true)||'<tr><td colspan="11">No matching rows</td></tr>';
   el('scope').textContent=matches.length+' rolls'+(drillQ?' · '+drillQ:'')+(drillW?' · '+drillW+' in':'');
  }
 }
 function showAudit(){
  const row=data.find(x=>x.serial===target);
  el('audit').innerHTML=(row?.manual||[]).slice(-8).reverse().map(x=>'<div><small>'+esc(x.at)+' · '+esc(x.by)+' · '+(x.delta>0?'+':'')+fm(x.delta)+' m · '+fm(x.before)+' → '+fm(x.after)+' · '+esc(x.reason)+'</small></div>').join('');
 }
 dlg.refreshStock=async()=>{
  if(reading)return;
  reading=true;el('refresh').disabled=true;
  try{
   const result=await cloudFetch(AbortSignal.timeout(10000));
   if(!Array.isArray(result?.payload?.store)||!Array.isArray(result?.payload?.cutting))throw Error();
   data=registerRows(result.payload);readAt=new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST';fresh=true;
   options(el('party'),data.map(r=>r.party||'Not set'),'All suppliers');
   options(el('width'),data.map(stockMatrixWidth),'All widths');
   options(el('cloth'),data.map(r=>r.clothCode).filter(Boolean),'All cloth codes');
   options(el('efppl'),data.map(r=>r.efpplCode).filter(Boolean),'All EFPPL codes');
   showAudit();
  }catch(_){fresh=false;el('message').textContent='Cloud stock unavailable. Refresh before adjusting or printing.';}
  finally{reading=false;el('refresh').disabled=false;paint();}
 };
 el('close').onclick=()=>{if(!busy)dlg.close();};
 el('new').onclick=()=>{if(!busy&&typeof window.openStoreForm==='function'){dlg.close();window.openStoreForm();}};
 dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 el('refresh').onclick=()=>{el('message').textContent='';dlg.refreshStock();};
 el('query').oninput=el('party').onchange=el('width').onchange=el('cloth').onchange=el('efppl').onchange=el('open-date').onchange=el('close-date').onchange=paint;
 el('filter').onchange=()=>{if(['Closed','Verify'].includes(el('filter').value)&&view==='matrix')chooseView('rolls');else paint();};
 el('matrix-view').onclick=()=>chooseView('matrix');
 el('roll-view').onclick=()=>{drillQ='';drillW='';chooseView('rolls');};
 el('reset').onclick=()=>{for(const id of ['query','party','width','cloth','efppl','open-date','close-date'])el(id).value='';el('filter').value=view==='matrix'?'Available':'All';drillQ='';drillW='';el('form').hidden=true;paint();};
 el('matrix-table').onclick=e=>{
  const b=e.target.closest('button[data-cm-q]');if(!b)return;
  drillQ=b.dataset.cmQ;drillW=b.dataset.cmW;chooseView('rolls');
 };
 el('rows').onclick=e=>{
  const b=e.target.closest('[data-sr-adjust]');if(!b||busy)return;
  target=b.dataset.srAdjust;op='';el('form').reset();el('form').hidden=false;
  el('target').textContent=target;el('message').textContent='';showAudit();el('meter').focus();
 };
 el('form').addEventListener('input',()=>{if(!busy)op='';});
 el('form').onsubmit=async e=>{
  e.preventDefault();if(busy||!fresh)return;
  const delta=Number(el('direction').value)*Number(el('meter').value),reason=S(el('reason').value);
  if(!op&&!window.confirm(target+'  '+(delta>0?'+':'')+delta+' m\n'+reason+'\nSave this manual adjustment?'))return;
  if(!op)op=crypto.randomUUID();
  busy=true;for(const f of el('form').elements)f.disabled=true;
  el('message').textContent='Saving one adjustment to Cloud…';
  try{
   const entry=await postRegisterAdjustment(target,delta,reason,op);
   el('message').textContent='Saved: '+target+' · '+fm(entry.before)+' → '+fm(entry.after)+' m';
   op='';el('meter').value='';el('reason').value='';await dlg.refreshStock();
  }catch(err){el('message').textContent=String(err.message||err);}
  finally{busy=false;for(const f of el('form').elements)f.disabled=false;}
 };
 el('print').onclick=()=>{
  if(!fresh)return;
  const w=window.open('','_blank');if(!w){window.alert('Allow pop-ups for CFM ERP to print.');return;}
  w.document.open();
  if(view==='matrix'){
   const model=buildStockMatrix(filtered());let pages='';
   for(let i=0;i<Math.max(1,model.widths.length);i+=8){
    const widths=model.widths.slice(i,i+8);
    pages+='<section><h1>Eagle Filtration | Cloth &amp; Width Matrix</h1><p>Cloud checked '+esc(readAt)+' · '+esc(el('filter').value)+' · '+esc(el('party').selectedOptions[0]?.textContent||'')+' · '+esc(el('width').selectedOptions[0]?.textContent||'')+'</p><p>'+model.grand.rolls+' rolls · '+fm(model.grand.qty)+' m overall; '+model.grand.estimated+' estimated rolls. Total column includes all selected widths.</p>'+matrixHTML(model,false,widths)+'</section>';
   }
   w.document.write('<!doctype html><meta charset="utf-8"><title>CFM Cloth Width Matrix</title><style>@page{size:A4 landscape;margin:10mm}body{font:11px system-ui;color:#000}section+section{break-before:page}table{border-collapse:collapse;width:100%;text-align:right}th,td{border:1px solid #aaa;padding:4px 5px}th:first-child{text-align:left}thead{display:table-header-group}tr{break-inside:avoid}small{display:block}.cm-low{background:#fff3dc}</style>'+pages);
   w.document.close();w.focus();w.setTimeout(()=>w.print(),150);return;
  }
  const selected=filtered(), label=el('filter').selectedOptions[0]?.textContent||'All';
  w.document.write('<!doctype html><meta charset="utf-8"><title>CFM Stock Register · '+esc(label)+'</title><style>@page{size:A4 landscape;margin:10mm}body{font:10px system-ui;color:#000}table{border-collapse:collapse;width:100%;table-layout:auto}th,td{padding:3px 4px;border:1px solid #aaa;text-align:left;vertical-align:top}thead{display:table-header-group}tr{break-inside:avoid}small{display:block}.sr-tag{display:inline-block;margin:2px 3px 0 0;padding:1px 4px;border:1px solid currentColor;border-radius:3px;color:#19513d;background:#e0f2e9;font-weight:700}.sr-tag.low{color:#744709;background:#ffebbc}.sr-tag.closed{color:#813a3a;background:#f9e4e4}.sr-tag.verify{color:#4e5460;background:#eceef2}.sr-tag.unused{color:#1b4e83;background:#ddecff}tr[data-status=low]{background:#fff4e1}tr[data-status=closed]{background:#f9eeee}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style><h1>Eagle Filtration | SRL Stock Register · '+esc(label)+'</h1><p>'+esc(counts(selected))+'</p><p>Cloud checked '+esc(readAt)+' · Filters: '+esc(['filter','party','width','cloth','efppl','open-date','close-date','query'].map(id=>el(id).value).filter(Boolean).join(' / '))+' · '+selected.length+' rows</p><table><thead><tr>'+rollHeaders.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+markup(selected,false)+'</tbody></table>');
  w.document.close();w.focus();w.setTimeout(()=>w.print(),150);
 };
 document.body.append(dlg);dlg.showModal();dlg.refreshStock();
}

/* CFM cloth-only SRL lifecycle. Lookup uses existing Cloud stock/balance functions.
   Scan has no write side effect. New inward, cutting and adjustment retain their existing save guards. */
function canonicalScan(value){
 let raw=S(value);
 if(/^https?:\/\//i.test(raw)){
  try{const url=new URL(raw), base=new URL('https://chetan16ca-beep.github.io/cfm-plant-tracker/');
   if(url.origin!==base.origin||url.pathname!==base.pathname)return null;
   raw=S(url.searchParams.get('clothSrl'));
  }catch(_){return null;}
 }
 let m=raw.match(/^EFPPL03\/(\d{1,4})$/i)||raw.match(/^E?(\d{1,4})$/i);
 return m?'EFPPL03/'+m[1].padStart(4,'0'):null;
}
function rollLink(srl){const u=new URL('https://chetan16ca-beep.github.io/cfm-plant-tracker/');u.searchParams.set('clothSrl',canonicalScan(srl));return u.href;}
function scanRollModel(payload, input){
 const serial=canonicalScan(input);
 if(!serial)throw Error('Enter SRL (E625 / EFPPL03/0625) or scan a CFM cloth QR.');
 const matches=payload.store.filter(r=>norm(r.srlNo)===serial);
 if(matches.length!==1)throw Error(matches.length?'Duplicate SRL. Ask Store to verify.':'SRL not found in live CFM Store.');
 const row=matches[0], live=window.CFM_LIVE_STOCK_DASH.readRows(payload).find(r=>norm(r.serial)===serial);
 if(!live)throw Error('Roll balance unavailable.');
 const baselineDate=S(row._physicalCountDate||row._physicalEstimateBaselineDate);
 const phys=['COUNTED','ESTIMATED','METER_PENDING'].includes(row._physicalReconStatus);
 const history=payload.cutting.filter(r=>norm(r.srlNo)===serial).map(r=>{
  const dt=S(r.date||r.cutDate), pending=r._redPenPendingStock===true;
  const mtr=pending||r.wastage?null:cuttingUsedMtr(r,payload);
  const prior=phys&&baselineDate&&dt<=baselineDate;
  const basis=pending?'Review · not deducted':r.wastage?'Wastage entry · excluded':prior?'Included in earlier physical count':r._stockUsageEstimated?'Calculated estimate':'ERP cutting record';
  return {date:dt,wo:S(r.workNo),party:S(r.party),part:S(r.sizeLine||r.description),person:S(r.cuttingBy),mtr,basis};
 }).sort((a,b)=>b.date.localeCompare(a.date));
 const used=live.included&&live.qty!=null?physicalStockPostCountUsed(row,payload):null;
 const base=live.included?physicalStockBaseline(row):null;
 const good=live.included&&Number.isFinite(live.qty)&&live.badge!=='review';
 return {row,live,serial,history,used,base,baselineDate,good};
}
function showClothScan(initial=''){
 let dlg=$('cfmClothScan');
 if(!dlg){
  dlg=document.createElement('dialog');dlg.id='cfmClothScan';dlg.setAttribute('aria-label','Cloth SRL tracking');
  dlg.innerHTML='<div class="scanTop"><div><small>CFM · CLOTH ONLY</small><h2>Cloth Roll Scan</h2></div><button type="button" class="btn" data-scan="close">Close</button></div>'+
  '<p>Scan a roll QR using your phone camera, or enter the SRL. Scanning does not change stock.</p>'+
  '<form data-scan="lookup"><label>SRL / QR<input data-scan="input" required placeholder="E625 or EFPPL03/0625" autocomplete="off"></label><button class="btn btn-primary">Find roll</button><button type="button" class="btn" data-scan="camera">Camera</button></form>'+
  '<video data-scan="video" hidden playsinline muted></video><p data-scan="status" role="status"></p>'+
  '<button type="button" class="btn" data-scan="new">+ Cloth IN / Add SRL</button><div data-scan="result"></div>';
  document.body.append(dlg);
  const g=k=>dlg.querySelector('[data-scan="'+k+'"]');let seq=0, stream=null, raf=0, current=null;
  function stopCamera(){cancelAnimationFrame(raf);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;g('video').srcObject=null;g('video').hidden=true;}
  const fmt=n=>Number.isFinite(n)?stockFmt.format(n)+' MTR':'—';
  function render(m,version){
   const {row,live,history,used,base,baselineDate,serial,good}=m;
   const cell=(k,v)=>'<div><small>'+esc(k)+'</small><strong>'+esc(v||'—')+'</strong></div>';
   const details=cell('Original IN',fmt(Number.isFinite(Number(row.openingMtr))&&S(row.openingMtr)!==''?Number(row.openingMtr):null))+cell('Current stock baseline',fmt(base))+cell('Consumption from baseline',fmt(used))+cell('ERP balance',fmt(live.qty))+cell('Inward date',S(row.entryDate||row.openingDate))+cell('Baseline date',baselineDate||'Legacy / inward')+cell('Supplier',S(row.supplier||row.party||row.vendor))+cell('Bill / challan',S(row.supplierInvoiceNo||row.billNo||row.deliveryNoteNo))+cell('Quality',S(row.quality||row.description))+cell('Width',S(row.width)+'″')+cell('Assigned WO / worker', [S(row.assignedWorkNo),S(row.issuedTo)].filter(Boolean).join(' / '))+cell('Closing date',S(row.closeDate||row.closingDate));
   g('result').innerHTML='<section class="scanResult"><h3>'+esc(serial)+'</h3><p><b>'+esc(live.status)+'</b> · Cloud version '+esc(version)+'</p><div class="scanGrid">'+details+'</div>'+
    '<div class="scanActions"><button class="btn" type="button" data-roll="label">Print QR label</button><button class="btn" type="button" data-roll="store">Open Store / issue</button>'+
    '<button class="btn btn-primary" type="button" data-roll="cut" '+(!good||live.qty<=0?'disabled':'')+'>Cutting entry</button><button class="btn" type="button" data-roll="closing">Closing / Stock Register</button></div>'+
    (good?'<div class="scanCompare"><label>Actual balance (MTR)<input type="number" step="0.01" min="0" data-roll="actual" placeholder="Physical count"></label><b data-roll="diff">Enter physical count to compare</b><small>Comparison only. Confirm any correction in Stock Register.</small></div>':'<p>Verify this roll before issuing or adjusting.</p>')+
    '<h3>Cutting / consumption history ('+history.length+')</h3><div class="scanHistory"><table><thead><tr><th>Date / WO</th><th>Part / person</th><th>Used MTR / basis</th></tr></thead><tbody>'+history.map(h=>'<tr><td>'+esc(h.date)+'<br>'+esc(h.wo)+'<br>'+esc(h.party)+'</td><td>'+esc(h.part)+'<br>'+esc(h.person)+'</td><td>'+esc(fmt(h.mtr))+'<br><small>'+esc(h.basis)+'</small></td></tr>').join('')+'</tbody></table></div>'+
    '<p><small>Historical cutting before the baseline is already included; no duplicate deduction. ERP balance uses CFM’s existing calculation.</small></p></section>';
   const b=k=>g('result').querySelector('[data-roll="'+k+'"]');
   b('label').onclick=()=>{dlg.close();showLabel(serial);};
   b('store').onclick=()=>{dlg.close();window.showView?.('store');const f=$('storeSearch');if(f){f.value=serial;f.dispatchEvent(new Event('input',{bubbles:true}));}};
   b('cut').onclick=()=>{
    if(!current?.good||current.live.qty<=0)return;
    if(typeof cloudReady==='undefined'||!cloudReady||cloudDirty||cloudBusy){g('status').textContent='Wait for Cloud Connected and other saves to finish.';return;}
    dlg.close();window.showView?.('cutting');window.openCuttingForm?.();
    const grid=$('cfmCompactCutGrid');
    // The standard batch grid waits for a WO; never overwrite an existing draft.
    if(grid){
     let bar=$('cfmScanCutPrefill');
     if(!bar){bar=document.createElement('div');bar.id='cfmScanCutPrefill';bar.style.cssText='padding:10px;margin:10px 0;background:#e5f5f3;border:1px solid #adcac7;border-radius:8px';grid.prepend(bar);}
     const label=document.createElement('strong');label.textContent='Scanned cloth: '+serial+' · ';
     const hint=document.createElement('small');hint.textContent=' Select a Work Order and use an empty SRL row.';
     const apply=button('Use scanned SRL','btn btn-primary',()=>{
      const visible=$('ccgEntry')&&!$('ccgEntry').hidden;
      const field=visible?[...grid.querySelectorAll('#ccgRows input[data-k="srl"]')].find(x=>!S(x.value)):null;
      if(!field){hint.textContent=' Select a Work Order and add a blank row first.';return;}
      field.value=serial;field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));hint.textContent=' SRL filled. Enter actual cut dimensions and qty; confirm through normal Cutting save.';
     });
     bar.replaceChildren(label,apply,hint);
    }else{const field=$('editForm')?.elements.namedItem('srlNo');if(field&&!S(field.value)){field.value=serial;field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));}}
   };
   b('closing').onclick=()=>{dlg.close();openFullStockRegister();const reg=$('cfmFullStockRegister');if(reg){reg.querySelector('[data-sr="roll-view"]')?.click();reg.querySelector('[data-sr="reset"]')?.click();const f=reg.querySelector('[data-sr="query"]');if(f){f.value=serial;f.dispatchEvent(new Event('input',{bubbles:true}));}}};
   if(b('actual'))b('actual').oninput=()=>{const raw=S(b('actual').value),n=Number(raw);if(!raw||!Number.isFinite(n)||n<0){b('diff').textContent='Enter valid physical count';return;}const delta=Math.round((n-live.qty)*100)/100;b('diff').textContent=delta===0?'MATCHED · 0.00 MTR':(delta>0?'Excess: ':'Shortage: ')+fmt(Math.abs(delta));};
  }
  async function lookup(value){
   stopCamera();current=null;g('result').replaceChildren();const req=++seq;g('status').textContent='Checking live CFM stock…';
   try{const result=await cloudFetch(AbortSignal.timeout(12000));if(req!==seq||!dlg.open)return;
    if(!Array.isArray(result?.payload?.store)||!Array.isArray(result?.payload?.cutting))throw Error('Incomplete Cloud stock.');
    current=scanRollModel(result.payload,value);g('input').value=current.serial;g('status').textContent='Live stock checked.';render(current,result.version);
   }catch(err){if(req===seq&&dlg.open)g('status').textContent=err.message||'Cloud unavailable. Try again.';}
  }
  dlg.lookup=lookup;
  g('lookup').onsubmit=e=>{e.preventDefault();lookup(g('input').value);};
  g('close').onclick=()=>dlg.close();
  dlg.addEventListener('close',()=>{seq++;current=null;stopCamera();});
  g('new').onclick=()=>{dlg.close();window.showView?.('store');window.openStoreForm?.();};
  g('camera').onclick=async()=>{
   stopCamera();
   if(typeof BarcodeDetector==='undefined'||!navigator.mediaDevices?.getUserMedia){g('status').textContent='Use your phone’s normal camera to scan the printed CFM QR, or type the SRL above.';return;}
   try{const det=new BarcodeDetector({formats:['qr_code']});const request=++seq;stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(request!==seq||!dlg.open){stopCamera();return;}g('video').srcObject=stream;g('video').hidden=false;await g('video').play();g('status').textContent='Point at a CFM cloth QR.';
    async function frame(){if(!stream||!dlg.open)return;try{const hits=await det.detect(g('video'));const hit=hits.find(x=>canonicalScan(x.rawValue));if(hit){lookup(hit.rawValue);return;}}catch(_){}raf=requestAnimationFrame(frame);}frame();
   }catch(_){stopCamera();g('status').textContent='Camera unavailable. Use normal phone camera or type SRL.';}
  };
 }
 if(!dlg.open)dlg.showModal();
 if(initial){dlg.querySelector('[data-scan="input"]').value=initial;dlg.lookup(initial);}
}
const clothScanCss=`
#cfmClothScan{width:min(780px,96vw);max-height:92vh;overflow:auto;padding:16px;background:white;color:#173b43;border:1px solid #b1c7ca;border-radius:16px}
#cfmClothScan .scanTop,#cfmClothScan .scanActions,#cfmClothScan form{display:flex;align-items:end;gap:8px;flex-wrap:wrap}
#cfmClothScan .scanTop{justify-content:space-between;align-items:center}#cfmClothScan h2,#cfmClothScan h3{margin:5px 0}
#cfmClothScan label{display:grid;gap:4px;font-weight:700;font-size:12px;flex:1;min-width:150px}
#cfmClothScan input{padding:10px;min-height:42px;border:1px solid #aebfc2;border-radius:8px;font-size:16px}
#cfmClothScan video{max-width:100%;max-height:240px}#cfmClothScan .scanResult{margin-top:14px;padding:12px;background:#f1f7f7;border-radius:10px}
#cfmClothScan .scanGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}#cfmClothScan .scanGrid div{background:white;padding:8px;border-radius:8px;overflow-wrap:anywhere}#cfmClothScan .scanGrid small{display:block;color:#506970}
#cfmClothScan .scanCompare{display:grid;gap:7px;padding:10px;background:white;margin:12px 0;border-radius:8px}
#cfmClothScan .scanHistory{overflow:auto;max-height:34vh}#cfmClothScan table{width:100%;font-size:12px;border-collapse:collapse}#cfmClothScan th,#cfmClothScan td{padding:7px;border-bottom:1px solid #ccd9dc;vertical-align:top;text-align:left}
`;
window.CFM_CLOTH_SCAN=Object.freeze({parse:canonicalScan,rollLink,model:scanRollModel,open:showClothScan});


/* Historical closing list: a read-only view of the actual saved Store closure status.
   Never promote zero/unknown/absent stock to a closure or infer a physical shortage. */
const closingColumns=['SRL No.','Cloth / EFPPL','Width (in)','Supplier','Opening MTR','Inward Date','Issue Date','Closing Date','Balance MTR','Verified Shortage','Unreconciled Difference'];
function closureRows(payload){
 const by=new Map();
 for(const r of Array.isArray(payload?.store)?payload.store:[]){
  const key=norm(r?.srlNo);if(!key)continue;
  if(!by.has(key))by.set(key,[]);by.get(key).push(r);
 }
 const number=v=>S(v)!==''&&Number.isFinite(Number(v))?Number(v):null;
 const rows=[];let duplicates=0;
 for(const entries of by.values()){
  const closed=entries.filter(r=>norm(r.status||r.excelTrackerStatus)==='CLOSED');
  if(!closed.length)continue;
  if(entries.length!==1){duplicates++;continue;}
  const r=closed[0],date=registerDate(r.closeDate||r.closingDate);
  const shortage=r._rollCloseV1&&r._rollCloseV1.kind==='ROLL_SHORTAGE'?number(r._rollCloseV1.shortageMtr):null;
  rows.push({serial:S(r.srlNo),cloth:S(r.quality),code:S(r.efpplCode),width:S(r.width),supplier:S(r.supplier||r.party||r.vendor),
   opening:number(r.openingMtr),inward:registerDate(r.entryDate||r.openingDate),issue:registerDate(r.issueDate),date,
   balance:0,shortage,variance:r._cuttingClosureConsumptionNeedsReconciliation?number(r._cuttingClosureVarianceMtr):null});
 }
 rows.sort((a,b)=>b.date.localeCompare(a.date)||a.serial.localeCompare(b.serial,undefined,{numeric:true}));
 return {rows,duplicates};
}
function closureFilter(rows,{query='',cloth='',from='',to=''}={}){
 const q=norm(query).split(/\s+/).filter(Boolean);
 return rows.filter(r=>(!cloth||r.cloth===cloth)&&(!from||(r.date&&r.date>=from))&&(!to||(r.date&&r.date<=to))&&q.every(x=>norm([r.serial,r.cloth,r.code,r.width,r.supplier].join(' ')).includes(x)));
}
function closureTable(rows){
 const fmt=v=>v==null||v===''?'—':typeof v==='number'?stockFmt.format(v):v;
 const date=v=>v?dateCaption(v):'—';
 return '<table aria-label="Closed cloth rolls"><thead><tr>'+closingColumns.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+[r.serial,[r.cloth,r.code].filter(Boolean).join(' / '),r.width,r.supplier,r.opening,date(r.inward),date(r.issue),date(r.date),r.balance,r.shortage,r.variance].map(x=>'<td>'+esc(fmt(x))+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function openClosingList(){
 let dlg=$('cfmClosingList');
 if(dlg){if(!dlg.open)dlg.showModal();dlg.reload();return;}
 dlg=document.createElement('dialog');dlg.id='cfmClosingList';dlg.setAttribute('aria-label','Cloth Closing List');
 dlg.style.cssText='box-sizing:border-box;width:min(96vw,1400px);max-height:92vh;overflow:auto;border:1px solid #bdd1e5;border-radius:12px;background:#fff;color:#183652;padding:14px';
 const style=document.createElement('style');style.textContent='#cfmClosingList .close-tools{display:flex;flex-wrap:wrap;align-items:end;gap:8px;margin:10px 0}#cfmClosingList label{display:grid;gap:4px;font-size:12px;font-weight:700}#cfmClosingList input,#cfmClosingList select{min-height:36px;max-width:100%;padding:5px}#cfmClosingList .close-scroll{overflow:auto;max-height:58vh;border:1px solid #ccdce9;border-radius:7px}#cfmClosingList table{border-collapse:separate;border-spacing:0;min-width:1050px;width:100%;font-size:12px}#cfmClosingList th,#cfmClosingList td{padding:7px 8px;border-bottom:1px solid #dce6ef;text-align:left;vertical-align:top}#cfmClosingList th{position:sticky;top:0;background:#143c65;color:white;z-index:2}#cfmClosingList td:first-child{position:sticky;left:0;background:#eef4fb;font-weight:700;white-space:nowrap}#cfmClosingList th:first-child{left:0;z-index:3}';
 dlg.append(style);
 dlg.insertAdjacentHTML('beforeend','<div class="close-tools" style="justify-content:space-between"><h2 style="margin:0">Cloth Closing List</h2><button type="button" class="btn" data-cl="close">Back</button></div><p>All saved closed cloth rolls since ERP start. New closures appear automatically. Unreconciled difference is not confirmed shortage.</p><p data-cl="status" role="status">Checking Cloud…</p><div class="close-tools"><label>Search SRL / supplier<input type="search" data-cl="query" placeholder="e.g. EFPPL03/0346"></label><label>Cloth<select data-cl="cloth"><option value="">All cloth</option></select></label><label>Closing from<input type="date" data-cl="from"></label><label>Closing to<input type="date" data-cl="to"></label><button type="button" class="btn btn-sm" data-cl="reset">All dates / clear</button><button type="button" class="btn btn-sm" data-cl="refresh">Refresh</button><button type="button" class="btn btn-primary" data-cl="print" disabled>Print A4</button></div><div class="close-scroll" data-cl="table"></div>');
 const el=k=>dlg.querySelector('[data-cl="'+k+'"]');
 let model={rows:[],duplicates:0},loaded='',fresh=false,pending=false,request=0,timer=0;
 const selected=()=>closureFilter(model.rows,{query:el('query').value,cloth:el('cloth').value,from:el('from').value,to:el('to').value});
 function paint(){const rows=selected();
  el('status').textContent=(loaded?(fresh?'Cloud verified: ':'Last saved Cloud check: ')+loaded:'Cloud not loaded')+' | '+rows.length+' shown / '+model.rows.length+' closed SRLs'+(model.duplicates?' | '+model.duplicates+' duplicate SRLs need review':'');
  el('table').innerHTML=rows.length?closureTable(rows):'<p style="padding:8px">No closed rolls match.</p>';el('print').disabled=!fresh||!rows.length;
 }
 dlg.reload=async()=>{if(pending)return;pending=true;const seq=++request;el('refresh').disabled=true;
  try{const out=await cloudFetch(AbortSignal.timeout(10000));if(seq!==request)return;if(!Array.isArray(out?.payload?.store))throw Error('Incomplete store.');
   model=closureRows(out.payload);loaded=new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST';fresh=true;
   const prev=el('cloth').value,values=[...new Set(model.rows.map(r=>r.cloth).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));el('cloth').replaceChildren(new Option('All cloth',''),...values.map(x=>new Option(x,x)));if(values.includes(prev))el('cloth').value=prev;
  }catch(_){fresh=false;}finally{pending=false;el('refresh').disabled=false;if(dlg.open)paint();}
 };
 for(const k of ['query','cloth','from','to'])el(k).addEventListener(k==='query'?'input':'change',paint);
 el('reset').onclick=()=>{for(const k of ['query','cloth','from','to'])el(k).value='';paint();};
 el('refresh').onclick=()=>dlg.reload();
 el('close').onclick=()=>dlg.close();
 const start=()=>{clearInterval(timer);timer=setInterval(()=>{if(dlg.open)dlg.reload()},30000);};
 dlg.addEventListener('close',()=>{clearInterval(timer);fresh=false;});new MutationObserver(()=>{if(dlg.open)start();else clearInterval(timer)}).observe(dlg,{attributes:true,attributeFilter:['open']});
 el('print').onclick=()=>{if(!fresh)return;const rows=selected(),w=window.open('','_blank');if(!w){window.alert('Allow pop-ups to print.');return;}
  w.document.open();w.document.write('<!doctype html><meta charset="utf-8"><title>CFM Cloth Closing List</title><style>@page{size:A4 landscape;margin:9mm}body{font:10px Arial;color:#111}h1{font-size:18px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #aaa;padding:4px;text-align:left;vertical-align:top}th{background:#dce7f2}thead{display:table-header-group}tr{break-inside:avoid}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style><h1>Eagle Filtration | Cloth Closing List</h1><p>'+rows.length+' selected / '+model.rows.length+' closed SRLs · Cloud '+esc(loaded)+' · '+esc([el('cloth').value,el('from').value,el('to').value,el('query').value].filter(Boolean).join(' / ')||'All dates')+'</p><p>Unreconciled difference is not confirmed shortage. Blank = not recorded.</p>'+closureTable(rows));w.document.close();w.focus();w.setTimeout(()=>w.print(),150);
 };
 document.body.append(dlg);dlg.showModal();start();dlg.reload();
}
window.CFM_CLOSING_LIST=Object.freeze({rows:closureRows,filter:closureFilter,table:closureTable,open:openClosingList});

function polishNewSrlEntry(){
 const dlg=$('editDialog'),form=$('editForm');
 if(!dlg||!form)return;
 const update=()=>{
  const title=dlg.querySelector('h2,h3');
  if(!dlg.open||!/^Add SRL$/i.test(S(title?.textContent)))return;
  const controls={quality:'Cloth Code / Quality',efpplCode:'EFPPL Code',entryDate:'Open Date',width:'Width (in)',openingMtr:'Opening MTR',assignedWorkNo:'Reserved / Open Work No.'};
  for(const [key,label] of Object.entries(controls)){
   const field=form.elements.namedItem(key),caption=field?.parentElement?.querySelector('label');
   if(caption&&caption.textContent!==label)caption.textContent=label;
   if(field&&!field.getAttribute('aria-label'))field.setAttribute('aria-label',label);
  }
 };
 new MutationObserver(update).observe(dlg,{attributes:true,attributeFilter:['open'],childList:true,subtree:true});
}
function setup(){
 if(!$('view-store')||!$('view-srltracker')||$('cfmSrlPreview'))return;
 polishNewSrlEntry();
 const style=document.createElement('style');style.textContent=labelCss+stockRegisterCss+clothScanCss;document.head.append(style);
 const dlg=document.createElement('dialog');
 dlg.id='cfmSrlPreview';dlg.setAttribute('aria-labelledby','cfmSrlPreviewTitle');
 dlg.innerHTML='<header><h2 id="cfmSrlPreviewTitle">SRL Label Preview</h2></header><div id="cfmSrlPreviewBody" role="status"></div><footer><span>A4 · 6 labels per page · 90 × 85 mm each</span></footer>';
 dlg.addEventListener('close',()=>{revision++;});
 dlg.querySelector('header').append(button('Close','btn',()=>dlg.close()));
 const print=button('Print / Save PDF','btn btn-primary',()=>{});print.id='cfmSrlPrint';dlg.querySelector('footer').append(print);document.body.append(dlg);
 [['store','storeList','storeSearch','Store / SRL Stock','Find a roll, check its meter balance, or add a new SRL.'],
 ['srltracker','srlTrackerList','srlTrackerSearch','Physical SRL Tracker','Track roll-wise opening, cutting usage and available meter balance.']].forEach(([key,listId,searchId,title,subtitle])=>{
  const v=$('view-'+key),list=$(listId),search=$(searchId),head=v?.querySelector('.section-head');
  if(!head||!list||!search)return;
  v.classList.add('cfmSrlView');head.classList.add('cfmSrlHead');list.classList.add('cfmSrlGrid');
  head.querySelector('h2').textContent=title;head.querySelector('p').textContent=subtitle;
  const bar=search.parentElement;
  bar.classList.add('cfmSrlSearch');v.insertBefore(bar,head.nextSibling);
  const label=document.createElement('label');label.htmlFor=searchId;label.textContent='Search SRL or cloth';bar.prepend(label);
  search.placeholder='e.g. EFPPL03/0275 or cloth code';
  const clear=button('Clear','btn btn-sm',()=>{search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));search.focus();});
  bar.append(clear);
  const panel=document.createElement('div');panel.className='cfmSrlSheetBar';
  panel.innerHTML='<div><strong>A4 Label Sheet</strong> <span class="cfmSrlSelectedCount" aria-live="polite"></span><small class="cfmSrlSelectedNames"></small></div>';
  panel.append(button('Print A4 Labels','btn btn-primary',()=>{if(selected.size)showLabel([...selected.values()]);}),button('Clear selection','btn',()=>{selected.clear();updateSelection();}));
  if(key==='store'){bar.append(button('Scan Cloth SRL','btn btn-primary',()=>showClothScan()));bar.append(button('Stock Register / Print','btn btn-primary',openFullStockRegister));bar.append(button('Closing List','btn btn-primary',openClosingList));bar.append(button('Next Purchase Plan','btn btn-primary',openPurchasePlan));mountStockRegister(v,bar);mountAllSRL(v,list);}else bar.after(panel);
  if(key==='srltracker'){
   const nav=document.createElement('div');nav.className='card-actions';
   nav.append(button('Back to Store','btn',()=>showView('store')));head.append(nav);
  }
  decorate(list);
  new MutationObserver(()=>decorate(list)).observe(list,{childList:true});
 });
 const dash=$('view-dashboard'), physicalDash=$('cfmPhysicalStockDashboard');
 if(dash){const quick=button('Cloth Roll Scan','btn btn-primary',()=>showClothScan());quick.id='cfmClothScanShortcut';(dash.querySelector('.section-head')||dash).append(quick);const closeList=button('Closing List','btn btn-primary',openClosingList);closeList.id='cfmClosingListShortcut';
 const mountCloseShortcut=()=>{const anchor=$('cfmFrontShortcuts');if(!anchor)return false;anchor.insertBefore(closeList,anchor.querySelector('details')||null);return true;};
 if(!mountCloseShortcut()){const observer=new MutationObserver(()=>{if(mountCloseShortcut())observer.disconnect();});observer.observe(dash,{childList:true,subtree:true});}if(physicalDash?.nextSibling && physicalDash.nextSibling.nodeType===1)mountStockRegister(dash,physicalDash.nextSibling);else mountStockRegister(dash);}
 try{const deep=new URL(window.parent.location.href).searchParams.get('clothSrl');if(canonicalScan(deep)){window.showView?.('store');showClothScan(deep);}}catch(_){}
 window.addEventListener('cfm:store-srl-confirmed',ev=>{
  const r=ev.detail;if(!S(r?.srlNo))return;
  const view=$('view-store');
  let receipt=$('cfmSrlLastSaved');
  if(!receipt){receipt=document.createElement('div');receipt.id='cfmSrlLastSaved';receipt.setAttribute('role','status');view.querySelector('.cfmSrlSearch').after(receipt);}
  const title=document.createElement('strong');title.textContent='Saved to Live Store: '+S(r.srlNo)+(S(r.efpplCode)?' · '+S(r.efpplCode):'');
  receipt.replaceChildren(title,button('Print New SRL Label','btn btn-sm cfmSrlLabelBtn',()=>showLabel(r.srlNo)));
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else if(document.getElementById('view-store'))setup();
})();


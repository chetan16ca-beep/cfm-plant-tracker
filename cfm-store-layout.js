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
 '<div class="srlLabelSerial"><small>SRL NO.</small><strong>'+esc(row.srlNo)+'</strong></div>'+
 '<div class="srlLabelMain">'+detail('CLOTH / QUALITY',text(row.quality||row.description))+detail('STORE CLOTH CODE',text(row.efpplCode))+detail('WIDTH',text(row.width,'″'))+detail('OPENING MTR',text(row.openingMtr,' MTR'))+(clothRateLabelCode(row)?detail('CLOTH RATE MASTER CODE',text(clothRateLabelCode(row))):'')+'</div>'+
 '<div class="srlLabelRefs">'+detail('ROLL NO.',text(row.rollNo))+references+detail('SUPPLIER (SHORT)',text(shortSupplierLabel(row)))+detail('ENTRY DATE',text(date))+'</div></article>';
}
const labelCss=`
.srlLabel,.srlLabel *{box-sizing:border-box}
.srlLabel{width:90mm;max-width:100%;height:85mm;padding:3.3mm;border:1px solid #171717;border-radius:2mm;background:#fff;color:#101010;font:10px Arial,sans-serif;display:flex;flex-direction:column;overflow:hidden}
.srlLabelBrand{display:flex;align-items:center;gap:2mm;padding-bottom:2mm;border-bottom:1px solid #161616;min-height:9mm}
.srlLabelBrand svg{flex:none}.srlLabelBrand strong{font-size:11px;display:block}.srlLabelBrand span{font-size:7px;display:block}.srlLabelBrand em{margin-left:auto;text-align:right;font-size:7px;font-style:normal;font-weight:bold;max-width:19mm}
.srlLabelSerial{padding:3.5mm 0 3mm}.srlLabelSerial strong{display:block;font-size:25px;letter-spacing:.15px;overflow-wrap:anywhere;line-height:1.08}
.srlLabel small{display:block;font-size:8px;color:#343434;font-weight:700;letter-spacing:.3px;margin-bottom:1mm}
.srlLabelMain,.srlLabelRefs{display:grid;grid-template-columns:1.18fr 1fr;border-top:1px solid #222}
.srlLabelMain>div,.srlLabelRefs>div{padding:1.8mm 1mm 1.7mm 0;min-width:0;border-bottom:1px solid #c3c3c3;overflow-wrap:anywhere}
.srlLabelMain>div:nth-child(even),.srlLabelRefs>div:nth-child(even){padding-left:2mm;border-left:1px solid #c3c3c3}
.srlLabelMain b{font-size:13px}.srlLabelRefs b{font-size:10px}.srlLabelRefs{margin-top:3mm}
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
 '<details data-stock-panel="live"><summary>Stock Breakdown <span data-stock-count></span></summary><div class="cfmStockFilters"><label>Party<select data-stock-party aria-label="Filter by party"></select></label><label>Cloth Code<select data-stock-code aria-label="Filter by cloth code"></select></label><label>Roll Status<select data-stock-type><option value="">All available</option><option value="running">Running</option><option value="low">5–10 m left</option><option value="unused">No cutting logged since baseline</option></select></label></div><p data-stock-subtotal aria-live="polite"></p><div class="cfmStockRows" data-stock-rows></div></details>'+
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
   rows=rows.filter(r=>(!party.value||party.value===r.party)&&(!code.value||code.value===r.code)&&(!type.value||(type.value==='running'?r.used>0:type.value==='low'?r.balance>=5&&r.balance<=10:r.used===0)));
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

function setup(){
 if(!$('view-store')||!$('view-srltracker')||$('cfmSrlPreview'))return;
 const style=document.createElement('style');style.textContent=labelCss+stockRegisterCss;document.head.append(style);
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
  if(key==='store'){mountStockRegister(v,bar);mountAllSRL(v,list);}else bar.after(panel);
  if(key==='srltracker'){
   const nav=document.createElement('div');nav.className='card-actions';
   nav.append(button('Back to Store','btn',()=>showView('store')));head.append(nav);
  }
  decorate(list);
  new MutationObserver(()=>decorate(list)).observe(list,{childList:true});
 });
 const dash=$('view-dashboard'), physicalDash=$('cfmPhysicalStockDashboard');
 if(dash){if(physicalDash?.nextSibling && physicalDash.nextSibling.nodeType===1)mountStockRegister(dash,physicalDash.nextSibling);else mountStockRegister(dash);}
 window.addEventListener('cfm:store-srl-confirmed',ev=>{
  const r=ev.detail;if(!S(r?.srlNo))return;
  const view=$('view-store');
  let receipt=$('cfmSrlLastSaved');
  if(!receipt){receipt=document.createElement('div');receipt.id='cfmSrlLastSaved';receipt.setAttribute('role','status');view.querySelector('.cfmSrlSearch').after(receipt);}
  const title=document.createElement('strong');title.textContent='Saved to Live Store: '+S(r.srlNo);
  receipt.replaceChildren(title,button('Print New SRL Label','btn btn-sm cfmSrlLabelBtn',()=>showLabel(r.srlNo)));
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else if(document.getElementById('view-store'))setup();
})();

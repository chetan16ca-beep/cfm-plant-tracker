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
function labelHtml(row, demo=false){
 const text=(x,unit='')=>S(x)?esc(x)+unit:'—';
 const logo=window.CFM_EAGLE_BRAND?.logoSvg?.(34,28,'#111')||'';
 const raw=S(row.entryDate), date=/^\d{4}-\d{2}-\d{2}$/.test(raw)?raw.split('-').reverse().join('/') : raw;
 const detail=(key,value)=>'<div><small>'+key+'</small><b>'+value+'</b></div>';
 const invoice=S(row.supplierInvoiceNo),challan=S(row.deliveryNoteNo);
 const references=(invoice?detail('BILL / INVOICE NO.',text(invoice)):detail('BILL / DOC NO.',text(row.billNo)))+(challan?detail('DELIVERY CHALLAN NO.',text(challan)):'');
 return '<article class="srlLabel"><div class="srlLabelBrand">'+logo+'<div><strong>EAGLE FILTRATION</strong><span>PRODUCT PVT. LTD. · SINCE 1992</span></div><em>'+(demo?'SAMPLE · NOT FOR USE':'MATERIAL / ROLL')+'</em></div>'+
 '<div class="srlLabelSerial"><small>SRL NO.</small><strong>'+esc(row.srlNo)+'</strong></div>'+
 '<div class="srlLabelMain">'+detail('CLOTH / QUALITY',text(row.quality||row.description))+detail('STORE CLOTH CODE',text(row.efpplCode))+detail('WIDTH',text(row.width,'″'))+detail('OPENING MTR',text(row.openingMtr,' MTR'))+(clothRateLabelCode(row)?detail('CLOTH RATE MASTER CODE',text(clothRateLabelCode(row))):'')+'</div>'+
 '<div class="srlLabelRefs">'+detail('ROLL NO.',text(row.rollNo))+references+detail('SUPPLIER',text(row.supplier))+detail('ENTRY DATE',text(date))+'</div></article>';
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
.srlSheet{display:grid;grid-template-columns:repeat(2,minmax(0,90mm));gap:5mm;justify-content:start;margin:0 auto;width:fit-content;max-width:100%}.srlSheet>.srlLabel{margin:0}.srlSheet>.srlLabel{min-width:0}@page{size:A4 portrait;margin:10mm}@media screen and (max-width:740px){.srlSheet{grid-template-columns:minmax(0,90mm)}}@media print{html,body{margin:0!important;padding:0!important;background:#fff!important}.srlSheet{grid-template-columns:repeat(2,90mm);grid-auto-rows:85mm;gap:5mm;width:185mm;max-width:none!important;margin:0;break-inside:avoid}.srlSheet>.srlLabel{width:90mm;max-width:none!important;break-inside:avoid}}`;
const MAX_LABELS=6, selected=new Map();
const sheetHtml=(rows,demo=false)=>'<div class="srlSheet">'+rows.slice(0,MAX_LABELS).map(r=>labelHtml(r,demo)).join('')+'</div>';
function verifiedRecord(payload, serial){
 const rows=Array.isArray(payload?.store)?payload.store.filter(x=>norm(x.srlNo)===norm(serial)):[];
 return rows.length===1&&S(rows[0].srlNo)?rows[0]:null;
}
window.CFM_STORE_LABEL=Object.freeze({html:labelHtml,css:labelCss,verifiedRecord,sheetHtml});
const $=id=>document.getElementById(id);
function button(text,cls,fn){
 const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.addEventListener('click',fn);return b;
}
let revision=0;
function showLabel(serials){
 const ids=Array.isArray(serials)?serials:[serials];
 const serial=ids.join(', ');
 const dlg=$('cfmSrlPreview'),body=$('cfmSrlPreviewBody'),print=$('cfmSrlPrint');
 if(!dlg||!S(serial))return;
 const request=++revision;
 print.disabled=true;print.onclick=null;
 body.replaceChildren();body.textContent='Checking saved SRL '+S(serial)+'…';
 if(!dlg.open)dlg.showModal();
 (async()=>{
  try{
   const payload=(await cloudFetch())?.payload;
   const rows=ids.slice(0,MAX_LABELS).map(id=>verifiedRecord(payload,id));
   if(revision!==request||!dlg.open)return;
   const missing=ids.filter((_,idx)=>!rows[idx]);
   if(missing.length){body.textContent='Could not uniquely verify: '+missing.join(', ')+'. Check the saved entries before printing.';return}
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
  bar.querySelector('.cfmSrlSelectedCount').textContent=selected.size+' / '+MAX_LABELS+' selected';
  bar.querySelector('.cfmSrlSelectedNames').textContent=selected.size?[...selected.values()].join(' · '):'Add SRLs from any search result below.';
  bar.querySelectorAll('button').forEach(b=>b.disabled=!selected.size);
 });
 document.querySelectorAll('.cfmSrlSelectBtn').forEach(b=>{
  const on=selected.has(b.dataset.serialKey);
  b.textContent=on?'Remove from A4':'Add to A4';
  b.setAttribute('aria-pressed',String(on));b.disabled=!on&&selected.size>=MAX_LABELS;
 });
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
   else if(selected.size<MAX_LABELS)selected.set(k,serial);
   updateSelection();
  });
  add.dataset.serialKey=norm(serial);
  add.setAttribute('aria-label','Include SRL '+serial+' on A4 sheet');
  actions.prepend(b,add);
 });
 updateSelection();
}
function setup(){
 if(!$('view-store')||!$('view-srltracker')||$('cfmSrlPreview'))return;
 const style=document.createElement('style');style.textContent=labelCss;document.head.append(style);
 const dlg=document.createElement('dialog');
 dlg.id='cfmSrlPreview';dlg.setAttribute('aria-labelledby','cfmSrlPreviewTitle');
 dlg.innerHTML='<header><h2 id="cfmSrlPreviewTitle">SRL Label Preview</h2></header><div id="cfmSrlPreviewBody" role="status"></div><footer><span>A4 · up to 6 labels · 90 × 85 mm each</span></footer>';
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
  panel.append(button('Preview A4 Sheet','btn btn-primary',()=>{if(selected.size)showLabel([...selected.values()]);}),button('Clear selection','btn',()=>{selected.clear();updateSelection();}));
  bar.after(panel);
  if(key==='srltracker'){
   const nav=document.createElement('div');nav.className='card-actions';
   nav.append(button('Back to Store','btn',()=>showView('store')));head.append(nav);
  }
  decorate(list);
  new MutationObserver(()=>decorate(list)).observe(list,{childList:true});
 });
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

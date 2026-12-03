(function(){
'use strict';
const S=x=>String(x??'').trim(), norm=x=>S(x).toUpperCase();
const esc=x=>S(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function labelHtml(row, demo=false){
 const text=(x,unit='')=>S(x)?esc(x)+unit:'—';
 const logo=window.CFM_EAGLE_BRAND?.logoSvg?.(34,28,'#111')||'';
 const raw=S(row.entryDate), date=/^\d{4}-\d{2}-\d{2}$/.test(raw)?raw.split('-').reverse().join('/') : raw;
 const detail=(key,value)=>'<div><small>'+key+'</small><b>'+value+'</b></div>';
 return '<article class="srlLabel"><div class="srlLabelBrand">'+logo+'<div><strong>EAGLE FILTRATION</strong><span>PRODUCT PVT. LTD. · SINCE 1992</span></div><em>'+(demo?'SAMPLE · NOT FOR USE':'MATERIAL / ROLL')+'</em></div>'+
 '<div class="srlLabelSerial"><small>SRL NO.</small><strong>'+esc(row.srlNo)+'</strong></div>'+
 '<div class="srlLabelMain">'+detail('CLOTH / QUALITY',text(row.quality||row.description))+detail('EFPPL CODE',text(row.efpplCode))+detail('WIDTH',text(row.width,'″'))+detail('OPENING MTR',text(row.openingMtr,' MTR'))+'</div>'+
 '<div class="srlLabelRefs">'+detail('ROLL NO.',text(row.rollNo))+detail('BILL NO.',text(row.billNo))+detail('SUPPLIER',text(row.supplier))+detail('ENTRY DATE',text(date))+'</div></article>';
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
.srlLabelMain b{font-size:13px}.srlLabelRefs b{font-size:10px}.srlLabelRefs{margin-top:3mm}`;
function verifiedRecord(payload, serial){
 const rows=Array.isArray(payload?.store)?payload.store.filter(x=>norm(x.srlNo)===norm(serial)):[];
 return rows.length===1&&S(rows[0].srlNo)?rows[0]:null;
}
window.CFM_STORE_LABEL=Object.freeze({html:labelHtml,css:labelCss,verifiedRecord});
const $=id=>document.getElementById(id);
function button(text,cls,fn){
 const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.addEventListener('click',fn);return b;
}
let revision=0;
function showLabel(serial,confirmed){
 const dlg=$('cfmSrlPreview'),body=$('cfmSrlPreviewBody'),print=$('cfmSrlPrint');
 if(!dlg||!S(serial))return;
 const request=++revision;
 print.disabled=true;print.onclick=null;
 body.replaceChildren();body.textContent='Checking saved SRL '+S(serial)+'…';
 if(!dlg.open)dlg.showModal();
 (async()=>{
  try{
   const row=confirmed||verifiedRecord((await cloudFetch())?.payload,serial);
   if(revision!==request||!dlg.open)return;
   if(!row||norm(row.srlNo)!==norm(serial)){body.textContent='This SRL could not be uniquely verified in live Store. Check the saved entry before printing.';return}
   const html=labelHtml(row);
   body.innerHTML=html; print.disabled=false;
   print.onclick=()=>{
    const w=window.open('','_blank');
    if(!w){alert('Allow pop-ups for CFM ERP to print the SRL label.');return}
    w.document.open();
    w.document.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SRL Label – '+esc(row.srlNo)+'</title><style>'+labelCss+'@page{size:A4;margin:10mm}@media print{body{margin:0}.srlLabel{break-inside:avoid}}body{background:white}</style></head><body>'+html+'</body></html>');
    w.document.close();w.focus();w.setTimeout(()=>w.print(),150);
   };
  }catch(_){if(revision===request&&dlg.open)body.textContent='Live Store could not be verified. Reopen the label when the ERP is online.';}
 })();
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
  actions.prepend(b);
 });
}
function setup(){
 if(!$('view-store')||!$('view-srltracker')||$('cfmSrlPreview'))return;
 const style=document.createElement('style');style.textContent=labelCss;document.head.append(style);
 const dlg=document.createElement('dialog');
 dlg.id='cfmSrlPreview';dlg.setAttribute('aria-labelledby','cfmSrlPreviewTitle');
 dlg.innerHTML='<header><h2 id="cfmSrlPreviewTitle">SRL Label Preview</h2></header><div id="cfmSrlPreviewBody" role="status"></div><footer><span>A4 · label size 90 × 85 mm</span></footer>';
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

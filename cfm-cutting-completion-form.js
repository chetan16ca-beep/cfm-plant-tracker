/* Read-only, after-cutting Eagle measurement slip, from a freshly confirmed Cloud snapshot. */
(function(root){
'use strict';
const A=x=>Array.isArray(x)?x:[],T=x=>String(x??'').trim(),N=x=>T(x).toUpperCase().replace(/\s+/g,' ');
const woKey=x=>{const m=N(x).match(/^(?:CFM[- ]?)?(\d+)$/);return m?'CFM-'+Number(m[1]):N(x)};
const esc=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const good=x=>T(x)!==''&&Number.isFinite(Number(x))&&Number(x)>0;
const fields=['OD','ID','COL','Bottom','L × W','Filter','Finger Nos','Finger Size','Cone','Bottom Dia','Snap Ring','Rope','No. of Hole','Hook','Center Hole Size','Finger Hole Size','Top','Plate Thickness','Grow Size','Cloth'];
const lookup={'OD':'OD','ID':'ID','COL':'COL','COLLAR':'COL','COLL':'COL','BOTTOM':'Bottom','BOT':'Bottom','L X W':'L × W','L×W':'L × W','L × W':'L × W','FILTER':'Filter','FIL':'Filter','FILTER BODY':'Filter','DIWAL':'Filter','WALL':'Filter','FINGER NOS':'Finger Nos','FINGER SIZE':'Finger Size','FINGER':'Finger Size','CONE':'Cone','CONICAL':'Cone','BOTTOM DIA':'Bottom Dia','SNAP RING':'Snap Ring','ROPE':'Rope','NO. OF HOLE':'No. of Hole','HOOK':'Hook','CENTER HOLE SIZE':'Center Hole Size','FINGER HOLE SIZE':'Finger Hole Size','TOP':'Top','TOPLA':'Top','PLATE THICKNESS':'Plate Thickness','GROW SIZE':'Grow Size'};
const rowPart=r=>T(r._redPenPart||r._photoPart||r.part||(T(r.sizeLine).includes('|')?T(r.sizeLine).split('|')[0]:''));
const dateOnly=x=>/^\d{4}-\d{2}-\d{2}$/.test(T(x))?T(x):'';
function eligible(r){
 if(!r||r.wastage||r.deleted||r.archived||r._photoPlanOnly||r._cuttingPlanOnly||r._isPlan||/ORDER ONLY|PLAN TRANSCRIPTION|CUTTING PLAN INCOMPLETE|INCOMPLETE PLAN|TRIAL|CANCELLED|DELETED/i.test(T(r.entryType)))return false;
 return !!woKey(r.workNo)&&good(r.cutQty??r.qty);
}
function make(snapshot,workNo,options={}){
 const p=snapshot?.payload;
 if(!Number.isSafeInteger(Number(snapshot?.version))||Number(snapshot.version)<=0||!Array.isArray(p?.pending)||!Array.isArray(p?.cutting))throw Error('Verified Cloud snapshot unavailable.');
 const k=woKey(workNo),matches=p.pending.filter(o=>woKey(o.workNo)===k&&!o.archived&&!o.deleted);
 if(matches.length!==1)throw Error('Unique Work Order in Cloud required.');
 const o=matches[0];let rows=p.cutting.filter(r=>woKey(r.workNo)===k&&eligible(r));
 if(options.batch)rows=rows.filter(r=>T(r._batchCutId)===T(options.batch));
 if(options.photo)rows=rows.filter(r=>T(r._redPenFingerprint)===T(options.photo));
 if(options.date)rows=rows.filter(r=>T(r.date)===T(options.date));
 // Historical rows with a mismatched party are never borrowed.
 rows=rows.filter(r=>(!T(r.party)||N(r.party)===N(o.party))&&(!T(r.description)||!T(o.description)||N(r.description)===N(o.description)));
 if(!rows.length)throw Error('No matching saved cutting rows. Nothing printed.');
 const mapped=rows.map(r=>{const part=rowPart(r),dims=good(r.length)&&good(r.height??r.width)?Number(r.length)+' × '+Number(r.height??r.width):'VERIFY SIZE';
   return {part:part||'Unlabelled part',field:lookup[N(part).replace(/\s*\(PAPER ROW \d+\)$/, '')]||'',dims,qty:Number(r.cutQty??r.qty),srl:T(r.srlNo),date:T(r.date),operator:T(r.cuttingBy),meter:r._redPenPendingStock||r._physicalRollBalanceUnverified?'VERIFY':r._stockCalcMode==='PHYSICAL_METER_OPERATOR_VERIFIED'&&good(r._redPenUsedMtr)?Number(r._redPenUsedMtr).toFixed(3):'—',note:T(r.remark),close:r._rollCloseV1?'Closed':r._rollCloseRequested?'Marked, verify':''};});
 const dates=[...new Set(mapped.map(r=>r.date).filter(Boolean))].sort();
 const hasPlanSource=rows.some(r=>/PDF CUTTING PLAN|INSUFFICIENT LIVE BALANCE|VERIFICATION NEEDED|WIDTH AND METER VERIFICATION/i.test(T(r.remark)+' '+T(r.entryType)));
 let pending='';
 try{const b=root.CFM_PENDING_BALANCES?.assess(p)?.get(o);if(b&&!b.cutReview&&Number.isFinite(b.cutting))pending=String(b.cutting);}catch(_){}
 const spec=[o.description,o.description2].filter(Boolean).join(' | '),mic=[...new Set([...spec.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:MICRONS?|µM)\b/gi)].map(m=>m[1]))];
 return {workNo:k,party:T(o.party),product:spec,po:T(o.poNo),code:T(o.efpplCode||o.itemCode),buyer:T(o.buyerItemCode),drawing:T(o.drawingNo),orderQty:good(o.orderQty)?Number(o.orderQty):'',pending,cloth:T(o.cloth),micron:mic.length===1?mic[0]:'',dates,rows:mapped,hasPlanSource,version:Number(snapshot.version),selected:options.batch||options.photo?'Saved batch':options.date?'Saved date':'All saved cutting rows'};
}
const A4_PREVIEW_WIDTH=1062;
function fitScale(width){return Math.max(0.1,Math.min(1,(Number(width)-16)/A4_PREVIEW_WIDTH||0.1));}
function render(model,base,view='a4'){
 const logo=new URL('electra/eagle-brand.svg',base).href;
 const style='@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;margin:0;color:#17345b;background:white}article{margin:0 auto;border:1.4px solid #22446e;padding:6mm;page-break-after:always;max-width:281mm;break-inside:avoid}article:last-child{page-break-after:auto}.head{display:grid;grid-template-columns:1.2fr 1fr;gap:9px;align-items:center}.logo img{width:185px;max-height:54px;object-fit:contain;object-position:left center}.brand{font-weight:bold;letter-spacing:.6px}.doc{font-size:15px;font-weight:bold;text-transform:uppercase;margin-top:4px}.meta,.form,.detail{border-collapse:collapse;width:100%;table-layout:fixed;margin-top:6px}.meta td,.form td,.form th,.detail td,.detail th{border:1px solid #315b86;padding:5px;vertical-align:top;overflow-wrap:anywhere}.meta td{font-size:11px}.lbl{font-size:10px;color:#315b86;font-weight:bold}.val{color:#132a46;font-weight:600}.form th,.detail th{background:#e7eef6;font-size:10px;text-align:left}.form td{min-height:21px;padding:4px;font-size:10.5px}.form .n{font-weight:bold;white-space:normal}.form .value{font-weight:bold;white-space:normal}.detail{font-size:10px}.detail td{padding:4px}.sign{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;margin:14px 0 6px;font-size:11px}.sign div{border-top:1px solid #315b86;padding-top:4px}.note{font-size:10px;line-height:1.4;margin-top:5px}.page{float:right;font-size:10px}.chunk{margin-top:8px}@media screen{article{margin:12px auto}}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}article{margin:0}}';
 // The phone view is a separate, readable presentation of the exact same model.
 const compactStyle='.compact-preview{display:none}.a4-preview{display:block}@media screen{.compact-preview{max-width:740px;margin:0 auto;padding:12px;color:#17345b;background:#f3f7fa;font:14px/1.4 Arial,sans-serif;overflow-wrap:break-word;word-break:normal}.compact-preview h1{font-size:21px;margin:4px 0}.compact-preview h2{font-size:16px;margin:14px 0 7px}.compact-preview .preview-logo{width:150px;max-height:45px;object-fit:contain;object-position:left center}.compact-preview .record-summary,.compact-preview .cut-card{background:white;border:1px solid #cbd9e5;border-radius:10px;padding:12px;margin-bottom:9px}.compact-preview .record-summary p{margin:5px 0}.compact-preview .customer{font-size:19px;font-weight:700}.compact-preview .product-line{font-size:15px}.compact-preview .small-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:10px;margin-top:8px}.compact-preview .small-grid label{display:block;font-size:11px;font-weight:700;color:#47617d}.compact-preview .small-grid strong{display:block;font-size:15px;line-height:1.35}.compact-preview .part-title{font-size:15px;font-weight:700;margin:0 0 6px}.compact-preview .dimensions{font-size:22px;line-height:1.35;font-weight:700;color:#123b61;margin:0 0 6px}.compact-preview .whole-srl{white-space:normal;overflow-wrap:break-word;word-break:normal}.compact-preview .small-note{font-size:12px;color:#40586c;margin:9px 0}.compact-preview .whole-row{grid-column:1/-1}.compact-preview .review-note{border-left:4px solid #a76619;padding:7px 9px;background:#fff8e8;font-size:12px}.a4-preview article{min-width:1062px;width:1062px;max-width:none;margin:0 auto 10px;zoom:var(--cfm-a4-scale,1)}.a4-preview{overflow-x:auto}body[data-view=compact] .compact-preview{display:block}body[data-view=compact] .a4-preview{display:none}}@media screen and (max-width:700px){body[data-view=auto] .compact-preview{display:none}body[data-view=auto] .a4-preview{display:block}.compact-preview{padding:8px}.a4-preview article{margin:0 auto 8px;zoom:var(--cfm-a4-scale,.32)}}@media print{.compact-preview{display:none!important}.a4-preview{display:block!important;overflow:visible!important}.a4-preview article{min-width:0!important;width:auto!important;max-width:281mm!important;zoom:1!important}}';
 const info=(label,value,extra='')=>'<div class="'+esc(extra)+'"><label>'+esc(label)+'</label><strong>'+esc(T(value)||'—')+'</strong></div>';
 const compact='<section class="compact-preview" aria-label="Clear cutting preview"><div class="record-summary"><img class="preview-logo" src="'+esc(logo)+'" alt="Eagle"><h1>'+esc(model.workNo)+'</h1><div class="customer">'+esc(model.party||'Company VERIFY')+'</div><p class="product-line">'+esc(model.product||'Product VERIFY')+'</p><div class="small-grid">'+info('PO No.',model.po)+info('EFPPL / Item Code',model.code)+info('Ordered Nos.',model.orderQty)+info('Pending Cutting (Nos.)',model.pending)+info('Cloth / Micron',[model.cloth,model.micron?model.micron+' Micron':''].filter(Boolean).join(' · '))+info('Drawing No.',model.drawing)+info('Cutting Date',model.dates.join(', '),'whole-row')+'</div>'+(model.selected.includes('VERIFY')||model.hasPlanSource?'<p class="review-note">'+esc(model.selected)+(model.hasPlanSource?' · Plan / stock verification source; actual production not confirmed.':'')+'</p>':'')+'</div><h2>Actual cutting details · '+model.rows.length+' rows</h2>'+model.rows.map(r=>'<div class="cut-card"><p class="part-title">'+esc(r.part)+'</p><p class="dimensions">'+esc(r.dims)+(r.dims==='VERIFY SIZE'?'':' in')+'</p><div class="small-grid">'+info('Cutting PCS',r.qty)+info('Actual MTR',r.meter)+info('Cloth SRL',r.srl||'VERIFY','whole-row whole-srl')+info('Date',r.date)+info('Cut by',r.operator)+(r.close?info('Roll close',r.close,'whole-row'):'')+'</div></div>').join('')+'<p class="small-note">Cutting PCS are parts, not finished bags. Blank / VERIFY = data not confirmed. Print / Save PDF uses the original A4 measurement form.</p></section>';
 const pages=[];const batchSize=6;
 for(let offset=0;offset<model.rows.length;offset+=batchSize){
  const pageRows=model.rows.slice(offset,offset+batchSize),by=new Map();
  for(const row of pageRows){const key=row.field||'L × W';if(!by.has(key))by.set(key,[]);by.get(key).push(row);}
  const values=f=>by.get(f)||[];
  const cell=f=>{
   let rows=values(f);
   if(f==='Cloth')return '<td class="value">'+esc(model.cloth||'')+(model.micron?' · '+esc(model.micron)+' Micron':'')+'</td><td></td><td></td>';
   return '<td class="value">'+rows.map(r=>esc(r.dims)+(f==='L × W'&&!r.field?' *':'')).join('<br>')+'</td><td>'+rows.map(r=>esc(r.qty)).join('<br>')+'</td><td>'+rows.map(r=>esc(r.srl||'—')).join('<br>')+'</td>';
  };
  const form=Array.from({length:10},(_,i)=>'<tr><td class="n">'+(i+1)+'. '+esc(fields[i]+(fields[i]==='L × W'&&values('L × W').some(r=>!r.field)?' / other*':''))+'</td>'+cell(fields[i])+'<td class="n">'+(i+11)+'. '+esc(fields[i+10])+'</td>'+cell(fields[i+10])+'</tr>').join('');
  const meta=(k,v)=>'<span class="lbl">'+esc(k)+'</span> <span class="val">'+esc(v??'')+'</span>';
  pages.push('<article><div class="head"><div class="logo"><img src="'+esc(logo)+'" alt="Eagle"><div class="brand">EAGLE FILTRATION PRODUCT PVT. LTD.</div><div class="doc">Cutting Measurement Record</div></div><table class="meta"><tr><td>'+meta('Work Order No.',model.workNo)+'</td><td>'+meta('Drawing No.',model.drawing)+'</td></tr><tr><td colspan="2">'+meta('Date',model.dates.join(', '))+'</td></tr><tr><td>'+meta('Order Qty (Nos)',model.orderQty)+'</td><td>'+meta('Pending Cutting (Nos)',model.pending)+'</td></tr></table></div>'+
   '<table class="meta"><tr><td colspan="2">'+meta('Name of Customer',model.party)+'</td><td>'+meta('PO No.',model.po)+'</td></tr><tr><td colspan="2">'+meta('Type of Filter',model.product)+'</td><td>'+meta('EFPPL / Item Code',model.code)+'<br>'+meta('Buyer Item Code',model.buyer)+'</td></tr><tr><td>'+meta('Cutting Qty (part PCS)',model.rows.reduce((a,r)=>a+r.qty,0))+'</td><td>'+meta('Cloud Version',model.version)+'</td><td>'+meta('Record',model.selected)+'</td></tr></table>'+
   '<table class="form"><colgroup><col style="width:13%"><col style="width:16%"><col style="width:6%"><col style="width:15%"><col style="width:13%"><col style="width:16%"><col style="width:6%"><col style="width:15%"></colgroup><thead><tr><th>Part / Measurement</th><th>'+((model.hasPlanSource)?'Recorded Size (in)':'Actual Size (in)')+'</th><th>Nos.</th><th>Sr. No.</th><th>Part / Measurement</th><th>'+((model.hasPlanSource)?'Recorded Size (in)':'Actual Size (in)')+'</th><th>Nos.</th><th>Sr. No.</th></tr></thead><tbody>'+form+'</tbody></table>'+
   '<table class="detail"><colgroup><col style="width:12%"><col style="width:15%"><col style="width:16%"><col style="width:8%"><col style="width:8%"><col style="width:19%"><col style="width:12%"><col style="width:10%"></colgroup><thead><tr><th>Date</th><th>Actual part</th><th>Size L × W (in)</th><th>PCS</th><th>Actual MTR</th><th>Cloth SRL</th><th>Cut by</th><th>Roll Close</th></tr></thead><tbody>'+pageRows.map(r=>'<tr>'+[r.date,r.part,r.dims,r.qty,r.meter,r.srl||'VERIFY',r.operator,r.close].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+
   '<div class="note">Cutting PCS are parts, not finished bags. Blank fields are not measured. VERIFY = no confirmed dimension / actual meter / SRL. Dispatch and signatures require actual confirmation.'+(pageRows.some(r=>!r.field)?'<br>* L × W / other = recorded size without a mapped part column; see actual part below. No part assigned.':'')+(model.hasPlanSource?'<br>Plan / stock verification source present. Recorded dimensions are not proof of physical production.':'')+'</div><div class="sign"><div>Dispatch Through</div><div>Checked by</div><div>Production Manager Sign</div></div><span class="page">Page '+(offset/batchSize+1)+' of '+Math.ceil(model.rows.length/batchSize)+'</span></article>');
 }
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CFM Cutting Record '+esc(model.workNo)+'</title><style>'+style+compactStyle+'</style></head><body data-view="'+esc(['auto','compact','a4'].includes(view)?view:'auto')+'">'+compact+'<main class="a4-preview">'+pages.join('')+'</main></body></html>';
}
// Archive is regenerated from saved Cloud records; no duplicated stock/dispatch writes.
function archive(snapshot){
 const p=snapshot?.payload;
 if(!Number.isSafeInteger(Number(snapshot?.version))||Number(snapshot.version)<=0||!Array.isArray(p?.pending)||!Array.isArray(p?.cutting))throw Error('Verified Cloud snapshot unavailable.');
 const by=new Map(),groups=new Map();
 for(const o of p.pending){if(o?.archived||o?.deleted||!woKey(o?.workNo))continue;const k=woKey(o.workNo);if(!by.has(k))by.set(k,[]);by.get(k).push(o)}
 for(const r of p.cutting){if(!eligible(r))continue;const k=woKey(r.workNo),orders=by.get(k)||[],o=orders.length===1?orders[0]:null;
  const exact=o&&(!T(r.party)||N(r.party)===N(o.party))&&(!T(r.description)||!T(o.description)||N(r.description)===N(o.description));
  const party=exact?T(o.party):T(r.party),product=exact?[o.description,o.description2].filter(Boolean).join(' | '):T(r.description);
  const id=JSON.stringify(exact?[k,'matched']:[k,'history',N(party),N(product),N(r.poNo)]);
  if(!groups.has(id))groups.set(id,{id,workNo:k,party,product,exact:!!exact,code:exact?T(o.efpplCode||o.itemCode):T(r.itemCode),rows:[],order:exact?o:null});
  groups.get(id).rows.push(r);
 }
 const entries=[...groups.values()].sort((a,b)=>Number(b.workNo.replace('CFM-',''))-Number(a.workNo.replace('CFM-',''))||Number(b.exact)-Number(a.exact)||a.party.localeCompare(b.party));
 return {entries,parties:[...new Set(entries.map(e=>e.party).filter(Boolean))].sort((a,b)=>a.localeCompare(b)),workCount:new Set(entries.map(e=>e.workNo)).size,version:Number(snapshot.version)};
}
function archiveFilter(a,party,q){
 const needle=N(q),num=needle.match(/^(?:CFM[- ]?)?(\d+)$/);
 return a.entries.filter(e=>(!party||e.party===party)&&(!needle||(num?e.workNo==='CFM-'+Number(num[1]):N([e.workNo,e.party,e.product,e.code].join(' ')).includes(needle))));
}
function archiveModel(snapshot,id){
 const entry=archive(snapshot).entries.find(e=>e.id===id);if(!entry)throw Error('Cutting record changed. Refresh folder.');
 if(entry.exact){const m=make(snapshot,entry.workNo);m.selected=entry.rows.some(r=>/VERIFICATION|VERIFY/i.test(T(r.entryType)))?'Saved cutting history - VERIFY flagged rows':'Saved cutting history';return m}
 // A conflicting or missing order identity must not borrow the current order data.
 const unique=key=>{const values=[...new Set(entry.rows.map(r=>T(r[key])).filter(Boolean))];return values.length===1?values[0]:''};
 const o={workNo:entry.workNo,party:entry.party,description:entry.product,poNo:unique('poNo'),itemCode:unique('itemCode'),cloth:unique('cloth'),orderQty:unique('orderQty')};
 const m=make({version:snapshot.version,payload:{pending:[o],cutting:entry.rows}},entry.workNo);m.pending='';m.selected='Historical cutting record - VERIFY identity';return m;
}
root.CFM_CUTTING_COMPLETION_FORM={make,render,eligible,archive,archiveFilter,archiveModel,fitScale};
if(typeof document==='undefined')return;
let dlg,frame,model,docText,modeButton,previewMode;
const el=(n,t)=>{const x=document.createElement(n);if(t)x.textContent=t;return x;};
function ensure(){
 if(dlg)return;
 dlg=el('dialog');dlg.id='cfmCuttingCompletionForm';dlg.style.cssText='width:min(1120px,97vw);max-width:97vw;height:min(90vh,920px);max-height:90vh;padding:10px;border:1px solid #315b86;border-radius:12px;color:#17345b;flex-direction:column;box-sizing:border-box;overflow:hidden';const sheet=el('style');sheet.textContent='#cfmCuttingCompletionForm[open]{display:flex}#cfmCuttingCompletionForm button{white-space:nowrap} @media(max-width:700px){#cfmCuttingCompletionForm{padding:7px!important}#cfmCuttingCompletionForm button{font-size:13px!important;padding:8px 9px!important}}';document.head.append(sheet);
 const controls=el('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:7px';
 const title=el('strong','Cutting PDF');title.style.cssText='flex:1;min-width:90px;font-size:15px';
 modeButton=el('button','A4 view');modeButton.type='button';modeButton.className='btn';modeButton.onclick=()=>{previewMode=previewMode==='compact'?'a4':'compact';modeButton.textContent=previewMode==='compact'?'A4 view':'Clear view';if(model){docText=render(model,new URL('./',document.baseURI).href,previewMode);frame.srcdoc=docText;}};
 const print=el('button','Print / Save PDF');print.type='button';print.className='btn btn-primary';
 print.onclick=()=>{try{frame.contentWindow.focus();frame.contentWindow.print()}catch(e){alert('Print unavailable. Reopen from saved Cutting history.')}};
 const close=el('button','Close');close.type='button';close.className='btn';close.onclick=()=>dlg.close();
 frame=el('iframe');frame.title='Saved cutting measurement form preview';frame.addEventListener('load',fitPreview);frame.style.cssText='width:100%;flex:1;min-height:0;border:1px solid #cbd5e1;background:#fff;box-sizing:border-box';
 controls.append(title,modeButton,print,close);dlg.append(controls,frame);document.body.append(dlg);if(typeof ResizeObserver==='function')new ResizeObserver(fitPreview).observe(frame);root.addEventListener('resize',fitPreview);
}
function fitPreview(){try{if(frame?.clientWidth>0&&frame.contentDocument?.documentElement){frame.contentDocument.documentElement.style.setProperty('--cfm-a4-scale',String(fitScale(frame.clientWidth)));}}catch(_){}}
function present(snapshot,wo,opts){
 return showModel(make(snapshot,wo,opts));
}
function showModel(next){const base=new URL('./',document.baseURI).href;ensure();model=next;previewMode='a4';modeButton.textContent='Clear view';docText=render(next,base,previewMode);frame.srcdoc=docText;
 if(!dlg.open)dlg.showModal();fitPreview();
 return true;
}
async function fromHistory(wo){
 if(!T(wo))throw Error('Select Work Order first.');
 if(!root.navigator.onLine)throw Error('Connect to Cloud before preparing a saved cutting PDF.');
 const snap=await cloudFetch();return present(snap,wo);
}
root.CFM_CUTTING_COMPLETION_FORM.present=present;root.CFM_CUTTING_COMPLETION_FORM.fromHistory=fromHistory;
// Dashboard folder: search saved records, filter by company, and open one print-ready document.
let archiveCard,archiveData,archiveBusy=false,archiveRead=0;
function mountArchive(){
 if(archiveCard?.isConnected)return true;
 const anchor=document.getElementById('cfmFrontShortcuts'); if(!anchor)return false;
 archiveCard=el('section');archiveCard.id='cfmCuttingPdfFolder';archiveCard.style.cssText='margin:8px 12px;padding:12px;border:1px solid #cddce7;border-radius:12px;background:#fff;color:#172b40';
 const title=el('h3','📁 Cutting PDF Folder');title.style.margin='0 0 5px';
 const status=el('p','Open folder to load saved cutting records from Cloud.');status.id='cfmPdfFolderStatus';status.style.fontSize='12px';
 const details=el('details');details.append(el('summary','Company / Work Order / Product PDFs'));
 const bar=el('div');bar.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;align-items:center';
 const company=el('select');company.id='cfmPdfCompany';company.setAttribute('aria-label','Company dropdown');company.append(new Option('All companies',''));
 const search=el('input');search.type='search';search.id='cfmPdfSearch';search.placeholder='Work no, company, product, code';search.setAttribute('aria-label','Search work order, company or product');search.style.cssText='flex:1;min-width:140px;max-width:100%';
 const refresh=el('button','Refresh folder');refresh.type='button';refresh.onclick=loadArchive;
 const body=el('div');body.id='cfmPdfFolderBody';body.style.cssText='display:grid;gap:6px;max-height:440px;overflow:auto';
 company.onchange=search.oninput=paintArchive;details.ontoggle=()=>{if(details.open){if(!archiveData||Date.now()-archiveRead>60000)loadArchive();else paintArchive()}};
 bar.append(company,search,refresh);details.append(bar,body);archiveCard.append(title,status,details);anchor.after(archiveCard);
 const link=el('button','📁 Cutting PDFs');link.type='button';link.id='cfmPdfFolderShortcut';link.onclick=()=>{details.open=true;archiveCard.scrollIntoView({block:'start'})};anchor.prepend(link);
 return true;
}
async function loadArchive(){
 if(!mountArchive()||archiveBusy)return;archiveBusy=true;const status=archiveCard.querySelector('#cfmPdfFolderStatus');
 status.textContent='Checking saved Cloud cutting records…';
 try{if(!root.navigator.onLine)throw Error('Connect to Cloud to open folder.');
  const snap=await cloudFetch();archiveData=archive(snap);archiveRead=Date.now();
  const select=archiveCard.querySelector('#cfmPdfCompany'),prev=select.value;select.replaceChildren(new Option('All companies',''),...archiveData.parties.map(x=>new Option(x,x)));select.value=prev;if(select.selectedIndex<0)select.value='';
  status.textContent=archiveData.workCount+' work orders · '+archiveData.entries.length+' PDF records · Cloud v'+archiveData.version+' · Saved data, no extra entry';
  paintArchive();
 }catch(e){archiveData=null;status.textContent=T(e.message)||'Cloud unavailable';archiveCard.querySelector('#cfmPdfFolderBody').replaceChildren();}finally{archiveBusy=false}
}
function paintArchive(){
 if(!archiveData||!archiveCard?.isConnected)return;
 const body=archiveCard.querySelector('#cfmPdfFolderBody'),company=archiveCard.querySelector('#cfmPdfCompany').value,q=archiveCard.querySelector('#cfmPdfSearch').value;
 const hits=archiveFilter(archiveData,company,q);body.replaceChildren(el('small',hits.length+' matching PDF records'));
 for(const e of hits){
  const row=el('div');row.style.cssText='display:flex;gap:8px;align-items:center;border-bottom:1px solid #dde5ed;padding:7px 0';
  const info=el('div');info.style.cssText='flex:1;min-width:0;overflow-wrap:anywhere';info.append(el('strong',e.workNo+' · '+(e.party||'Company VERIFY')),el('div',e.product||'Product VERIFY'),el('small',e.rows.length+' saved cutting rows'+(e.exact?'':' · Historical identity VERIFY')));
  const b=el('button','Open PDF');b.type='button';b.onclick=async()=>{b.disabled=true;try{if(!root.navigator.onLine)throw Error('Connect to Cloud before opening PDF.');const fresh=await cloudFetch();showModel(archiveModel(fresh,e.id))}catch(err){alert(err.message||'PDF record unavailable. Refresh folder.')}finally{b.disabled=false}};
  row.append(info,b);body.append(row);
 }
}
root.addEventListener('cfm:pending-balances-updated',()=>{if(archiveCard?.querySelector('details')?.open&&!archiveBusy&&Date.now()-archiveRead>1500)loadArchive()});
const folderTimer=setInterval(()=>{if(mountArchive())clearInterval(folderTimer)},1000);
})(typeof window!=='undefined'?window:globalThis);

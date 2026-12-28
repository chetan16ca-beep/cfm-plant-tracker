/* Read-only, after-cutting Eagle measurement slip, from a freshly confirmed Cloud snapshot. */
(function(root){
'use strict';
const A=x=>Array.isArray(x)?x:[],T=x=>String(x??'').trim(),N=x=>T(x).toUpperCase().replace(/\s+/g,' ');
const woKey=x=>{const m=N(x).match(/^(?:CFM[- ]?)?(\d+)$/);return m?'CFM-'+Number(m[1]):N(x)};
const esc=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const good=x=>T(x)!==''&&Number.isFinite(Number(x))&&Number(x)>0;
const fields=['OD','ID','COL','Bottom','L × W','Filter','Finger Nos','Finger Size','Cone','Bottom Dia','Snap Ring','Rope','No. of Hole','Hook','Center Hole Size','Finger Hole Size','Top','Plate Thickness','Grow Size','Cloth'];
const lookup={'OD':'OD','ID':'ID','COL':'COL','COLLAR':'COL','BOTTOM':'Bottom','BOT':'Bottom','L X W':'L × W','L×W':'L × W','L × W':'L × W','FILTER':'Filter','FIL':'Filter','FILTER BODY':'Filter','DIWAL':'Filter','WALL':'Filter','FINGER NOS':'Finger Nos','FINGER SIZE':'Finger Size','FINGER':'Finger Size','CONE':'Cone','CONICAL':'Cone','BOTTOM DIA':'Bottom Dia','SNAP RING':'Snap Ring','ROPE':'Rope','NO. OF HOLE':'No. of Hole','HOOK':'Hook','CENTER HOLE SIZE':'Center Hole Size','FINGER HOLE SIZE':'Finger Hole Size','TOP':'Top','TOPLA':'Top','PLATE THICKNESS':'Plate Thickness','GROW SIZE':'Grow Size'};
const rowPart=r=>T(r._redPenPart||r._photoPart||r.part||(T(r.sizeLine).includes('|')?T(r.sizeLine).split('|')[0]:''));
const dateOnly=x=>/^\d{4}-\d{2}-\d{2}$/.test(T(x))?T(x):'';
function eligible(r){
 if(!r||r.wastage||r.deleted||r.archived||r._photoPlanOnly||r._cuttingPlanOnly||r._isPlan||/ORDER ONLY|PLAN TRANSCRIPTION|INCOMPLETE PLAN|TRIAL|CANCELLED|DELETED/i.test(T(r.entryType)))return false;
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
   return {part:part||'Unlabelled part',field:lookup[N(part)]||'',dims,qty:Number(r.cutQty??r.qty),srl:T(r.srlNo),date:T(r.date),operator:T(r.cuttingBy),meter:r._redPenPendingStock||r._physicalRollBalanceUnverified?'VERIFY':r._stockCalcMode==='PHYSICAL_METER_OPERATOR_VERIFIED'&&good(r._redPenUsedMtr)?Number(r._redPenUsedMtr).toFixed(3):'—',note:T(r.remark),close:r._rollCloseV1?'Closed':r._rollCloseRequested?'Marked, verify':''};});
 const dates=[...new Set(mapped.map(r=>r.date).filter(Boolean))].sort();
 let pending='';
 try{const b=root.CFM_PENDING_BALANCES?.assess(p)?.get(o);if(b&&!b.cutReview&&Number.isFinite(b.cutting))pending=String(b.cutting);}catch(_){}
 const spec=[o.description,o.description2].filter(Boolean).join(' | '),mic=[...new Set([...spec.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:MICRONS?|µM)\b/gi)].map(m=>m[1]))];
 return {workNo:k,party:T(o.party),product:spec,po:T(o.poNo),code:T(o.efpplCode||o.itemCode),buyer:T(o.buyerItemCode),drawing:T(o.drawingNo),orderQty:good(o.orderQty)?Number(o.orderQty):'',pending,cloth:T(o.cloth),micron:mic.length===1?mic[0]:'',dates,rows:mapped,version:Number(snapshot.version),selected:options.batch||options.photo?'Saved batch':options.date?'Saved date':'All saved cutting rows'};
}
function render(model,base){
 const logo=new URL('electra/eagle-brand.svg',base).href;
 const style='@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;margin:0;color:#17345b;background:white}article{margin:0 auto;border:1.4px solid #22446e;padding:6mm;page-break-after:always;max-width:281mm;break-inside:avoid}article:last-child{page-break-after:auto}.head{display:grid;grid-template-columns:1.2fr 1fr;gap:9px;align-items:center}.logo img{width:185px;max-height:54px;object-fit:contain;object-position:left center}.brand{font-weight:bold;letter-spacing:.6px}.doc{font-size:15px;font-weight:bold;text-transform:uppercase;margin-top:4px}.meta,.form,.detail{border-collapse:collapse;width:100%;table-layout:fixed;margin-top:6px}.meta td,.form td,.form th,.detail td,.detail th{border:1px solid #315b86;padding:5px;vertical-align:top;overflow-wrap:anywhere}.meta td{font-size:11px}.lbl{font-size:10px;color:#315b86;font-weight:bold}.val{color:#132a46;font-weight:600}.form th,.detail th{background:#e7eef6;font-size:10px;text-align:left}.form td{min-height:21px;padding:4px;font-size:10.5px}.form .n{font-weight:bold;white-space:normal}.form .value{font-weight:bold;white-space:normal}.detail{font-size:10px}.detail td{padding:4px}.sign{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;margin:14px 0 6px;font-size:11px}.sign div{border-top:1px solid #315b86;padding-top:4px}.note{font-size:10px;line-height:1.4;margin-top:5px}.page{float:right;font-size:10px}.chunk{margin-top:8px}@media screen{article{margin:12px auto}}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}article{margin:0}}';
 const pages=[];const batchSize=6;
 for(let offset=0;offset<model.rows.length;offset+=batchSize){
  const pageRows=model.rows.slice(offset,offset+batchSize),by=new Map();
  for(const row of pageRows){if(!row.field)continue;if(!by.has(row.field))by.set(row.field,[]);by.get(row.field).push(row);}
  const values=f=>by.get(f)||[];
  const cell=f=>{
   let rows=values(f);
   if(f==='Cloth')return '<td class="value">'+esc(model.cloth||'')+(model.micron?' · '+esc(model.micron)+' Micron':'')+'</td><td></td><td></td>';
   return '<td class="value">'+rows.map(r=>esc(r.dims)).join('<br>')+'</td><td>'+rows.map(r=>esc(r.qty)).join('<br>')+'</td><td>'+rows.map(r=>esc(r.srl||'—')).join('<br>')+'</td>';
  };
  const form=Array.from({length:10},(_,i)=>'<tr><td class="n">'+(i+1)+'. '+esc(fields[i])+'</td>'+cell(fields[i])+'<td class="n">'+(i+11)+'. '+esc(fields[i+10])+'</td>'+cell(fields[i+10])+'</tr>').join('');
  const meta=(k,v)=>'<span class="lbl">'+esc(k)+'</span> <span class="val">'+esc(v??'')+'</span>';
  pages.push('<article><div class="head"><div class="logo"><img src="'+esc(logo)+'" alt="Eagle"><div class="brand">EAGLE FILTRATION PRODUCT PVT. LTD.</div><div class="doc">Cutting Measurement Record</div></div><table class="meta"><tr><td>'+meta('Work Order No.',model.workNo)+'</td><td>'+meta('Drawing No.',model.drawing)+'</td></tr><tr><td colspan="2">'+meta('Date',model.dates.join(', '))+'</td></tr><tr><td>'+meta('Order Qty (Nos)',model.orderQty)+'</td><td>'+meta('Pending Cutting (Nos)',model.pending)+'</td></tr></table></div>'+
   '<table class="meta"><tr><td colspan="2">'+meta('Name of Customer',model.party)+'</td><td>'+meta('PO No.',model.po)+'</td></tr><tr><td colspan="2">'+meta('Type of Filter',model.product)+'</td><td>'+meta('EFPPL / Item Code',model.code)+'<br>'+meta('Buyer Item Code',model.buyer)+'</td></tr><tr><td>'+meta('Cutting Qty (part PCS)',model.rows.reduce((a,r)=>a+r.qty,0))+'</td><td>'+meta('Cloud Version',model.version)+'</td><td>'+meta('Record',model.selected)+'</td></tr></table>'+
   '<table class="form"><colgroup><col style="width:13%"><col style="width:16%"><col style="width:6%"><col style="width:15%"><col style="width:13%"><col style="width:16%"><col style="width:6%"><col style="width:15%"></colgroup><thead><tr><th>Part / Measurement</th><th>Actual Size (in)</th><th>Nos.</th><th>Sr. No.</th><th>Part / Measurement</th><th>Actual Size (in)</th><th>Nos.</th><th>Sr. No.</th></tr></thead><tbody>'+form+'</tbody></table>'+
   '<table class="detail"><colgroup><col style="width:12%"><col style="width:15%"><col style="width:16%"><col style="width:8%"><col style="width:8%"><col style="width:19%"><col style="width:12%"><col style="width:10%"></colgroup><thead><tr><th>Date</th><th>Actual part</th><th>Size L × W (in)</th><th>PCS</th><th>Actual MTR</th><th>Cloth SRL</th><th>Cut by</th><th>Roll Close</th></tr></thead><tbody>'+pageRows.map(r=>'<tr>'+[r.date,r.part,r.dims,r.qty,r.meter,r.srl||'VERIFY',r.operator,r.close].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+
   '<div class="note">Cutting PCS are parts, not finished bags. Blank fields are not measured. VERIFY = no confirmed dimension / actual meter / SRL. Dispatch and signatures require actual confirmation.</div><div class="sign"><div>Dispatch Through</div><div>Checked by</div><div>Production Manager Sign</div></div><span class="page">Page '+(offset/batchSize+1)+' of '+Math.ceil(model.rows.length/batchSize)+'</span></article>');
 }
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>CFM Cutting Record '+esc(model.workNo)+'</title><style>'+style+'</style></head><body>'+pages.join('')+'</body></html>';
}
root.CFM_CUTTING_COMPLETION_FORM={make,render,eligible};
if(typeof document==='undefined')return;
let dlg,frame,model,docText;
const el=(n,t)=>{const x=document.createElement(n);if(t)x.textContent=t;return x;};
function ensure(){
 if(dlg)return;
 dlg=el('dialog');dlg.id='cfmCuttingCompletionForm';dlg.style.cssText='width:min(1100px,96vw);max-width:96vw;height:min(90vh,920px);padding:12px;border:1px solid #315b86;border-radius:12px;color:#17345b';
 const controls=el('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:7px';
 const title=el('strong','Cutting updated · Eagle Measurement PDF');title.style.flex='1';
 const print=el('button','Print / Save PDF');print.type='button';print.className='btn btn-primary';
 print.onclick=()=>{try{frame.contentWindow.focus();frame.contentWindow.print()}catch(e){alert('Print unavailable. Reopen from saved Cutting history.')}};
 const close=el('button','Close');close.type='button';close.className='btn';close.onclick=()=>dlg.close();
 frame=el('iframe');frame.title='Saved cutting measurement form preview';frame.style.cssText='width:100%;height:calc(100% - 48px);border:1px solid #cbd5e1;background:#fff';
 controls.append(title,print,close);dlg.append(controls,frame);document.body.append(dlg);
}
function present(snapshot,wo,opts){
 const next=make(snapshot,wo,opts);const base=new URL('./',document.baseURI).href;ensure();model=next;docText=render(next,base);frame.srcdoc=docText;
 if(!dlg.open)dlg.showModal();
 return true;
}
async function fromHistory(wo){
 if(!T(wo))throw Error('Select Work Order first.');
 if(!root.navigator.onLine)throw Error('Connect to Cloud before preparing a saved cutting PDF.');
 const snap=await cloudFetch();return present(snap,wo);
}
root.CFM_CUTTING_COMPLETION_FORM.present=present;root.CFM_CUTTING_COMPLETION_FORM.fromHistory=fromHistory;
})(typeof window!=='undefined'?window:globalThis);

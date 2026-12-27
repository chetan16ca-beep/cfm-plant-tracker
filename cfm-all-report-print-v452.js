/* Read-only all-date report print center. Actual and reconstructed records never merged. */
(function(){
'use strict';
const $=id=>document.getElementById(id),A=x=>Array.isArray(x)?x:[],T=x=>String(x??''),E=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fields=(...keys)=>r=>keys.map(k=>r[k]??'');
const specs=[
 {id:'actual',name:'Daily Department Work — recorded entries',key:'departmentWork',date:r=>T(r.date),cols:['Date','Work Order','Company','Product / work','Department','Person','Given','Done','Pending','Supervisor','Remark'],cells:r=>[r.date,r.workNo,r.party,r.description||r.workDescription,r.department||r.process||r.stage,r.person||r.personName,r.givenQty??r.orderQty,r.doneQty,r.pendingQty,r.supervisor,r.remark],note:'Recorded department entries as saved. Blank fields were not supplied. Verify against source records before audit.'},
 {id:'person',name:'Daily Person Work — reconstructed / review only',key:'reconstructedPersonWork',date:r=>T(r.date),cols:['Date','Day','WO','Department','Sub-department','Person','Allocated Qty','Helper','Status'],cells:r=>[r.date,r.day,r.workNo,r.process,r.subDepartment,r.person,r.doneQty,r.isHelper?'Yes':'',r.status],note:'Reconstructed allocation and estimated dates, NOT verified attendance or actual production. Helper quantities are not extra production.'},
 {id:'batch',name:'Batch Report — reconstructed / review only',key:'reconstructedBatchReports',date:r=>T(r.cuttingDate||r.day1),cols:['Cutting date','WO','Company','Product','Order Qty','Day 1','Day 2','Day 3','Basis','Status'],cells:fields('cuttingDate','workNo','party','description','orderQty','day1','day2','day3','basis','status'),note:'Saved batch review summaries, not complete signed batch records. Estimated stage dates are not proof of completion.'},
 {id:'cutting',name:'Cutting Register — saved entries',key:'cutting',date:r=>T(r.date),cols:['Date','WO','Company','Product','Cloth','SRL','Width','Cut Qty','Order Qty','Entry Type','Remark'],cells:r=>[r.date,r.workNo,r.party,r.description,r.cloth,r.srlNo,r.plannedWidth??r.width,r.cutQty,r.orderQty,r.entryType,r.remark],note:'Saved cutting records, including migrated historical and order-only entries. Cut quantity is not necessarily completed bags or dispatch.'}
];
function selectRows(payload,s,from,to,unknown){return A(payload[s.key]).filter(r=>{const d=s.date(r);if(!d)return unknown;return (!from||d>=from)&&(!to||d<=to)}).sort((a,b)=>(s.date(a)||'9999').localeCompare(s.date(b)||'9999')||T(a.workNo).localeCompare(T(b.workNo),undefined,{numeric:true}))}
function render(snap,selected,from,to,unknown){
 const sections=specs.filter(s=>selected.includes(s.id)).map(s=>{
  const rows=selectRows(snap.payload,s,from,to,unknown),groups=new Map();
  for(const r of rows){const d=s.date(r)||'DATE NOT RECORDED';if(!groups.has(d))groups.set(d,[]);groups.get(d).push(r)}
  return '<section><h1>'+E(s.name)+'</h1><p class="note">'+E(s.note)+'</p><p>'+rows.length+' entries · '+[...groups.keys()].filter(x=>x!=='DATE NOT RECORDED').length+' dated days</p>'+
   ([...groups].map(([d,rs])=>'<h2>'+E(d)+' · '+rs.length+' entries</h2><table><thead><tr><th>#</th>'+s.cols.map(c=>'<th>'+E(c)+'</th>').join('')+'</tr></thead><tbody>'+rs.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+s.cells(r).map(c=>'<td>'+E(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table>').join('')||'<p>No matching entries.</p>')+'</section>';
 });
 return '<!doctype html><html><head><meta charset="utf-8"><title>CFM All Reports Print</title><style>@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{font:10px Arial;color:#111;background:white}header{border-bottom:2px solid #222;margin-bottom:12px;padding:6px 0}h1{font-size:18px;margin:9px 0}h2{font-size:12px;margin:12px 0 4px;break-after:avoid}p{margin:5px 0}section+section{break-before:page}table{width:100%;border-collapse:collapse;table-layout:auto}th,td{border:1px solid #999;padding:4px;vertical-align:top;overflow-wrap:anywhere}th{background:#eee;text-align:left}thead{display:table-header-group}tr{break-inside:avoid}.note{border:1px solid #555;padding:6px;font-weight:bold}button{padding:10px;margin:5px}@media print{.screen{display:none}}</style></head><body><div class="screen"><button onclick="window.print()">Print / Save PDF</button></div><header><strong style="font-size:17px">EAGLE FILTRATION PRODUCT PVT. LTD.</strong><p>CFM DEPARTMENT · PRODUCTION REPORT REGISTER</p><p>Period: '+E(from||'All dates')+' to '+E(to||'Latest')+' · Database version '+E(snap.version)+' · Snapshot '+E(snap.updated_at||'')+'</p><p>Undated entries: '+(unknown?'included separately':'excluded')+'</p></header>'+sections.join('')+'</body></html>';
}
let snap=null,busy=false;
function selected(){return specs.filter(s=>$('rp-'+s.id).checked).map(s=>s.id)}
function filters(){return {from:$('rpFrom').value,to:$('rpTo').value,unknown:$('rpUnknown').checked}}
function counts(){if(!snap)return;const f=filters();$('rpCounts').textContent=specs.filter(s=>selected().includes(s.id)).map(s=>s.name+': '+selectRows(snap.payload,s,f.from,f.to,f.unknown).length+' entries').join('\n')}
async function refresh(){if(busy)return;busy=true;snap=null;$('rpPrint').disabled=true;$('rpStatus').textContent='Loading latest database…';try{const s=await cloudFetch();if(!s||!validState(s.payload))throw Error('Live database not available');snap=s;counts();$('rpStatus').textContent='Live database loaded · v'+s.version;$('rpPrint').disabled=false}catch(e){$('rpStatus').textContent=e.message}finally{busy=false}}
function mount(){
 const host=$('cfm445Morning')||$('view-dashboard');if(!host||$('rpOpen'))return;
 const b=document.createElement('button');b.id='rpOpen';b.type='button';b.textContent='ALL REPORTS PRINT CENTER · Daily / Batch / Cutting';b.style.cssText='width:100%;padding:12px;margin:6px 0;background:#174b75;color:white;border:0;border-radius:8px;font-weight:bold';host.prepend(b);
 const d=document.createElement('dialog');d.id='rpDialog';d.style.cssText='width:min(95vw,650px);max-height:94dvh;overflow:auto;border:1px solid #abc;border-radius:10px;padding:15px;background:white;color:#17374d;font:14px Arial';
 d.innerHTML='<h2 style="margin:0 0 12px">All Reports Print Center</h2><p>Leave both dates empty for all saved dates. Select any reports or print all.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><label>From <input type="date" id="rpFrom"></label><label>To <input type="date" id="rpTo"></label></div><p><button id="rpAll" type="button">All Dates</button></p>'+specs.map(s=>'<label style="display:block;margin:12px 0"><input type="checkbox" id="rp-'+s.id+'" checked> '+E(s.name)+'</label>').join('')+'<label style="display:block;margin:12px 0"><input type="checkbox" id="rpUnknown" checked> Include undated entries separately</label><p id="rpCounts" style="white-space:pre-line"></p><p id="rpStatus" role="status"></p><button type="button" id="rpPrint" disabled>Open A4 Print / PDF</button> <button type="button" id="rpRefresh">Refresh</button> <button type="button" id="rpClose">Close</button>';
 document.body.append(d);b.onclick=()=>{if(!d.open)d.showModal();refresh()};$('rpClose').onclick=()=>d.close();$('rpRefresh').onclick=refresh;
 $('rpAll').onclick=()=>{$('rpFrom').value='';$('rpTo').value='';counts()};for(const id of ['rpFrom','rpTo','rpUnknown',...specs.map(s=>'rp-'+s.id)])$(id).onchange=counts;
 $('rpPrint').onclick=()=>{const f=filters(),ids=selected();if(!snap||!ids.length){$('rpStatus').textContent='Select at least one report';return}if(f.from&&f.to&&f.from>f.to){$('rpStatus').textContent='From date must be before To date';return}const w=window.open('','_blank');if(!w){$('rpStatus').textContent='Allow pop-ups to open print preview.';return}try{w.document.open();w.document.write(render(snap,ids,f.from,f.to,f.unknown));w.document.close();$('rpStatus').textContent='Print preview opened · use Print / Save PDF'}catch(e){w.close();$('rpStatus').textContent=e.message}};
}

/* Approved print chooser: keep original handlers and archived print destinations. */
function mountApprovedPrintChooser(){
 const dialog=$('cfmUnifiedPrintCenter'),main=dialog?.querySelector('main');
 if(!main||dialog.dataset.approvedChooser==='1')return !!main;
 const sections=main.querySelectorAll(':scope > section'),status=dialog.querySelector('#cfmPrintMenuStatus');
 if(sections.length<2||!status)return false;
 const prod=sections[0].querySelector('.cfmPrintGrid'),packing=sections[1].querySelector('.cfmPrintGrid');
 if(!prod||!packing)return false;
 const insertion=status.parentNode===main?status:null;
 const approved=document.createElement('div');approved.className='cfmPrintApprovedCaption';
 approved.innerHTML='<b>New / Current Prints</b><p>Choose a format to open its preview or print screen.</p>';
 const styles=document.createElement('style');styles.textContent='#cfmUnifiedPrintCenter .cfmPrintApprovedCaption{padding:8px 10px;background:#eef6f2;border:1px solid #c9ded5;border-radius:8px;margin:0 0 12px;color:#154b39}#cfmUnifiedPrintCenter .cfmPrintOld{margin-top:13px;border:1px solid #cbdad3;border-radius:8px;padding:8px 10px}#cfmUnifiedPrintCenter .cfmPrintOld summary{cursor:pointer;font-weight:750}#cfmUnifiedPrintCenter .cfmPrintOld .cfmPrintGrid{margin-top:8px}#cfmUnifiedPrintCenter .cfmPrintOld p{margin:6px 0}';
 dialog.prepend(styles);main.prepend(approved);
 const button=(action,label,note)=>{const b=document.createElement('button');b.type='button';b.dataset.approvedPrint=action;b.textContent=label;const detail=document.createElement('small');detail.textContent=note;b.append(detail);return b};
 prod.append(button('pending','Party-wise Pending Cutting','All parties · A4 cutting balance'));
 packing.append(button('packing-label','Packing Label · 4 × 4','Select WO / slip to preview the label'),button('srl','Store SRL Labels','Choose serials · 6 labels per A4'),button('saved-packing','Saved Packing Slip History','Find a saved slip and reprint the current format'));
 const support=document.createElement('section');support.innerHTML='<h3>Registers &amp; SOPs</h3><div class="cfmPrintGrid"></div>';
 const reports=packing.querySelector('[data-print-action="reports"]');
 if(reports){reports.removeAttribute('data-print-action');reports.dataset.approvedPrint='current-registers';reports.innerHTML='Daily &amp; Cutting Registers<small>Recorded entries · select date range</small>';support.querySelector('.cfmPrintGrid').append(reports);}
 support.querySelector('.cfmPrintGrid').append(button('cleaning','Daily Cleaning SOP','Open the existing cleaning checklist prints'));
 main.insertBefore(support,insertion);
 const legacy=document.createElement('details');legacy.className='cfmPrintOld';legacy.innerHTML='<summary>Old Prints</summary><p>Previous print layouts and historical reprints. Review-only reports are not production proof.</p><div class="cfmPrintGrid"></div>';
 legacy.querySelector('.cfmPrintGrid').append(button('old-screen','Original Print Screen','All previous print shortcuts and formats'),button('old-registers','Reconstructed Reports','Daily Person / Batch · review only'),button('batch','Saved Batch Review','Historical batch lookup · choose WO before printing'),button('old-packing','Old Packing Slip Reprints','Local saved slips · reprint without dispatching'));
 main.insertBefore(legacy,insertion);
 dialog.addEventListener('close',()=>{legacy.open=false});
 const get=selector=>{const el=document.querySelector(selector);if(!el)throw Error('Print tool is still loading. Try again.');return el};
 const go=key=>{if(typeof window.showView==='function')window.showView(key);else get('#nav [data-view="'+key+'"]').click()};
 const closeAnd=fn=>{dialog.close();fn()};
 function registerSet(ids){
  const launcher=get('#rpOpen');
  for(const s of specs){const inp=$('rp-'+s.id);if(inp)inp.checked=ids.includes(s.id);}
  closeAnd(()=>launcher.click());
 }
 dialog.addEventListener('click',e=>{
  const action=e.target.closest('[data-approved-print]')?.dataset.approvedPrint;if(!action)return;
  status.textContent='';
  try{
   if(action==='current-registers'){registerSet(['actual','cutting']);return;}
   if(action==='old-registers'){registerSet(['person','batch']);return;}
   if(action==='old-screen'){closeAnd(()=>go('print'));return;}
   if(action==='pending'){
    const target=get('#cfm400PrintAll');
    if(target.disabled)throw Error('Pending Cutting has not loaded verified quantities yet.');
    closeAnd(()=>target.click());return;
   }
   if(action==='packing-label'){
    const target=get('#packSlipOpen');closeAnd(()=>{target.click();requestAnimationFrame(()=>$('cfmPackingLabelPreviewV404')?.focus({preventScroll:false}));});return;
   }
   if(action==='srl'){
    const target=document.querySelector('[data-front-shortcut="srlLabel"]');
    closeAnd(()=>{if(target)target.click();else go('store')});return;
   }
   if(action==='cleaning'){
    if(typeof window.cfmOpenCleaningSopToday!=='function')throw Error('Cleaning SOPs are still loading. Try again.');
    closeAnd(()=>window.cfmOpenCleaningSopToday());return;
   }
   if(action==='batch'){
    let outer;
    try{outer=window.parent.document.getElementById('cfmResultOpen')}catch(_){}
    if(!outer)throw Error('Saved Batch Review is still loading. Try again.');
    closeAnd(()=>outer.click());return;
   }
   const dest=action==='old-packing'?'#cfm402OldHistoryButton':action==='saved-packing'?'#cfm418DashboardOpen':'';
   if(dest){const target=get(dest);closeAnd(()=>target.click());}
  }catch(err){status.textContent=err.message;}
 });
 dialog.dataset.approvedChooser='1';
 return true;
}

window.CFM_REPORT_PRINT_V452={specs,selectRows,render,mountApprovedPrintChooser};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();let n=0;const timer=setInterval(()=>{mount();if(($('rpOpen')&&mountApprovedPrintChooser())||++n>120)clearInterval(timer)},500);
})();
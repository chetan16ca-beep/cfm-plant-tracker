/* V445 Morning Control: read-only live database dashboard. No production writes. */
(function(){
'use strict';
const $=id=>document.getElementById(id),T=x=>String(x??'').trim(),N=x=>T(x).toUpperCase(),A=x=>Array.isArray(x)?x:[],E=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function productDetails(r){
 const description=T(r.description),spec=T(r.description2||r.specification);
 const source=[description,spec].filter(Boolean).join(' ');
 // Extract only explicitly labelled micron / pore size, not an arbitrary number in a code.
 const micron=T(r.micron)||source.match(/(?:pore\s*size|micron)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(?:microns?|[µμ]m?)?/i)?.[1]||source.match(/(\d+(?:\.\d+)?)\s*(?:microns?\b|[µμ]m?)/i)?.[1]||'';
 const size=T(r.size||r.productSize)||source.match(/(?:\bCF\s*BAG\b|\bCF[-\s]*)(?:\s*[-/]\s*|\s*)(\d+(?:\.\d+)?)\s*(?:"|″|”|inch\b)/i)?.[1]||source.match(/(\d+(?:\.\d+)?)\s*(?:"|″|”|inch\b)\s*CF\s*BAG\b/i)?.[1]||'';
 const code=T(r.itemCode||r.efpplCode);
 return {description,spec,micron,size: T(r.size||r.productSize)|| (size?size+' inch':''),cloth:T(r.cloth),width:T(r.width),code:/^EFPPL[- ]/i.test(code)?code:T(r.efpplCode)||T(window.CFM_EFPPL?.codeForRow?.(r)?.code)||'',buyerCode:T(r.buyerItemCode||r.partyProductCode),measurement:T(r.measurementAuto)};
}
function productCell(r){
 const d=productDetails(r),field=(label,v)=>'<div class="cfm446Field"><span>'+label+'</span> '+E(v||'Not recorded')+'</div>';
 return '<div class="cfm446Product">'+E(d.description||'Not recorded')+'</div>'+field('EFPPL Code',d.code)+field('Specification',d.spec)+field('Size',d.size)+field('Micron',d.micron)+field('Cloth quality',d.cloth)+field('Roll width (inch)',d.width)+(d.buyerCode?field('Buyer item code',d.buyerCode):'')+(d.measurement?'<details><summary>Recorded measurements</summary><div style="white-space:pre-wrap">'+E(d.measurement)+'</div></details>':'');
}
const depts=['Cutting','Stitching','Packing','Delivery'];
const key=wo=>N(wo).replace(/^CFM[- ]*(?=\d)/,'');
function readProgress(records){
 const totals=new Map(),seen=new Set();
 for(const rec of records){
  if(!depts.includes(rec.department)||!Array.isArray(rec.plan))continue;
  for(const row of rec.plan){
   if(!Array.isArray(row)||!key(row[0]))continue;
   const id=key(row[0]),ref=rec.plan_date+'|'+rec.department+'|'+id;
   const done=Number(row[5]??0),prior=totals.get(id)||{};
   if(seen.has(ref)||!Number.isSafeInteger(done)||done<0)prior[rec.department]=null;
   else if(prior[rec.department]!==null)prior[rec.department]=(prior[rec.department]||0)+done;
   seen.add(ref);totals.set(id,prior);
  }
 }
 return totals;
}
function progressOf(r,progress){
 if(!progress)return null;
 const row=progress.get(key(r.workNo))||{},order=Number(r.orderQty),cut=Math.max(Number(r.cutQty||0),row.Cutting??0);
 const values=[row.Cutting===null?null:cut,...['Stitching','Packing','Delivery'].map(d=>row[d]===undefined?0:row[d])];
 const [c,st,pk,d]=values.map(v=>Number.isSafeInteger(order)&&Number.isSafeInteger(v)&&v>=0&&v<=order?v:null);
 return {c,st,pk,d,left:d===null?null:order-d,missingStitch:st!==null&&pk!==null&&pk>st,packingReview:d!==null&&pk!==null&&d>pk};
}
async function loadProgress(signal){
 const ds=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
 const day=ds.year+'-'+ds.month+'-'+ds.day,records=[];
 for(let offset=0;;offset+=200){
  const params=new URLSearchParams({select:'plan_date,department,plan',plan_date:'lte.'+day,order:'plan_date.asc,department.asc',limit:'200',offset:String(offset)});
  const r=await fetch(CLOUD_URL+'/rest/v1/cfm_department_daily_plans?'+params,{headers:cloudHeaders(),cache:'no-store',signal});
  if(!r.ok)throw Error('Department plan '+r.status);
  const page=await r.json();if(!Array.isArray(page))throw Error('Invalid department plan');
  records.push(...page);if(page.length<200)return readProgress(records);
 }
}
function stageCell(stage){
 if(!stage)return '<small>Production plan unavailable</small>';
 const v=n=>n===null?'Review':E(n);
 const st=stage.missingStitch?'Review':v(stage.st);
 return '<small style="display:block;white-space:nowrap">Cut '+v(stage.c)+' · Stitch '+st+'<br>Pack '+v(stage.pk)+' · Delivery Plan '+v(stage.d)+'<br><b>Delivery Left '+v(stage.left)+'</b>'+(stage.packingReview?'<br>Packing needs review':'')+'</small>';
}
function calculate(p,progress=null){
 const rows=[],seen=new Set();
 for(const r of A(p.pending)){
  if(r.archived||['ARCHIVED','CANCELLED','CANCELED'].includes(N(r.status)))continue;
  const id=key(r.workNo),order=Number(r.orderQty),stage=progressOf(r,progress),cut=stage?.c??Number(r.cutQty||0);
  if(!id||seen.has(id)||!Number.isSafeInteger(order)||order<1||!Number.isFinite(cut)||cut<0||cut>order){rows.push({r,review:'Invalid or duplicate WO / quantity',cutPending:null,dispatchPending:null,bill:null,challan:null});continue}seen.add(id);
  const closed=N(r.status)==='DISPATCHED'||!!r.dispatchDoneAt;
  const cutPending=closed?0:(r.cutEntryPending||stage?.c===null)?null:Math.max(0,order-cut);
  let dispatchPending=null,actual=null,bill=null,challan=null,review=[];
  if(cutPending===null)review.push('Cutting quantity needs review');
  try{
   const d=window.CFM_BILL_DISPATCH_LEDGER.summarize(r,A(p.packingSlips));
   const ambiguous=d.needsLegacyReview||(!d.manualVerified&&!d.confirmedDispatchQty&&(r.deliveredMaterial||r.dispatchDate||Number(r.dispatchQty)>0));
   if(ambiguous||closed&&d.balanceQty>0)review.push('Legacy dispatch needs verification');
   else{dispatchPending=d.balanceQty;actual=d.confirmedDispatchQty}
  }catch(e){review.push(e.message)}
  for(const type of ['BILL','CHALLAN']){
   const status=N(r[type==='BILL'?'billStatus':'challanStatus']);
   if(status==='NOT REQUIRED'||status==='DONE'){if(type==='BILL')bill=0;else challan=0;continue}
   // Do not assume both documents are required, or present all historic work as new requests.
   if(closed||dispatchPending===0)continue;
   try{
    const s=window.CFM_ADV_BILL_V444.summary(p,r,type);
    if(s.legacy)review.push(type+' request history needs verification');
    else if(type==='BILL')bill=s.remaining;else challan=s.remaining;
   }catch(e){review.push(type+' request review')}
  }
  rows.push({r,order,stage,cutPending,actual,dispatchPending,bill,challan,review:[...new Set(review)].join('; ')});
 }
 const totals={cutWO:0,cutQty:0,dispatchWO:0,dispatchQty:0,billWO:0,billQty:0,challanWO:0,challanQty:0,review:0};
 for(const x of rows){for(const [k,f] of [['cut','cutPending'],['dispatch','dispatchPending'],['bill','bill'],['challan','challan']])if(x[f]>0){totals[k+'WO']++;totals[k+'Qty']+=x[f]}if(x.review)totals.review++}
 return {rows,totals};
}
let data=null,busy=false,lastRead=null,filter='DISPATCH',showAll=false;
function render(){
 const root=$('cfm445Morning');if(!root||!data)return;
 const {rows,totals:t}=data;
 const metrics=[['CUTTING PENDING',t.cutWO,t.cutQty,'CUT'],['DISPATCH PENDING',t.dispatchWO,t.dispatchQty,'DISPATCH'],['BILL REQUEST BAL.',t.billWO,t.billQty,'BILL'],['CHALLAN REQUEST BAL.',t.challanWO,t.challanQty,'CHALLAN']];
 $('cfm445Metrics').innerHTML=metrics.map(([label,wo,qty,k])=>'<button type="button" data-filter="'+k+'" aria-pressed="'+(filter===k)+'"><small>'+label+'</small><strong>'+qty+' <small>Nos.</small></strong><span>'+wo+' Work Orders</span></button>').join('');
 $('cfm445Review').textContent=t.review+' WO require verification';$('cfm445Review').hidden=!t.review;
 const q=N($('cfm445Search').value),match=x=>filter==='CUT'?x.cutPending>0:filter==='DISPATCH'?x.dispatchPending>0:filter==='BILL'?x.bill>0:filter==='CHALLAN'?x.challan>0:filter==='REVIEW'?!!x.review:filter==='PRODUCTION'?Number.isSafeInteger(x.order):x.cutPending>0||x.dispatchPending>0||x.bill>0||x.challan>0||!!x.review;
 const filtered=rows.filter(match).filter(x=>!q||N([x.r.workNo,x.r.party,x.r.poNo,x.r.description,x.r.description2,x.r.cloth,x.r.itemCode,x.r.efpplCode].join(' ')).includes(q)).sort((a,b)=>T(a.r.deliveryDate||'9999').localeCompare(T(b.r.deliveryDate||'9999'))||T(a.r.workNo).localeCompare(T(b.r.workNo),undefined,{numeric:true}));
 const visible=showAll?filtered:filtered.slice(0,10),val=x=>x===null||x===undefined?'VERIFY':E(x);
 $('cfm445Rows').innerHTML=visible.map(x=>'<tr><td><b>'+E(x.r.workNo)+'</b><br>'+E(x.r.party)+'<br><small>PO: '+E(x.r.poNo||'Awaited')+'</small></td><td>'+productCell(x.r)+'</td><td>'+'<b>'+val(x.order)+'</b>'+stageCell(x.stage)+'</td><td>'+val(x.cutPending)+'</td><td>'+val(x.actual)+'</td><td><b>'+val(x.dispatchPending)+'</b></td><td>'+val(x.bill)+'</td><td>'+val(x.challan)+'</td><td>'+E(x.r.deliveryDate||'—')+(x.review?'<br><small>'+E(x.review)+'</small>':'')+'</td></tr>').join('')||'<tr><td colspan="9">No matching pending work.</td></tr>';
 $('cfm445Count').textContent=visible.length+' / '+filtered.length+' Work Orders';
 $('cfm445All').hidden=filtered.length<=10;$('cfm445All').textContent=showAll?'Show first 10':'Show all '+filtered.length;
 $('cfm445Filter').value=filter;
}
async function refresh(){
 if(busy||document.hidden)return;busy=true;const status=$('cfm445Status');if(!status){busy=false;return}
 status.textContent=lastRead?'Refreshing · previous result '+lastRead:'Reading live database…';
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000);
 try{const [s,progress]=await Promise.all([cloudFetch(ctrl.signal),loadProgress(ctrl.signal).catch(()=>null)]);if(!s||!validState(s.payload))throw Error('Invalid Cloud snapshot');data=calculate(s.payload,progress);lastRead=new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});render();status.textContent='LIVE • '+lastRead+' IST · V'+s.version+(progress?'':' · Production plan unavailable')}catch(e){status.textContent='Cloud read failed'+(lastRead?' · STALE: '+lastRead:'')+' · Refresh to retry';if(!lastRead)$('cfm445Rows').innerHTML='<tr><td colspan="9">Live figures unavailable.</td></tr>'}finally{clearTimeout(timer);busy=false}
}
function mountFinalHome(host){
 if($('cfmFinalFront'))return;
 const style=document.createElement('style');style.id='cfmFinalHomeStyle';style.textContent="#view-dashboard.cfmFinalHome.active{display:flex!important;flex-direction:column;gap:9px}\n#view-dashboard.cfmFinalHome #cfmFinalFront{order:-1000;margin:0!important;background:#fff;border:1px solid #cfdae1;border-radius:15px;box-shadow:0 8px 30px #18334613;overflow:hidden;display:block!important;color:#203746}\n#cfmFinalFront .cfmHomeTitle{background:#12394b;color:white;padding:clamp(14px,2vw,24px);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}\n#cfmFinalFront .cfmHomeTitle h2{margin:3px 0 0!important;color:white!important;font-size:clamp(22px,3vw,31px)!important;line-height:1.12}\n#cfmFinalFront .cfmHomeTitle small{color:#cae4ed;letter-spacing:.12em;font-weight:800}\n#cfmFinalFront .cfmHomeTitle button{border:1px solid #8db3c3;background:#20495b;color:#fff;border-radius:7px;padding:8px 10px;cursor:pointer}\n#cfmFinalFront .cfmHomeTabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:9px;background:#ecf3f6}\n#cfmFinalFront .cfmHomeTabs button{min-height:40px;border:1px solid #becfd8;border-radius:8px;background:#fff;color:#183d4b;font-weight:750;padding:5px;cursor:pointer}\n#cfmFinalFront .cfmHomeTabs button[aria-pressed=true]{background:#11685f;color:#fff;border-color:#11685f}\n#cfmFinalFront .cfmHomePane{padding:12px 14px 16px}\n#cfmFinalFront [hidden]{display:none!important}\n#cfmFinalFront .cfmHomePane h3{font-size:17px;margin:0 0 5px;color:#184052}\n#cfmFinalFront .cfmHomePane p{margin:3px 0 9px;font-size:13px}\n#cfmFinalFront .cfmHomeGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:9px 0}\n#cfmFinalFront .cfmHomeGrid a{display:block;min-height:58px;border:1px solid #c9dddd;border-radius:9px;padding:9px;color:#174b49!important;background:#f1f8f7;text-decoration:none;font-size:12px}\n#cfmFinalFront .cfmHomeGrid a b{display:block;font-size:15px;margin-bottom:2px}\n#view-dashboard.cfmFinalHome[data-cfm-mode=work]>:not(#cfmFinalFront),#view-dashboard.cfmFinalHome[data-cfm-mode=production]>:not(#cfmFinalFront):not(#cfm445Morning),#view-dashboard.cfmFinalHome[data-cfm-mode=dispatch]>:not(#cfmFinalFront):not(#mdPanel),#view-dashboard.cfmFinalHome[data-cfm-mode=tools]>:is(#mdPanel,#cfm445Morning){display:none!important}\n#view-dashboard.cfmFinalHome #cfm445Start{display:none!important}\n#cfmFinalFront .cfmQuickTools{margin:12px 0 0;padding:12px 0 3px;border-top:1px solid #d8e6e8}#cfmFinalFront .cfmDailyTools{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}#cfmFinalFront .cfmDailyTools button{cursor:pointer;text-align:left;border:1px solid #c9dce6;background:#f2f7fa;color:#173c51;border-radius:9px;font:inherit;min-height:50px;padding:7px 9px}#cfmFinalFront .cfmDailyTools b,#cfmFinalFront .cfmDailyTools small{display:block}#cfmFinalFront .cfmDailyTools small{margin-top:2px;color:#436170;font-size:11px}#cfmDailyToolStatus:empty{display:none}@media(max-width:620px){#cfmFinalFront .cfmDailyTools{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:620px){#cfmFinalFront .cfmHomeTabs,#cfmFinalFront .cfmHomeGrid{grid-template-columns:repeat(2,minmax(0,1fr))}#cfmFinalFront .cfmHomePane{padding:10px}#cfmFinalFront .cfmHomeTitle{padding:12px}}\n";document.head.append(style);
 const root=document.createElement('section');root.id='cfmFinalFront';root.innerHTML="<div class=\"cfmHomeTitle\"><div><small>EAGLE FILTRATION · CFM PLANT</small><h2>Production Dashboard</h2></div><button type=\"button\" id=\"cfmHomeSync\">Safe Sync Check</button></div>\n<nav class=\"cfmHomeTabs\" aria-label=\"Dashboard sections\">\n<button type=\"button\" data-cfm-open=\"work\" aria-pressed=\"true\">Daily Work</button>\n<button type=\"button\" data-cfm-open=\"production\" aria-pressed=\"false\">Production Status</button>\n<button type=\"button\" data-cfm-open=\"dispatch\" aria-pressed=\"false\">Actual Dispatch</button>\n<button type=\"button\" data-cfm-open=\"tools\" aria-pressed=\"false\">Reports &amp; Tools</button>\n</nav><div class=\"cfmHomePane\" data-cfm-pane=\"work\"><h3>Start today’s work</h3><p>Open a department, enter today’s total done for one WO and save once.</p>\n<div class=\"cfmHomeGrid\"><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Cutting\"><b>01 Cutting</b>Cutting plan &amp; balance</a><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Stitching\"><b>02 Stitching</b>Cut sets ready to stitch</a><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Packing\"><b>03 Packing</b>Packing queue</a><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Delivery\"><b>04 Delivery Plan</b>Planning, not confirmed dispatch</a></div>\n<section class=\"cfmQuickTools\"><h3>Daily Tools</h3><div class=\"cfmDailyTools\" aria-label=\"Daily tools\"><button type=\"button\" data-cfm-tool=\"bill\"><b>Bill / Challan</b><small>Open request form</small></button><button type=\"button\" data-cfm-tool=\"cut\"><b>Cutting Entry</b><small>Add actual cutting</small></button><button type=\"button\" data-cfm-tool=\"pack\"><b>Packing Slip</b><small>Open slip form</small></button><button type=\"button\" data-cfm-tool=\"label\"><b>Eagle Label</b><small>Open bag label</small></button></div><p id=\"cfmDailyToolStatus\" role=\"status\" aria-live=\"polite\"></p></section>\n<p><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Cutting#cfmShiftReview\">5 PM Shift Review</a> · Use the current production records for Thread Cutting, Gun Finishing and labelling.</p></div>\n<div class=\"cfmHomePane\" data-cfm-pane=\"production\" hidden><h3>Production Status</h3><p>Cut, Stitch, Pack and Delivery Plan per WO. Delivery Plan balance is separate from what has actually shipped.</p></div>\n<div class=\"cfmHomePane\" data-cfm-pane=\"dispatch\" hidden><h3>Actual Dispatch</h3><p>Sent and Balance below are based on confirmed dispatch records only. Pencil-sheet Delivery Plan quantities do not mark goods as sent.</p></div>\n<div class=\"cfmHomePane\" data-cfm-pane=\"tools\" hidden><h3>Reports &amp; Tools</h3><p>Existing reports, checklists and maintenance tools are available below. No records were removed.</p></div>";
 const tabs=Array.from(root.querySelectorAll('[data-cfm-open]')),panes=Array.from(root.querySelectorAll('[data-cfm-pane]'));
 const toolLabels={bill:'Bill / Challan',cut:'Cutting Entry',pack:'Packing Slip',label:'Eagle Label'};
 const report=(message)=>{root.querySelector('#cfmDailyToolStatus').textContent=message;};
 const openView=(view)=>{
  if(typeof window.showView==='function')window.showView(view);
  else {
   const nav=document.querySelector('#nav button[data-view="'+view+'"]');
   if(!nav)throw Error('ERP is still loading.');
   nav.click();
  }
  if(!$('view-'+view)?.classList.contains('active'))throw Error('ERP is still loading.');
 };
 const clickTool=(item)=>{
  if(!item)throw Error('ERP is still loading.');
  item.click();
 };
 root.querySelector('.cfmDailyTools').addEventListener('click',e=>{
  const action=e.target.closest('[data-cfm-tool]')?.dataset.cfmTool;
  if(!action)return;
  report('');
  try{
   if(action==='bill'){
    openView('docs');
    const form=$('billRequestPreview')?.closest('.bill-request-panel');
    if(!form)throw Error('Bill / Challan form not ready.');
    requestAnimationFrame(()=>form.scrollIntoView({block:'start'}));
   }else if(action==='cut'){
    openView('cutting');
    clickTool($('view-cutting')?.querySelector('[onclick="openCuttingForm()"]'));
   }else if(action==='pack'){
    clickTool($('packSlipOpen'));
   }else if(action==='label'){
    clickTool($('woLabelLaunch'));
   }
  }catch(err){report(toolLabels[action]+': '+err.message+' Try again in a moment.');}
 });

 const open=mode=>{
  if(!tabs.some(x=>x.dataset.cfmOpen===mode))return;
  host.dataset.cfmMode=mode;
  tabs.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.cfmOpen===mode)));
  panes.forEach(x=>x.hidden=x.dataset.cfmPane!==mode);
  if(mode==='production'){
   const filter=$('cfm445Filter');
   if(filter&&filter.value!=='PRODUCTION'){filter.value='PRODUCTION';filter.dispatchEvent(new Event('change'));}
   if($('cfm445Morning'))void refresh();
  }
 };
 tabs.forEach(b=>b.addEventListener('click',()=>open(b.dataset.cfmOpen)));
 root.querySelector('#cfmHomeSync').addEventListener('click',()=>{
  if(typeof window.CFM_SYNC_REVIEW_V427?.open==='function')window.CFM_SYNC_REVIEW_V427.open();
  else {open('tools');$('cfmSync427Open')?.click();}
 });
 host.classList.add('cfmFinalHome');host.prepend(root);open('work');
}
function mount(){
 const host=$('view-dashboard');if(!host||$('cfm445Morning'))return;
 const root=document.createElement('section');root.id='cfm445Morning';
 root.innerHTML='<style>#cfm445Morning{border:1px solid #b8cedd;border-radius:10px;padding:9px;margin:8px 0;background:#fff;color:#183b53;font:13px system-ui}#cfm445Morning *{box-sizing:border-box}#cfm445Morning button,#cfm445Morning select,#cfm445Morning input{border:1px solid #a9bdcc;border-radius:6px;padding:7px;background:white;color:#183b53;font:inherit}#cfm445Metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:8px 0}#cfm445Metrics button{text-align:left;padding:8px}#cfm445Metrics button[aria-pressed=true]{border:2px solid #17618a;background:#eef7fc}#cfm445Metrics strong,#cfm445Metrics span{display:block}#cfm445Metrics strong{font-size:22px;color:#174b75}#cfm445Metrics small{font-size:10px}#cfm445Morning table{width:100%;border-collapse:collapse;font-size:12px;min-width:840px}#cfm445Morning th,#cfm445Morning td{border:1px solid #ccdbe5;padding:6px;text-align:left;vertical-align:top}#cfm445Morning th{background:#eaf2f7;position:sticky;top:0}#cfm445Morning .cfm446Product{font-weight:750;min-width:225px;overflow-wrap:anywhere;margin-bottom:4px}#cfm445Morning .cfm446Field{font-size:11px;border-top:1px solid #e0e8ee;padding:2px 0;overflow-wrap:anywhere}#cfm445Morning .cfm446Field span{font-weight:700;color:#486779}#cfm445Morning small{color:#486779}#cfm445Morning .cfm445Controls{display:flex;flex-wrap:wrap;gap:5px;align-items:center}</style><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">DAILY PENDING CONTROL</b><button type="button" id="cfm445Refresh">Refresh</button></div><small id="cfm445Status">Reading live database…</small><div id="cfm445Metrics"></div><button type="button" id="cfm445Review" hidden></button><div class="cfm445Controls"><select id="cfm445Filter"><option value="DISPATCH">Dispatch Pending</option><option value="CUT">Cutting Pending</option><option value="PRODUCTION">Production / All WO</option><option value="BILL">Bill Request Balance</option><option value="CHALLAN">Challan Request Balance</option><option value="REVIEW">Review</option><option value="ALL">All Pending / Review</option></select><input type="search" id="cfm445Search" placeholder="Company / WO / PO" style="min-width:120px;flex:1"><span id="cfm445Count"></span></div><div style="overflow:auto;max-height:330px;margin-top:6px"><table><thead><tr><th>WO / Company / PO</th><th>Product / Full Specification</th><th>Order Qty / Production Done</th><th>Cut Bal.</th><th>Actual Sent</th><th>Dispatch Bal.</th><th>Bill Req. Bal.</th><th>Challan Req. Bal.</th><th>Due / Review</th></tr></thead><tbody id="cfm445Rows"><tr><td colspan="9">Loading…</td></tr></tbody></table></div><button type="button" id="cfm445All" hidden>Show all</button><p style="font-size:11px;margin:5px 0 0">Delivery Plan and Delivery Left are planning numbers. Actual Sent / Dispatch Bal. use confirmed dispatch records only. Bill/Challan balances are separate possible request quantities, not confirmed invoices or mandatory document counts. Uncertain history excluded from totals and listed in Review.</p>';
 root.insertAdjacentHTML('afterbegin',"<style>#cfm445Start{background:#12394b;color:#fff;border-radius:12px;padding:13px;margin:0 0 11px}#cfm445Start small{color:#cbebea;font-weight:750;letter-spacing:.09em}#cfm445Start h3{color:#fff!important;font-size:22px;margin:4px 0 9px;line-height:1.2}#cfm445Start nav{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}#cfm445Start a{background:#eef8f7;color:#11453f!important;border-radius:8px;padding:8px 9px;font-weight:800;text-decoration:none;min-height:42px;display:flex;align-items:center}#cfm445Start a:focus-visible{outline:2px solid #eafbf9;outline-offset:3px}@media(max-width:620px){#cfm445Start nav{grid-template-columns:repeat(2,minmax(0,1fr))}}</style><div id=\"cfm445Start\"><small>CFM PLANT · DAILY PRODUCTION</small><h3>Start today’s work</h3><nav aria-label=\"Open a production department\"><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Cutting\">01 Cutting</a><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Stitching\">02 Stitching</a><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Packing\">03 Packing</a><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Delivery\">04 Delivery Plan</a></nav></div>");
 host.prepend(root);mountFinalHome(host);
 $('cfm445Refresh').onclick=refresh;$('cfm445Search').oninput=()=>{showAll=false;render()};$('cfm445Filter').onchange=e=>{filter=e.target.value;showAll=false;render()};$('cfm445All').onclick=()=>{showAll=!showAll;render()};$('cfm445Review').onclick=()=>{filter='REVIEW';showAll=false;render()};$('cfm445Metrics').onclick=e=>{const b=e.target.closest('[data-filter]');if(b){filter=b.dataset.filter;showAll=false;render()}};
 refresh();setInterval(()=>{if(root.getClientRects().length)refresh()},60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&root.getClientRects().length)refresh()});
}
window.CFM_MORNING_V445={calculate,refresh,mount,productDetails,productCell,readProgress,progressOf};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
let n=0;const timer=setInterval(()=>{mount();if($('cfm445Morning')||++n>120)clearInterval(timer)},500);
})();
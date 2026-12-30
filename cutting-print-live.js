(()=>{
'use strict';
const CLOUD_URL="https://soluxixriexliipfnznc.supabase.co", ANON="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNvbHV4aXhyaWV4bGlpcGZuem5jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA1NTM3OTgsImV4cCI6MjEwNjEyOTc5OH0.Jnk36EO3AYNBXufFuMr2zotXEIDYIOM2NVwPkuhTDa0", ACCESS="EAGLE-CFM-28";
const el=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const digits=s=>Number(String(s||'').match(/(\d+)$/)?.[1]||0);
const normal=s=>String(s??'').trim().toUpperCase();
const all=[];const selected=new Set();const eligible=new Map(),recoveredSizes=new Map();let loading=false,updated='',revision=null,followup=[];
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
const dateToday=()=>dateFormat.format(new Date());
const requestedDate=new URLSearchParams(location.search).get('date')||'';
el('day').value=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)?requestedDate:dateToday();
if(!el('day').value)el('day').value=dateToday();
function status(msg,error=false){el('status').textContent=msg;el('status').classList.toggle('error',error)}
function openOrder(o){return eligible.get(o)?.cutOpen===true}
function reviewOrder(o){return !!eligible.get(o)?.cutReview}
function followupOrder(o){return followup.some(x=>x.order===o)}
function trackingRows(){return el('includeFollowup').checked!==false?followup.filter(x=>!openOrder(x.order)||!selected.has(x.order.workNo)):[]}
function sorted(){return all.slice().sort((a,b)=>digits(a.workNo)-digits(b.workNo))}
function visible(){const q=normal(el('search').value);return sorted().filter(o=>(!el('onlyOpen').checked||openOrder(o)||reviewOrder(o)||followupOrder(o))&&(!q||[o.workNo,o.party,o.poNo,o.description,o.cloth,o.itemCode].some(x=>normal(x).includes(q))))}
const numberFormat=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
function fmt(n){return Number.isFinite(Number(n))?numberFormat.format(Number(n)):'-'}
function renderCount(records=visible()){el('count').textContent=records.filter(openOrder).length+' cutting pending · '+records.filter(reviewOrder).length+' verify · '+followup.length+' follow-up until dispatch'+(el('onlyOpen').checked?'':' · '+records.length+' matching')+' of '+all.length+' cloud orders • '+selected.size+' selected for print';}
function renderChoices(){
 const records=visible();renderCount(records);
 el('orders').replaceChildren();
 const fragment=document.createDocumentFragment();
 records.forEach(o=>{
  const label=document.createElement('label');label.className='choice';
  const verdict=eligible.get(o),box=document.createElement('input');box.type='checkbox';box.disabled=!openOrder(o);box.checked=openOrder(o)&&selected.has(o.workNo);
  box.onchange=()=>{if(box.checked&&openOrder(o))selected.add(o.workNo);else selected.delete(o.workNo);renderCount();renderPages()};
  const info=document.createElement('span');
  const b=document.createElement('b');b.textContent=String(o.workNo||'No Work No')+' • '+String(o.party||'');
  const note=document.createElement('small');note.textContent=String(o.description||'')+' | PO '+String(o.poNo||o.customerPoNo||'—')+' | '+(openOrder(o)?'Cutting pending '+fmt(verdict.cutting):verdict?.cutReview||(verdict?.shipped?(verdict.historicalApplied?'Historical dispatch confirmed · do not re-cut':'Dispatched'):verdict?.cutting===0?'Cutting complete':'Not available for print'));
  if(followupOrder(o)){const tag=document.createElement('small');tag.textContent='Follow until full dispatch • tracking only if cutting unverified';info.append(b,note,tag)}else info.append(b,note);label.append(box,info);fragment.appendChild(label);
 });
 if(!records.length){const empty=document.createElement('p');empty.className='empty';empty.textContent='No matching Work Orders. Check filter or refresh cloud.';fragment.append(empty);}
 el('orders').append(fragment);
}

const pageSize=()=>el('perPage').value==='5'?5:4;
const ref=i=>String(i+1).padStart(2,'0');
const txt=s=>String(s??'').trim();
const cell=s=>esc(txt(s)||'—');
const qtyKnown=s=>txt(s)!==''&&Number.isFinite(Number(s))&&Number(s)>=0;
const validDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T00:00:00Z'));
const printDateFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'2-digit',month:'short',year:'numeric'});
const displayDay=s=>validDay(s)?printDateFormat.format(new Date(s+'T00:00:00Z')).toUpperCase():'—';
const CLASSES={
 'CF BAG':['Collar','Bottom','Filter','Dome / Patta','Rope'],FBD:['Dia','Finger','Topla'],
 RNF:['Dia','Collar','Filter'],SNF:['Bottom','Filter','Kona'],
 'MICRONIZER JET MILL':['1st Layer','2nd Layer','3rd Layer','Rope / Pipe'],
 'ANF / ANFD':['1st Joint','2nd Joint'],'SPARKLER FILTER CLOTH':['Dia'],
 'FILTER PRESS':['Top cloth','Bottom cloth']
};
function productParts(o){
 const chosen=normal(o.actualProductType);
 if(chosen&&Object.hasOwn(CLASSES,chosen))return CLASSES[chosen];
 if(chosen==='OTHER')return [];
 const s=[o.description,o.description2,o.item,o.product,o.productName].map(txt).join(' ').toUpperCase();
 const rules=[
 [/SPARKLER.*CLOTH/,'SPARKLER FILTER CLOTH'],[/\bANFD?\b/,'ANF / ANFD'],
 [/\bFBD\b|FINGER\s*BAG/,'FBD'],[/MICRONI[ZS]ER|JET\s*MILL/,'MICRONIZER JET MILL'],
 [/\bSNF\b/,'SNF'],[/\bRNF\b/,'RNF'],[/\bCF[\s-]*BAG\b|CENTRIFUGE|\bCF[\s-]*\d/,'CF BAG'],
 [/FILTER\s*PRESS|FILTER\s*PRES\b/,'FILTER PRESS']
 ];
 return CLASSES[rules.find(([re])=>re.test(s))?.[1]]||[];
}
function savedTargetSizes(o){
 const found=new Map();
 const code=normal(o.eagleCode),source=normal(o.measurementSource),status=normal(o.measurementStatus);
 const verified=source==='AUTO FROM EAGLE CODE '+code||source.startsWith('EXACT EAGLE CODE '+code+' · MASTER ');
 if(!code||!verified||(status&&status!=='READY'))return found;
 // Use an exact previously verified Eagle-code result only. Supply a target only
 // when the part label, size pair, and inch units are explicit. No guesswork from
 // actual cutting, overall WO dimensions, ambiguous variants or unlabeled values.
 const sourceText=txt(o.measurementAuto);
 const aliases={'COL':'COLLAR','COLLAR':'COLLAR','BOTTOM':'BOTTOM','BOT':'BOTTOM','FILTER BODY':'FILTER','FILTER':'FILTER','DIWAL':'FILTER','WALL':'FILTER','TOP CLOTH':'TOP CLOTH','BOTTOM CLOTH':'BOTTOM CLOTH','DIA':'DIA','TOPLA':'TOPLA','FINGER':'FINGER','KONA':'KONA','DOME / PATTA':'DOME / PATTA','ROPE':'ROPE','ROPE / PIPE':'ROPE / PIPE','1ST JOINT':'1ST JOINT','2ND JOINT':'2ND JOINT','1ST LAYER':'1ST LAYER','2ND LAYER':'2ND LAYER','3RD LAYER':'3RD LAYER'};
 for(const row of sourceText.split(/[|;\n]+/)){
  const m=row.trim().match(/^([A-Za-z0-9 /]+)\s*:\s*(\d+(?:\.\d+)?)\s*(?:in(?:ch(?:es)?)?\b|["″])?\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:in(?:ch(?:es)?)?\b|["″])\s*$/i);
  if(!m||!Object.hasOwn(aliases,normal(m[1]))||Number(m[2])<=0||Number(m[3])<=0)continue;
  const part=aliases[normal(m[1])],v=m[2]+' × '+m[3];
  if(!found.has(part))found.set(part,v);
  else if(found.get(part)!==v)found.set(part,'');
 }
 return found;
}
function summaryRow(o,n){
 const q=qtyKnown(o.orderQty)?Number(o.orderQty):null,prior=qtyKnown(o.cutQty)?Number(o.cutQty):null;
 const pending=eligible.get(o)?.cutting, balance=pending!=null?fmt(pending):'—';
 const item=txt(o.description)||txt(o.description2),po=txt(o.poNo)||txt(o.customerPoNo);
 const efppl=txt(o.efpplCode)||(/^EFPPL(?:\b|[- ])/i.test(txt(o.itemCode))?txt(o.itemCode):'');
 const pair=[txt(o.party),item].filter(Boolean).join(' / ')||'—';
 return '<tr><th scope="row" class="ref">'+ref(n)+'</th><td class="wo">'+cell(o.workNo)+'</td><td class="work-product"><span class="wrap-wo" title="'+esc(pair+(po?' | PO '+po:''))+'">'+esc(pair)+(po?'<small>PO: '+esc(po)+'</small>':'')+(recoveredSizes.has(o)?'<small>Approved size ref: '+esc(recoveredSizes.get(o).source)+'</small>':'')+'</span></td>'+
 '<td>'+cell(efppl)+'</td><td>'+cell(o.clothCode||o.cloth)+'</td><td>'+cell(o.width)+'</td><td>'+(q===null?'—':esc(fmt(q)))+'</td>'+
 '<td>'+(prior===null?'—':esc(fmt(prior)))+'</td><td class="hand"><span class="write-line"></span></td><td>'+esc(balance)+'</td></tr>';
}
function registerRows(o,n){
 const recovered=recoveredSizes.get(o),design=recovered?{...o,cuttingTargetSizes:recovered.rows}:o;
 const parts=productParts(design),target=savedTargetSizes(design),rows=window.CFM_TARGET_SIZES?.joinForPrint(design,parts,target);
 // Display recorded size references independently of approved cut targets.
 const raw=txt(o.measurementAuto),hasTarget=Array.isArray(rows)&&rows.some(r=>txt(r?.size))||[...target.values()].some(txt);
 const hasReference=Boolean(raw&&/\d/.test(raw)&&!/^MEASUREMENT REQUIRED$/i.test(raw));
 const detail=txt(o.description2),showReference=hasReference&&(!hasTarget||normal(o.measurementStatus)==='VERIFY');
 const note=showReference?'SAVED SIZE REFERENCE — VERIFY BEFORE CUTTING: '+raw:!hasTarget?'SIZE NOT CONFIRMED — verify approved cutting size.':'';
 const reference=note?'<tr class="size-reference"><th class="ref">'+ref(n)+'</th><td colspan="10">'+(detail?'<b>'+esc(detail)+'</b> · ':'')+esc(note)+'</td></tr>':'';

 return '<tbody class="cut-lines" aria-label="Work Order '+esc(o.workNo||ref(n))+'">'+reference+Array.from({length:5},(_,line)=>{
  const part=rows?.[line]?.part??parts[line]??'',size=rows?.[line]?.size??target.get(normal(part))??'';
  return '<tr>'+(line===0?'<th scope="rowgroup" rowspan="5" class="ref bigref">'+ref(n)+'</th>':'')+
   '<td class="line-index">'+(line+1)+'</td><td>'+esc(part)+'</td><td class="hand"></td><td class="hand"></td>'+
   '<td class="target">'+esc(size)+'</td><td class="hand"></td><td class="hand"></td><td class="hand"></td><td class="hand close-mark"><span class="roll-close-box" aria-label="Tick only if roll physically empty"></span></td><td class="hand"></td></tr>';
 }).join('')+'</tbody>';
}
const widths=a=>'<colgroup>'+a.map(n=>'<col style="width:'+n+'%">').join('')+'</colgroup>';
function renderSheet(orders,n,total,date,capacity){
 const summary=['Ref.','WO No.','Company / Product','EFPPL Code','Cloth Code','WO W (in)','Order Qty','Prev. Cut','Today Cut','Balance'];
 const register=['Ref.','Line','Part / Operation','SRL / Roll No.','Roll W (in)','Target Size L × W (in)','Actual Size L × W (in)','Cut Pieces','Used Mtr','Roll CLOSE ✓','Cut By / Remark'];
 const heads=(a,red=[])=>'<thead><tr>'+a.map((x,i)=>'<th scope="col"'+(red.includes(i)?' class="hand-label"':'')+'>'+esc(x)+'</th>').join('')+'</tr></thead>';
 return '<article class="sheet cut03 '+(capacity===5?'compact':'standard')+'"><div class="cut03-header"><div><p>EAGLE FILTRATION PRODUCT PRIVATE LIMITED</p><h3>DAILY PLANT CUTTING PLAN</h3><p>DESIGN 03 / TARGET VS ACTUAL SIZE</p></div><aside><b>DATE: '+esc(displayDay(date))+'</b><br>SHIFT: __________ <small> • Page '+n+'/'+total+'</small></aside></div>'+
 '<h4>A. WORK ORDER SUMMARY</h4><table class="cut03-summary" aria-label="Work order summary">'+widths([4,9.5,33,12,9,7,6.5,7,6.5,5.5])+heads(summary,[8])+'<tbody>'+orders.map(summaryRow).join('')+'</tbody></table>'+
 '<h4>B. RED-PEN CUTTING REGISTER <small>Use the matching Ref. from the summary</small></h4>'+
 '<table class="cut03-register" aria-label="Red-pen cutting register">'+widths([4.5,3.8,12.5,13.6,7.5,13.5,13.5,7,6.5,6.1,11.5])+heads(register,[3,4,6,7,8,9,10])+orders.map(registerRows).join('')+'</table>'+
 '<div class="sheetfooter"><b>Target:</b> use saved size; if blank, verify the approved measurement before cutting. Saved size references are not approved L × W targets. <b>Actual:</b> record after cutting, in red pen. <b>Roll CLOSE:</b> tick only on the last line if this SRL is physically empty. <b>Balance:</b> order less saved cutting.<br>'+
 'Cloud snapshot '+esc(updated||'—')+'. Historical dispatch corrections are excluded from repeat cutting. Handwriting on this sheet does not update ERP or stock.</div></article>';
}
function followupSheet(rows,n,total,date){
 const heads=['Work Order','Company / Product','Order Qty','Saved Cut Qty','Reported Dispatch','Dispatch Balance','Cutting / Dispatch follow-up'];
 const header='<thead><tr>'+heads.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead>';
 const body=rows.map(({order:o,verdict:v,note})=>'<tr><td>'+cell(o.workNo)+'</td><td>'+cell([o.party,o.description,o.description2].filter(Boolean).join(' | '))+'</td><td>'+cell(o.orderQty)+'</td><td>'+cell(v?.cut??'Verify')+'</td><td>'+cell(v?.sent??'Verify')+'</td><td>'+cell(v?.dispatch??'Verify')+'</td><td>'+cell(note)+'</td></tr>').join('');
 return '<article class="sheet cut03"><div class="cut03-header"><div><p>EAGLE FILTRATION PRODUCT PRIVATE LIMITED</p><h3>CUTTING FOLLOW-UP · UNTIL FULL DISPATCH</h3><p>TRACKING ONLY — DO NOT RE-CUT WITHOUT VERIFIED BALANCE</p></div><aside><b>DATE: '+esc(displayDay(date))+'</b><br>Page '+n+'/'+total+'</aside></div><h4>Owner-requested follow-up</h4><table class="cut03-summary">'+widths([11,36,8,8,10,10,17])+header+'<tbody>'+body+'</tbody></table><div class="sheetfooter">These orders stay on this paper until full verified dispatch. Reported Dispatch is not cutting quantity. Do not issue new cloth or enter cutting from this follow-up table. Cloud snapshot '+esc(updated||'—')+'.</div></article>';
}
function renderPages(){
 const orders=sorted().filter(o=>openOrder(o)&&selected.has(o.workNo)),page=el('pages'),requestedCapacity=pageSize(),track=trackingRows();
 // Keep each reference-bearing register and its footer together on one physical A4 page.
 const capacity=orders.some(o=>registerRows(o,0).includes('class="size-reference"'))?Math.min(3,requestedCapacity):requestedCapacity;
 const planPages=Math.ceil(orders.length/capacity),followPages=Math.ceil(track.length/12),total=planPages+followPages;
 if(!orders.length&&!track.length){page.innerHTML='<p class="empty">Select Work Orders above to preview Design 03.</p>';return}
 page.innerHTML=Array.from({length:planPages},(_,i)=>renderSheet(orders.slice(i*capacity,i*capacity+capacity),i+1,total,el('day').value,capacity)).join('')+
 Array.from({length:followPages},(_,i)=>followupSheet(track.slice(i*12,i*12+12),planPages+i+1,total,el('day').value)).join('');
}
async function load(){
 if(loading)return;loading=true;el('reload').disabled=true;
 status('Reading current Work Orders from cloud…');
 try{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  let response;
  try{response=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&select=version%2Cupdated_at%2Cpending%3Apayload-%3Epending%2CpackingSlips%3Apayload-%3EpackingSlips%2Ccutting%3Apayload-%3Ecutting%2Caudit%3Apayload-%3Emeta-%3EpenReconciliation20261230%2Cfollowup%3Apayload-%3Emeta-%3EcuttingPaperFollowup20261230',
   {cache:'no-store',signal:controller.signal,headers:{apikey:ANON,Authorization:'Bearer '+ANON,'x-cfm-key':ACCESS,Accept:'application/json'}})}
  finally{clearTimeout(timer)}
  if(!response.ok)throw Error('Cloud HTTP '+response.status);
  const data=await response.json();const row=data?.[0];if(!Array.isArray(row?.pending))throw Error('Live Work Order list missing');
  if(typeof window.CFM_TARGET_SIZES?.joinForPrint!=='function')throw Error('Target Size module not loaded. Refresh the page.');
  if(typeof window.CFM_PENDING_BALANCES?.reportAssess!=='function'||typeof window.CFM_PENDING_BALANCES?.cuttingFollowup!=='function')throw Error('Updated cutting balance module not loaded. Refresh the page.');
  const payload={...row,meta:{penReconciliation20261230:row.audit,cuttingPaperFollowup20261230:row.followup}};
  const assessed=window.CFM_PENDING_BALANCES.reportAssess(payload);
  followup=window.CFM_PENDING_BALANCES.cuttingFollowup(payload,assessed);
  all.splice(0,all.length,...assessed.keys());
  eligible.clear();
  for(const [w,result] of assessed)eligible.set(w,result);
  recoveredSizes.clear();const recovery=window.CFM_MEASUREMENT_RECOVERY;
  if(recovery){const dir=recovery.directory(row.pending);for(const [w,b] of assessed){if(!b.cutOpen||Number(w.cutQty)!==0)continue;const r=recovery.recover(w,row.pending,dir);if(r.kind==='recovered')recoveredSizes.set(w,r);}}
  const existing=new Set(all.filter(openOrder).map(x=>x.workNo));for(const x of Array.from(selected))if(!existing.has(x))selected.delete(x);
  revision={version:row.version,updated_at:row.updated_at};
  updated=row.updated_at?new Date(row.updated_at).toLocaleString('en-IN'):'unknown';
  const max=Math.max(0,...all.map(x=>digits(x.workNo)));
  status('Cloud connected • '+all.filter(openOrder).length+' pending for cutting • '+all.filter(reviewOrder).length+' verify, do not re-cut • '+[...assessed.values()].filter(v=>v.historicalApplied).length+' owner-confirmed historical dispatch adjustments • '+all.length+' cloud Work Orders • Last CFM-'+max+' • Updated '+updated);
  renderChoices();renderPages();return true;
 }catch(e){
  status('Cloud refresh failed: '+(e?.message||e)+'. Do not print old orders until connection works.',true);
  revision=null;all.length=0;followup=[];selected.clear();eligible.clear();recoveredSizes.clear();renderChoices();renderPages();
 }finally{loading=false;el('reload').disabled=false}
}
el('reload').onclick=load;
el('search').oninput=renderChoices;
el('onlyOpen').onchange=renderChoices;
el('includeFollowup').onchange=()=>{renderCount();renderPages()};
el('day').onchange=renderPages;
el('perPage').onchange=renderPages;
el('fillPages').onclick=()=>{
 const count=Number(el('sheetCount').value);
 if(!Number.isSafeInteger(count)||count<1)return;
 const cap=count*pageSize();
 if(selected.size>cap)return alert('More orders already selected than this page limit. Clear selection or choose more pages.');
 for(const o of visible().filter(openOrder)){if(selected.size>=cap)break;selected.add(o.workNo)}
 renderChoices();renderPages();
};
el('all').onclick=()=>{visible().filter(openOrder).forEach(o=>selected.add(o.workNo));renderChoices();renderPages()};
el('none').onclick=()=>{selected.clear();renderChoices();renderPages()};
el('print').onclick=async()=>{
 if(loading)return alert('Wait until the current cloud data loads.');
 if(!selected.size&&!trackingRows().length)return alert('Select at least one open Work Order or include the follow-up list before printing.');
 if(!validDay(el('day').value))return alert('Select a valid plant date.');
 const current=()=>JSON.stringify([sorted().filter(o=>selected.has(o.workNo)).map(o=>[o,eligible.get(o)]),trackingRows()]);
 const previous=current(),checkedRevision=revision,layout=()=>JSON.stringify([el('day').value,pageSize(),[...selected].sort(),el('includeFollowup').checked]),originalLayout=layout();el('print').disabled=true;
 try{
  const unchanged=typeof window.CFM_PRINT_FRESHNESS?.unchanged==='function'&&
   await window.CFM_PRINT_FRESHNESS.unchanged(checkedRevision,async signal=>{
    const response=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&select=version,updated_at',
     {cache:'no-store',signal,headers:{apikey:ANON,Authorization:'Bearer '+ANON,'x-cfm-key':ACCESS,Accept:'application/json'}});
    if(!response.ok)throw Error('Cloud HTTP '+response.status);
    return (await response.json())?.[0];
   });
  if(loading||originalLayout!==layout()||previous!==current()||checkedRevision!==revision)return alert('Selection or layout changed. Check the preview, then print again.');
  if(unchanged){window.print();return;}
  if(!await load())return;
  if(originalLayout!==layout())return alert('Selection changed. Check the refreshed preview, then print again.');
  if(previous!==current())return alert('Cutting or dispatch changed. Check the refreshed selection before printing.');
  if((selected.size||trackingRows().length)&&validDay(el('day').value))window.print();
 }finally{el('print').disabled=false}
};
load();
})();
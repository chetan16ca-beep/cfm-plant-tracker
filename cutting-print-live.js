(()=>{
'use strict';
const CLOUD_URL="https://soluxixriexliipfnznc.supabase.co", ANON="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNvbHV4aXhyaWV4bGlpcGZuem5jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA1NTM3OTgsImV4cCI6MjEwNjEyOTc5OH0.Jnk36EO3AYNBXufFuMr2zotXEIDYIOM2NVwPkuhTDa0", ACCESS="EAGLE-CFM-28";
const el=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const digits=s=>Number(String(s||'').match(/(\d+)$/)?.[1]||0);
const val=n=>Number.isFinite(Number(n))?Number(n):0;
const normal=s=>String(s??'').trim().toUpperCase();
const all=[];const selected=new Set();const eligible=new Map();let loading=false,updated='';
const dateToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const requestedDate=new URLSearchParams(location.search).get('date')||'';
el('day').value=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)?requestedDate:dateToday();
if(!el('day').value)el('day').value=dateToday();
function status(msg,error=false){el('status').textContent=msg;el('status').classList.toggle('error',error)}
function orderKey(o){return normal(o?.workNo).replace(/^CFM[- ]*(?=\d)/,'')}
function assessCuttingOrders(orders,slips,ledger){
 const counts=new Map(),byWO=new Map(),out=new Map();
 for(const o of orders){const k=orderKey(o);if(k)counts.set(k,(counts.get(k)||0)+1)}
 for(const slip of slips){
  if(!slip)continue;
  const items=Array.isArray(slip.items)&&slip.items.length?slip.items:[{workNo:slip.workNo}];
  for(const k of new Set(items.map(orderKey).filter(Boolean))){
   if(!byWO.has(k))byWO.set(k,[]);byWO.get(k).push(slip);
  }
 }
 const closed=new Set(['DISPATCHED','DELIVERED','SHIPPED','ARCHIVED','COMPLETED','CLOSED','CANCELLED','CANCELED']);
 const active=new Set(['PENDING']);
 for(const o of orders){
  const k=orderKey(o),q=Number(o.orderQty),c=Number(o.cutQty??0);let message='';
  if(o.archived||o.dispatchDoneAt||o.deliveredMaterial===true||closed.has(normal(o.status))||closed.has(normal(o.dispatchStatus)))message='Closed / sent';
  else if(!active.has(normal(o.status))||o.cutEntryPending)message='Not open for cutting';
  else if(!k||counts.get(k)!==1||!Number.isSafeInteger(q)||q<=0||!Number.isFinite(c)||c<0||c>q)message='Work Order needs review';
  else if(c===q)message='Cutting complete';
  else {
   try{
    const matched=byWO.get(k)||[];
    // Verify only this WO’s slips, not unrelated records with an invalid ID.
    // The same ledger as Dispatch Command remains the source for actual sent.
    const equivalent=matched.map(slip=>{
     const convert=x=>orderKey(x)===k?{...x,workNo:o.workNo}:x;
     return Array.isArray(slip.items)&&slip.items.length?{...slip,items:slip.items.map(convert)}:convert(slip);
    });
    const shipment=ledger.summarize(o,equivalent);
    if(shipment.confirmedDispatchQty>=q)message='Fully sent';
    else if(shipment.confirmedDispatchQty>c||(!shipment.manualVerified&&!shipment.confirmedDispatchQty&&
      (o.dispatchDate||Number(o.dispatchQty)>0||o.deliveredMaterial)))message='Dispatch history needs review';
   }catch(_){message='Dispatch history needs review'}
  }
  out.set(o,{open:!message,message,balance:message?null:Math.max(0,q-c)});
 }
 return out;
}
function openOrder(o){return eligible.get(o)?.open===true}
function sorted(){return all.slice().sort((a,b)=>digits(a.workNo)-digits(b.workNo))}
function visible(){const q=normal(el('search').value);return sorted().filter(o=>(!el('onlyOpen').checked||openOrder(o))&&(!q||[o.workNo,o.party,o.poNo,o.description,o.cloth,o.itemCode].some(x=>normal(x).includes(q))))}
function fmt(n){return Number.isFinite(Number(n))?Number(n).toLocaleString('en-IN',{maximumFractionDigits:2}):'-'}
function renderChoices(){
 const records=visible();el('count').textContent=records.length+(el('onlyOpen').checked?' pending cutting':' matching')+' of '+all.length+' cloud orders • '+selected.size+' selected for print';
 el('orders').replaceChildren();
 const fragment=document.createDocumentFragment();
 records.forEach(o=>{
  const label=document.createElement('label');label.className='choice';
  const verdict=eligible.get(o),box=document.createElement('input');box.type='checkbox';box.disabled=!verdict?.open;box.checked=!!verdict?.open&&selected.has(o.workNo);
  box.onchange=()=>{if(box.checked&&verdict?.open)selected.add(o.workNo);else selected.delete(o.workNo);renderChoices();renderPages()};
  const info=document.createElement('span');
  const b=document.createElement('b');b.textContent=String(o.workNo||'No Work No')+' • '+String(o.party||'');
  const note=document.createElement('small');note.textContent=String(o.description||'')+' | PO '+String(o.poNo||o.customerPoNo||'—')+' | '+(verdict?.open?'Cutting pending '+fmt(verdict.balance):verdict?.message||'Not available for print');
  info.append(b,note);label.append(box,info);fragment.appendChild(label);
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
const displayDay=s=>validDay(s)?new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'2-digit',month:'short',year:'numeric'}).toUpperCase():'—';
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
 const balance=q!==null&&prior!==null?fmt(Math.max(0,q-prior)):'—';
 const item=txt(o.description)||txt(o.description2),po=txt(o.poNo)||txt(o.customerPoNo);
 const efppl=txt(o.efpplCode)||(/^EFPPL(?:\b|[- ])/i.test(txt(o.itemCode))?txt(o.itemCode):'');
 const pair=[txt(o.party),item].filter(Boolean).join(' / ')||'—';
 return '<tr><th scope="row" class="ref">'+ref(n)+'</th><td class="wo">'+cell(o.workNo)+'</td><td class="work-product"><span class="wrap-wo" title="'+esc(pair+(po?' | PO '+po:''))+'">'+esc(pair)+(po?'<small>PO: '+esc(po)+'</small>':'')+'</span></td>'+
 '<td>'+cell(efppl)+'</td><td>'+cell(o.clothCode||o.cloth)+'</td><td>'+cell(o.width)+'</td><td>'+(q===null?'—':esc(fmt(q)))+'</td>'+
 '<td>'+(prior===null?'—':esc(fmt(prior)))+'</td><td class="hand"><span class="write-line"></span></td><td>'+esc(balance)+'</td></tr>';
}
function registerRows(o,n){
 const parts=productParts(o),target=savedTargetSizes(o),rows=window.CFM_TARGET_SIZES?.joinForPrint(o,parts,target);
 return '<tbody class="cut-lines" aria-label="Work Order '+esc(o.workNo||ref(n))+'">'+Array.from({length:5},(_,line)=>{
  const part=rows?.[line]?.part??parts[line]??'',size=rows?.[line]?.size??target.get(normal(part))??'';
  return '<tr>'+(line===0?'<th scope="rowgroup" rowspan="5" class="ref bigref">'+ref(n)+'</th>':'')+
   '<td class="line-index">'+(line+1)+'</td><td>'+esc(part)+'</td><td class="hand"></td><td class="hand"></td>'+
   '<td class="target">'+esc(size)+'</td><td class="hand"></td><td class="hand"></td><td class="hand"></td><td class="hand"></td></tr>';
 }).join('')+'</tbody>';
}
const widths=a=>'<colgroup>'+a.map(n=>'<col style="width:'+n+'%">').join('')+'</colgroup>';
function renderSheet(orders,n,total,date,capacity){
 const summary=['Ref.','WO No.','Company / Product','EFPPL Code','Cloth Code','WO W (in)','Order Qty','Prev. Cut','Today Cut','Balance'];
 const register=['Ref.','Line','Part / Operation','SRL / Roll No.','Roll W (in)','Target Size L × W (in)','Actual Size L × W (in)','Cut Pieces','Used Mtr','Cut By / Remark'];
 const heads=(a,red=[])=>'<thead><tr>'+a.map((x,i)=>'<th scope="col"'+(red.includes(i)?' class="hand-label"':'')+'>'+esc(x)+'</th>').join('')+'</tr></thead>';
 return '<article class="sheet cut03 '+(capacity===5?'compact':'standard')+'"><div class="cut03-header"><div><p>EAGLE FILTRATION PRODUCT PRIVATE LIMITED</p><h3>DAILY PLANT CUTTING PLAN</h3><p>DESIGN 03 / TARGET VS ACTUAL SIZE</p></div><aside><b>DATE: '+esc(displayDay(date))+'</b><br>SHIFT: __________ <small> • Page '+n+'/'+total+'</small></aside></div>'+
 '<h4>A. WORK ORDER SUMMARY</h4><table class="cut03-summary" aria-label="Work order summary">'+widths([4,9.5,33,12,9,7,6.5,7,6.5,5.5])+heads(summary,[8])+'<tbody>'+orders.map(summaryRow).join('')+'</tbody></table>'+
 '<h4>B. RED-PEN CUTTING REGISTER <small>Use the matching Ref. from the summary</small></h4>'+
 '<table class="cut03-register" aria-label="Red-pen cutting register">'+widths([4.7,4.2,14,14,8,14.5,14.5,8,6.5,11.6])+heads(register,[3,4,6,7,8,9])+orders.map(registerRows).join('')+'</table>'+
 '<div class="sheetfooter"><b>Target:</b> use saved size; if blank, verify the approved measurement before cutting. <b>Actual:</b> record after cutting, in red pen. <b>Balance:</b> order less saved cutting, before today’s handwritten entry.<br>'+
 'Cloud snapshot '+esc(updated||'—')+'. Handwriting on this sheet does not update ERP or stock.</div></article>';
}
function renderPages(){
 const orders=sorted().filter(o=>openOrder(o)&&selected.has(o.workNo)),page=el('pages'),capacity=pageSize(),total=Math.ceil(orders.length/capacity);
 if(!orders.length){page.innerHTML='<p class="empty">Select Work Orders above to preview Design 03.</p>';return}
 page.innerHTML=Array.from({length:total},(_,i)=>renderSheet(orders.slice(i*capacity,i*capacity+capacity),i+1,total,el('day').value,capacity)).join('');
}
async function load(){
 if(loading)return;loading=true;el('reload').disabled=true;
 status('Reading current Work Orders from cloud…');
 try{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  let response;
  try{response=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&select=version%2Cupdated_at%2Cpending%3Apayload-%3Epending%2CpackingSlips%3Apayload-%3EpackingSlips',
   {cache:'no-store',signal:controller.signal,headers:{apikey:ANON,Authorization:'Bearer '+ANON,'x-cfm-key':ACCESS,Accept:'application/json'}})}
  finally{clearTimeout(timer)}
  if(!response.ok)throw Error('Cloud HTTP '+response.status);
  const data=await response.json();const row=data?.[0];if(!Array.isArray(row?.pending))throw Error('Live Work Order list missing');
  const ledger=window.CFM_BILL_DISPATCH_LEDGER;
  if(typeof window.CFM_TARGET_SIZES?.joinForPrint!=='function')throw Error('Target Size module not loaded. Refresh the page.');
  if(typeof ledger?.summarize!=='function'||!Object.hasOwn(row,'packingSlips')||(row.packingSlips!=null&&!Array.isArray(row.packingSlips)))throw Error('Dispatch history could not be verified');
  all.splice(0,all.length,...row.pending.filter(x=>x&&typeof x==='object'));
  eligible.clear();
  for(const [w,result] of assessCuttingOrders(all,row.packingSlips||[],ledger))eligible.set(w,result);
  const existing=new Set(all.filter(openOrder).map(x=>x.workNo));for(const x of Array.from(selected))if(!existing.has(x))selected.delete(x);
  updated=row.updated_at?new Date(row.updated_at).toLocaleString('en-IN'):'unknown';
  const max=Math.max(0,...all.map(x=>digits(x.workNo)));
  status('Cloud connected • '+all.filter(openOrder).length+' pending for cutting • '+all.length+' cloud Work Orders • Last CFM-'+max+' • Updated '+updated);
  renderChoices();renderPages();
 }catch(e){
  status('Cloud refresh failed: '+(e?.message||e)+'. Do not print old orders until connection works.',true);
  all.length=0;selected.clear();eligible.clear();renderChoices();renderPages();
 }finally{loading=false;el('reload').disabled=false}
}
el('reload').onclick=load;
el('search').oninput=renderChoices;
el('onlyOpen').onchange=renderChoices;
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
el('print').onclick=()=>{if(!all.some(o=>openOrder(o)&&selected.has(o.workNo)))return alert('Select at least one open Work Order before printing.');if(loading||!all.length)return alert('Wait until the current cloud data loads.');if(!validDay(el('day').value))return alert('Select a valid plant date.');window.print()};
load();
})();
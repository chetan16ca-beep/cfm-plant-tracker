/* CFM dispatch reconciliation worksheet and read-only WO trail. */
(function(root){
'use strict';
const A=x=>Array.isArray(x)?x:[], T=x=>String(x??'').trim(), K=x=>T(x).toUpperCase();
const E=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const Q=x=>/^\d+$/.test(T(x))&&Number.isSafeInteger(Number(x))?Number(x):null;
const W=x=>K(x).replace(/^CFM[ /-]*(?=\d)/,'').replace(/^0+(?=\d+$)/,'');
const day=x=>T(x).match(/^\d{4}-\d{2}-\d{2}/)?.[0]||'';
const stage=x=>({GUN:'GUN FINISH','GUN / FINISHING':'GUN FINISH','GUN FINISHING':'GUN FINISH','THREAD CUT':'THREAD CUTTING'})[K(x)]||K(x);
const isFullStep=x=>!T(x.subDepartment||x.subStage||x.subProcess)||stage(x.process)==='STITCHING'&&['complete cf bag - one stitching person','complete stitching (full pieces)'].includes(T(x.subDepartment||x.subStage||x.subProcess).replace(/[\u2010-\u2015]/g,'-').toLowerCase());
const verifiedSlip=s=>!!s&&!['TRUE','1'].includes(K(s.draft))&&['MANUAL CONFIRMED SHIPMENT','MANUAL CONFIRMED COMBINED SHIPMENT'].includes(K(s.source));
const items=s=>A(s.items).length?s.items:[{workNo:s.workNo,qty:s.thisDispatched,manualPreviousBaseline:s.manualPreviousBaseline}];
const dateRange=dates=>{const d=[...new Set(dates.map(day).filter(Boolean))].sort();return d.length>1?d[0]+' to '+d[d.length-1]:d[0]||'—'};
const posted=(r,p,plans)=>{
 const number=W(r.workNo),order=Q(r.orderQty);
 const slips=A(p.packingSlips).filter(verifiedSlip).filter(s=>items(s).some(i=>W(i.workNo)===number));
 const history=A(r.manualDispatchHistory),manual=history.at(-1),ledger=root.CFM_BILL_DISPATCH_LEDGER;
 const checks=[];let d=null,sent=null;
 const planRows=A(plans).filter(x=>stage(x.department)==='DELIVERY').flatMap(x=>A(x.plan).filter(v=>W(v[0])===number));
 const planDone=planRows.reduce((n,v)=>n+(Q(v[5])??0),0);
 const savedMarker=['DISPATCHED','DELIVERED','CLOSED'].includes(K(r.status))||!!r.dispatchDoneAt;
 if(order===null)checks.push('Order quantity not verified');
 if(A(p.pending).filter(x=>W(x.workNo)===number).length!==1)checks.push('Duplicate Work Order identity');
 if(ledger&&order!==null)try{
   // The ledger joins canonical ERP references, never label drafts or Delivery Plan.
   d=ledger.summarize(r,slips);
   sent=d.confirmedDispatchQty;
 }catch(e){checks.push(String(e.message||e))}
 else if(!ledger)checks.push('Actual dispatch record unavailable');
 if(sent!==null&&savedMarker&&!(sent===order&&(slips.length||manual)))checks.push('Closed status without matching actual shipment');
 if(sent!==null&&sent===0&&!manual&&!savedMarker&&(r.dispatchDate||Number(r.dispatchQty)>0||!['','FALSE','0','NO'].includes(K(r.deliveredMaterial))))checks.push('Older dispatch needs proof');
 if(sent!==null&&planDone>sent)checks.push('Delivery Plan '+planDone+' exceeds actual record '+sent);
 const evidence=!!manual||slips.length>0;
 const status=checks.length?'Review':!evidence?'Not recorded':sent===order?'Full':sent>0?'Partial':'Not sent';
 const balance=checks.length||!evidence||sent===null||order===null?null:order-sent;
 return {r,order,slips,manual,sent,status,balance,checks,planDone};
};
let current=null,plans=null,view=[],draft=new Map(), busy=false, expandedWO=null;
const $=id=>document.getElementById(id);
function loadDraft(){try{const o=JSON.parse(localStorage.getItem('cfmDispatchWorksheetDraft1')||'[]');if(Array.isArray(o))draft=new Map(o)}catch(_){}}
function remember(){try{localStorage.setItem('cfmDispatchWorksheetDraft1',JSON.stringify([...draft]));}catch(_){}}
const draftKey=x=>JSON.stringify([x.r.workNo,x.order,x.r.party,x.r.poNo,x.r.description]);
const planStageRows=(wo,s)=>A(plans).filter(x=>stage(x.department)===s).flatMap(d=>A(d.plan).filter(x=>W(x[0])===wo&&Q(x[5])!==null).map(x=>({d:d.plan_date,q:Q(x[5])})));
function trail(x,p){
 const n=W(x.r.workNo),r=x.r;
 const people=A(p.departmentWork).filter(y=>W(y.workNo)===n&&!y.reconstructed&&!y.isHelper&&!y.cfmBatchEntryId);
 const rows=[['WO created',day(r.orderDate)||day(r.createdAt)||'—','Order Qty '+(x.order??'—')+(r.poNo?' · PO '+r.poNo:'')]];
 for(const [s,label] of [['CUTTING','Cutting'],['STITCHING','Stitching'],['THREAD CUTTING','Thread Cutting'],['GUN FINISH','Gun Finish'],['PACKING','Packing']]){
   const pr=planStageRows(n,s), work=people.filter(y=>stage(y.process)===s), whole=work.filter(isFullStep), known=whole.map(y=>Q(y.doneQty)).filter(v=>v!==null), notes=[];
   if(s==='CUTTING'&&Q(r.cutQty)>0)notes.push('WO Cutting Done '+Q(r.cutQty));
   if(pr.length)notes.push('Plan Done '+pr.reduce((t,z)=>t+z.q,0));
   if(known.length)notes.push('Person Work '+known.reduce((t,q)=>t+q,0)+(known.length<whole.length?' (some qty missing)':''));
   if(work.length>whole.length)notes.push((work.length-whole.length)+' sub-stage record(s), not counted as finished');
   rows.push([label,dateRange(pr.map(z=>z.d).concat(work.map(y=>y.date))),notes.join(' · ')||'Not recorded']);
 }
 rows.push(['Label','—','Label completion not verified here']);
 const doc=x.slips.map(s=>s.slipNo).filter(Boolean);
 const qtyInfo=x.status==='Review'?'Review: '+x.checks.join('; '):x.sent!==null&&x.status!=='Not recorded'?'Actual Sent '+x.sent+' · Balance '+x.balance:'Actual dispatch not recorded';
 rows.push(['Actual Dispatch',dateRange(x.slips.map(s=>s.dispatchMeta?.dispatchDate||s.createdAt).concat(x.manual?.dispatchDate||x.manual?.recordedAt||'')),qtyInfo+(doc.length?' · Slip '+doc.join(', '):'')]);
 return rows;
}

const progressKeys=['Order','Cutting','Stitching','Thread Cut','Gun Finish','Packing','Labeling','Dispatch'];
const progressStage=['','CUTTING','STITCHING','THREAD CUTTING','GUN FINISH','PACKING','LABELING',''];
const stageIcon=['▤','✂','◉','✂','◇','▣','◇','▰'];
const bagSvg='<svg aria-hidden="true" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M7 6V4a5 5 0 0 1 10 0v2M6 6h12l2 12H4z"/><path d="M9 11h6"/></svg>';
const truckSvg='<svg aria-hidden="true" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 4h13v11H2V4zm13 5h4l3 3v3h-7"/><circle cx="6" cy="16" r="2" fill="white"/><circle cx="18" cy="16" r="2" fill="white"/></svg>';
function savedStages(x,p,planData=plans){
 const wo=W(x.r.workNo),n=x.order, field=Q(x.r.cutQty), eligible=A(p.departmentWork).filter(y=>W(y.workNo)===wo&&!y.reconstructed&&!y.isHelper&&!y.cfmBatchEntryId);
 const pr=progressKeys.map((label,i)=>{
  if(i===0)return {label,q:n,state:'created',note:'Saved Work Order'+(x.r.poNo?' · PO '+x.r.poNo:'')};
  if(i===7){
   if(x.status==='Review')return {label,q:null,state:'review',note:x.checks.join('; ')||'Actual dispatch needs review'};
   if(x.status==='Not recorded'||x.sent===null||x.sent===undefined)return {label,q:null,state:'unknown',note:'No verified shipment on record. A packing slip draft or delivery plan is not dispatch.'};
   return {label,q:x.sent,state:x.sent===n?'full':x.sent>0?'partial':'zero',note:'Actually sent '+x.sent+' · To Dispatch '+x.balance};
  }
  const operation=progressStage[i], matches=y=>stage(y.process)===operation||i===6&&['LABEL','LABELLING'].includes(stage(y.process));
  const people=eligible.filter(matches), whole=people.filter(isFullStep);
  const counts=whole.map(y=>Q(y.doneQty)), keys=whole.map(y=>T(y.cfmDailyEntryId||y.id));
  const person=counts.length&&counts.every(q=>q!==null)?counts.reduce((a,b)=>a+b,0):null;
  const days=A(planData).filter(z=>stage(z.department)===operation).flatMap(z=>A(z.plan).filter(r=>W(r[0])===wo&&Q(r[5])!==null).map(r=>Q(r[5])));
  const plan=days.length?days.reduce((a,b)=>a+b,0):null;
  const notes=[];
  if(i===1&&field!==null)notes.push('WO Cutting Done '+field);
  if(plan!==null)notes.push('Daily Work done '+plan);
  if(person!==null)notes.push('Person Work done '+person);
  if(people.length>whole.length)notes.push('Sub-stage entries kept separate');
  const sources=[i===1?field:null,plan,person].filter(q=>q!==null), primary=i===1&&field!==null?field:plan;
  const ambiguousPeople=whole.length>1&&(!keys.every(Boolean)||new Set(keys).size!==keys.length||new Set(whole.map(y=>day(y.date))).size<whole.length);
  const conflicting=sources.some(q=>n===null||q>n)||primary!==null&&person!==null&&primary!==person||i===1&&field!==null&&plan!==null&&field!==plan;
  if(conflicting)return {label,q:null,state:'review',note:notes.concat('Saved totals differ or exceed the order quantity').join(' · ')};
  if(ambiguousPeople&&primary===null)return {label,q:null,state:'review',note:notes.concat('Multiple person entries may cover the same pieces').join(' · ')};
  if(primary===null&&counts.some(q=>q===null))return {label,q:null,state:'review',note:notes.concat('Some saved quantities are missing').join(' · ')};
  const q=primary??person;
  return {label,q,state:q===null?'unknown':q===0?'zero':q===n?'full':'partial',note:notes.join(' · ')||'Not recorded'};
 });
 let pos=0;pr.forEach((s,i)=>{if(i>0&&(s.state==='full'||s.state==='partial')&&s.q>0)pos=i;});
 return {stages:pr,pos};
}
const trackedSignature=new Map();
const selectedStage=new Map();
let routePaused=false;
function tracker(x,p,front=false){
 const {stages,pos}=savedStages(x,p), key=W(x.r.workNo), selected=selectedStage.get(key)??pos;
 const signature=JSON.stringify([pos,stages[pos].q,stages[pos].state]), cache=(front?'front:':'row:')+key, prev=trackedSignature.get(cache), from=prev?.pos??0;
 const animate=prev?.signature!==signature&&from!==pos;trackedSignature.set(cache,{signature,pos});
 const at=i=>6.25+12.5*i;
 const rider='<svg viewBox="0 0 62 44" width="52" height="38"><circle cx="14" cy="34" r="8" fill="#183749" stroke="#eff9fd" stroke-width="2"/><circle cx="48" cy="34" r="8" fill="#183749" stroke="#eff9fd" stroke-width="2"/><path d="M13 28h13l8-7 12 2 6 9H27z" fill="#15a088" stroke="#123547" stroke-width="2"/><path d="M31 11l-5 11 8 6m0-15 5 5 8 2" fill="none" stroke="#244961" stroke-width="4" stroke-linecap="round"/><circle cx="35" cy="7" r="5" fill="#f2c057" stroke="#123547" stroke-width="2"/><rect x="11" y="17" width="12" height="10" rx="2" fill="#f2c057" stroke="#123547" stroke-width="2"/></svg>';
 const road=front?'<div class="sd-road" aria-hidden="true"><div class="sd-road-base"></div><div class="sd-road-dots">'+stages.map(x=>'<span data-road-state="'+x.state+'"></span>').join('')+'</div><span data-rider-pos="'+pos+'" class="sd-rider'+(pos>0?' sd-route-loop':'')+'" style="--sd-goal:'+at(pos)+'%;--sd-start:'+at(from)+'%;--sd-ride-time:'+Math.min(5.8,Math.max(2.5,1.2+.58*pos))+'s">'+rider+'</span></div>':'';

 const captions={created:'Created',full:'Done',partial:'Partial',zero:'0 done',unknown:'Not recorded',review:'Review'};
 const detail=stages[selected];
 return '<section class="sd-journey'+(front&&routePaused?' sd-route-paused':'')+'" aria-label="Saved Work Order stages" data-track-wo="'+E(key)+'"><div class="sd-journey-head"><b>Order to Dispatch</b><small>Furthest saved stage: '+E(progressKeys[pos])+'</small>'+(front?'<span class="sd-route-actions"><button type="button" class="sd-pause-route" aria-pressed="'+routePaused+'">'+(routePaused?'Resume Route':'Pause Route')+'</button> <button type="button" class="sd-replay-route">Replay Route</button></span>':'')+'</div>'+road+'<ol class="sd-track">'+stages.map((s,i)=>{
   const count=s.q!==null&&x.order!==null?(i===0?s.q+' ordered':s.q+' / '+x.order):captions[s.state];
   return '<li><button type="button" class="sd-stage-button" data-stage-index="'+i+'" data-stage-note="'+E(s.label+' · '+s.note)+'" data-stage-state="'+E(s.state)+'" aria-pressed="'+(i===selected)+'">'+(i===pos&&!front?'<span class="sd-stage-marker'+(animate?' sd-stage-motion':'')+'" aria-hidden="true">'+(i===7?truckSvg:bagSvg)+'</span>':'<span class="sd-stage-still" aria-hidden="true">'+stageIcon[i]+'</span>')+'<strong>'+E(s.label)+'</strong><small>'+E(count)+'</small></button></li>';
 }).join('')+'</ol><p class="sd-stage-note" role="status">'+E(detail.label+' · '+detail.note)+'</p></section>';
}

function panelTrail(){
 const n=W($('sdFind').value),out=$('sdTrail');
 if(!current){out.textContent='Load live records first.';return}
 if(!n){out.textContent='Search by WO number and tap Show Tracker.';return}
 const matches=view.filter(x=>W(x.r.workNo)===n), x=matches[0];
 if(!x){out.textContent='Work Order not found in tracked orders.';return}
 if(matches.length!==1){out.textContent='Duplicate Work Order identity · Review before tracking.';return}
 out.innerHTML='<p><b>'+E(x.r.workNo)+' · '+E(x.r.party)+'</b>'+orderDetails(x.r)+'</p>'+tracker(x,current.payload,true);
}
function orderDetails(r){
 const specs=[T(r.description),T(r.description2)].filter(Boolean).join(' · ');
 const code=T(r.efpplCode||r.eagleCode||r.itemCode);
 const dates=[day(r.orderDate)?'Order '+day(r.orderDate):'',day(r.deliveryDate)?'Due '+day(r.deliveryDate):''].filter(Boolean).join(' · ');
 return '<br><small>PO: '+E(r.poNo||'Not recorded')+(code?' · Code: '+E(code):'')+'</small>'+
  (specs?'<br><span class="sdProduct">'+E(specs)+'</span>':'')+(dates?'<br><small>'+E(dates)+'</small>':'');
}
function pendingRows(view){
 return view.filter(x=>x.balance>0&&(x.status==='Partial'||x.status==='Not sent')).map(x=>{
  const cut=Q(x.r.cutQty);
  return {r:x.r,order:x.order,sent:x.sent,balance:x.balance,cut:cut!==null&&cut<=x.order?cut:null};
 });
}
function dispatchCheckRows(view,p){
 const slipGroups=new Map(),groups=new Map();
 for(const slip of A(p.packingSlips)){
  if(!slip||['TRUE','1'].includes(K(slip.draft)))continue;
  for(const item of items(slip)){
   const wo=W(item.workNo);if(!wo)continue;
   const qty=Q(item.thisDispatched??item.qty),ref=T(slip.slipNo||slip.id);
   if(!slipGroups.has(wo))slipGroups.set(wo,new Map());
   slipGroups.get(wo).set(JSON.stringify([ref,qty]),{ref,qty});
  }
 }
 for(const x of view){const k=W(x.r.workNo);if(!k)continue;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
 const out=[];
 for(const [key,group] of groups){
  const x=group[0],r=x.r,slips=[...(slipGroups.get(key)?.values()||[])],completed=K(r.status)==='COMPLETED';
  const open=['PENDING','COMPLETED'].includes(K(r.status));
  if(!open&&!group.some(v=>['PENDING','COMPLETED'].includes(K(v.r.status))))continue;
  const excess=slips.filter(s=>s.qty!==null&&x.order!==null&&s.qty>x.order);
  const samePo709=key==='709'&&T(r.poNo)&&groups.get('708')?.some(z=>K(z.r.poNo)===K(r.poNo));
  let priority=3,reason='';
  if(group.length>1){priority=0;reason='Duplicate WO number: verify the correct order before updating.';}
  else if(samePo709){priority=0;reason='User flagged this as a possible duplicate of CFM-708 (same PO). Confirm before counting separately.';}
  else if(excess.length){priority=0;reason='Packing slip quantity exceeds the order. Verify actual sent quantity.';}
  else if(x.status==='Review'){priority=0;reason=x.checks.join('; ');}
  else if(x.status==='Partial'){priority=1;reason='Partial shipment recorded. Confirm whether the balance has gone.';}
  else if(x.status!=='Full'&&slips.length){priority=1;reason='Packing slip on file; physical dispatch is not confirmed here.';}
  else if(completed&&x.status!=='Full'){priority=2;reason=x.status==='Not sent'?'Previously confirmed not sent. Check if that has changed.':'Production completed; no actual dispatch on record.';}
  if(reason)out.push({x,key,slips,priority,reason,duplicate:group.length>1});
 }
 return out.sort((a,b)=>a.priority-b.priority||a.key.localeCompare(b.key,undefined,{numeric:true}));
}
function drawDispatchCheck(){
 const rows=dispatchCheckRows(view,current.payload);
 $('sdDispatchCheckCount').textContent=rows.length+' Work Orders';
 $('sdDispatchCheckList').innerHTML=rows.map(({x,slips,priority,reason,duplicate})=>{
  const counts='Order: '+(x.order??'—')+' · Recorded sent: '+(duplicate||['Review','Not recorded'].includes(x.status)?'—':x.sent??'—')+' · Balance: '+(duplicate?'—':x.balance??'—');
  const refs=slips.map(s=>(s.ref||'Slip')+(s.qty===null?'':' ('+s.qty+')')).join(', ');
  return '<li><button type="button" data-dispatch-check-wo="'+E(x.r.workNo)+'">'+E(x.r.workNo)+'</button> <strong>'+E(x.r.party)+'</strong>'+orderDetails(x.r)+'<br><small>'+E(counts)+(refs?'<br>'+E('Packing slips: '+refs):'')+'</small><br><span'+(priority===0?' style="color:#9b3917"':'')+'>'+E(reason)+'</span></li>';
 }).join('')||'<li>No dispatch items to confirm.</li>';
}
function drawPending(){
 const rows=pendingRows(view), unknown=view.filter(x=>x.status==='Not recorded').length, review=view.filter(x=>x.status==='Review').length;
 $('sdPendingSummary').textContent=rows.length+' WO · '+rows.reduce((sum,x)=>sum+x.balance,0)+' pcs confirmed pending. '+(unknown||review?unknown+' not verified, '+review+' in review (see old dispatch sheet).':'');
 $('sdPendingRows').innerHTML=rows.map(x=>{
  const id=W(x.r.workNo), open=expandedWO===id;
  return '<tr class="sd-pending-row"><td><button type="button" class="sd-wo-toggle" data-wo="'+E(id)+'" aria-expanded="'+open+'" aria-controls="sd-pending-detail-'+E(id)+'" aria-label="Show '+E(x.r.workNo)+' details">'+E(x.r.workNo)+' <span aria-hidden="true">'+(open?'▾':'▸')+'</span></button><span class="sd-party" title="'+E(x.r.party)+'">'+E(x.r.party)+'</span></td><td>'+E(x.order)+'</td><td>'+E(x.cut??'—')+'</td><td>'+E(x.sent)+'</td><td><b class="sd-left">'+E(x.balance)+'</b></td></tr>'+
   '<tr class="sd-pending-detail" id="sd-pending-detail-'+E(id)+'"'+(open?'':' hidden')+'><td colspan="5">'+(open?'<b>'+E(x.r.party)+'</b>'+orderDetails(x.r)+tracker(view.find(y=>y.r===x.r),current.payload):'')+'</td></tr>';
 }).join('')||'<tr><td colspan="5">No confirmed pending dispatch.</td></tr>';
}
function draw(){
 if(!current)return;
 const q=K($('sdSearch').value),filter=$('sdFilter').value, matches=x=>!q||K([x.r.workNo,x.r.party,x.r.poNo,x.r.description,x.r.description2,x.r.eagleCode,x.r.efpplCode,x.r.itemCode].join(' ')).includes(q);
 const list=view.filter(x=>matches(x)&&(filter==='all'||filter==='review'&&x.status==='Review'||filter==='open'&&x.status!=='Full'||x.status===filter));
 $('sdStats').textContent=['Full','Partial','Not recorded','Not sent','Review'].map(k=>k+' '+view.filter(x=>x.status===k).length).join(' · ');
 $('sdSummary').textContent=list.length+' work orders · Draft entries stay on this device until copied. Blank = not checked; type 0 only if nothing actually went.';
 $('sdRows').innerHTML=list.map(x=>{
   const i=view.indexOf(x),d=draft.get(draftKey(x))||{},q=Q(d.qty),b=q===null||x.order===null||q>x.order?'—':q===x.order?'Full · 0 pending':q===0?'Not sent · '+x.order+' pending':'Partial · '+(x.order-q)+' pending';
   return '<tr data-ix="'+i+'"><td><b>'+E(x.r.workNo)+'</b> · Order '+E(x.order??'—')+'<br>'+E(x.r.party)+orderDetails(x.r)+'<br><small>'+E(x.status)+(x.sent!==null&&x.status!=='Not recorded'?' · ERP sent '+E(x.sent):'')+(x.checks.length?' · '+E(x.checks.join('; ')):'')+'</small></td>'+
   '<td><input inputmode="numeric" type="number" min="0" step="1" max="'+E(x.order??'')+'" value="'+E(d.qty||'')+'" data-key="qty" aria-label="Actually sent '+E(x.r.workNo)+'"></td>'+
   '<td data-result>'+E(b)+'</td><td><input type="text" maxlength="120" value="'+E(d.ref||'')+'" data-key="ref" aria-label="Reference '+E(x.r.workNo)+'" placeholder="Challan / notes"></td></tr>';
 }).join('')||'<tr><td colspan="4">No work orders match.</td></tr>';
}
function edit(e){
 const inp=e.target,tr=inp.closest('tr[data-ix]'),x=tr&&view[Number(tr.dataset.ix)],key=inp.dataset.key;
 if(!x||!['qty','ref'].includes(key))return;
 const k=draftKey(x),d=draft.get(k)||{};d[key]=inp.value;draft.set(k,d);remember();
 const q=Q(d.qty),bad=T(d.qty)&&(q===null||x.order===null||q>x.order);
 tr.querySelector('[data-result]').textContent=bad?'Check quantity':q===null?'—':q===x.order?'Full · 0 pending':(q===0?'Not sent':'Partial')+' · '+(x.order-q)+' pending';
}
async function copy(){
 const bad=[],lines=[];const validKeys=new Set();
 for(const x of view){const key=draftKey(x);validKeys.add(key);const d=draft.get(key);if(!d||!T(d.qty))continue;const q=Q(d.qty);
  if(q===null||x.order===null||q>x.order){bad.push(x.r.workNo);continue;}
  lines.push([x.r.workNo,T(x.r.party),T(x.r.poNo),T(x.r.description),T(x.r.efpplCode||x.r.eagleCode||x.r.itemCode),x.order,q,q===x.order?'Full':q===0?'Not sent':'Partial',x.order-q,T(d.ref)].map(v=>String(v).replace(/[\t\r\n]+/g,' ')).join('\t'));
 }
 let changed=0;for(const [key,d] of draft){if(T(d.qty)&&!validKeys.has(key))changed++}
 if(bad.length||changed){$('sdReceipt').textContent='Review drafts before copying. '+(bad.length?'Invalid: '+bad.join(', ')+'. ':'')+(changed?changed+' WO draft(s) no longer match the saved order details.':'');return;}
 if(!lines.length){$('sdReceipt').textContent='Fill at least one confirmed quantity first.';return;}
 const text='Old Dispatch Reconciliation (cumulative actual)\nWO\tParty\tPO\tProduct\tCode\tOrder Qty\tActually Sent\tStatus\tPending Qty\tChallan / Notes\n'+lines.join('\n');
 try{await navigator.clipboard.writeText(text);$('sdReceipt').textContent=lines.length+' draft rows copied. No ERP production records were changed.'}
 catch(_){$('sdCopyText').hidden=false;$('sdCopyText').value=text;$('sdCopyText').select();$('sdReceipt').textContent='Select and copy this draft. No ERP records were changed.'}
}
async function refresh(){
 if(busy)return;busy=true; const note=$('sdStatus');note.textContent='Reading live ERP…';
 try{
  const planReq=fetch(CLOUD_URL+'/rest/v1/cfm_department_daily_plans?select=plan_date,department,plan',{headers:cloudHeaders(),cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
  const [s,d]=await Promise.all([cloudFetch(),planReq]);if(!Array.isArray(s?.payload?.pending))throw Error('WO records unavailable');
  current=s;plans=Array.isArray(d)?d:null;
  view=s.payload.pending.filter(r=>r?.workNo&&!r.archived&&!['ARCHIVED','CANCELLED','CANCELED'].includes(K(r.status))).map(r=>posted(r,s.payload,plans));
  view.sort((a,b)=>a.status==='Review'&&b.status!=='Review'?-1:b.status==='Review'&&a.status!=='Review'?1:T(a.r.workNo).localeCompare(T(b.r.workNo),undefined,{numeric:true}));
  $('sdKnownWO').innerHTML=view.map(x=>'<option value="'+E(x.r.workNo)+'">'+E(x.r.party)+'</option>').join('');
  const find=$('sdFind');if(!T(find.value)&&!find.dataset.touched){const first=view.find(x=>x.status==='Partial')||view.find(x=>x.status!=='Review');if(first)find.value=first.r.workNo;}
  drawPending();drawDispatchCheck();draw();if(T(find.value))panelTrail();note.textContent='Live ERP v'+s.version+(plans?'':' · Daily plan comparison unavailable. Actual records only.');
 }catch(e){note.textContent='Could not verify live records: '+e.message;if(current&&!$('sdPendingSummary').textContent.includes('Showing previously loaded data.'))$('sdPendingSummary').textContent+=' Showing previously loaded data.'}
 finally{busy=false}
}
function placeTracker(spot,front){
 if(!spot||!front)return;
 const factory=$('cfmFactoryMotion'), title=front.querySelector('.cfmHomeTitle');
 if(factory?.parentElement===front)factory.before(spot);else if(title?.parentElement===front)title.after(spot);else front.prepend(spot);
}
function mount(){
 const front=$('cfmFinalFront'),slot=front?.querySelector('#cfmFrontShortcuts'),existing=$('sdPanel');
 if(existing){if(front&&existing.parentElement!==front){if(slot)slot.after(existing);else front.prepend(existing);}const spot=$('sdTrackerFront');if(front&&spot?.parentElement!==front)placeTracker(spot,front);return;}
 const host=front||$('view-dashboard');if(!host)return;
 const node=document.createElement('section');node.id='sdPanel';node.innerHTML='<style>:is(#sdPanel,#sdTrackerFront){margin:9px 0;padding:12px;background:#fff;color:#17374d;border:1px solid #becdd9;border-radius:12px}:is(#sdPanel,#sdTrackerFront) .sdbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:6px 0}:is(#sdPanel,#sdTrackerFront) :is(input,select,button,textarea){font:inherit;border:1px solid #9cb4c7;border-radius:6px;padding:7px;max-width:100%;background:white;color:#17374d}:is(#sdPanel,#sdTrackerFront) button{cursor:pointer}:is(#sdPanel,#sdTrackerFront) table{width:100%;min-width:510px;border-collapse:collapse}:is(#sdPanel,#sdTrackerFront) td,:is(#sdPanel,#sdTrackerFront) th{text-align:left;padding:6px;border-bottom:1px solid #ddd;vertical-align:top}:is(#sdPanel,#sdTrackerFront) td input[type=number]{width:6em}#sdRows td:first-child{min-width:215px;overflow-wrap:anywhere}#sdRows .sdProduct{font-size:12px}:is(#sdPanel,#sdTrackerFront) .sdscroll{overflow:auto;max-height:48vh}:is(#sdPanel,#sdTrackerFront) details{margin:7px 0}:is(#sdPanel,#sdTrackerFront) textarea{width:100%;min-height:90px}:is(#sdPanel,#sdTrackerFront) .sd-pending table{min-width:0;table-layout:fixed;font-size:13px}:is(#sdPanel,#sdTrackerFront) .sd-pending :is(td,th){padding:4px 6px;text-align:right;vertical-align:middle}:is(#sdPanel,#sdTrackerFront) .sd-pending th:first-child{width:43%;text-align:left}:is(#sdPanel,#sdTrackerFront) .sd-pending td:first-child{text-align:left}:is(#sdPanel,#sdTrackerFront) .sd-pending th:last-child{width:20%}:is(#sdPanel,#sdTrackerFront) .sd-wo-toggle{padding:2px 4px;border:0;background:none;font-weight:700;white-space:nowrap}:is(#sdPanel,#sdTrackerFront) .sd-wo-toggle:focus-visible{outline:2px solid #136a72}:is(#sdPanel,#sdTrackerFront) .sd-party{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px}:is(#sdPanel,#sdTrackerFront) .sd-left{display:inline-block;padding:2px 7px;background:#e9f6f3;color:#0e544e;border-radius:6px}:is(#sdPanel,#sdTrackerFront) .sd-pending-detail td{background:#f3f7fa}:is(#sdPanel,#sdTrackerFront) .sd-steps{list-style:none;padding:0;margin:5px 0}:is(#sdPanel,#sdTrackerFront) .sd-steps li{padding:2px 0}:is(#sdPanel,#sdTrackerFront) .sd-pending p{margin:5px 0;font-size:12px} :is(#sdPanel,#sdTrackerFront) .sd-journey{margin:6px 0;padding:7px;background:#f3f8fa;border:1px solid #b3ccd4;border-radius:9px;text-align:left}:is(#sdPanel,#sdTrackerFront) .sd-journey-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px;color:#214e5a}:is(#sdPanel,#sdTrackerFront) .sd-track{display:grid;grid-template-columns:repeat(8,minmax(70px,1fr));gap:4px;overflow-x:auto;list-style:none;padding:4px 1px;margin:3px 0}:is(#sdPanel,#sdTrackerFront) .sd-track li{min-width:0}:is(#sdPanel,#sdTrackerFront) .sd-stage-button{display:grid;justify-items:center;align-content:center;gap:2px;width:100%;min-height:61px;padding:3px 2px;border-color:#c8d8de;background:#fff;color:#365967;line-height:1.05}:is(#sdPanel,#sdTrackerFront) .sd-stage-button strong{font-size:11px;text-align:center}:is(#sdPanel,#sdTrackerFront) .sd-stage-button small{font-size:9px}:is(#sdPanel,#sdTrackerFront) .sd-stage-button[data-stage-state=full]{background:#e8f7ef;color:#175846}:is(#sdPanel,#sdTrackerFront) .sd-stage-button[data-stage-state=partial]{background:#eef5ff;color:#174872}:is(#sdPanel,#sdTrackerFront) .sd-stage-button[data-stage-state=review]{background:#fff3de;color:#71430e}:is(#sdPanel,#sdTrackerFront) .sd-stage-button[aria-pressed=true]{outline:2px solid #277773;outline-offset:-2px}:is(#sdPanel,#sdTrackerFront) .sd-stage-marker,:is(#sdPanel,#sdTrackerFront) .sd-stage-still{height:19px;display:grid;place-items:center}:is(#sdPanel,#sdTrackerFront) .sd-stage-marker{width:27px;border-radius:10px;background:#176d6b;color:#fff}:is(#sdPanel,#sdTrackerFront) .sd-stage-marker svg{width:17px;height:16px}:is(#sdPanel,#sdTrackerFront) .sd-stage-motion{animation:sd-saved-arrival .65s ease-out both}@keyframes sd-saved-arrival{from{transform:translateX(-9px);opacity:.35}to{transform:translateX(0);opacity:1}}@media(prefers-reduced-motion:reduce){:is(#sdPanel,#sdTrackerFront) .sd-stage-motion{animation:none}}@media(max-width:550px){:is(#sdPanel,#sdTrackerFront) .sd-track{grid-template-columns:repeat(4,minmax(0,1fr))}}:is(#sdPanel,#sdTrackerFront) .sd-stage-note{margin:3px 0 0;font-size:11px;color:#365967}#sdTrackerFront{display:block!important;margin:8px 11px;padding:9px;border:1px solid #9ebfc9;background:#fff;border-radius:12px;color:#17374d}#sdTrackerFront .sd-front-head{display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;color:#205464}#sdTrackerFront #sdTrail>p{margin:3px 0;font-size:12px}#sdTrackerFront :is(.sd-replay-route,.sd-pause-route){padding:3px 8px;color:#176d6b;background:#eff8f6;font-weight:700}#sdTrackerFront .sd-road{position:relative;height:38px;margin:3px 0 1px}#sdTrackerFront .sd-road-base{position:absolute;left:6.25%;right:6.25%;height:10px;top:26px;border-radius:8px;background:#b8cbd2;border:2px solid #8dafba}#sdTrackerFront .sd-road-base:after{content:"";position:absolute;left:0;right:0;top:2px;border-top:2px dashed #f4fbfd}#sdTrackerFront .sd-road-dots{position:absolute;inset:26px 0 auto;display:grid;grid-template-columns:repeat(8,1fr);justify-items:center}#sdTrackerFront .sd-road-dots span{width:8px;height:8px;border:1px solid #6f99a3;background:#f5fafb;border-radius:50%}#sdTrackerFront .sd-road-dots span[data-road-state=full],#sdTrackerFront .sd-road-dots span[data-road-state=created]{background:#15957f}#sdTrackerFront .sd-road-dots span[data-road-state=partial]{background:#367eaf}#sdTrackerFront .sd-rider{position:absolute;left:var(--sd-goal);top:0;transform:translateX(-50%);pointer-events:none;z-index:1}#sdTrackerFront .sd-riding{animation:sd-bike-route var(--sd-ride-time) ease-in-out both}#sdTrackerFront .sd-route-loop{animation:sd-bike-loop var(--sd-ride-time,4s) linear infinite both}#sdTrackerFront .sd-route-paused .sd-route-loop{animation-play-state:paused}@keyframes sd-bike-loop{0%{left:6.25%;opacity:.15}5%{opacity:1}91%{left:var(--sd-goal);opacity:1}100%{left:var(--sd-goal);opacity:0}}@media(prefers-reduced-motion:reduce){#sdTrackerFront .sd-route-loop{animation:none!important}#sdTrackerFront .sd-pause-route{display:none}}@keyframes sd-bike-route{from{left:var(--sd-start)}to{left:var(--sd-goal)}}@media(prefers-reduced-motion:reduce){#sdTrackerFront .sd-riding{animation:none}}@media(max-width:550px){#sdTrackerFront .sd-track{grid-template-columns:repeat(8,minmax(62px,1fr))}#sdTrackerFront .sd-journey{overflow-x:auto}#sdTrackerFront .sd-road{min-width:496px}}</style>'+
 '<div class="sdbar"><b>Work Order to Dispatch</b><button type="button" id="sdRefresh">Refresh Live</button><button type="button" id="sdActual">New Actual Dispatch</button><button type="button" id="sdOld">Save Verified Old Dispatch</button></div><small id="sdStatus">Loading…</small><p id="sdStats"></p>'+
 '<details class="sd-pending" open><summary><b>Dispatch Pending · Confirmed Only</b></summary><p id="sdPendingSummary">Loading confirmed balances…</p><div class="sdscroll"><table><thead><tr><th>WO / Party</th><th>Order</th><th>Cut</th><th>Sent</th><th>To Dispatch</th></tr></thead><tbody id="sdPendingRows"></tbody></table></div><small>Cut Done is the saved WO cutting quantity, not pieces ready to ship. — means unknown or needs checking.</small></details>'+ 
 '<section id="sdTrackerFront" aria-label="Work Order Tracker"><div class="sd-front-head"><strong>Work Order Tracker</strong><small>Auto replay of saved route · no GPS</small></div><div class="sdbar"><label for="sdFind">Work Order</label><input id="sdFind" list="sdKnownWO" autocomplete="off" placeholder="e.g. 707"><datalist id="sdKnownWO"></datalist><button type="button" id="sdShow">Show Tracker</button></div><div id="sdTrail"></div><details id="sdDispatchCheck"><summary><b>Dispatch Check</b> · <span id="sdDispatchCheckCount">Loading…</span></summary><p><small>Unique WOs to verify. Packing slips alone do not confirm physical dispatch. No statuses are changed here.</small></p><ul id="sdDispatchCheckList" style="list-style:none;padding:0;display:grid;gap:10px"></ul></details></section>'+
 '<details><summary><b>Temporary Old Dispatch Sheet · Fill &amp; Copy</b></summary><div class="sdbar"><input id="sdSearch" placeholder="Search WO / party / PO" aria-label="Search worksheet"><select id="sdFilter" aria-label="Worksheet status"><option value="open">All not confirmed full</option><option value="review">Review only</option><option value="all">All work orders</option><option value="Partial">Partial</option></select><button type="button" id="sdCopy">Copy Filled Rows</button></div>'+
 '<p id="sdSummary"></p><div class="sdscroll"><table><thead><tr><th>WO / Order Details</th><th>Actually sent (total)</th><th>Status / Pending</th><th>Challan / Notes</th></tr></thead><tbody id="sdRows"></tbody></table></div><p id="sdReceipt" role="status"></p><textarea id="sdCopyText" hidden aria-label="Copy filled worksheet"></textarea></details>';
 const spot=node.querySelector('#sdTrackerFront');
 if(slot)slot.after(node);else host.prepend(node);placeTracker(spot,front);loadDraft();
 const stageTap=e=>{
  const pause=e.target.closest('.sd-pause-route');
  if(pause){
   const wrap=pause.closest('.sd-journey');if(!wrap)return;
   routePaused=!routePaused;
   wrap.classList.toggle('sd-route-paused',routePaused);
   pause.setAttribute('aria-pressed',String(routePaused));pause.textContent=routePaused?'Resume Route':'Pause Route';return;
  }
  const replay=e.target.closest('.sd-replay-route');
  if(replay){
   const wrap=replay.closest('.sd-journey'), bike=wrap?.querySelector('.sd-rider'), n=Number(bike?.dataset.riderPos);
   const note=wrap?.querySelector('.sd-stage-note');
   if(!bike||n<1){if(note)note.textContent='Order created. No later saved work to replay.';return;}
   if(root.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){if(note)note.textContent='Reduced motion is on. The rider marks the furthest saved stage.';return;}
   if(routePaused){routePaused=false;wrap.classList.remove('sd-route-paused');const toggle=wrap.querySelector('.sd-pause-route');toggle?.setAttribute('aria-pressed','false');if(toggle)toggle.textContent='Pause Route';}
   bike.classList.remove('sd-route-loop');void bike.offsetWidth;bike.classList.add('sd-route-loop');return;
  }
  const b=e.target.closest('[data-stage-index]');if(!b)return;
  const wrap=b.closest('[data-track-wo]');if(!wrap)return;
  selectedStage.set(wrap.dataset.trackWo,Number(b.dataset.stageIndex));
  for(const el of wrap.querySelectorAll('[data-stage-index]'))el.setAttribute('aria-pressed',String(el===b));
  wrap.querySelector('.sd-stage-note').textContent=b.dataset.stageNote;
 };
 node.addEventListener('click',stageTap);spot.addEventListener('click',stageTap);
 $('sdPendingRows').addEventListener('click',e=>{
  const b=e.target.closest('.sd-wo-toggle');if(!b)return;
  expandedWO=expandedWO===b.dataset.wo?null:b.dataset.wo;
  const wo=b.dataset.wo;drawPending();
  [...$('sdPendingRows').querySelectorAll('.sd-wo-toggle')].find(el=>el.dataset.wo===wo)?.focus({preventScroll:true});
 });
 $('sdDispatchCheckList').addEventListener('click',e=>{
  const b=e.target.closest('[data-dispatch-check-wo]');if(!b)return;
  const find=$('sdFind');find.value=b.dataset.dispatchCheckWo;find.dataset.touched='1';panelTrail();
  $('sdTrail').scrollIntoView({block:'nearest'}); 
 });
 $('sdRows').addEventListener('input',edit);$('sdRefresh').onclick=refresh;
 $('sdSearch').oninput=draw;$('sdFilter').onchange=draw;
 $('sdCopy').onclick=copy;$('sdShow').onclick=panelTrail;
 $('sdFind').addEventListener('input',e=>{e.target.dataset.touched='1';});
 $('sdFind').addEventListener('change',panelTrail);
 $('sdFind').addEventListener('keydown',e=>{if(e.key==='Enter')panelTrail()});
 $('sdActual').onclick=()=>{const b=$('packSlipOpen');if(b)b.click();else $('sdStatus').textContent='Open Packing Slip · Dispatch Balance from the dashboard.';};
 $('sdOld').onclick=()=>{const b=$('mdOpen');if(b)b.click();else $('sdStatus').textContent='Open OLD DISPATCH UPDATE · Partial / Full from the dashboard.';};
 void refresh();setInterval(()=>{if(!document.hidden&&node.offsetParent!==null&&!node.contains(document.activeElement))void refresh()},90000);
}
root.CFM_DISPATCH_FLOW={posted,trail,pendingRows,savedStages,dispatchCheckRows};
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
 let ticks=0;const id=setInterval(()=>{mount();if($('cfmFinalFront')?.contains($('sdPanel'))||++ticks>60)clearInterval(id)},500);
}
})(typeof window==='undefined'?globalThis:window);
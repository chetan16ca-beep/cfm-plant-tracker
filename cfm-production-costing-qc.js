(() => {
'use strict';
const $=id=>document.getElementById(id), A=x=>Array.isArray(x)?x:[], T=x=>String(x??'').trim(), N=x=>T(x).toUpperCase(),
 E=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
 wo=x=>{const s=N(x);return /^(CFM[- ]?)?0*[1-9][0-9]{0,8}$/.test(s)?s.replace(/^CFM[- ]?/,'').replace(/^0+/,''):''},
 validMoney=x=>{const s=T(x),n=Number(s);return s!==''&&Number.isFinite(n)&&n>=0&&n<=1e8?n:null},
 money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:0}).format(n),
 rounded=n=>Math.round(n*1000)/1000, marked=x=>x===true||N(x)==='TRUE'||T(x)==='1',
 storage='cfm-production-costing-rates-v1',
 sameSpec=r=>JSON.stringify([N(r.itemCode||r.eagleCode),N(r.description),N(r.description2),T(r.orderQty)]);
let db=null, orders=[], qc={}, current=null,busy=false,ready=false,tab='entry';
function usage(p,key){
 const rows=A(p.cutting).filter(c=>wo(c.workNo)===key&&!/ORDER ONLY|CUTTING PLAN/.test(N(c.entryType)));
 const groups=new Map();let review=0,actual=0,estimated=0;
 for(const c of rows){
  const metre=validMoney(c._physicalUsedMeters??c.usedMtr), cloth=N(c.cloth), roll=N(c.srlNo);
  if(!metre||(!cloth&&!roll)||marked(c._photoReviewPending)||marked(c._photoSRLReviewRequired)||(marked(c._photoQtyIsPartPieces)&&!T(c._photoPart)&&!T(c._redPenPart))){review++;continue}
  const key=roll?'ROLL '+roll:'CLOTH '+cloth;
  const g=groups.get(key)||{key,cloth,roll,m:0,est:false};
  const est=marked(c._stockUsageEstimated)||marked(c._physicalRollBalanceUnverified)||!marked(c._stockDeducted)||/ESTIMAT|AREA EQUIVALENT/.test(N(c._stockCalculationBasis));
  if(est)estimated+=metre;else actual+=metre;
  g.m+=metre;g.est||=est;groups.set(key,g);
 }
 return {groups:[...groups.values()],review,actual,estimated,count:rows.length};
}
function usageLabel(u){
 if(!u.count)return 'Not recorded';
 const pieces=[];
 if(u.actual>0)pieces.push(rounded(u.actual)+' m recorded'+(u.review?' (subtotal)':''));
 if(u.estimated>0)pieces.push(rounded(u.estimated)+' m estimated');
 if(u.review)pieces.push(u.review+' cutting entr'+(u.review===1?'y needs':'ies need')+' review');
 return pieces.join(' · ')||'Not recorded';
}
function department(p,key){
 const counts={};
 for(const d of A(p.departmentWork)){
  if(wo(d.workNo)!==key||marked(d.reportOnly))continue;
  const s=N(d.department||d.process||'OTHER'),n=Number(d.doneQty);
  const stage=/THREAD/.test(s)?'Thread Cut':/GUN|FINISH/.test(s)?'Finishing':/PACK/.test(s)?'Packing':/STITCH/.test(s)?'Stitching':/CUT/.test(s)?'Cutting':/QC|CHECK/.test(s)?'Checking':'Other';
  if(Number.isSafeInteger(n)&&n>=0)counts[stage]=(counts[stage]||0)+n;
 }return counts;
}
function packed(p,key){
 let q=0;for(const s of A(p.packingSlips)){
  if(!T(s.slipNo)||marked(s.draft)||!['MANUAL CONFIRMED SHIPMENT','MANUAL CONFIRMED COMBINED SHIPMENT'].includes(N(s.source)))continue;
  for(const i of A(s.items).length?s.items:[s])if(wo(i.workNo)===key&&/^\d{1,9}$/.test(T(i.thisDispatched??i.qty)))q+=Number(i.thisDispatched??i.qty);
 }return q;
}
function local(){try{const a=JSON.parse(localStorage.getItem(storage)||'{}');return {rates:a.rates||{},orders:a.orders||{}}}catch{return {rates:{},orders:{}}}}
function postLocal(a){localStorage.setItem(storage,JSON.stringify(a))}
function endpoint(q){return CLOUD_URL+'/rest/v1/cfm_production_qc?'+q}
async function api(q,method='GET',payload){
 let c=new AbortController(),timer=setTimeout(()=>c.abort(),18000);
 try{let r=await fetch(endpoint(q),{method,headers:{...cloudHeaders(),Prefer:'return=representation'},signal:c.signal,body:payload?JSON.stringify(payload):undefined});
 let data=await r.json().catch(()=>null);
 if(!r.ok)throw Error(data?.code==='23505'?'Another device saved this order. Reload before saving.':(data?.message||'QC database unavailable ('+r.status+')'));
 if(!Array.isArray(data))throw Error('QC response could not be verified.');return data;
 }finally{clearTimeout(timer)}
}
async function allQC(){
 const rows=[];
 for(let offset=0;;offset+=500){
  const page=await api('select=*&order=work_no.asc&limit=500&offset='+offset);
  rows.push(...page);
  if(page.length<500)return rows;
 }
}
function list(p){
 const map=new Map(),dup=new Set();
 for(const r of A(p.pending)){let k=wo(r.workNo);if(!k)continue;if(map.has(k))dup.add(k);map.set(k,r)}
 return [...map].filter(([k,r])=>!dup.has(k)&&!marked(r.archived)&&N(r.status)!=='ARCHIVED'&&Number.isSafeInteger(Number(r.orderQty))&&Number(r.orderQty)>0).map(([k,r])=>({...r,key:k})).sort((a,b)=>Number(b.key)-Number(a.key));
}
function say(s){$('pqMsg').textContent=s}
function order(){return orders.find(r=>r.key===current)}
function record(){return qc[current]||{pass:0,rework:0,reject:0,reason:'',assigned:'',version:0}}
function escOptions(rows){return rows.map(r=>'<option value="'+E(r.key)+'">'+E(r.workNo+' · '+T(r.party)+' · '+T(r.description))+'</option>').join('')}
function available(){
 const q=N($('pqFind').value);return orders.filter(r=>!q||[r.key,r.workNo,r.party,r.poNo,r.description].some(x=>N(x).includes(q)));
}
function filter(){let rows=available();$('pqWO').innerHTML='<option value="">Select Work Order ('+rows.length+')</option>'+escOptions(rows);
 if(rows.some(r=>r.key===current))$('pqWO').value=current;}
async function sync(){
 if(busy)return;busy=true;ready=false;say('Loading live Work Orders and QC…');$('pqBody').innerHTML='';
 try{const [snap,rows]=await Promise.all([cloudFetch(),allQC()]);if(!Array.isArray(snap?.payload?.pending))throw Error('Live ERP unavailable.');
 db=snap.payload;orders=list(db);qc=Object.fromEntries(rows.map(r=>[r.work_no,r]));ready=true;filter();render();say('Live ERP · '+orders.length+' Work Orders');}
 catch(e){say(e.message)}finally{busy=false;}
}
function costModel(p,r,q,settings,orderRates){
 const u=usage(p,r.key),groups=u.groups.map(g=>({...g,rate:validMoney(orderRates?.[g.key]??settings.rates[g.key]??settings.rates['CLOTH '+g.cloth])}));
 const c=orderRates && typeof orderRates==='object'?orderRates:{};
 const charges=['labour','consumables','overhead'].map(k=>validMoney(c[k]));let cloth=groups.reduce((s,g)=>s+(g.rate===null?0:g.rate*g.m),0);
 const calculated=groups.length>0&&groups.every(g=>g.rate!==null)&&charges.every(n=>n!==null)&&!u.review;
 const total=calculated?cloth+charges.reduce((a,b)=>a+b,0):null;const unit=total!==null&&q.pass>0?total/q.pass:null;
 const final=unit!==null&&u.estimated===0&&Number(q.version)>0&&Number(q.rework)===0&&Number(q.pass)+Number(q.reject)===Number(r.orderQty);
 return {u,groups,charges,total,unit,cloth,final,estimated:u.estimated>0,planned:validMoney(c.planned),quote:validMoney(c.quote)};
}

 const rateFields=[['labour','pqLab','Labour'],['consumables','pqCons','Consumables'],['overhead','pqOver','Overhead']];
 function draftCost(p,r,q,settings,read){
  const u=usage(p,r.key), rates={}, missing=[];
  for(const [k,id,label] of [...rateFields,...u.groups.map((g,i)=>[g.key,'pqRate'+i,'rate for '+g.key])]){
   const raw=T(read(id));rates[k]=raw;
   if(validMoney(raw)===null)missing.push(label);
  }
  return {model:costModel(p,r,q,settings,rates),missing};
 }
 function updateDraftCost(){
  const pane=$('pqLiveCost'),r=order();if(!pane||!r||!db)return;
  const {model:m,missing}=draftCost(db,r,record(),local(),id=>$(id)?.value);
  if(!m.u.groups.length||m.u.review){
   pane.innerHTML='<b>Auto Calculate</b><small class="pqBlock">'+(m.u.review?'Review '+m.u.review+' cutting entr'+(m.u.review===1?'y':'ies')+' before calculating.':'No usable Cutting metres saved for this Work Order.')+'</small>';return;
  }
  if(m.total===null){
   pane.innerHTML='<b>Auto Calculate</b><small class="pqBlock">Enter valid '+E(missing.join(', '))+'. Use 0 only if a charge does not apply.</small>';return;
  }
  const status=m.final?'Final':'Provisional';
  pane.innerHTML='<b>Auto Calculate · '+status+'</b><div class="pqGrid"><div><small>Batch Cost</small><strong class="pqBlock">'+money(m.total)+'</strong></div><div><small>Cost per QC-pass piece</small><strong class="pqBlock">'+(m.unit===null?'Pending QC pass':money(m.unit))+'</strong></div></div><small class="pqBlock">'+(m.estimated?'Cutting metres are estimated. ':'')+'Save Cost Inputs only to keep these rates on this browser.</small>';
 }
function comparePrior(p,r,rows,results,settings){
 return rows.filter(x=>Number(x.key)<Number(r.key)&&N(r.party)&&N(x.party)===N(r.party)&&sameSpec(x)===sameSpec(r)&&settings.orders[x.key]&&results[x.key]?.pass>0).sort((a,b)=>Number(b.key)-Number(a.key)).map(x=>({r:x,m:costModel(p,x,results[x.key],settings,settings.orders[x.key])})).find(x=>x.m.final);
}
function countBar(r,q){return '<div class="pqCards">'+[['Order',r.orderQty,''],['QC Pass',q.pass,'green'],['Rework',q.rework,'amber'],['Reject',q.reject,'red']].map(([l,n,c])=>'<div class="'+c+'"><b>'+E(n)+'</b><small>'+l+'</small></div>').join('')+'</div>'}
const input=(id,v,type='number',extra='')=>'<input id="'+id+'" type="'+type+'" '+(type==='number'?' min="0" inputmode="decimal" ':'')+extra+' value="'+E(v)+'">';

const sheets=new Set(['log','rejects','actions','quality']);
function sheetRows(results,orderRows,query){
 const map=new Map(orderRows.map(r=>[r.key,r])),term=N(query);
 return Object.values(results).filter(q=>Number(q.version)>0&&wo(q.work_no)).map(q=>{
  const key=wo(q.work_no),r=map.get(key),pass=Number(q.pass)||0,rework=Number(q.rework)||0,reject=Number(q.reject)||0;
  return {key,product:T(r?.description),party:T(r?.party),po:T(r?.poNo),planned:q.order_qty??r?.orderQty??'—',pass,rework,reject,inspected:pass+rework+reject,reason:T(q.reason),owner:T(q.assigned),ts:Date.parse(q.updated_at||q.created_at)||0,linked:!!r};
 }).filter(r=>!term||['CFM-'+r.key,r.key,r.product,r.party,r.po,r.reason,r.owner].some(v=>N(v).includes(term))).sort((a,b)=>b.ts-a.ts||Number(b.key)-Number(a.key));
}
function sheetTotals(rows){
 const reasons=new Map(),tot={inspected:0,pass:0,rework:0,reject:0};
 for(const r of rows){
  for(const k of Object.keys(tot))tot[k]+=r[k];
  if(r.reject){const name=r.reason||'Reason not recorded',k=N(name),x=reasons.get(k)||{name,count:0,orders:0};x.count+=r.reject;x.orders++;reasons.set(k,x);}
 }
 return {...tot,reasons:[...reasons.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))};
}
const pct=(a,b)=>b?(a/b*100).toFixed(1)+'%':'—';
const cell=x=>E(x||'—');
const dateFormat=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium'});
const sheetTable=(title,headers,rows)=>'<div class="pqSheet" tabindex="0" role="region" aria-label="'+E(title)+'"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+E(h)+'</th>').join('')+'</tr></thead><tbody>'+
 (rows.length?rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'">No matching QC records</td></tr>')+'</tbody></table></div>';
const sheetLink=(r,label)=>r.linked?'<button class="pqSheetLink" type="button" data-pqwo="'+E(r.key)+'">'+E(label)+'</button>':E(label);
function renderSheet(pane){
 const rows=sheetRows(qc,orders,$('pqFind').value),tot=sheetTotals(rows);
 let title,note,body;
 if(tab==='log'){
  title='Inspection Log';note='One latest saved QC result per Work Order. Quantities are cumulative, not individual inspections.';
  body=sheetTable(title,['Last Updated','Work Order','Product','Customer','Order Qty','Inspected','Pass','Rework','Reject','Reason','Rework Owner'],rows.map(r=>[r.ts?E(dateFormat.format(new Date(r.ts))):'—',sheetLink(r,'CFM-'+r.key),cell(r.product),cell(r.party),E(r.planned),r.inspected,r.pass,r.rework,r.reject,cell(r.reason),cell(r.owner)]));
 }else if(tab==='rejects'){
  title='Rejections by Reason';note='Counts rejected pieces using the latest saved reason for each Work Order.';
  body=sheetTable(title,['Reason','Rejected Pieces','Work Orders','Share of Rejects'],tot.reasons.map(r=>[E(r.name),r.count,r.orders,pct(r.count,tot.reject)]));
 }else if(tab==='actions'){
  title='Corrective Actions';note='Open rework appears here until the actual recheck moves those pieces to Pass or Reject in Home / QC Entry.';
  body=sheetTable(title,['Work Order','Product','Open Rework','Reason','Assigned To','Status','Next Action'],rows.filter(r=>r.rework>0).map(r=>[E('CFM-'+r.key),cell(r.product),r.rework,cell(r.reason),E(r.owner||'Not assigned'),'Open',r.linked?sheetLink(r,'Open QC / Recheck'):'Work Order not in current list']));
 }else{
  title='Quality Dashboard';note='The search above filters these totals. Rates use all inspected pieces (Pass + Rework + Reject).';
  body='<div class="pqMetrics">'+[['Work Orders',rows.length],['Inspected',tot.inspected],['Pass',tot.pass],['Open Rework',tot.rework],['Rejected',tot.reject],['Pass Rate',pct(tot.pass,tot.inspected)],['Reject Rate',pct(tot.reject,tot.inspected)]].map(([k,v])=>'<div><small>'+E(k)+'</small><b>'+E(v)+'</b></div>').join('')+'</div><h4>Top Rejection Reasons</h4>'+
  sheetTable('Top Rejection Reasons',['Reason','Rejected Pieces','Share of Rejects'],tot.reasons.slice(0,5).map(r=>[E(r.name),r.count,pct(r.count,tot.reject)]));
 }
 pane.innerHTML='<section class="pqWhite"><h3>'+E(title)+'</h3><p>'+E(note)+'</p>'+body+'</section>';
 pane.querySelectorAll('[data-pqwo]').forEach(b=>b.onclick=()=>{current=b.dataset.pqwo;$('pqFind').value='';filter();$('pqTabEntry').click()});
}
function render(){
 const pane=$('pqBody'); if(ready&&sheets.has(tab)){renderSheet(pane);return;} if(!ready||!order()){pane.innerHTML='<p>Select a Work Order to start.</p>';return;}
 const r=order(),q=record(),u=usage(db,r.key), pk=packed(db,r.key), departments=department(db,r.key);
 let s='<section class="pqWhite"><b>'+E(r.workNo)+' · '+E(r.description)+'</b><small class="pqBlock">'+E(r.party)+(r.poNo?' · PO '+E(r.poNo):'')+'</small></section>'+countBar(r,q);
 if(tab==='entry'){
 s+='<section class="pqWhite"><b>Auto from ERP</b><p>Cutting metres: '+E(usageLabel(u))+
 '</p><p>Department entry totals: '+E(Object.entries(departments).map(([k,v])=>k+' '+v).join(' · ')||'None saved')+'</p><small>Stage totals can include component pieces. They are not QC passes.</small></section>';
 s+='<section class="pqWhite"><b>Quick QC Entry</b><p>Enter cumulative totals for this Work Order. For a successful recheck, reduce Rework and increase Pass.</p><div class="pqGrid"><label>Pass'+input('pqPass',q.pass)+'</label><label>Rework'+input('pqRew',q.rework)+'</label><label>Reject'+input('pqRej',q.reject)+'</label></div><label>Reason'+input('pqReason',q.reason,'text','maxlength="300" placeholder="Seam open, size mismatch…"')+'</label><label>Rework assigned to'+input('pqAssign',q.assigned,'text','maxlength="80" placeholder="Department / person"')+'</label><div class="pqActions"><button id="pqSaveQC" class="pqPrimary" type="button">Save QC Result</button></div><small>After the first save, packing on this Work Order is limited to saved Pass qty. Previously saved dispatches stay intact.</small></section>';
  s+='<section class="pqWhite"><b>Packing Readiness</b><p>Final Packing Slips: '+pk+' pcs · Pass pieces available to pack: '+(q.version?Math.max(0,q.pass-pk):'Not recorded')+'</p></section>';
 }else{
 const settings=local(),cost=settings.orders[r.key]||{},m=costModel(db,r,q,settings,cost);
 const fld=(id,k,label)=>'<label>'+label+input(id,cost[k],'number','step="0.01"')+'</label>';
 s+='<section class="pqWhite"><b>Cost &amp; Margin</b><p>Rates and cost inputs stay in this browser. QC and production use live ERP.</p><div class="pqGrid">';
 s+=m.groups.map((g,i)=>'<label>'+E(g.key)+(g.roll&&g.cloth?' · '+E(g.cloth):'')+' · '+rounded(g.m)+' m · ₹/m'+input('pqRate'+i,g.rate===null?'':g.rate,'number','step="0.01"')+'</label>').join('');
 s+=fld('pqLab','labour','Labour ₹')+fld('pqCons','consumables','Consumables ₹')+fld('pqOver','overhead','Overhead ₹')+fld('pqPlan','planned','Planned batch ₹ (optional)')+fld('pqQuote','quote','Quote ₹/piece ex GST (optional)')+'</div><p><small>Use 0 only if a charge really does not apply. Rates will be reused for the same roll or cloth key on this browser.</small></p><div id="pqLiveCost" role="status" aria-live="polite" style="background:#e8f5e9;border:1px solid #b4d6bb;border-radius:8px;padding:10px;margin:10px 0"></div><button type="button" id="pqCostSave" class="pqPrimary">Save Cost Inputs</button></section>';
 const costLabel=m.total===null?'Cost Pending':money(m.total)+(m.final?'':' · Provisional');
 s+='<section class="pqWhite" id="pqPrintable"><b>CFM Cost Report · '+E(r.workNo)+' · '+E(r.description)+'</b><p>Cutting metres: '+E(usageLabel(m.u))+'</p><p>Batch cost: <strong>'+costLabel+'</strong> · QC Pass: '+q.pass+' pcs</p><p>Cost per QC-pass piece: <strong>'+(m.unit===null?'Pending':money(m.unit)+(m.final?'':' · Provisional'))+'</strong></p>';
 if(m.total!==null)s+='<p>Cloth '+money(m.cloth)+' · Labour '+money(m.charges[0])+' · Consumables '+money(m.charges[1])+' · Overhead '+money(m.charges[2])+'</p>';
 if(!m.final)s+='<small>Final cost requires reviewed Cutting usage, complete QC and entered charges.</small>';
 if(m.total!==null&&m.planned!==null)s+='<p>Plan '+money(m.planned)+' · Actual minus plan '+money(m.total-m.planned)+'</p>';
 if(m.final&&m.quote!==null&&m.quote>0)s+='<p>Quote '+money(m.quote)+' · Gross profit '+money(m.quote-m.unit)+' / pc · Margin '+((m.quote-m.unit)/m.quote*100).toFixed(1)+'%</p>';
 const old=m.final?comparePrior(db,r,orders,qc,settings):null;
 s+='<p>Repeat order: '+(old?E(old.r.workNo)+' '+money(old.m.unit)+' → '+E(r.workNo)+' '+money(m.unit)+' / pc':m.final?'No finalized same-customer order with matching spec and qty.':'Available after current cost and QC are final.')+'</p></section><button type="button" id="pqPrint">Print / PDF</button>';
 }
 pane.innerHTML=s;if($('pqSaveQC'))$('pqSaveQC').onclick=saveQC;if($('pqCostSave')){
  $('pqCostSave').onclick=saveCost;
  pane.querySelectorAll('input[type="number"]').forEach(field=>field.addEventListener('input',updateDraftCost));
  updateDraftCost();
 }
 if($('pqGoQC'))$('pqGoQC').onclick=()=>$('pqTabEntry').click();
 if($('pqPrint'))$('pqPrint').onclick=()=>{let w=window.open('','_blank');if(!w){say('Allow pop-ups to print the report.');return;}w.opener=null;w.document.write('<!doctype html><title>CFM Cost Report</title><style>body{font:16px system-ui;padding:24px} b{font-size:20px}</style>'+$('pqPrintable').innerHTML);w.document.close();w.focus();setTimeout(()=>w.print(),200)};
}
async function saveQC(){
 if(busy||!ready||!order())return;
 const old=record(),r=order(),v=id=>T($(id).value),nums=['pqPass','pqRew','pqRej'].map(id=>/^\d{1,7}$/.test(v(id))?Number(v(id)):NaN);
 if(nums.some(n=>!Number.isSafeInteger(n))||nums.reduce((a,b)=>a+b,0)>r.orderQty){say('Use whole numbers. Pass + Rework + Reject must fit order qty.');return;}
 if(nums[0]<old.pass||nums[2]<old.reject){say('Saved Pass/Reject cannot be reduced. Recheck by moving Rework to Pass or Reject.');return;}
 if((nums[1]||nums[2])&&!v('pqReason')){say('Enter a reason for Rework / Reject.');return;}
 if(nums[1]&&!v('pqAssign')){say('Enter who will handle the rework.');return;}
 if(nums[0]<packed(db,r.key)){say('Pass qty cannot be below final Packing Slip qty.');return;}
 if(!nums.some(n=>n>0)&&!old.version){say('Enter at least one actual QC piece.');return;}
 const cmd={work_no:r.key,order_qty:Number(r.orderQty),pass:nums[0],rework:nums[1],reject:nums[2],reason:v('pqReason'),assigned:v('pqAssign'),version:old.version+1};
 if(old.version&&['pass','rework','reject','reason','assigned','order_qty'].every(k=>old[k]===cmd[k])){say('This QC result is already saved.');return;}
 busy=true;const btn=$('pqSaveQC');btn.disabled=true;say('Saving QC to live ERP…');
 try{const rows=await api(old.version?'work_no=eq.'+r.key+'&version=eq.'+old.version:'select=*',old.version?'PATCH':'POST',cmd);
 if(rows.length!==1||rows[0].version!==cmd.version)throw Error('QC changed on another device. Reload before saving.');
 qc[r.key]=rows[0];render();say('QC saved · '+r.workNo+' · '+cmd.pass+' passed.');
 }catch(e){say(e.message+' If unsure, reload QC to verify before retrying.');}finally{busy=false;btn.disabled=false;}
}
function saveCost(){
 if(!order())return;const r=order(),data=local(),u=usage(db,r.key),c={},vals=[['labour','pqLab'],['consumables','pqCons'],['overhead','pqOver'],['planned','pqPlan'],['quote','pqQuote'],...u.groups.map((g,i)=>[g.key,'pqRate'+i])];
 for(const [k,id] of vals){const raw=T($(id).value),n=validMoney(raw);if(raw&&n===null){say('Enter a valid amount for '+k+'.');return;}if(n!==null)c[k]=n;}
 for(const g of u.groups)if(c[g.key]!==undefined)data.rates[g.key]=c[g.key];
 data.orders[r.key]=c;try{postLocal(data);render();say('Cost inputs saved on this browser.');}catch(e){say('Browser could not save cost inputs.');}
}
function mount(){
 if($('pqDialog'))return;
 const d=document.createElement('dialog');d.id='pqDialog';d.innerHTML='<style>#pqDialog{box-sizing:border-box;width:min(800px,96vw);max-height:90vh;background:#eef3f9;color:#162c45;border:1px solid #b5c9da;border-radius:16px;padding:18px;font:15px system-ui;overflow:auto} #pqDialog::backdrop{background:#07192a91} #pqDialog *{box-sizing:border-box} #pqDialog h2{font-size:24px;margin:0} #pqDialog button{cursor:pointer;border:1px solid #b7cad9;background:white;color:#152e46;padding:9px 13px;border-radius:8px;font-weight:700} #pqDialog .pqPrimary,#pqDialog button[aria-selected="true"]{background:#176353;color:#fff;border-color:#176353} #pqDialog input,#pqDialog select{width:100%;max-width:100%;color:#162c45;background:#fff;border:1px solid #b5c9da;border-radius:7px;padding:9px;display:block;font:inherit} #pqDialog label{display:block;margin-top:10px} #pqDialog small{color:#48637c} #pqDialog .pqBlock{display:block} #pqDialog p{margin:8px 0} .pqHead,.pqActions{display:flex;gap:7px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:10px} .pqTabs{display:flex;gap:5px;flex-wrap:wrap;margin:10px 0} .pqCards,.pqGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(125px,100%),1fr));gap:7px} .pqCards{grid-template-columns:repeat(4,minmax(0,1fr))} .pqCards>div,.pqWhite{background:#fff;border-radius:10px;padding:12px;margin:7px 0} .pqCards>div{padding:8px}.pqCards b,.pqCards small{display:block}.pqCards b{font-size:22px}.pqCards .green{background:#dbf3e9}.pqCards .amber{background:#fff0db}.pqCards .red{background:#ffe9ee} #pqMsg{font-weight:700;min-height:22px} .pqActions{margin-top:12px} @media(max-width:500px){#pqDialog{padding:12px}#pqDialog h2{font-size:20px}.pqCards small{font-size:11px}}#pqDialog .pqTabs{flex-wrap:nowrap;overflow-x:auto;padding-bottom:5px;scrollbar-width:thin}#pqDialog [data-pqtab]{white-space:nowrap;flex:none}#pqDialog .pqSheet{overflow:auto;max-height:55vh;border:1px solid #b7c7b9}#pqDialog .pqSheet table{border-collapse:separate;border-spacing:0;width:100%;font-size:13px}#pqDialog .pqSheet th,#pqDialog .pqSheet td{white-space:nowrap;text-align:left;border-bottom:1px solid #d7dcc7;border-right:1px solid #d7dcc7;padding:8px 10px}#pqDialog .pqSheet th{position:sticky;top:0;background:#216447;color:white;z-index:1}#pqDialog .pqSheet td{background:#fff8d8}#pqDialog .pqSheet tr:nth-child(even) td{background:#fffdf0}#pqDialog .pqSheet td:first-child{background:#e8f5e9}#pqDialog .pqMetrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:8px}#pqDialog .pqMetrics div{border:1px solid #c5d9ca;background:#eef8ef;border-radius:6px;padding:8px}#pqDialog .pqMetrics b{display:block;font-size:21px}#pqDialog .pqSheetLink{color:#134e70;text-decoration:underline}</style><header class="pqHead"><h2>QC Toolkit</h2><div><button type="button" id="pqRefresh">Reload</button> <button type="button" id="pqClose">Close</button></div></header><p id="pqMsg" role="status"></p><label>Find Work Order<input id="pqFind" type="search" placeholder="WO, product, company, PO or QC reason"></label><label>Work Order<select id="pqWO"><option value="">Loading…</option></select></label><nav class="pqTabs"><button type="button" id="pqTabEntry" data-pqtab="entry" aria-selected="true">Home / QC Entry</button><button type="button" data-pqtab="log" aria-selected="false">Inspection Log</button><button type="button" data-pqtab="rejects" aria-selected="false">Rejections by Reason</button><button type="button" data-pqtab="actions" aria-selected="false">Corrective Actions</button><button type="button" data-pqtab="quality" aria-selected="false">Quality Dashboard</button><button type="button" data-pqtab="cost" aria-selected="false">Cost &amp; Compare</button></nav><main id="pqBody"></main>';
 document.body.appendChild(d);
 $('pqFind').oninput=()=>{filter();if(ready&&sheets.has(tab))render()};$('pqFind').onkeydown=e=>{if(e.key==='Enter'&&available().length===1&&!busy){current=available()[0].key;filter();render()}};
 $('pqWO').onchange=()=>{if(!busy){current=$('pqWO').value;render()}};
 $('pqRefresh').onclick=sync;$('pqClose').onclick=()=>d.close();
 d.querySelectorAll('[data-pqtab]').forEach(b=>b.onclick=()=>{if(busy)return;tab=b.dataset.pqtab;d.querySelectorAll('[data-pqtab]').forEach(x=>x.setAttribute('aria-selected',String(x===b)));render()});
}
window.CFMProductionQC={open(){mount();const d=$('pqDialog');if(!d.open)d.showModal();sync();}};
})();
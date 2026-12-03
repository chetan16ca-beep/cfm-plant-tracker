/* Read-only opening production queue derived from saved Cloud records. */
(function (root) {
 'use strict';
 const dayPat=/^\d{4}-\d{2}-\d{2}$/;
 const normalize=v=>String(v??'').trim().toUpperCase();
 const workKey=v=>normalize(v).replace(/^CFM[- ]*(?=\d)/,'');
 const qty=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:typeof v==='string'&&/^\d+$/.test(v.trim())&&Number.isSafeInteger(Number(v))?Number(v):null;
 const stageNames=['Cutting','Stitching','Packing','Delivery'];
 const closed=new Set(['CLOSED','CANCELLED','CANCELED','ARCHIVED','DELETED']);
 const plantDate=(date=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).filter(x=>x.type!=='literal').reduce((o,x)=>(o[x.type]=x.value,o),{});
 function dayText(date){const {year,month,day}=plantDate(date);return [year,month,day].join('-');}
 function nextDay(date){const d=new Date(dayText(date)+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);}
 function planTotals(records,day){
  const totals=new Map(), daily=new Set();
  for(const rec of records){
   if(!stageNames.includes(rec?.department)||!dayPat.test(rec.plan_date)||rec.plan_date>=day||!Array.isArray(rec.plan))continue;
   for(const line of rec.plan){
    if(!Array.isArray(line))continue;
    const wo=workKey(line[0]);if(!wo)continue;
    const key=rec.department+'|'+wo, dk=rec.plan_date+'|'+key, n=qty(line[5]);
    // A blank in an unfilled plan is not zero or a completed entry.
    if(line[5]==null||String(line[5]).trim()==='')continue;
    const prev=totals.get(key);
    if(daily.has(dk)||n===null||prev===null||!Number.isSafeInteger((prev??0)+n))totals.set(key,null);
    else totals.set(key,(prev??0)+n);
    daily.add(dk);
   }
  }
  return totals;
 }
 function actualDispatch(x,day){
  const history=x.manualDispatchHistory;
  if(Array.isArray(history)&&history.length){
   if(history.some(h=>!h||String(h.dispatchDate??'').trim()!==''&&!dayPat.test(h.dispatchDate)||typeof h.recordedAt!=='string'||!Number.isFinite(Date.parse(h.recordedAt))||qty(h.total)===null))return null;
   // Legacy confirmations carry an actual cumulative quantity and a save timestamp,
   // but no shipment date. Use save date for inclusion only; never show it as a shipment date.
   const events=history.filter(h=>dayText(new Date(h.recordedAt))<day&&(!h.dispatchDate||h.dispatchDate<day)).slice().sort((a,b)=>Date.parse(a.recordedAt)-Date.parse(b.recordedAt));
   if(events.length===0)return 0;
   if(events.length>1&&events.at(-2).recordedAt===events.at(-1).recordedAt&&qty(events.at(-2).total)!==qty(events.at(-1).total))return null;
   return qty(events.at(-1).total);
  }
  if(x.dispatchDoneAt||x.dispatchDate||['DISPATCHED','DELIVERED'].includes(normalize(x.dispatchStatus))||['DISPATCHED','DELIVERED'].includes(normalize(x.status))){
   // A date alone may be scheduled; require explicit completion or review instead.
   if(!x.dispatchDoneAt&&!['DISPATCHED','DELIVERED'].includes(normalize(x.dispatchStatus))&&!['DISPATCHED','DELIVERED'].includes(normalize(x.status)))return null;
   return qty(x.dispatchQty);
  }
  return 0;
 }
 function build(snapshot,records,day,options={}){
  if(!Array.isArray(snapshot?.pending)||!Array.isArray(records)||!dayPat.test(day))throw new Error('Cloud planning data is incomplete.');
  const totals=planTotals(records,day), prior=options.deliveryPlanDay&&options.deliveryPlanDay!==day?planTotals(records,options.deliveryPlanDay):totals, seen=new Map(), rows=[];
  for(const x of snapshot.pending){const n=workKey(x?.workNo);if(n)seen.set(n,(seen.get(n)??0)+1);}
  for(const x of snapshot.pending){
   const wo=workKey(x?.workNo);
   if(!wo||closed.has(normalize(x.status))||x.archived===true||x.isDummy===true||['755','756'].includes(wo))continue;
   const order=qty(x.orderQty), shipped=actualDispatch(x,day);
   if(order!==null&&order>0&&shipped===order&&seen.get(wo)===1)continue;
   const row={wo:x.workNo,party:x.party,product:x.description,order,cut:null,stitch:null,pack:null,waiting:null,ready:null,shipped,deliveryPlan:prior.get('Delivery|'+wo)??null,notes:[]};
   if(['DISPATCHED','DELIVERED'].includes(normalize(x.status))||['DISPATCHED','DELIVERED'].includes(normalize(x.dispatchStatus))){
    row.reviewOnly=true;row.notes.push('Marked dispatched; verify older shipment quantity. Not in active planning.');
    if(!rows.some(r=>workKey(r.wo)===wo))rows.push(row);continue;
   }
   if(seen.get(wo)!==1){row.notes.push('Duplicate WO; review before planning');if(rows.some(r=>workKey(r.wo)===wo))continue;rows.push(row);continue;}
   if(order===null||order<1){row.notes.push('Order quantity not verified');rows.push(row);continue;}
   const cuts=totals.get('Cutting|'+wo), stitches=totals.get('Stitching|'+wo), packs=totals.get('Packing|'+wo), delivery=totals.get('Delivery|'+wo);
   const master=qty(x.cutQty), cut=cuts===null?null:master===null?(cuts??null):Math.max(master,cuts??0);
   row.waiting=shipped===null||shipped>order?null:order-shipped;
   if(shipped===null||shipped>order)row.notes.push('Verify actual dispatch history');
   if(cut===null||cut>order||shipped!==null&&shipped>cut){row.notes.push('Verify cutting totals');rows.push(row);continue;}
   row.cut=order-cut;
   if(x._photoCuttingQtyReview){row.cut=null;row.notes.push('Cutting photo total needs review');rows.push(row);continue;}
   const stitch=stitches===undefined?null:stitches, pack=packs===undefined?null:packs;
   const contradictory=stitch!==null&&stitch>cut||pack!==null&&pack>cut||stitch!==null&&pack!==null&&pack>stitch||shipped!==null&&pack!==null&&shipped>pack;
   if(contradictory){row.notes.push('Stage totals conflict; verify stitching, packing or dispatch');rows.push(row);continue;}
   if(cut===0){row.stitch=0;row.pack=0;row.ready=0;}
   else {
    if(stitch!==null)row.stitch=cut-Math.max(stitch,pack??0,shipped??0);
    else if(pack===cut||shipped===cut)row.stitch=0;
    else row.notes.push('No verified stitching total');
    if(stitch!==null&&pack!==null)row.pack=stitch-pack;
    else if(stitch===0&&pack===null||pack===cut)row.pack=0;
    else row.notes.push('No verified packing balance');
    if(pack!==null&&shipped!==null&&(delivery===undefined||delivery!==null&&delivery<=shipped))row.ready=Math.max(0,pack-shipped);
    else if(delivery===null||delivery!==undefined&&shipped!==null&&delivery>shipped)row.notes.push('Verify planned deliveries against actual dispatch before sending');
    else row.notes.push('Dispatch-ready quantity not verified');
   }
   rows.push(row);
  }
  return rows;
 }
 async function load(defaults){
  const headers=defaults.headers;
  const request=async (url, extra={})=>{
   const result=await fetch(url,{headers:{...headers,...extra},cache:'no-store'});
   if(!result.ok)throw new Error('Cloud data unavailable ('+result.status+').');
   const data=await result.json();
   if(!Array.isArray(data))throw new Error('Unexpected Cloud response.');
   return {data,result};
  };
  const stateTask=request(defaults.snapshotUrl);
  const planTask=(async()=>{
   const records=[];
   for(let offset=0;;offset+=500){
    const url=new globalThis.URL('/rest/v1/cfm_department_daily_plans',defaults.snapshotUrl);
    url.searchParams.set('select','plan_date,department,plan');
    url.searchParams.set('order','plan_date.asc,department.asc');
    url.searchParams.set('limit','500');
    url.searchParams.set('offset',String(offset));
    const {data,result}=await request(url.href,{Prefer:'count=exact'});
    records.push(...data);
    const total=Number((result.headers.get('Content-Range')??'').split('/')[1]);
    if(Number.isSafeInteger(total)&&records.length>=total||data.length<500&&(!Number.isFinite(total)||records.length===total))return records;
    if(data.length!==500||offset>=19500)throw new Error('Could not verify complete plan history.');
   }
  })();
  const [{data},plans]=await Promise.all([stateTask,planTask]);
  if(data.length!==1)throw new Error('Could not verify current Cloud Work Orders.');
  return {snapshot:data[0].payload,plans};
 }
 function make(type,text,cls){
  const el=document.createElement(type);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;return el;
 }
 function mount(target,source){
  if(!target||target.dataset.cfmMounted)return;
  target.dataset.cfmMounted='yes';
  const title=make('h3','Next-day Auto Plan'), help=make('p','Latest Cloud snapshot, not past-date history. A dash means not verified. Cutting balance is not an instruction to cut without approved dimensions.');
  const refresh=make('button','Refresh Cloud Plan','primary'), status=make('p',''), tableWrap=make('div');
  refresh.type='button';status.setAttribute('role','status');tableWrap.style.overflowX='auto';
  target.append(title,help,refresh,status,tableWrap);
  function draw(rows){
   const table=make('table');table.style.minWidth='980px';
   const thead=make('thead'), heading=make('tr');
   ['Work Order','Company / Product','Order Qty','Cutting Balance','Ready for Stitching','Ready for Packing','Packed, Not Dispatched','Actual Dispatched','Dispatch Balance','Prior Delivery Plan Done*','Review'].forEach(x=>{const th=make('th',x);th.scope='col';heading.append(th);});
   thead.append(heading);table.append(thead);
   const tbody=make('tbody');
   for(const row of rows.filter(r=>!r.reviewOnly)){
    const line=make('tr');
    [row.wo,[row.party,row.product].filter(Boolean).join(' · '),row.order,row.cut,row.stitch,row.pack,row.ready,row.shipped,row.waiting,row.deliveryPlan,row.notes.join('; ')].forEach(x=>line.append(make('td',x??'—')));
    tbody.append(line);
   }
   table.append(tbody);tableWrap.replaceChildren(table,make('small','* Prior Delivery Plan Done is planning history, not proof of shipment. Dispatch Balance = Order Qty minus actual dispatch, including pieces still in production. Check labels and dispatch documents before sending.'));
   const review=rows.filter(r=>r.reviewOnly);if(review.length){const detail=make('details'),list=make('ul');detail.append(make('summary',review.length+' older dispatched WOs · records to verify (not in plan)'),list);review.forEach(r=>list.append(make('li',r.wo+' · '+(r.shipped===null?'no verified dispatch quantity':'recorded '+r.shipped+' of '+(r.order??'—')))));tableWrap.append(detail);}
  }
  const dateLabel=make('label','Plan date (India) '), datePicker=make('select');
  const today=make('option','Today'), tomorrow=make('option','Tomorrow');
  today.value='today';tomorrow.value='tomorrow';datePicker.append(today,tomorrow);
  const istHour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
  datePicker.value=istHour>=17?'tomorrow':'today';dateLabel.append(datePicker);
  target.insertBefore(dateLabel,refresh);
  let token=0;
  async function refreshPlan(){
   const request=++token, day=datePicker.value==='tomorrow'?nextDay():dayText();
   title.textContent=(datePicker.value==='tomorrow'?'Next-day Auto Plan':'Today’s Auto Plan')+' · '+day+' IST';
   refresh.disabled=true;status.textContent='Reading saved Cloud quantities…';
   try{
    const {snapshot,plans}=await source();
    if(request!==token)return;
    const cutoff=datePicker.value==='tomorrow'?day:nextDay();
    const rows=build(snapshot,plans,cutoff,{deliveryPlanDay:day});draw(rows);
    const active=rows.filter(r=>!r.reviewOnly).length;
    status.textContent=active?active+' open work orders · checked '+new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'No open work orders in the verified Cloud snapshot.';
   }catch(err){
    if(request!==token)return;
    tableWrap.replaceChildren();status.textContent='Plan not ready: '+(err?.message||'Could not load Cloud data.');
   }finally{if(request===token)refresh.disabled=false;}
  }
  refresh.addEventListener('click',refreshPlan);
  datePicker.addEventListener('change',refreshPlan);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!refresh.disabled)refreshPlan();});
  refreshPlan();
 }
 root.CFMNextDayPlan={build,nextDay,mount,load};
 // Production Workspace declares URL/KEY in its existing page script.
 if(typeof document!=='undefined'){
  const start=()=>{
   const target=document.getElementById('cfmNextDayPlan');if(!target)return;
   const config=typeof URL==='string'&&typeof KEY==='string'?{snapshotUrl:URL,headers:{apikey:KEY,Authorization:'Bearer '+KEY,'x-cfm-key':'EAGLE-CFM-28'}}:null;
   mount(target,()=>config?load(config):Promise.reject(new Error('Cloud connection not configured on this page.')));
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 }
})(globalThis);

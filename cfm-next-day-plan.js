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
 function mergedStageTotals(records,people,day){
  const daily=new Map(),person=new Map(),ids=new Map(),legacy=new Set(),cutEntries=new Set(),notes=new Map();
  const stages={'CUTTING':'Cutting','STITCHING':'Stitching','THREAD CUTTING':'Thread Cutting','GUN':'Gun Finish','GUN / FINISHING':'Gun Finish','PACKING':'Packing'};
  const warn=(wo,reason)=>{const a=notes.get(wo)||[];if(!a.includes(reason))a.push(reason);notes.set(wo,a)};
  for(const r of records){
   if(!stageNames.includes(r?.department)||!dayPat.test(r.plan_date)||r.plan_date>=day||!Array.isArray(r.plan))continue;
   for(const a of r.plan){if(!Array.isArray(a)||a[5]==null||String(a[5]).trim()==='')continue;const wo=workKey(a[0]);if(!wo)continue;
    const k=[r.plan_date,r.department,wo].join('|');daily.set(k,daily.has(k)?null:qty(a[5]));}
  }
  for(const r of Array.isArray(people)?people:[]){
   const date=r?.date,wo=workKey(r?.workNo),stage=stages[normalize(r?.process)],n=qty(r?.doneQty);
   if(!wo||!stage||!dayPat.test(date)||date>=day||r.reconstructed===true)continue;
   const k=[date,stage,wo].join('|');
   if(r.cfmPlanCountV1!==true){if(n>0&&stage!=='Cutting')legacy.add(k);continue;}
   const id=r.cfmDailyEntryId;
   if(r.reportOnly!==true||r.employeeDashboardV1!==true||!/^CFM-DW-[A-Za-z0-9-]{10,100}$/.test(id||'')||n===null||n<1){person.set(k,null);continue;}
   if(stage==='Cutting')cutEntries.add(wo);
   if(ids.has(id)){const prev=ids.get(id);if(prev.k!==k||prev.n!==n){person.set(prev.k,null);person.set(k,null);}continue;}
   ids.set(id,{k,n});const prev=person.get(k);person.set(k,prev===null||!Number.isSafeInteger((prev??0)+n)?null:(prev??0)+n);
  }
  const totals=new Map(), unknown=new Set();
  for(const k of new Set([...daily.keys(),...person.keys(),...legacy])){
   const [date,stage,wo]=k.split('|'),j=stage+'|'+wo,a=daily.get(k),b=person.get(k);
   if(a===undefined&&b===undefined){unknown.add(j);warn(wo,stage+': older entry not confirmed as complete pieces');continue;}
   const n=a!==undefined&&b!==undefined&&a!==b?null:a!==undefined?a:b;
   if(n===null){unknown.add(j);warn(wo,stage+' '+date+': saved quantities do not agree');}
   const prev=totals.get(j);totals.set(j,n===null||prev===null||!Number.isSafeInteger((prev??0)+n)?null:(prev??0)+n);
  }
  for(const k of unknown)totals.set(k,null);
  return {totals,cutEntries,notes,dailyCut:planTotals(records,day)};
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
  const flow=mergedStageTotals(records,snapshot.departmentWork,day),totals=flow.totals, prior=options.deliveryPlanDay&&options.deliveryPlanDay!==day?planTotals(records,options.deliveryPlanDay):totals, seen=new Map(), rows=[];
  for(const x of snapshot.pending){const n=workKey(x?.workNo);if(n)seen.set(n,(seen.get(n)??0)+1);}
  for(const x of snapshot.pending){
   const wo=workKey(x?.workNo);
   if(!wo||closed.has(normalize(x.status))||x.archived===true||x.isDummy===true||['755','756'].includes(wo))continue;
   const order=qty(x.orderQty), shipped=actualDispatch(x,day);
   if(order!==null&&order>0&&shipped===order&&seen.get(wo)===1)continue;
   const row={wo:x.workNo,party:x.party,product:x.description,order,cut:null,stitch:null,pack:null,waiting:null,ready:null,shipped,deliveryPlan:prior.get('Delivery|'+wo)??null,thread:null,finish:null,unlocated:null,notes:[...(flow.notes.get(wo)||[])]};
   if(['DISPATCHED','DELIVERED'].includes(normalize(x.status))||['DISPATCHED','DELIVERED'].includes(normalize(x.dispatchStatus))){
    row.reviewOnly=true;row.notes.push('Marked dispatched; verify older shipment quantity. Not in active planning.');
    if(!rows.some(r=>workKey(r.wo)===wo))rows.push(row);continue;
   }
   if(seen.get(wo)!==1){row.notes.push('Duplicate WO; review before planning');if(rows.some(r=>workKey(r.wo)===wo))continue;rows.push(row);continue;}
   if(order===null||order<1){row.notes.push('Order quantity not verified');rows.push(row);continue;}
   const cuts=totals.get('Cutting|'+wo), stitches=totals.get('Stitching|'+wo), packs=totals.get('Packing|'+wo), delivery=totals.get('Delivery|'+wo);
   const master=qty(x.cutQty), normalCut=flow.dailyCut.get('Cutting|'+wo);
   const overlap=flow.cutEntries.has(wo)&&master>0&&cuts!==master&&!(normalCut===master&&cuts>master);
   const cut=overlap||cuts===null?null:master===null?(cuts??null):Math.max(master,cuts??0);
   if(overlap)row.notes.push('Cutting Log and Person Work may overlap; check before recutting.');
   row.waiting=shipped===null||shipped>order?null:order-shipped;
   if(shipped===null||shipped>order)row.notes.push('Verify actual dispatch history');
   if(cut===null||cut>order||shipped!==null&&shipped>cut){row.notes.push('Verify cutting totals');rows.push(row);continue;}
   row.cut=order-cut;
   if(row.cut>0&&!Array.isArray(x.cuttingTargetSizes)||row.cut>0&&!x.cuttingTargetSizes?.length)row.notes.push('Target size not attached to WO; verify before cutting.');
   if(x._photoCuttingQtyReview){row.cut=null;row.notes.push('Cutting photo total needs review');rows.push(row);continue;}
   const t=totals.get('Thread Cutting|'+wo), g=totals.get('Gun Finish|'+wo);
   const stitch=stitches??null, thread=t??null, finish=g??null, pack=packs??null;
   const seq=[cut,stitch,thread,finish,pack,shipped].filter(n=>n!==null);
   const contradictory=seq.some((n,i)=>i>0&&n>seq[i-1]);
   if(contradictory){row.notes.push('Stage totals conflict; verify stitching, packing or dispatch');rows.push(row);continue;}
   if(cut===0){row.stitch=0;row.thread=0;row.finish=0;row.pack=0;row.ready=0;}
   else {
    if(stitch!==null)row.stitch=cut-Math.max(stitch,pack??0,shipped??0);
    else if(pack===cut||shipped===cut)row.stitch=0;
    else row.notes.push('No verified stitching total');
    row.thread=stitch===0?0:stitch!==null&&thread!==null?stitch-thread:null;
    row.finish=thread===0?0:thread!==null&&finish!==null?thread-finish:null;
    row.pack=finish===0||pack===cut?0:finish!==null&&pack!==null?finish-pack:null;
    if(row.thread===null)row.notes.push((stitch!==null?stitch+' stitched · ':'')+'Thread Cutting balance not verified');
    if(row.finish===null)row.notes.push((thread!==null?thread+' thread cut · ':'')+'Gun Finish balance not verified');
    if(row.pack===null)row.notes.push('Packing balance not verified');
    if(pack!==null&&shipped!==null&&(delivery===undefined||delivery!==null&&delivery<=shipped))row.ready=Math.max(0,pack-shipped);
    else if(delivery===null||delivery!==undefined&&shipped!==null&&delivery>shipped)row.notes.push('Verify planned deliveries against actual dispatch before sending');
    else row.notes.push('Dispatch-ready quantity not verified');
   }
   if(row.waiting!==null){
    const located=[row.cut,row.stitch,row.thread,row.finish,row.pack,row.ready].reduce((sum,n)=>sum+(n??0),0);
    if(located>row.waiting)row.notes.push('Stage balances exceed order balance; verify');
    else if(located<row.waiting){row.unlocated=row.waiting-located;row.notes.push(row.unlocated+' pieces not placed in a verified stage');}
    else row.unlocated=0;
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
  const search=make('input');search.type='search';search.placeholder='Find Work Order';search.setAttribute('aria-label','Find Work Order');let lastRows=[];
  target.append(title,help,refresh,search,status,tableWrap);
  search.addEventListener('input',()=>draw(lastRows));
  function draw(rows){
   const q=normalize(search.value);if(q)rows=rows.filter(r=>normalize([r.wo,r.party,r.product].join(' ')).includes(q));
   const table=make('table');table.style.minWidth='980px';
   const thead=make('thead'), heading=make('tr');
   ['Work Order','Company / Product','Order Qty','Cutting Balance','Ready for Stitching','Ready for Thread Cutting','Ready for Gun Finish','Ready for Packing','Packed, Not Dispatched','Actual Dispatched','Dispatch Balance','Prior Delivery Plan Done*','Review'].forEach(x=>{const th=make('th',x);th.scope='col';heading.append(th);});
   thead.append(heading);table.append(thead);
   const tbody=make('tbody');
   for(const row of rows.filter(r=>!r.reviewOnly)){
    const line=make('tr');
    [row.wo,[row.party,row.product].filter(Boolean).join(' · '),row.order,row.cut,row.stitch,row.thread,row.finish,row.pack,row.ready,row.shipped,row.waiting,row.deliveryPlan,row.notes.join('; ')].forEach(x=>line.append(make('td',x??'—')));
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
    const rows=build(snapshot,plans,cutoff,{deliveryPlanDay:day});lastRows=rows;draw(rows);
    const active=rows.filter(r=>!r.reviewOnly).length;
    status.textContent=active?active+' open work orders · checked '+new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'No open work orders in the verified Cloud snapshot.';
   }catch(err){
    if(request!==token)return;
    lastRows=[];tableWrap.replaceChildren();status.textContent='Plan not ready: '+(err?.message||'Could not load Cloud data.');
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
   const stateUrl=typeof CFM_STATE_URL==='string'?CFM_STATE_URL:typeof URL==='string'?URL:null;
   const config=stateUrl&&typeof KEY==='string'?{snapshotUrl:stateUrl,headers:{apikey:KEY,Authorization:'Bearer '+KEY,'x-cfm-key':'EAGLE-CFM-28'}}:null;
   mount(target,()=>config?load(config):Promise.reject(new Error('Cloud connection not configured on this page.')));
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 }
})(globalThis);

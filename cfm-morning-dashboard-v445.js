/* V445 Morning Control: read-only live database dashboard. No production writes. */
(function(){
'use strict';
const $=id=>document.getElementById(id),T=x=>String(x??'').trim(),N=x=>T(x).toUpperCase(),A=x=>Array.isArray(x)?x:[],E=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function productDetails(r,{lookupCode=true}={}){
 const description=T(r.description),spec=T(r.description2||r.specification);
 const source=[description,spec].filter(Boolean).join(' ');
 // Extract only explicitly labelled micron / pore size, not an arbitrary number in a code.
 const micron=T(r.micron)||source.match(/(?:pore\s*size|micron)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(?:microns?|[µμ]m?)?/i)?.[1]||source.match(/(\d+(?:\.\d+)?)\s*(?:microns?\b|[µμ]m?)/i)?.[1]||'';
 const size=T(r.size||r.productSize)||source.match(/(?:\bCF\s*BAG\b|\bCF[-\s]*)(?:\s*[-/]\s*|\s*)(\d+(?:\.\d+)?)\s*(?:"|″|”|inch\b)/i)?.[1]||source.match(/(\d+(?:\.\d+)?)\s*(?:"|″|”|inch\b)\s*CF\s*BAG\b/i)?.[1]||'';
 const code=T(r.itemCode||r.efpplCode);
 return {description,spec,micron,size: T(r.size||r.productSize)|| (size?size+' inch':''),cloth:T(r.cloth),width:T(r.width),code:/^EFPPL[- ]/i.test(code)?code:T(r.efpplCode)||(lookupCode?T(window.CFM_EFPPL?.codeForRow?.(r)?.code):''),buyerCode:T(r.buyerItemCode||r.partyProductCode),measurement:T(r.measurementAuto)};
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

const personDeptNames={Cutting:'Cutting',Stitching:'Stitching','Thread Cutting':'Thread Cutting','Thread Cut':'Thread Cutting','Gun Finishing':'Gun Finishing','Gun Finish':'Gun Finishing',Packing:'Packing',Labeling:'Labeling',Labelling:'Labeling',QC:'QC',Delivery:'Delivery Plan'};
function plantWorkDay(now=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
function collectDailyWork(records,orders,date){
 const byWO=new Map(), entries=new Map();
 for(const w of A(orders)){
  const id=key(w?.workNo);if(!id)continue;
  byWO.set(id,byWO.has(id)?null:w);
 }
 for(const rec of A(records)){
  if(rec?.plan_date!==date||!Object.hasOwn(personDeptNames,rec.department))continue;
  const department=personStage(personDeptNames[rec.department]);
  for(const row of A(rec.plan)){
   if(!Array.isArray(row)||!key(row[0]))continue;
   const id=key(row[0]),ref=department+'|'+id;
   if(entries.has(ref)){entries.set(ref,null);continue}
   const qty=Number(row[5]),w=byWO.get(id);
   entries.set(ref,Number.isSafeInteger(qty)&&qty>0?{
    wo:T(w?.workNo)||T(row[0]),po:T(w?.poNo)||T(w?.customerPoNo),poConflict:byWO.has(id)&&!w,
    task:T(row[2])||T(w?.description),worker:typeof row[4]==='string'?T(row[4]):'',department,qty,
   }:null);
  }
 }
 return Array.from(entries.values()).filter(Boolean).sort((a,b)=>
  Number(!a.worker)-Number(!b.worker)||a.worker.localeCompare(b.worker)||a.department.localeCompare(b.department)||a.wo.localeCompare(b.wo,undefined,{numeric:true}));
}

const dashStages=[['Cutting','CUTTING'],['Stitching','STITCHING'],['Thread Cutting','THREAD CUTTING'],['Gun Finish','GUN'],['Packing','PACKING']];
const noPersonWO='__PERSON_ONLY__', manualProcess='GENERAL WORK',materialStage='MATERIAL CHECK';
const bagCheckStage='BAG CHECK', isCheckStage=p=>p===materialStage||p===bagCheckStage;
const personStages=[...dashStages,['Material Check',materialStage],['Bag Check',bagCheckStage]];
const remarkMax=200;
function personStage(p){
 const v=N(p);if(v===materialStage)return 'Material Check';if(v===bagCheckStage)return 'Bag Check';if(v.includes('THREAD'))return 'Thread Cutting';
 if(v.includes('GUN')||v==='FINISHING')return 'Gun Finish';
 if(v==='PACKING'||v==='FINAL PACKING')return 'Packing';
 if(v==='CUTTING')return 'Cutting';if(v==='STITCHING')return 'Stitching';
 return Object.keys(personDeptNames).find(x=>N(x)===v)||T(p)||'General Work';
}
function employeeChoices(payload){
 const names=[...(typeof ALL_DEPT_PERSONS!=='undefined'?ALL_DEPT_PERSONS:[]),...A(payload?.customPersons).map(x=>typeof x==='string'?x:x?.name)];
 return [...new Map(names.map(T).filter(Boolean).map(x=>[N(x),x])).values()];
}
function employeeOrders(payload,includeHistorical=false){
 const counts=new Map(),rows=A(payload?.pending);
 for(const w of rows){const k=key(w?.workNo);if(k)counts.set(k,(counts.get(k)||0)+1)}
 let verified=null;
 if(includeHistorical)try{verified=window.CFM_PENDING_BALANCES?.assess(payload)}catch(_){}
 return rows.filter(w=>{
  if(!w||counts.get(key(w.workNo))!==1||w.archived||w.deleted||!Number.isSafeInteger(Number(w.orderQty))||Number(w.orderQty)<=0)return false;
  const statuses=[N(w.status),N(w.dispatchStatus)];
  if(['CANCELLED','CANCELED','ARCHIVED','VOID','VOIDED','DELETED','DRAFT'].some(x=>statuses.includes(x)))return false;
  if(['DISPATCHED','CLOSED','DELIVERED','SHIPPED'].some(x=>statuses.includes(x))){
   const b=verified?.get(w);return !!(includeHistorical&&b&&!b.excluded&&!b.dispatchReview&&b.sent===Number(w.orderQty));
  }
  return true;
 });
}
const savedPO=w=>T(w?.poNo)||T(w?.customerPoNo);
function employeeStitchOps(wo){
 if(!wo)return [];
 return [...new Set(A(window.cfmBatchStitchOperations?.(wo)).map(T).filter(Boolean))];
}
const completedHandoff='Complete stitching (full pieces)';
const manualStitchChoice='__CFM_MANUAL_STITCH_STEP__';
const pressSteps=['Plate Fold','Plate Joint','Plate O-Ring Stitching','Plate Cloth Stitching','Barrel Stitching'];
function isFilterPressOrder(w){
 return !!w&&[w.itemCode,w.efpplCode,w.description,w.description2,w.actualProductType,w.product,w.productName].some(x=>/\bEFPPL[- ]?400[0-4]\b|\bEFPPL-(?:400[0-4]-)?FPC\b|\bFILTER[\s-]+PRESS\b|\bFPC\b/i.test(T(x)));
}
// Keep the Daily Person Work choices separate even on older WOs that only have a description.
function dailyJetStitchFamily(w){
 if(!w)return '';
 const family=value=>{
  const s=N(value);
  if(/\bMICRON+I[ZS]ER\b/.test(s))return 'MICRONIZER';
  if(/\b(?:JET[\s-]*MILL|JM(?:[\s-]*\d+)?)\b.*\bFINGER\b|\bFINGER\b.*\bJET[\s-]*MILL\b/.test(s))return 'JM FINGER';
  return '';
 };
 const typed=family(w.actualProductType);
 if(typed)return typed;
 const codes=[w.itemCode,w.efpplCode].map(N);
 if(codes.includes('EFPPL-3006-JM-MICRONIZER'))return 'MICRONIZER';
 if(codes.includes('EFPPL-3005-JM-FINGER')||codes.includes('EFP-P0278'))return 'JM FINGER';
 return family([w.description,w.description2,w.product,w.productName].map(T).join(' '));
}
const fbdFingerEntrySteps=[
 'Finger Munda','DIA Stitching','Topla / Hook Preparation','Hook Attachment / Die Fitting',
 'Collar Patta on Die','Collar Stitching','Kaccha / Pakka'
];
const stitchingChecklistSteps=[
 'Finger Munda','Topla / Hook Preparation','Hook Attachment / Die Fitting','Collar Patta on Die',
 'DIA Stitching','Collar Stitching','Kaccha / Pakka',
 '2nd Layer Stitching','3rd Layer Stitching','2nd + 3rd Layer Pipe Stitching',
 '1st Layer Pipe Stitching','Stitch 2nd + 3rd Layers into 1st Layer','Rope Stitching'
];
function usesSharedStitching(w,ops=employeeStitchOps(w)){
 if(!w||isFilterPressOrder(w))return false;
 if(dailyJetStitchFamily(w)||ops.includes('Topla / Hook Preparation'))return true;
 return [w.actualProductType,w.description,w.description2,w.product,w.productName,w.itemCode,w.efpplCode]
  .some(x=>/\b(?:JET[\s-]*MILL|FBD|JM(?:[-\s]*\d+)?)\b/i.test(T(x)));
}
function dashboardStitchOptions(w){
 const ops=employeeStitchOps(w);
 if(usesSharedStitching(w,ops))return [...stitchingChecklistSteps,completedHandoff];
 if(w&&!ops.length&&personProductGroup(w)==='CF')return ['Complete CF Bag — One Stitching Person'];
 return isFilterPressOrder(w)?[...new Set([...pressSteps,...ops,completedHandoff])]:ops.length>1?[...ops,completedHandoff]:ops;
}
const fingerVariants=new Set([8,12,19,24,31,37]);
const fingerProductCodes={'1008':19,'1009':37,'1010':31,'1011':12,'1012':8};
const fingerStep='Finger Munda';
const fingerPieceSteps=new Set([fingerStep,'Topla / Hook Preparation','Hook Attachment / Die Fitting'].map(N));
function fbdFingerInfo(w){
 if(!w||personProductGroup(w)!=='FBD')return null;
 const names=[w.actualProductType,w.description,w.description2,w.product,w.productName].map(N);
 const codes=[w.itemCode,w.efpplCode,w.eagleCode].map(N);
 const terms=[...names,...codes].join(' ');
 if(/\bBAL{1,2}OON\b|\bBOTTOM[\s-]+PATT[AI]\b|\bEFPPL-101[34]-FBD\b/.test(terms))return null;
 const counts=new Set();
 const take=v=>{const n=Number(v);if(fingerVariants.has(n))counts.add(n);};
 for(const x of [...names,...codes]){
  for(const m of x.matchAll(/\bEFPPL[-\s]+(100[89]|101[0-2])[-\s]+FBD\b/g))take(fingerProductCodes[m[1]]);
  for(const pattern of [/\bFBD(?:[\s-]+FINGER(?:[\s-]+BAG)?|[\s-]+BAG)?[\s:/-]*0*(8|12|19|24|31|37)\b/g,
   /\b0*(8|12|19|24|31|37)\s*(?:[-]\s*)?FINGERS?\b/g,
   /\bFINGER(?:[\s-]+BAG)?[\s:/-]+0*(8|12|19|24|31|37)\b/g]){
   for(const m of x.matchAll(pattern))take(m[1]);
  }
 }
 for(const v of [w.fingersPerBag,w.fingerCount])take(v);
 const finger=counts.size>0||/\bFINGERS?\b/.test(terms)||employeeStitchOps(w).includes('Topla / Hook Preparation');
 if(!finger)return null;
 return {count:counts.size===1?[...counts][0]:null,conflict:counts.size>1};
}
const basketLayers=['Single Layer','Double Layer'];
const basketStitchSteps=['Filter Stitch','DIA Stitching','Collar Stitching',completedHandoff];
const jetStitchSteps=['1st Layer Stitching','2nd Layer Stitching','3rd Layer Stitching','Pipe Stitching','Rope Stitching'];
const filterPressOringSteps=['Patti Stitch','Patti + Rubber Stitch','Ready Patti Stitch on Pics','Barrel Stitching'];
const productTerms=w=>[w?.actualProductType,w?.description,w?.description2,w?.product,w?.productName,w?.itemCode,w?.efpplCode,w?.eagleCode].map(N).join(' ').replace(/[\u2010-\u2015]/g,'-');
function confirmedPersonProfile(w){
 if(!w)return null;
 const group=personProductGroup(w),terms=productTerms(w);
 if(group==='RVPD')return {inactive:true,steps:[]};
 if(group==='SPARKLER')return {electra:true,steps:[]};
 // Only an exact, owner-confirmed non-woven PNF work order may use the cut-pack route.
 // It still requires real Cutting and Packing quantities and never fabricates labor.
 const cp=w.cfmCutPackRouteV1;
 if(group==='PNFB'&&/\bNON[\s-]*WOVEN\b/.test(N(w.cloth)+' '+terms)&&cp?.kind==='CUT_PACK_ONLY'&&cp.confirmedBy==='Chetan'&&/^Sentinel_[0-9a-f]+$/i.test(T(cp.sourceMessageId))&&T(cp.workNo)===T(w.workNo)&&N(cp.party)===N(w.party)&&N(cp.itemCode)===N(w.itemCode)&&N(cp.description)===N(w.description))return {cutPackOnly:true,steps:[]};
 if(group==='SPIRAL')return {trackCompletion:true,steps:['Patti Stitch','Patti Joint Stitch']};
 if(group==='BASKET')return {basket:true,steps:basketStitchSteps};
 if(group==='FILTER PRESS')return {trackCompletion:true,steps:/\bO[\s-]*RING\b|\bEFPPL[- ]?4004\b|\bFPC[- ]*ORING\b/.test(terms)?filterPressOringSteps:['Barrel Stitching','Pics Stitch']};
 if(group==='JET'){
  const explicit=[w.layerCount,w.layersPerBag,w.noOfLayers].map(Number).filter(v=>Number.isInteger(v)&&v>=1&&v<=3);
  for(const m of terms.matchAll(/\b([123])\s*(?:[- ]\s*)?LAYERS?\b/g))explicit.push(Number(m[1]));
  if(/\bSINGLE[ -]+LAYER\b/.test(terms))explicit.push(1);
  if(/\b(?:DOUBLE|DBL)[ -]+LAYER\b/.test(terms))explicit.push(2);
  if(/\bTRIPLE[ -]+LAYER\b/.test(terms))explicit.push(3);
  const counts=[...new Set(explicit)],layers=counts.length===1?counts[0]:null;
  return {trackCompletion:true,steps:jetStitchSteps.filter((_,i)=>i>=3||!layers||i<layers),layerUnknown:!layers};
 }
 if(group==='FBD'){
  if(/\bBAL{1,2}OON\b|\bBOTTOM[\s-]+PATT[AI]\b|\bEFPPL[- ]?101[34]\b/.test(terms))return {full:true,steps:[completedHandoff]};
  if(fbdFingerInfo(w))return {trackCompletion:true,steps:fbdFingerEntrySteps};
 }
 if(group==='ANFD'&&/\b(?:DUST[\s-]+COLLECTOR|EFPPL[- ]?5000|ANFD[- ]DC)\b/.test(terms))return {full:true,steps:[completedHandoff]};
 if(group==='ANFD')return {trackCompletion:true,steps:['DIA Joint']};
 if(['CF','RNF','SNF','NF','CANDLE','PNFB'].includes(group))return {full:true,steps:[completedHandoff]};
 return null;
}
function personEntryStitchOptions(w){
 const p=confirmedPersonProfile(w);
 return p?(p.trackCompletion||p.basket?p.steps.filter(x=>x!==completedHandoff):p.steps):dashboardStitchOptions(w);
}
function displayStitchStep(w,step){
 const p=confirmedPersonProfile(w),group=personProductGroup(w);
 if(step===completedHandoff&&(!w||p?.full||p?.basket))return 'Full Stitch';
 if(group==='FBD'&&step===fingerStep&&fbdFingerInfo(w))return 'Side Munda';
 const labels={'DIA Stitching':'DIA Stitch','Collar Stitching':'Collar Stitch','Barrel Stitching':'Barrel Stitch','1st Layer Stitching':'1st Layer Stitch','2nd Layer Stitching':'2nd Layer Stitch','3rd Layer Stitching':'3rd Layer Stitch','Pipe Stitching':'Pipe Stitch','Rope Stitching':'Rope Stitch'};
 return labels[step]||step;
}
function basketLayerForOrder(w){
 if(!confirmedPersonProfile(w)?.basket)return '';
 const saved=T(w?.cfmStitchPlanV1?.layer);
 if(basketLayers.includes(saved))return saved;
 const terms=productTerms(w),single=/\bSINGLE[\s-]+LAYER\b/.test(terms),double=/\b(?:DOUBLE|DBL)[\s-]+LAYER\b/.test(terms);
 return single===double?'':single?'Single Layer':'Double Layer';
}
const newWorkBalanceOrder=w=>/^\d{4}-\d{2}-\d{2}$/.test(T(w?.orderDate))&&T(w.orderDate)>='2026-12-31';
const strictWorkBalance=(w,payload)=>newWorkBalanceOrder(w)||A(payload?.departmentWork).some(r=>key(r?.workNo)===key(w?.workNo)&&r.cfmWorkBalanceV1===true);
function fingerEntryBalance(w,process,step,payload,asOf=plantWorkDay()){
 if(process!=='STITCHING'||!fingerPieceSteps.has(N(step)))return null;
 const f=fbdFingerInfo(w);
 if(!f)return null;
 const bagQty=Number(w.orderQty),perBag=f.count,target=bagQty*perBag,label=displayStitchStep(w,step);
 if(!perBag||!Number.isSafeInteger(target)||target<1)return {error:f.conflict?
  'Finger counts on this Work Order disagree. Confirm the correct product count.' :
  'Fingers per bag not recorded. Confirm the FBD variant.'};
 const stage=workStageCount(w,process,step,payload,perBag);
 let left=Math.max(0,target-stage.done),available=null,reportNote='',historicalFloor=0;
 try{
  if(window.CFM_PENDING_BALANCES&&Array.isArray(payload?.cutting)&&Object.hasOwn(payload,'packingSlips')){
   const b=window.CFM_PENDING_BALANCES.assess(payload).get(w);
   if(b&&!b.excluded&&!b.dispatchReview&&Number.isSafeInteger(b.sent)&&b.sent>0&&b.sent<=bagQty)historicalFloor=Math.max(0,b.sent*perBag-stage.done);
   if(b?.shipped||b?.sent===bagQty)available=0;
   else if(b&&!b.cutReview&&Number.isSafeInteger(b.cutting)){
    const physical=bagQty-b.cutting,report=historicalCuttingReport(w,payload,physical,asOf);
    available=Math.max(0,Math.max(physical,report?.done??0)*perBag-stage.done);
    if(report)reportNote=report.note;
   }
   if(N(step)===N('Hook Attachment / Die Fitting')){
    const prep=[fingerStep,'Topla / Hook Preparation'].map(x=>workStageCount(w,process,x,payload,perBag));
    const knownPrep=prep.filter(x=>x.seen&&!x.uncertain);if(knownPrep.length)available=Math.min(available??Infinity,Math.max(0,Math.min(...knownPrep.map(x=>x.done))-stage.done));
    if(strictWorkBalance(w,payload)&&knownPrep.length<2)available=0;
   }
  }
 }catch(_){}
 if(available!==null)left=Math.min(left,available);else if(strictWorkBalance(w,payload))left=0;
 const lateEntry=!stage.uncertain&&historicalFloor>left;
 if(lateEntry){left=Math.min(target-stage.done,historicalFloor);available=left;reportNote='Saved shipment supports late person-work reporting only. Confirm actual finger pcs; no new production or dispatch.';}
 if(stage.uncertain)left=0;
 return {target,done:stage.done,left,available,bagQty,perBag,label,unit:'finger pcs',note:reportNote,lateEntry,legacy:stage.uncertain,error:stage.uncertain?'Older '+label+' entries have no confirmed piece unit. Their quantities are not counted.':''};
}
function fingerAutoRemark(balance,q){
 if(!balance||balance.error||!Number.isSafeInteger(q)||q<1||q>balance.left)return '';
 return balance.label+': '+q+' pcs done, total '+(balance.done+q)+'/'+balance.target+' pcs, pending '+(balance.target-balance.done-q)+' pcs.';
}
function paintFinishedBags(w,process,step,payload,entered){
 const box=$('cfmEmpFinishedBags');if(!box)return;
 box.hidden=true;
 if(!w||!payload||!confirmedPersonProfile(w)||!['STITCHING','THREAD CUTTING','GUN','PACKING'].includes(process))return;
 try{
  const b=productWorkBalance(w,payload);if(!b)return;
  const done=b.stitched??b.autoFinished;
  const q=Number(entered),asOf=$('cfmPersonDashboardDate')?.value||plantWorkDay(),f=fingerEntryBalance(w,process,step,payload,asOf);
  let after=null;
  if(process==='STITCHING'&&q>0&&Number.isSafeInteger(q)&&!f?.error){
   const prog=f||regularStageProgress(w,process,step,payload,asOf);
   if(prog&&q<=prog.left){
    const simulated={...payload,departmentWork:[...A(payload.departmentWork),{workNo:w.workNo,party:w.party,process,subDepartment:step,doneQty:q,person:$('cfmEmpPerson')?.value||'Preview',date:plantWorkDay(),reportOnly:true,employeeDashboardV1:true,cfmDailyEntryId:'CFM-DW-WBPREVIEW000000',...(f?{cfmFbdFingerPcsV1:{perBag:f.perBag,bagQty:f.bagQty}}:{})}]};
    const next=productWorkBalance(w,simulated);after=next?.stitched??next?.autoFinished;
   }
  }
  box.hidden=false;box.textContent='Finished stitching (automatic): '+(done??'Not recorded')+' / '+b.order+' Nos · Balance: '+(done==null?'—':Math.max(0,b.order-done))+(after!==null?' · After this entry: '+after+' / '+b.order+' Nos · Balance '+Math.max(0,b.order-after):'')+' | Packed: '+(b.stages.find(x=>x.process==='PACKING')?.done??'—')+' | Dispatched: '+(b.sent??'—');
 }catch(_){}
}
function paintPersonAutoRemark(balance){
 const el=$('cfmEmpAutoRemark'),qty=$('cfmEmpQty'),remark=$('cfmEmpRemark');
 if(!el||!qty||!remark)return;
 const text=personAutoRemark(balance,Number(qty.value));
 el.hidden=!balance;
 el.textContent=text?'Auto remark: '+text:balance&&!balance.error?(balance.checked?'Checked qty optional.':balance.left>0?((balance.lateEntry||balance.actualReport)?'Enter actual completed qty for the selected person.':'Auto available qty; confirm actual completed quantity.'):'No verified available qty. Check prior stage.') :'';
 remark.maxLength=text?Math.max(0,remarkMax-text.length-1):remarkMax;
}
function manualStitchName(value){return T(value).replace(/\s+/g,' ');}
function validManualStitch(value){return !!value&&value.length<=64&&!/[\u0000-\u001f\u007f]/.test(value)&&![N(completedHandoff),N(manualStitchChoice),'MANUAL'].includes(N(value));}
function canCountHandoff(w,stage,op,ops){
 return !!w&&dashStages.some(s=>s[1]===stage)&&(stage!=='STITCHING'||(confirmedPersonProfile(w)?confirmedPersonProfile(w).full&&op===completedHandoff:!ops.length||ops.length===1&&ops[0]===op||op===completedHandoff));
}
const employeeRecordKey=r=>N(r.process)+'|'+(N(r.process)==='STITCHING'&&N(r.subDepartment)==='ROPE'?'ROPE STITCHING':N(r.subDepartment));
// Count each saved operation once; an explicit full-piece handoff never
// adds to component quantities. Legacy records without a safe unit stay visible
// but cannot silently become finished pieces.
function workStageCount(w,process,step,payload,perBag=0){
 const full=process==='STITCHING'&&step===completedHandoff,stageKey=employeeRecordKey({process,subDepartment:step}),rows=A(payload?.departmentWork),ids=new Map(),people=new Map();
 let done=0,uncertain=false,seen=false;
 for(const r of rows){
  if(!r||r.archived||r.deleted||r.reconstructed||['ARCHIVED','VOID','CANCELLED','DRAFT'].includes(N(r.status))||key(r.workNo)!==key(w.workNo))continue;
  const matched=employeeRecordKey(r)===stageKey||full&&N(r.process)==='STITCHING'&&(['COMPLETE CF BAG — ONE STITCHING PERSON','COMPLETE RNF BAG — ONE STITCHING PERSON','COMPLETE SNF BAG — ONE STITCHING PERSON','FULL STITCH','FULL STITCHING'].includes(N(r.subDepartment))||r.cfmPlanCountV1===true&&!T(r.subDepartment)&&!r.cfmFbdFingerPcsV1);
  if(!matched)continue;
  const q=Number(r.doneQty),id=T(r.cfmDailyEntryId),person=T(r.person);
  if(q===0&&T(r.doneQty)!=='')continue;
  if(r.reportOnly!==true||!/^CFM-DW-[A-Za-z0-9-]{10,100}$/.test(id)||!Number.isSafeInteger(q)||q<1||!person||(r.party&&w.party&&N(r.party)!==N(w.party))||(r.poNo&&savedPO(w)&&N(r.poNo)!==N(savedPO(w)))|| (perBag?(r.cfmFbdFingerPcsV1?.perBag!==perBag||r.cfmFbdFingerPcsV1?.bagQty!==Number(w.orderQty)):!!r.cfmFbdFingerPcsV1)){
   uncertain=true;continue;
  }
  const signature=JSON.stringify([q,N(person),r.date,N(r.process),N(r.subDepartment)]);
  if(ids.has(id)){if(ids.get(id)!==signature)uncertain=true;continue}
  ids.set(id,signature);seen=true;done+=q;people.set(person,(people.get(person)||0)+q);
 }
 const target=Number(w.orderQty)*(perBag||1);
 if(!Number.isSafeInteger(done)||done>target)uncertain=true;
 return {done,uncertain,seen,people:[...people].map(([person,done])=>({person,done}))};
}
// Historical Daily Person Work may contain an exact complete cutting report even
// when SRL/physical Cutting Register entry is absent. It is operational evidence
// for reporting subsequent person work ONLY, never a stock or dispatch update.
function historicalCuttingReport(w,payload,physical,asOf=plantWorkDay()){
 if(!w||!/^\d{4}-\d{2}-\d{2}$/.test(T(w.orderDate))||newWorkBalanceOrder(w)||w.cutEntryPending||w._photoCuttingQtyReview||!Number.isSafeInteger(physical)||physical<0)return null;
 const target=Number(w.orderQty);if(!Number.isSafeInteger(target)||target<=0)return null;
 const source=A(payload?.departmentWork).filter(r=>r&&key(r.workNo)===key(w.workNo)&&N(r.process)==='CUTTING'&&!r.archived&&!r.deleted&&!r.reconstructed&&!['ARCHIVED','VOID','CANCELLED','CANCELED','DRAFT','DELETED'].includes(N(r.status)));
 if(!source.length)return null;
 // Strict, exact identities and known whole-piece provenance. Do not infer
 // production from handwritten quantity, components, a stale plan, or old rows.
 const relevant=source.filter(r=>T(r.date)<=asOf);
 if(!relevant.length||relevant.some(r=>r.reportOnly!==true||r.employeeDashboardV1!==true||r.cfmPlanCountV1!==true||r.cfmStageAutoRemarkV1!==true||T(r.subDepartment)||r.cfmFbdFingerPcsV1||!/^\d{4}-\d{2}-\d{2}$/.test(T(r.date))||!T(r.party)||N(r.party)!==N(w.party)||N(r.poNo)!==N(savedPO(w))||Number(r.givenQty)!==target||!Number.isSafeInteger(Number(r.doneQty))||Number(r.doneQty)<=0))return null;
 const count=workStageCount(w,'CUTTING','',{...payload,departmentWork:relevant});
 if(!count.seen||count.uncertain||count.done<=physical||count.done>target)return null;
 return {done:count.done,note:'Daily cutting report: '+count.done+' Nos · Cutting Register: '+physical+' Nos. SRL/stock entry still pending; no stock deduction.'};
}
// Auto-fill a suggested quantity from verified remaining availability, not the
// original order quantity. The employee still checks and presses Save.
function suggestedPersonQty(progress){
 return progress&&!progress.checked&&!progress.error&&!progress.lateEntry&&!progress.actualReport&&Number.isSafeInteger(progress.left)&&progress.left>0?String(progress.left):'';
}
function savedStageDone(w,process,step,payload){return workStageCount(w,process,step,payload).done;}
function productWorkBalance(w,payload,verified){
 const target=Number(w.orderQty),profile=confirmedPersonProfile(w),fbd=fbdFingerInfo(w);
 const b=verified||window.CFM_PENDING_BALANCES?.assess(payload)?.get(w);
 if(!Number.isSafeInteger(target)||target<=0||!b||b.excluded)return null;
 const applied=profile&&!profile.inactive?profile:{steps:[],unresolved:true},fresh=newWorkBalanceOrder(w)&&!applied.unresolved;
 const known=v=>Number.isSafeInteger(v)&&v>=0&&v<=target;
 const cut=w._photoCuttingQtyReview?null:!b.cutReview&&known(b.cutting)?target-b.cutting:!b.cutReview&&!w.cutEntryPending&&known(Number(w.cutQty))&&Number(w.cutQty)===target?target:null;
 const sent=!b.dispatchReview&&known(b.sent)?b.sent:null;
 const components=applied.steps.filter(x=>x!==completedHandoff).map(step=>{
  const finger=!!fbd&&fingerPieceSteps.has(N(step)),mul=finger?fbd.count:1;
  const c=mul?workStageCount(w,'STITCHING',step,payload,finger?mul:0):{done:0,uncertain:true,seen:false,people:[]};
  const aim=mul?target*mul:null,assigned=A(w.cfmStitchPlanV1?.steps).find(s=>s.step===step)?.person||'';
  return {...c,step,label:displayStitchStep(w,step),factor:mul,target:aim,left:aim===null?null:Math.max(0,aim-c.done),unit:finger?'finger pcs':'Nos',assigned};
 });
 let full=workStageCount(w,'STITCHING',completedHandoff,payload);
 const componentReliable=components.length&&!applied.layerUnknown&&components.every(c=>!c.uncertain&&c.factor);
 const autoFinished=componentReliable?Math.min(...components.map(c=>Math.floor(c.done/c.factor))):null;
 const implied=componentReliable&&(fresh||components.every(c=>c.seen))?autoFinished:null;
 // Explicit full and component-derived output refer to the same physical units.
 // Take the stronger count, never the sum. Incomplete historical component
 // records cannot cancel a separately recorded complete handoff.
 const directCutPack=!!(applied.electra||applied.cutPackOnly);
 const stitched=applied.cutPackOnly?null:applied.electra?cut:full.uncertain?null:full.seen?Math.max(full.done,implied??0):fresh&&applied.full?0:implied;
 const stats=[{label:'Cutting',done:cut,process:'CUTTING',people:[]},...(!directCutPack?[{label:'Stitching',done:stitched,process:'STITCHING',people:full.people}]:[])];
 for(const [label,process] of [...(directCutPack?[]:[['Thread Cut','THREAD CUTTING'],['Gun Finish','GUN']]),['Packing','PACKING']]){
  const c=workStageCount(w,process,'',payload);
  stats.push({label,process,done:c.uncertain||!c.seen&&!fresh?null:c.done,people:c.people});
 }
 stats.push({label:'Dispatch',process:'DISPATCH',done:sent,people:[]});
 // A saved shipment proves those units passed every prior necessary stage,
 // not the location of any other units. Only derive equality when both bounds
 // agree; otherwise preserve an honest unknown quantity.
 for(let i=stats.length-2;i>=0;i--)if(stats[i].done===null&&stats[i+1].done===target)stats[i].done=target;
 for(let i=1;i<stats.length;i++)if(stats[i].done===null&&stats[i-1].done===0)stats[i].done=0;
 const skippedConflict=applied.cutPackOnly&&['STITCHING','THREAD CUTTING','GUN'].some(p=>A(payload.departmentWork).some(r=>key(r?.workNo)===key(w.workNo)&&N(r.process)===p&&Number(r.doneQty)>0&&!r.archived&&!r.deleted&&!['ARCHIVED','VOID','CANCELLED','DRAFT'].includes(N(r.status))));
 const sequence=stats.map(s=>s.done).filter(known);
 const transitiveConflict=!!skippedConflict||sequence.some((n,i)=>i>0&&n>sequence[i-1]);
 let prior=target,priorKnown=true,knownPending=0,conflict=transitiveConflict;
 for(const st of stats){st.target=target;st.totalPending=known(st.done)?target-st.done:null;
  if(priorKnown&&known(st.done)&&st.done<=prior){st.balance=prior-st.done;knownPending+=st.balance;}
  else{st.balance=null;if(priorKnown&&known(st.done)&&st.done>prior)conflict=true;}
  priorKnown=known(st.done);prior=st.done;
 }
 // A contradiction must not display overlapping stage buckets as reconciled.
 if(conflict)for(const st of stats)st.balance=null;
 const pending=sent===null?null:target-sent;
 const unlocated=pending===null?null:conflict?pending:Math.max(0,pending-knownPending);
 const cutParts=fbd?.count?[['DIA',1],['Finger',fbd.count],['Topla',fbd.count],['Patta',1]].map(([label,mul])=>({label,target:target*mul,done:cut===null?null:cut*mul})):[];
 return {wo:T(w.workNo),party:T(w.party),product:T(w.description),order:target,sent,pending,unlocated,conflict,components,cutParts,stages:stats,profile,full,cut,stitched,autoFinished};
}
function checkWorkBalanceDispatch(payload,w,amount,previous,physicalReady=false){
 // Physical shipment confirmation is separate from evening data entry.
 // Never create or increase any cutting, person-work or stock record here.
 if(physicalReady===true){
  const ordered=Number(w?.orderQty);
  if(!w||w.archived||['ARCHIVED','CANCELLED','CANCELED','VOID','DELETED'].includes(N(w.status)))
   throw Error('Work Order is cancelled or archived; no shipment recorded.');
  if(!Number.isSafeInteger(ordered)||ordered<=0||!Number.isSafeInteger(amount)||amount<=0||
     !Number.isSafeInteger(previous)||previous<0||previous+amount>ordered)
   throw Error(w.workNo+': Dispatch exceeds remaining Work Order Qty.');
  return;
 }
 const wb=productWorkBalance(w,payload);if(!wb||!wb.profile||wb.profile.inactive)return;
 const strict=strictWorkBalance(w,payload);
 const packed=wb.stages.find(s=>s.process==='PACKING')?.done;
 if(strict&&packed==null)throw Error(w.workNo+': Packing quantity not recorded; finish Packing stage first.');
 if(strict&&wb.conflict)throw Error(w.workNo+': Stage quantities disagree; no shipment recorded.');
 if(strict&&Number.isSafeInteger(packed)&&previous+amount>packed)throw Error(w.workNo+': Packed and not dispatched: '+Math.max(0,packed-previous)+' Nos. Dispatch cannot exceed Packing.');
}
function regularStageProgress(w,process,step,payload,asOf=plantWorkDay()){
 if(!w||!process||!personStages.some(x=>x[1]===process)||
    (process==='STITCHING'&&personEntryStitchOptions(w).length&&!step))return null;
 if(isCheckStage(process))return {checked:true,label:personStage(process)};
 if(confirmedPersonProfile(w)?.cutPackOnly&&['STITCHING','THREAD CUTTING','GUN'].includes(process))return {target:Number(w.orderQty),done:0,left:0,available:0,error:'Cutting-only PNF: this stage is not applicable.',label:personStage(process),unit:'Nos'};
 const c=workStageCount(w,process,step,payload),target=Number(w.orderQty);
 let done=c.done,left=Math.max(0,target-done),available=null,error='',reportedCutNote='',lateEntry=false;
 let wb=null;try{if(confirmedPersonProfile(w)&&window.CFM_PENDING_BALANCES&&Array.isArray(payload?.cutting)&&Object.hasOwn(payload,'packingSlips'))wb=productWorkBalance(w,payload)}catch(_){}
 if(wb){
  // A verified shipment supplies an upper bound for missing person records, not
  // automatic employee credit or new production. Use the actual logged count,
  // not the inferred finished/packing quantity.
  if(wb.sent===target){
   const remaining=c.uncertain?0:Math.max(0,target-c.done);
   return {target,done:c.done,left:remaining,available:remaining,error:c.uncertain?'Prior stage records need review.':'',lateEntry:true,note:'Already dispatched · log actual completed person work only. No stock, packing or dispatch change.',label:step?displayStitchStep(w,step):personStage(process),unit:'Nos'};
  }
  if(process==='STITCHING'&&step===completedHandoff){
   done=Math.max(done,wb.stitched??0);left=Math.max(0,target-done);
  }
  const i=wb.stages.findIndex(st=>st.process===process);
  const prev=i>0?wb.stages[i-1].done:null;
  const strict=strictWorkBalance(w,payload);
  const report=process==='STITCHING'?historicalCuttingReport(w,payload,wb.cut,asOf):null;
  const operationalCut=report?report.done:wb.cut;
  if(report)reportedCutNote=report.note;
  if(process==='CUTTING'&&strict)available=wb.cut===null?0:Math.max(0,wb.cut-done);
  if(process==='STITCHING'&&step!==completedHandoff){
   available=operationalCut===null?null:Math.max(0,operationalCut-done);
   let prereqs=[];
   if(fbdFingerInfo(w)){
    if(step==='Collar Stitching')prereqs=['Collar Patta on Die'];
    if(step==='Kaccha / Pakka')prereqs=fbdFingerEntrySteps.filter(x=>x!==step);
   }else if(step==='Patti + Rubber Stitch')prereqs=['Patti Stitch'];
   else if(step==='Ready Patti Stitch on Pics')prereqs=['Patti + Rubber Stitch'];
   const prior=wb.components.filter(c=>prereqs.includes(c.step));
   if(prior.length){
    if(strict&&prior.some(c=>c.uncertain||!c.factor||!c.seen))available=0;
    else if(prior.every(c=>c.seen&&!c.uncertain&&c.factor))available=Math.min(available??Infinity,Math.max(0,Math.min(...prior.map(c=>Math.floor(c.done/c.factor)))-done));
   }
  }
  else if(process==='STITCHING'&&step===completedHandoff&&operationalCut!==null)available=Math.max(0,operationalCut-done);
  else if(i>0&&prev!==null)available=Math.max(0,prev-done);
  if(process==='STITCHING'&&step===completedHandoff&&wb.components.length&&wb.components.every(c=>c.seen&&!c.uncertain&&c.factor)){
   available=Math.min(available??Infinity,Math.max(0,Math.min(...wb.components.map(c=>Math.floor(c.done/c.factor)))-done));
  }

  // Only confirmed predecessor totals may cap the actual next entry.
  if(available!==null)left=Math.min(left,available);
  else if(strict&&i>0){left=0;error='Previous stage quantity not recorded.';}
  if(c.uncertain){left=0;error='Earlier '+(step||personStage(process))+' quantities are not fully recorded.';}
  if(!c.uncertain&&Number.isSafeInteger(wb.sent)&&wb.sent>0&&wb.sent<=target){
   const historic=Math.max(0,wb.sent-c.done);
   if(historic>left){lateEntry=true;done=c.done;left=historic;available=historic;error='';reportedCutNote='Saved shipment supports late person-work reporting only. Confirm actual completed quantity.';}
  }
  if(process==='STITCHING'&&left===0&&target>done&&!error&&!reportedCutNote)error='No remaining cut pieces verified in Cutting Register.';
 }
 return {target,done,left,available,error:'',lateEntry,note:[error,reportedCutNote].filter(Boolean).join(' '),label:step?displayStitchStep(w,step):process==='CUTTING'&&confirmedPersonProfile(w)?.electra?'Electra Cutting':personStage(process),unit:'Nos'};
}
function actualReportProgress(w,process,step,payload,normal){
 if(!w||!normal||normal.checked||normal.error||normal.legacy||normal.lateEntry)return null;
 const profile=confirmedPersonProfile(w);
 if(!profile||profile.inactive||(profile.electra||profile.cutPackOnly)&&['STITCHING','THREAD CUTTING','GUN'].includes(process))return null;
 let verified;try{verified=window.CFM_PENDING_BALANCES?.assess(payload)?.get(w)}catch(_){}
 if(!verified||verified.excluded||verified.dispatchReview||verified.shipped)return null;
 const count=workStageCount(w,process,step,payload,normal.perBag||0);
 const remaining=normal.target-count.done;
 if(count.uncertain||!Number.isSafeInteger(remaining)||remaining<=0||remaining<=normal.left)return null;
 return {...normal,done:count.done,left:remaining,available:remaining,actualReport:true,note:'Actual work report only: prior stage entry incomplete. Confirm actual done quantity. No stock or dispatch change.'};
}
function personAutoRemark(progress,q){
 if(!progress||progress.error)return '';
 if(progress.perBag)return fingerAutoRemark(progress,q);
 if(progress.checked)return Number.isSafeInteger(q)&&q>0?progress.label+': '+q+' checked.':'';
 if(!Number.isSafeInteger(q)||q<1||q>progress.left)return '';
 return progress.unit?progress.label+': '+q+' done, total '+(progress.done+q)+'/'+progress.target+' '+progress.unit+', pending '+(progress.target-progress.done-q)+' '+progress.unit+'.':fingerAutoRemark(progress,q);
}
function verifyDashboardPerson(record,payload){
 const reject=msg=>{const e=new Error(msg);e.code='CFM_ENTRY_CHECK';throw e};
 const material=isCheckStage(record.process), hasQty=record.doneQty!=='';
 if(T(record.remark).length>remarkMax)reject('Remark must be 200 characters or fewer.');
 if(material&&record.cfmPlanCountV1===true)reject('Check stages do not count in Auto Plan.');
 if(material&&!hasQty&&!T(record.remark))reject('Enter checked quantity or a remark.');
 if(!employeeChoices(payload).includes(record.person))reject('Employee list changed. Refresh Dashboard.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(record.date)||record.date>plantWorkDay())reject('Select a valid work date.');
 if(!record.workNo){
  if(record.cfmPlanCountV1===true||record.manualPersonWork!==true||T(record.poNo)||record.givenQty!==''||record.pendingQty!==''||T(record.subDepartment))reject('Check the No Work Order entry.');
  if(record.process!==manualProcess&&!personStages.some(x=>x[1]===record.process))reject('Select a valid stage.');
  if(!T(record.description)||T(record.description).length>160)reject('Enter the work done, up to 160 characters.');
  if((!material||hasQty)&&(!Number.isSafeInteger(record.doneQty)||record.doneQty<1))reject('Enter a whole Done Qty of 1 or more.');
  return;
 }
 const w=employeeOrders(payload,true).find(x=>T(x.workNo)===record.workNo);
 if(!w)reject('Work Order is closed, duplicated or no longer available. Refresh Dashboard.');
 const profile=confirmedPersonProfile(w);
 if(profile?.inactive)reject('This product is not in use for new Daily Person Work entries.');
 if((profile?.electra||profile?.cutPackOnly)&&['STITCHING','THREAD CUTTING','GUN'].includes(record.process))reject(profile.cutPackOnly?'Confirmed cutting-only PNF uses Cutting → Packing.':'Sparkler uses Electra Cutting → Packing.');
 const basket=profile?.basket&&record.process==='STITCHING';
 if(basket?!basketLayers.includes(record.cfmBasketLayerV1):!!record.cfmBasketLayerV1)reject('Select Single Layer or Double Layer for Basket Bag stitching.');
 let finger=fingerEntryBalance(w,record.process,record.subDepartment,payload,record.date);
 const isActualReport=record.cfmActualPersonReportV1===true;
 if(isActualReport&&(record.reportOnly!==true||record.cfmPlanCountV1===true||material))reject('Actual work reporting cannot add to Auto Plan or stock.');
 if(isActualReport&&finger){
  finger=actualReportProgress(w,record.process,record.subDepartment,payload,finger);
  if(!finger)reject('Actual stage report changed. Refresh and enter actual quantity again.');
 }
 if((finger?finger.target:Number(w.orderQty))!==record.givenQty||savedPO(w)!==record.poNo){
  if(finger?.error)reject(finger.error);
  reject('Order Qty, finger target or PO changed. Refresh Dashboard and check the Work Order.');
 }
 if(!personStages.some(x=>x[1]===record.process))reject('Select a valid stage.');
 if(record.process==='STITCHING'){
  const ops=personEntryStitchOptions(w);
  if(record.cfmManualStitchV1===true){
   if(!isFilterPressOrder(w)||!validManualStitch(record.subDepartment)||manualStitchName(record.subDepartment)!==record.subDepartment||record.cfmPlanCountV1===true)reject('Check the manual Filter Press step. Do not count it as full pieces.');
  }else if(ops.length?!ops.includes(record.subDepartment):!!record.subDepartment)reject('Stitching steps changed. Refresh Dashboard and select the work again.');
 }else if(record.subDepartment)reject('Select the correct stage.');
 if(record.cfmPlanCountV1===true&&!canCountHandoff(w,record.process,record.subDepartment,personEntryStitchOptions(w)))reject('Only complete pieces at this stage can enter Auto Plan.');
 const q=record.doneQty;
 if(finger){
  if(finger.error)reject(finger.error);
  if(finger.lateEntry&&record.cfmPlanCountV1===true)reject('Late entry is person work only; cannot add to Auto Plan.');
  if(record.cfmPlanCountV1===true||record.cfmFbdFingerPcsV1?.perBag!==finger.perBag||record.cfmFbdFingerPcsV1?.bagQty!==finger.bagQty)
   reject('Verify finger count and bag quantity. Finger pieces do not count as complete bags.');
  if(!Number.isSafeInteger(q)||q<1||q>finger.left)reject('Remaining '+finger.label+': '+finger.left+' finger pcs.');
  if(record.pendingQty!==finger.target-finger.done-q||!T(record.remark).startsWith(fingerAutoRemark(finger,q)))reject('Finger stage balance changed. Refresh and check before saving.');
  return;
 }
 if(record.cfmFbdFingerPcsV1)reject('Finger pcs are only for confirmed FBD component steps.');
 if((!material||hasQty)&&(!Number.isSafeInteger(q)||q<1||q>Number(w.orderQty)))reject('Done Qty must be between 1 and '+w.orderQty+'.');
 if(material)return; // Rechecks are allowed; they cannot count toward production.
 let progress=regularStageProgress(w,record.process,record.subDepartment,payload,record.date);
 if(isActualReport){progress=actualReportProgress(w,record.process,record.subDepartment,payload,progress);if(!progress)reject('Actual stage report changed. Refresh and enter actual quantity again.');}
 if(progress?.lateEntry&&record.cfmPlanCountV1===true)reject('Late entry is person work only; cannot add to Auto Plan.');
 const expectedRemark=record.cfmStageAutoRemarkV1?personAutoRemark(progress,q):'';
 if(record.cfmStageAutoRemarkV1&&(!progress||!expectedRemark||!T(record.remark).startsWith(expectedRemark)||record.pendingQty!==progress.target-progress.done-q))
  reject('Stage balance changed. Refresh and check before saving.');
 const prev=savedStageDone(w,record.process,record.subDepartment,payload);
 if(progress&&!progress.checked&&q>progress.left)reject('Available at this stage: '+progress.left+' Nos.');
 if(prev+q>Number(w.orderQty))reject('Already logged '+prev+' for this Work Order and stage. Remaining to log: '+Math.max(0,w.orderQty-prev)+'.');
}
function dashboardPersonRows(recs,orders,date){
 const byWO=new Map(),ids=new Set(),out=[];
 for(const w of A(orders)){const k=key(w?.workNo);if(k)byWO.set(k,byWO.has(k)?null:w)}
 for(const r of A(recs)){
  if(r?.reportOnly!==true||r.date!==date||!T(r.person)||r.reconstructed===true)continue;
  if(r.cfmDailyEntryId){if(ids.has(r.cfmDailyEntryId))continue;ids.add(r.cfmDailyEntryId)}
  const k=key(r.workNo),w=byWO.get(k),validQty=r.doneQty!==null&&r.doneQty!==undefined&&T(r.doneQty)!==''&&Number.isSafeInteger(Number(r.doneQty))&&Number(r.doneQty)>=0;
  out.push({wo:T(w?.workNo)||T(r.workNo),po:T(r.poNo)||savedPO(w),poConflict:byWO.has(k)&&!w,loggedAt:T(r.updatedAt),
   remark:T(r.remark),entryId:T(r.cfmDailyEntryId),worker:T(r.person),department:personStage(r.process||r.department),task:[T(r.subDepartment)==='Finger Munda'&&r.cfmFbdFingerPcsV1?'Side Munda':T(r.subDepartment),T(r.cfmBasketLayerV1),T(r.description)].filter(Boolean).join(' · '),qty:validQty?Number(r.doneQty):'—',unit:r.cfmFbdFingerPcsV1?'finger pcs':''});
 }
 return out.sort((a,b)=>b.loggedAt.localeCompare(a.loggedAt));
}
function personOrderPreview(order,manual){
 if(!order)return manual?'Employee entry only. No Work Order or PO will be linked.':'';
 const d=productDetails(order,{lookupCode:false}),product=d.description||T(order.productName)||T(order.product);
 const fields=[
  ['EFPPL Product Code',d.code],['Eagle Measurement Code',T(order.eagleCode)!==d.code?T(order.eagleCode):''],
  ['Buyer Item Code',d.buyerCode],
  ['Specification',d.spec],['Product Size',d.size],['Micron',d.micron],
  ['Cloth',d.cloth],['Roll Width (in)',d.width],
  ['PO',savedPO(order)||'Not recorded'],['Order Qty',T(order.orderQty)]
 ];
 const displayed=fields.filter(([label,value])=>value&&!(label==='Buyer Item Code'&&[T(order.eagleCode),d.code].includes(value)));
 const targets=window.CFM_TARGET_SIZES?.normalizeRows?.(order.cuttingTargetSizes)||[];
 return 'Product: '+(product||'Not recorded')+'\n'+displayed.map(([label,value])=>label+': '+value).join('  ·  ')+
  (targets.length?'\nCutting Target (in): '+targets.map(row=>row.part+' '+row.lengthIn+' × '+row.widthIn).join('  ·  '):'');
}
let employeeSnapshot=null,employeeDraft=null,employeeSaving=false,employeeFormSignature='';

const personProducts=[
 ['CF','CF Bag'],['FBD','FBD'],['JET','Jet Mill / JM Finger / Micronizer'],
 ['FILTER PRESS','Filter Press'],['RNF','RNF'],['SNF','SNF'],
 ['ANFD','ANF / ANFD'],['SPARKLER','Sparkler Filter Cloth'],['BASKET','Basket Bag'],
 ['NF','NF Bag'],['CANDLE','Candle Filter Bag'],['PNFB','Pressure Nutch Filter Bag'],['SPIRAL','Spiral Filter Cloth'],['OTHER','Other']
];
let personProductPicked='',personProductSignature='';
function personProductGroup(w){
 const typed=N(w?.actualProductType),name=[w?.description,w?.description2,w?.product,w?.productName].map(N).join(' ');
 const codes=[w?.itemCode,w?.efpplCode,w?.eagleCode].map(N).join(' '),terms=typed+' '+name+' '+codes;
 if(isFilterPressOrder(w)||/\bEFPPL[- ]?400[0-4]\b/.test(codes))return 'FILTER PRESS';
 if(dailyJetStitchFamily(w)||/\b(?:JET[\s-]*MILL|JM(?:[\s-]*\d+)?)\b/.test(typed+' '+name)||/\bEFPPL[- ]?300[56]\b/.test(codes))return 'JET';
 if(/\bRVPD\b/.test(terms))return 'RVPD';
 if(/\bBASKET\b|\bBFB\b|\bEFPPL[- ]?3002\b/.test(terms))return 'BASKET';
 if(/\bCANDLE[\s-]+(?:FILTER|BAG)\b|\bEFPPL[- ]?(?:3003|CAN)\b/.test(terms))return 'CANDLE';
 if(/\bPRESSURE[\s-]+NUT(?:CH|SCH)(?:E)?\b|\bPNFB\b|\bEFPPL[- ]?3004\b/.test(terms))return 'PNFB';
 if(/\bSPIRAL[\s-]+FILTER\b|\bEFPPL[- ]?(?:7000|SFC)\b/.test(terms))return 'SPIRAL';
 if(/\bSPARKLER\b|\bEFPPL[- ]?(?:600[0-2]|SFP)\b/.test(terms))return 'SPARKLER';
 if(/\bRNF\b|\bEFPPL[- ]?3000\b/.test(terms))return 'RNF';
 if(/\bSNF\b|\bEFPPL[- ]?3001\b/.test(terms))return 'SNF';
 if(/\bANFD?\b|\bEFPPL[- ]?500[01]\b/.test(terms))return 'ANFD';
 if(/\bNF(?:[\s-]+BAG|\b)|\bNUT(?:CH|SCH)(?:E)?[\s-]+FILTER[\s-]+BAG\b/.test(typed+' '+name))return 'NF';
 if(typed==='FBD'||/\bFBD(?:\b|(?=\d))|\bEFPPL[- ]?10(?:0[89]|1[0-4])\b/.test(terms)||employeeStitchOps(w).includes('Topla / Hook Preparation'))return 'FBD';
 if(typed==='CF BAG'||/\bCF(?:\b|(?=\d))|\bCENTRIFUGE\b|\bEFPPL[- ]?200\d\b|\bEFPPL-100\d-CF/.test(terms))return 'CF';
 return 'OTHER';
}
function filteredPersonOrders(payload,includeHistorical=false){return employeeOrders(payload,includeHistorical).filter(w=>personProductGroup(w)!=='RVPD'&&(!personProductPicked||personProductGroup(w)===personProductPicked));}
function stitchStepsForPlan(w){
 const confirmed=confirmedPersonProfile(w);
 if(confirmed)return confirmed.basket?confirmed.steps.filter(x=>x!==completedHandoff):confirmed.steps;
 const ops=dashboardStitchOptions(w).filter(s=>s!==completedHandoff);
 if(ops.length)return ops;
 const family=personProductGroup(w);
 return family==='CF'?['Complete CF Bag — One Stitching Person']:['Stitching'];
}
function paintPersonProductChoice(){
 const box=$('cfmPersonProductChoice'),info=$('cfmPersonProductInfo');
 if(!box||!info)return;
 for(const el of box.querySelectorAll('input')){
  el.checked=el.value===personProductPicked;
  el.disabled=!!(stitchPlanSaving||employeeSaving||employeeDraft);
 }
 const orders=filteredPersonOrders(employeeSnapshot,true),first=orders[0],selected=personProducts.find(([id])=>id===personProductPicked);
 const title=!selected?'Tick a product to see its Work Orders and stitching details.':selected[1]+' · '+(employeeSnapshot?(orders.length+' open Work Order'+(orders.length===1?'':'s')):'Reading Work Orders…');
 const showSteps=!selected?[]:(first&&selected[0]!=='OTHER'?stitchStepsForPlan(first):selected[0]==='CF'?[completedHandoff]:[]);
 const body=selected?.[0]==='SPARKLER'?'Electra Cutting only.':showSteps.length===1?'Stitching: '+displayStitchStep(first,showSteps[0]):showSteps.length>1?
  (selected[0]==='FBD'||selected[0]==='JET'?'Open the shared Stitching Checklist to tick the steps for this WO.':'Stitching: '+showSteps.map(step=>displayStitchStep(first,step)).join(' · ')):'';
 const text=title+(body?'\n'+body:'');
 if(info.textContent!==text)info.textContent=text;
}
function mountPersonProductChoice(section){
 const panel=document.createElement('fieldset');panel.id='cfmPersonProductChoice';
 panel.innerHTML=''+
 '<style>#cfmPersonProductChoice{margin:8px 0;padding:8px 9px;border:1px solid #bcd6c6;border-radius:9px;background:#f4f9f6;min-width:0;color:#173e2f;font:13px/1.4 system-ui}'+
 '#cfmPersonProductChoice legend{font-weight:750}#cfmPersonProductChoice .cfmProducts{display:flex;flex-wrap:wrap;gap:5px}#cfmPersonProductChoice label{display:flex;align-items:center;gap:5px;padding:5px 7px;border:1px solid #bed3c7;border-radius:7px;background:white;color:#173e2f;cursor:pointer}'+
 '#cfmPersonProductChoice label:has(:checked){background:#e0f3e6;border-color:#348a5f;font-weight:700}#cfmPersonProductChoice input{width:16px;height:16px;margin:0;accent-color:#1d784a}#cfmPersonProductInfo{margin:7px 0 0;white-space:pre-line;font-size:12px}</style>'+
 '<legend>Product · Tick to view details</legend><div class="cfmProducts"></div><p id="cfmPersonProductInfo" role="status" aria-live="polite"></p>';
 const picks=panel.querySelector('.cfmProducts');
 for(const [id,title] of personProducts){
  const label=document.createElement('label'),tick=document.createElement('input');
  tick.type='checkbox';tick.value=id;label.append(tick,document.createTextNode(title));picks.append(label);
 }
 (section.querySelector('#cfmStitchPlan')||section.querySelector('#cfmEmpEntry')).before(panel);
 picks.onchange=e=>{
  if(!e.target.matches('input[type="checkbox"]'))return;
  const next=e.target.checked?e.target.value:'';
  const empWO=$('cfmEmpWO'),current=employeeOrders(employeeSnapshot,true).find(w=>T(w.workNo)===empWO?.value);
  if(next&&current&&personProductGroup(current)!==next&&($('cfmEmpQty')?.value||$('cfmEmpRemark')?.value)
    &&!window.confirm('Discard the unsaved Person Work entry for the previous product?')){paintPersonProductChoice();return}
  if(next&&stitchedDraft?.dirty&&next!==personProductGroup(selectStitchPlanWO())&&
   !window.confirm('Discard the unsaved stitching plan for the previous product?')){paintPersonProductChoice();return}
  personProductPicked=next;
  if(next&&current&&personProductGroup(current)!==next){empWO.value='';empWO.onchange()}
  paintPersonProductChoice();syncStitchPlan();syncEmployeeForm();
 };
 paintPersonProductChoice();
}

function employeeFormData(){
 const pick=$('cfmEmpWO').value,manual=pick===noPersonWO;
 const w=manual?null:employeeOrders(employeeSnapshot,true).find(x=>T(x.workNo)===pick);
 const proc=$('cfmEmpStage').value;
 return {w,manual,proc,ops:proc==='STITCHING'?personEntryStitchOptions(w):[],press:proc==='STITCHING'&&isFilterPressOrder(w)};
}
const readBasketEntryLayer=()=>$('cfmEmpBasketSingle')?.checked?'Single Layer':$('cfmEmpBasketDouble')?.checked?'Double Layer':'';
function syncBasketEntry(w,proc,locked){
 const box=$('cfmEmpBasketLayer'),single=$('cfmEmpBasketSingle'),double=$('cfmEmpBasketDouble');
 if(!box||!single||!double)return false;
 const basket=confirmedPersonProfile(w)?.basket&&proc==='STITCHING',wo=basket?T(w.workNo):'';
 if(box.dataset.wo!==wo){box.dataset.wo=wo;const layer=basket?basketLayerForOrder(w):'';single.checked=layer==='Single Layer';double.checked=layer==='Double Layer';}
 box.hidden=!basket;single.disabled=double.disabled=!!(locked||!basket);
 return !!basket;
}
function selectedPersonStitchStep(ops,press){
 const pick=$('cfmEmpSub').value;
 if(press&&pick===manualStitchChoice){
  const step=manualStitchName($('cfmEmpManualStep').value);
  return validManualStitch(step)?step:'';
 }
 return ops.length?pick:'';
}
let autoPersonQtyContext='',autoPersonQtyTouched=false;
function resetAutoPersonQty(){autoPersonQtyContext='';autoPersonQtyTouched=false;}
function personEntryProgress(w,proc,step,payload,day){
 const rawFinger=w?fingerEntryBalance(w,proc,step,payload,day):null,rawRegular=rawFinger?null:regularStageProgress(w,proc,step,payload,day),raw=rawFinger||rawRegular;
 const alternate=actualReportProgress(w,proc,step,payload,raw);
 const checkbox=$('cfmEmpActualReport');
 const effective=alternate&&checkbox?.checked?alternate:raw;
 return {finger:rawFinger?effective:null,regular:rawFinger?null:effective,alternate};
}
function syncEmployeeForm(){
 const person=$('cfmEmpPerson'),wo=$('cfmEmpWO'),stage=$('cfmEmpStage'),op=$('cfmEmpSub'),qty=$('cfmEmpQty'),button=$('cfmEmpSave');
 if(!button)return;
 const names=employeeChoices(employeeSnapshot),orders=filteredPersonOrders(employeeSnapshot,true).sort((a,b)=>T(b.workNo).localeCompare(T(a.workNo),undefined,{numeric:true}));
 const fingerprint=JSON.stringify([personProductPicked,names,orders.map(w=>[w.workNo,w.party,w.orderQty,savedPO(w),w.description,w.description2,w.actualProductType,w.product,w.productName,w.itemCode,w.efpplCode,w.eagleCode,w.cfmCutPackRouteV1])]);
 if(fingerprint!==employeeFormSignature&&!employeeSaving&&!employeeDraft){
  const curPerson=person.value,curWO=wo.value;
  person.replaceChildren(new Option('Select employee',''),...names.map(name=>new Option(name,name)));
  if(names.includes(curPerson))person.value=curPerson;
  wo.replaceChildren(new Option('Select Work Order',''),new Option('No Work Order (Manual)',noPersonWO),...orders.map(w=>new Option(T(w.workNo)+' · '+T(w.party)+(savedPO(w)?' · PO '+savedPO(w):''),T(w.workNo))));
  if(curWO===noPersonWO||orders.some(w=>T(w.workNo)===curWO))wo.value=curWO;
  employeeFormSignature=fingerprint;
 }
 const {w,manual,proc,ops,press}=employeeFormData(),activity=$('cfmEmpActivity'),custom=$('cfmEmpManualStep');
 const profile=confirmedPersonProfile(w);
 const cutting=[...stage.options].find(x=>x.value==='CUTTING'),stitching=[...stage.options].find(x=>x.value==='STITCHING');
 if(cutting)cutting.textContent=profile?.electra?'Electra Cutting':'Cutting';
 if(stitching)stitching.hidden=stitching.disabled=!!(profile?.electra||profile?.cutPackOnly);
 for(const x of stage.options)if(['THREAD CUTTING','GUN'].includes(x.value))x.hidden=x.disabled=!!(profile?.electra||profile?.cutPackOnly);
 const sig=JSON.stringify([ops,press,ops.map(step=>displayStitchStep(w,step))]);
 if(op.dataset.ops!==sig){
  op.replaceChildren(new Option('Select stitching step',''),...ops.map(l=>new Option(displayStitchStep(w,l),l)),...(press?[new Option('Manual step (type name)',manualStitchChoice)]:[]));op.dataset.ops=sig;custom.value='';
 }
 if(ops.length===1&&!press&&!op.value)op.value=ops[0];
 $('cfmEmpSubWrap').hidden=!ops.length;
 const locked=employeeSaving||!!employeeDraft,isBasket=syncBasketEntry(w,proc,locked);
 paintPersonProductChoice();
 person.disabled=locked||!employeeSnapshot;
 wo.disabled=locked||!person.value;
 stage.disabled=locked||(!w&&!manual)||!person.value;
 $('cfmEmpGeneral').disabled=!manual;
 op.disabled=locked||!ops.length;
 const manualSelected=press&&op.value===manualStitchChoice;
 $('cfmEmpManualWrap').hidden=!manualSelected;custom.disabled=locked||!manualSelected;
 const remark=$('cfmEmpRemark'),isCheck=isCheckStage(proc);
 remark.disabled=locked||!proc;qty.required=!isCheck;
 const step=selectedPersonStitchStep(ops,press);
 const workDay=$('cfmPersonDashboardDate')?.value||plantWorkDay();
 const {finger,regular,alternate}=personEntryProgress(w,proc,step,employeeSnapshot,workDay),hint=$('cfmEmpStageBalance');
 const qContext=JSON.stringify([person.value,wo.value,proc,step,workDay]);
 if(qContext!==autoPersonQtyContext){autoPersonQtyContext=qContext;autoPersonQtyTouched=false;qty.value='';}
 const actual=$('cfmEmpActualReport'),actualWrap=$('cfmEmpActualReportWrap');
 if(actual&&actualWrap){actualWrap.hidden=!alternate;actual.disabled=locked||!alternate;if(!alternate)actual.checked=false;}
 if(!locked&&!autoPersonQtyTouched&&w&&person.value&&proc&&(!ops.length||step)&&(!isBasket||readBasketEntryLayer()))qty.value=suggestedPersonQty(finger||regular);
 $('cfmEmpQtyLabel').textContent=(finger?'4. Done (finger pcs)':isCheck?'4. Checked Qty (optional)':'4. Done Qty')+(!autoPersonQtyTouched&&T(qty.value)&&!isCheck?' · Auto suggested':'');
 if(hint){
  const assigned=proc==='STITCHING'&&w?A(w.cfmStitchPlanV1?.steps).find(s=>s.step===step)?.person:'';
  hint.hidden=!finger&&!regular;
  hint.textContent=finger?(finger.target?
   finger.bagQty+' bags × '+finger.perBag+' fingers = '+finger.target+' finger pcs | Done: '+finger.done+' | Pending: '+(finger.legacy?'verify old entries':(finger.target-finger.done)+' pcs')+' | Available now: '+finger.left+' pcs. ':'')+(finger.error||finger.note||''):
   regular?.checked?'Check only. No production pending quantity is calculated.':
   regular?'Target: '+regular.target+' '+regular.unit+' | Done: '+regular.done+' | Total pending: '+Math.max(0,regular.target-regular.done)+' | Available now: '+regular.left+' '+regular.unit+'. '+(regular.note||''):'';
  if(w&&proc&&step&&(finger||regular)?.target){
   const pc=workStageCount(w,proc,step,employeeSnapshot,finger?.perBag||0).people.find(p=>N(p.person)===N(person.value))?.done||0;
   hint.textContent+=' | '+person.value+' saved: '+pc+' '+((finger||regular)?.unit||'Nos')+(assigned?' | Assigned: '+assigned:' · shared stage balance');
   if(!autoPersonQtyTouched&&T(qty.value)&&!isCheck)hint.textContent+=' · Check actual done qty before Save.';
  }
 }
 $('cfmEmpCheckHelp').hidden=!isCheck;
 paintPersonAutoRemark(finger||regular);paintFinishedBags(w,proc,step,employeeSnapshot,qty.value);
 const handoff=$('cfmEmpHandoff'),canCount=canCountHandoff(w,proc,op.value,ops);
 $('cfmEmpHandoffWrap').hidden=true;handoff.disabled=true;handoff.checked=canCount&&!finger;
 $('cfmEmpActivityWrap').hidden=!manual;
 activity.disabled=locked||!manual;
 qty.disabled=locked||(!w&&!manual)||!proc||(ops.length&&!op.value);
 if(finger){qty.max=String(finger.left??0);qty.disabled=qty.disabled||!!finger.error||!finger.left;}
 else if(regular&&!regular.checked){qty.max=String(regular.left);qty.disabled=qty.disabled||!regular.left;}
 else if(w)qty.max=String(w.orderQty);else qty.removeAttribute('max');
 const detail=$('cfmEmpOrder');
 const preview=personOrderPreview(w,manual);
 if(detail.textContent!==preview)detail.textContent=preview;
 detail.hidden=!preview;
 button.disabled=employeeSaving||(!employeeDraft&&(isBasket&&!readBasketEntryLayer()||(profile?.electra||profile?.cutPackOnly)&&['STITCHING','THREAD CUTTING','GUN'].includes(proc)||finger&&(!!finger.error||!finger.left)||regular&&!regular.checked&&!regular.left||!employeeSnapshot||!person.value||(!w&&!manual)||!proc||(ops.length&&!op.value)||(manualSelected&&!validManualStitch(manualStitchName(custom.value)))));
 button.textContent=employeeSaving?'Saving…':employeeDraft?'Retry same entry':(finger||regular)?.lateEntry?'Save Late Person Work':'Save Person Work';
}
function mountEmployeeEntry(section){
 const panel=document.createElement('details');panel.id='cfmEmpEntry';
 panel.innerHTML=`<style>
 #cfmEmpEntry{margin:8px 0;border:1px solid #c9ddd2;border-radius:8px;padding:6px 8px;background:#f7fbf8}
 #cfmEmpEntry summary{cursor:pointer;color:#165740;font:750 13px system-ui;padding:3px}
 #cfmEmpEntry form{margin:6px 0 0}
 #cfmEmpEntry .cfmEmpFields{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
 #cfmEmpEntry .cfmEmpFields select,#cfmEmpEntry .cfmEmpFields input{width:100%;min-width:0}#cfmEmpEntry #cfmEmpActivityWrap{grid-column:span 2}
 #cfmEmpEntry #cfmEmpWoWrap{grid-column:span 2}
 #cfmEmpEntry #cfmEmpRemarkWrap,#cfmEmpEntry #cfmEmpCheckHelp{grid-column:1/-1}
 #cfmEmpEntry #cfmEmpBasketLayer{grid-column:1/-1;margin:0;padding:5px 9px;border:1px solid #c9ddd2;border-radius:6px}#cfmEmpEntry #cfmEmpBasketLayer label{display:inline-flex;align-items:center;margin-right:12px}#cfmEmpEntry #cfmEmpBasketLayer input{width:auto}
 #cfmEmpEntry #cfmEmpOrder{grid-column:1/-1;margin:0;padding:9px 11px;border:1px solid #c9ddd2;border-radius:8px;background:#fff;color:#183f34;font:600 12px/1.55 system-ui;white-space:pre-wrap;overflow-wrap:anywhere}
 #cfmEmpEntry #cfmEmpOrder[hidden]{display:none}
 #cfmEmpEntry #cfmEmpOrder::first-line{font-weight:750}
 #cfmEmpEntry #cfmEmpResult{display:inline-block;margin-left:6px}
 @media(max-width:650px){#cfmEmpEntry .cfmEmpFields{grid-template-columns:repeat(2,minmax(0,1fr))}#cfmEmpEntry #cfmEmpPersonWrap{grid-column:span 2}}
 </style><summary>Add Person Work</summary><form id="cfmEmpForm">
 <div class="cfmEmpFields">
 <label id="cfmEmpPersonWrap">1. Employee<select id="cfmEmpPerson" required><option value="">Select employee</option></select></label>
 <label id="cfmEmpWoWrap">2. Work Order<select id="cfmEmpWO" required><option value="">Select Work Order</option></select></label>
 <p id="cfmEmpOrder" role="status" aria-live="polite" hidden></p>
 <label>3. Stage<select id="cfmEmpStage" required><option value="">Select stage</option><option value="CUTTING">Cutting</option><option value="STITCHING">Stitching</option><option value="MATERIAL CHECK">Material Check</option><option value="BAG CHECK">Bag Check</option><optgroup label="Packing • 3 stages"><option value="THREAD CUTTING">Thread Cutting</option><option value="GUN">Gun Finish</option><option value="PACKING">Packing</option></optgroup><option id="cfmEmpGeneral" value="GENERAL WORK" disabled>General Work</option></select></label>
 <label id="cfmEmpSubWrap" hidden>Stitching step<select id="cfmEmpSub" required></select></label>
 <fieldset id="cfmEmpBasketLayer" hidden><legend>Basket Bag layer</legend><label><input id="cfmEmpBasketSingle" type="radio" name="cfmEmpBasketLayerChoice" value="Single Layer" disabled> Single Layer</label><label><input id="cfmEmpBasketDouble" type="radio" name="cfmEmpBasketLayerChoice" value="Double Layer" disabled> Double Layer</label></fieldset>
 <label id="cfmEmpManualWrap" hidden>Manual Filter Press step<input id="cfmEmpManualStep" placeholder="Enter stitching step" maxlength="64" required disabled></label>
 <label id="cfmEmpActivityWrap" hidden>Work done<input id="cfmEmpActivity" placeholder="e.g. packing cartons prepared" maxlength="160" required disabled></label>
 <label><span id="cfmEmpQtyLabel">4. Done Qty</span><input id="cfmEmpQty" type="number" inputmode="numeric" min="1" step="1" required></label>
 <label id="cfmEmpRemarkWrap">5. Remark (optional)<input id="cfmEmpRemark" maxlength="200" placeholder="e.g. Cloth checked, width mismatch"><small id="cfmEmpAutoRemark" aria-live="polite" hidden></small></label>
 <label id="cfmEmpActualReportWrap" style="grid-column:1/-1;border:1px solid #c9ddd2;padding:6px;border-radius:6px;color:#165740" hidden><input id="cfmEmpActualReport" style="width:auto" type="checkbox"> Actual work already done (report only; prior-stage entry pending)</label>
 <p id="cfmEmpStageBalance" role="status" aria-live="polite" hidden></p><p id="cfmEmpFinishedBags" role="status" aria-live="polite" style="grid-column:1/-1;color:#165740;font-weight:750;margin:2px 0" hidden></p>
 <p id="cfmEmpCheckHelp" hidden>Enter checked quantity or a remark. Check entries do not update production totals.</p>
 </div>
 <label id="cfmEmpHandoffWrap" hidden><input type="checkbox" id="cfmEmpHandoff" disabled> Count in Auto Plan (full pieces completed, not parts or a repeat entry)</label><p>Uses the selected work date. This does not change stock or dispatch.</p>
 <button id="cfmEmpSave" type="submit" disabled>Save Person Work</button><div id="cfmEmpResult" role="status" aria-live="polite"></div>
 </form>`;
 section.querySelector('.cfmPersonDashHead').after(panel);
 const person=$('cfmEmpPerson'),wo=$('cfmEmpWO'),stage=$('cfmEmpStage'),op=$('cfmEmpSub'),qty=$('cfmEmpQty'),date=$('cfmPersonDashboardDate');
 const result=$('cfmEmpResult');
 const clearQty=()=>{resetAutoPersonQty();qty.value='';$('cfmEmpActualReport').checked=false;$('cfmEmpHandoff').checked=false;result.textContent='';syncEmployeeForm()};
 const activity=$('cfmEmpActivity'),remark=$('cfmEmpRemark');
 $('cfmEmpActualReport').onchange=()=>{resetAutoPersonQty();qty.value='';syncEmployeeForm();};
 qty.oninput=()=>{autoPersonQtyTouched=true;const {w,proc,ops,press}=employeeFormData(),step=selectedPersonStitchStep(ops,press);const entry=personEntryProgress(w,proc,step,employeeSnapshot,date.value);paintPersonAutoRemark(entry.finger||entry.regular);paintFinishedBags(w,proc,step,employeeSnapshot,qty.value);};
 person.onchange=()=>{wo.value='';stage.value='';activity.value='';remark.value='';clearQty()};
 wo.onchange=()=>{stage.value='';activity.value='';remark.value='';clearQty()};
 const custom=$('cfmEmpManualStep');custom.oninput=syncEmployeeForm;
 $('cfmEmpBasketSingle').onchange=$('cfmEmpBasketDouble').onchange=syncEmployeeForm;
 stage.onchange=()=>{remark.value='';clearQty()};op.onchange=()=>{custom.value='';clearQty()};
 $('cfmEmpForm').onsubmit=async e=>{
  e.preventDefault();if(employeeSaving)return;
  if(!employeeDraft){
   const {w,manual,proc,ops,press}=employeeFormData(),q=isCheckStage(proc)&&!T(qty.value)?'':Number(qty.value),selectedDate=date.value;
   const manualStep=press&&op.value===manualStitchChoice,step=selectedPersonStitchStep(ops,press);
   if(manualStep&&!step){result.textContent='Enter a valid manual stitching step (up to 64 characters).';return}
   const {finger,regular}=personEntryProgress(w,proc,step,employeeSnapshot,selectedDate);
   if(finger?.error){result.textContent=finger.error;return}
   if((!w&&!manual)||!person.value||!proc||(ops.length&&!op.value)||(manual&&!T(activity.value))||(q!==''&&(!Number.isSafeInteger(q)||q<1||(w&&q>(finger?finger.left:regular&&!regular.checked?regular.left:Number(w.orderQty)))))||!selectedDate||selectedDate>plantWorkDay()){result.textContent='Check employee, Work Order or manual activity, stage, date and Done Qty.';return}
   const basketLayer=confirmedPersonProfile(w)?.basket&&proc==='STITCHING'?readBasketEntryLayer():'';
   const autoRemark=personAutoRemark(finger||regular,q),entryRemark=[autoRemark,T(remark.value)].filter(Boolean).join(' ');
   if(entryRemark.length>remarkMax){result.textContent='Shorten the optional note so it fits with the automatic remark.';return}
   if(confirmedPersonProfile(w)?.basket&&proc==='STITCHING'&&!basketLayer){result.textContent='Select Single Layer or Double Layer.';return}
   const rec={cfmDailyEntryId:'CFM-DW-'+(crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)),employeeDashboardV1:true,reportOnly:true,manualPersonWork:manual,
    ...(w&&!isCheckStage(proc)?{cfmWorkBalanceV1:true}:{}),
    ...((finger||regular)?.lateEntry?{cfmLatePersonWorkV1:true}:{}),
    ...((finger||regular)?.actualReport?{cfmActualPersonReportV1:true}:{}),
    ...(canCountHandoff(w,proc,op.value,ops)&&proc!=='CUTTING'&&!finger&&!manualStep&&!regular?.lateEntry&&!regular?.actualReport?{cfmPlanCountV1:true}:{}),
    ...(manualStep?{cfmManualStitchV1:true}:{}),
    ...(finger?{cfmFbdFingerPcsV1:{perBag:finger.perBag,bagQty:finger.bagQty}}:{}),
    ...(regular&&!regular.checked?{cfmStageAutoRemarkV1:true}:{}),
    ...(basketLayer?{cfmBasketLayerV1:basketLayer}:{}),
    date:selectedDate,process:proc,subDepartment:step,person:person.value,workNo:T(w?.workNo),poNo:savedPO(w),
    party:T(w?.party),description:manual?T(activity.value):T(w?.description)||personStage(proc),description2:T(w?.description2),remark:entryRemark,shift:'GENERAL',
    givenQty:finger?finger.target:w?Number(w.orderQty):'',doneQty:q,pendingQty:finger?finger.target-finger.done-q:regular&&!regular.checked?regular.target-regular.done-q:w&&!isCheckStage(proc)?Number(w.orderQty)-q:'',updatedAt:new Date().toISOString()};
   try{verifyDashboardPerson(rec,employeeSnapshot)}catch(err){result.textContent=err.message;return}
   employeeDraft=rec;
  }
  const send=window.cfmSaveDailyPersonDirect456;
  if(typeof send!=='function'){employeeDraft=null;result.textContent='Save is not ready. Reload the ERP and retry.';syncEmployeeForm();return}
  employeeSaving=true;date.disabled=true;syncEmployeeForm();result.textContent='Saving and checking receipt…';
  try{
   const rec=employeeDraft;
   // The existing guarded append checks this same validation again after
   // reading Cloud, before each compare-and-swap attempt.
   await send(rec,verifyDashboardPerson);
   if((rec.cfmFbdFingerPcsV1||rec.cfmStageAutoRemarkV1)&&employeeSnapshot)employeeSnapshot={...employeeSnapshot,departmentWork:[...A(employeeSnapshot.departmentWork).filter(r=>r?.cfmDailyEntryId!==rec.cfmDailyEntryId),rec]};
   if(personSource){personSource.people=[...A(personSource.people).filter(r=>r?.cfmDailyEntryId!==rec.cfmDailyEntryId),rec];paintDailyPeople()}
   employeeDraft=null;resetAutoPersonQty();qty.value='';$('cfmEmpActualReport').checked=false;activity.value='';remark.value='';$('cfmEmpHandoff').checked=false;result.textContent=(rec.cfmPlanCountV1?'Saved for Auto Plan · ':'Saved · ')+rec.person+' · '+(rec.workNo||'No Work Order')+' · '+(rec.subDepartment?displayStitchStep(employeeOrders(employeeSnapshot,true).find(x=>T(x.workNo)===rec.workNo),rec.subDepartment):personStage(rec.process))+(rec.doneQty===''?'':' · '+rec.doneQty+(rec.cfmFbdFingerPcsV1?' finger pcs':''));
   void refresh();
  }catch(err){
   if(err?.code==='CFM_ENTRY_CHECK'){const wasProgress=!!(employeeDraft?.cfmFbdFingerPcsV1||employeeDraft?.cfmStageAutoRemarkV1);employeeDraft=null;if(wasProgress)void refresh();}
   result.textContent=(err?.message||'Save not confirmed')+(employeeDraft?' · Retry the same entry.':'');
  }finally{employeeSaving=false;date.disabled=!!employeeDraft;syncEmployeeForm()}
 };
 syncEmployeeForm();
}

let personSource=null,personError=false,personAll=false;

function getPersonReportRows(date,selected=''){
 if(!personSource)return [];
 const logged=dashboardPersonRows(personSource.people,personSource.orders,date);
 const loggedKeys=new Set(logged.filter(r=>key(r.wo)).map(r=>r.department+'|'+key(r.wo)));
 return [...logged,...collectDailyWork(personSource.records,personSource.orders,date).filter(r=>!loggedKeys.has(r.department+'|'+key(r.wo)))].filter(r=>!selected||r.department===selected);
}
function employeePrintLabel(r){
 return r.po||(r.poConflict?'Verify WO':'Not recorded');
}

function personPrintHTML(shown,date,department,logo=''){
 const entries=shown.map(r=>({r,name:T(r.worker)})).sort((a,b)=>Number(!a.name)-Number(!b.name)||N(a.name).localeCompare(N(b.name)));
 const missing=entries.filter(x=>!x.name).length;
 const body=entries.map(({r,name})=>'<tr'+(name?'':' class="unassigned"')+'><td class="worker">'+E(name||'Not recorded')+'</td><td>'+E(r.department)+'</td><td>'+E(r.task||'—')+(r.remark?'<br><b>Remark:</b> '+E(r.remark):'')+'</td><td>'+E(r.wo||'No Work Order')+'</td><td>'+E(r.wo?employeePrintLabel(r):'')+'</td><td class="qty">'+E(r.qty)+(r.unit?' '+E(r.unit):'')+'</td></tr>').join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CFM Daily Person Work · ${E(date)}</title><style>
 @page{size:A4 portrait;margin:10mm}*{box-sizing:border-box}body{font:10.5px/1.28 Arial,sans-serif;color:#192d25;margin:0}header{border-bottom:1.5px solid #254936;display:flex;align-items:center;gap:11px;padding:0 0 6px;margin:0 0 7px}
 img{width:66px;height:40px;object-fit:contain;background:#fff}.company{font-size:10px;font-weight:700;letter-spacing:.02em}h1{font-size:18px;margin:2px 0}
 .layout{font-size:8px;font-weight:700;color:#3c5b4c;letter-spacing:.06em;text-transform:uppercase}.meta{display:flex;flex-wrap:wrap;gap:4px 15px;margin:6px 0 8px}table{width:100%;border-collapse:collapse;table-layout:fixed}
 thead{display:table-header-group}th,td{border:.5px solid #a4aea8;padding:3px 4px;text-align:left;vertical-align:top;overflow-wrap:anywhere}
 thead th{color:#193c2c;background:#e4eee8;font-size:9.5px;font-weight:700}tbody tr:nth-child(even){background:#f7f9f7}tbody tr.unassigned .worker{color:#4d5550;font-style:italic}tr{break-inside:avoid;page-break-inside:avoid}.worker,.qty{font-weight:700}.qty{text-align:right;font-variant-numeric:tabular-nums}
 footer{margin-top:10px;break-inside:avoid;line-height:1.5}.toolbar{margin:0 0 10px}.toolbar button{padding:6px 10px}
 @media screen{body{max-width:210mm;margin:12px auto;padding:10px 12px}}@media print{.toolbar{display:none}thead th,tbody tr{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
 </style></head><body>
 <div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
 <header>${logo?'<img src="'+E(logo)+'" alt="Eagle logo">':''}<div><div class="company">Eagle Filtration Product Pvt. Ltd.</div><h1>Daily Person Work Report</h1><div class="layout">Compact Table</div></div></header>
 <div class="meta"><span><b>Work Date:</b> ${E(date.split('-').reverse().join('/'))}</span><span><b>Department:</b> ${E(department||'All Departments')}</span><span><b>Entries:</b> ${entries.length}</span>${missing?'<span><b>Employee not recorded:</b> '+missing+'</span>':''}</div>
 <table><colgroup><col style="width:15%"><col style="width:13%"><col style="width:33%"><col style="width:14%"><col style="width:17%"><col style="width:8%"></colgroup><thead><tr><th scope="col">Employee</th><th scope="col">Stage</th><th scope="col">Work / Stitching Step</th><th scope="col">Work Order</th><th scope="col">PO No.</th><th scope="col" class="qty">Done Qty</th></tr></thead><tbody>${body}</tbody></table>
 <footer>Prepared by: ____________________ &nbsp; &nbsp; Supervisor: ____________________</footer></body></html>`;
}

function openPersonDailyPrint(){
 const date=$('cfmPersonDashboardDate').value,department=$('cfmPersonDashboardDept').value;
 const list=getPersonReportRows(date,department);
 if(!list.length)return;
 const popup=window.open('','_blank');
 if(!popup){$('cfmPersonDashboardStatus').textContent='Print preview was blocked. Allow pop-ups for CFM ERP and retry.';return}
 const logo=new URL('./icons/eagle-logo.svg?v=161',document.baseURI).href;
 popup.document.open();popup.document.write(personPrintHTML(list,date,department,logo));popup.document.close();
}

function paintDailyPeople(){
 const rows=$('cfmPersonDashboardRows'),date=$('cfmPersonDashboardDate'),status=$('cfmPersonDashboardStatus'),more=$('cfmPersonDashboardMore'),print=$('cfmPersonDashboardPrint');
 if(!rows||!date||!status||!more||!print)return;
 more.hidden=true;print.disabled=true;
 if(!personSource){rows.innerHTML='';status.textContent=personError?'Daily Work could not load. Refresh the dashboard to retry.':'Loading saved Daily Work…';return}
 const selected=$('cfmPersonDashboardDept').value;
 const shown=getPersonReportRows(date.value,selected),named=shown.filter(r=>r.worker).length;
 print.disabled=shown.length===0;
 status.textContent=shown.length?named+' with employee name · '+(shown.length-named)+' without a saved name':(date.value?(personError?'No person logs found; daily plans are temporarily unavailable.':'No completed work saved for this date'+(selected?' in '+selected:'')+'.'):'Select a work date.');
 rows.innerHTML=(personAll?shown:shown.slice(0,5)).map(r=>'<tr><td><b>'+E(r.worker||'Not recorded')+'</b></td><td>'+E(r.department)+'</td><td><b>'+E(r.wo||'No Work Order')+'</b>'+(r.wo?'<small>PO: '+E(employeePrintLabel(r))+'</small>':'')+(r.task?'<small>'+E(r.task)+'</small>':'')+(r.remark?'<small><b>Remark:</b> '+E(r.remark)+'</small>':'')+(r.entryId?'<small><button type="button" data-edit-person-note="'+E(r.entryId)+'">Edit Remark</button></small>':'')+'</td><td><b>'+E(r.qty)+'</b>'+(r.unit?'<small>'+E(r.unit)+'</small>':'')+'</td></tr>').join('');
 more.hidden=shown.length<=5;more.textContent=personAll?'Show first 5':'Show all '+shown.length;
}
function mountDailyPeople(root){
 const section=document.createElement('section');
 section.id='cfmPersonDashboard';
 section.innerHTML=`<style>
 #cfmPersonDashboard{padding:11px 14px 13px;border-top:1px solid #d6e3e8;border-bottom:1px solid #d6e3e8;background:#fff;color:#203746}
 #cfmPersonDashboard .cfmPersonDashHead{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
 #cfmPersonDashboard h3{font:750 17px system-ui;margin:0;color:#183c32}
 #cfmPersonDashboard .cfmPersonControls{display:flex;flex-wrap:wrap;gap:6px;align-items:end}
 #cfmPersonDashboard label{font:700 11px system-ui;display:grid;gap:3px}
 #cfmPersonDashboard :is(input,select,button,.cfmPersonEntryLink){box-sizing:border-box;min-height:33px;border:1px solid #c0d3ca;border-radius:6px;background:#fff;color:#185841!important;padding:5px 7px;font:700 12px system-ui}
 #cfmPersonDashboard .cfmPersonEntryLink{display:inline-flex;align-items:center;text-decoration:none}
 #cfmPersonDashboard p{margin:5px 0;color:#4e655e;font:12px system-ui}
 #cfmPersonDashboard .cfmPersonTable{overflow:auto}
 #cfmPersonDashboard table{width:100%;border-collapse:collapse;table-layout:fixed;font:12px system-ui}
 #cfmPersonDashboard th,#cfmPersonDashboard td{padding:5px 6px;border-bottom:1px solid #dce8e1;vertical-align:top;text-align:left;overflow-wrap:anywhere}
 #cfmPersonDashboard th{background:#eaf4ee}
 #cfmPersonDashboard th:last-child,#cfmPersonDashboard td:last-child{width:50px;text-align:right}
 #cfmPersonDashboard th:nth-child(2){width:24%}
 #cfmPersonDashboard th:nth-child(3){width:38%}
 #cfmPersonDashboard small{display:block;color:#4e655e}
 #cfmPersonDashboard button{margin-top:5px;cursor:pointer}
 @media(max-width:600px){#cfmPersonDashboard{padding:9px 8px}#cfmPersonDashboard :is(th,td){padding:4px 3px}#cfmPersonDashboard th:last-child{width:42px}}
 </style>
 <div class="cfmPersonDashHead"><h3>Daily Department Work</h3><div class="cfmPersonControls"><label>Work date<input type="date" id="cfmPersonDashboardDate"></label><label>Department<select id="cfmPersonDashboardDept"><option value="">All departments</option></select></label><a class="cfmPersonEntryLink" target="_top" href="./department-dashboard.html?rev=employee-daily">Department Plan</a><button type="button" id="cfmPersonDashboardPrint" disabled>Daily Print A4</button></div></div>
 <p id="cfmPersonDashboardStatus" role="status" aria-live="polite"></p>
 <div class="cfmPersonTable"><table aria-label="Saved Daily Department Work by employee"><thead><tr><th scope="col">Employee</th><th scope="col">Department</th><th scope="col">Work Order / PO</th><th scope="col">Done Qty</th></tr></thead><tbody id="cfmPersonDashboardRows"></tbody></table></div>
 <button type="button" id="cfmPersonDashboardMore" hidden>Show all</button>`;
 (root.querySelector('[data-cfm-pane="work"]')||root).append(section);
 const date=$('cfmPersonDashboardDate'),dep=$('cfmPersonDashboardDept');
 date.max=date.value=plantWorkDay();
 for(const name of new Set([...personStages.map(x=>x[0]),...Object.values(personDeptNames).map(personStage),'General Work','OTHER / NO DEPARTMENT']))dep.add(new Option(name,name));
 for(const control of [date,dep])control.addEventListener('change',()=>{personAll=false;paintDailyPeople()});
 $('cfmPersonDashboardMore').onclick=()=>{personAll=!personAll;paintDailyPeople()};
 $('cfmPersonDashboardPrint').onclick=openPersonDailyPrint;
 $('cfmPersonDashboardRows').addEventListener('click',e=>{const b=e.target.closest?.('[data-edit-person-note]');if(b)void window.CFM_RECORD_EDIT_V1?.open('person',b.dataset.editPersonNote,read=>{employeeSnapshot=read.payload;if(personSource)personSource.people=A(read.payload.departmentWork);paintDailyPeople();syncEmployeeForm();});});
 mountEmployeeEntry(section);mountStitchPlan(section);mountPersonProductChoice(section);paintDailyPeople();
}


const stitchPlanField='cfmStitchPlanV1';
const stitchPlanRev=w=>T(w?.[stitchPlanField]?.revision);
const stitchPlanIdentity=w=>JSON.stringify([key(w?.workNo),Number(w?.orderQty),savedPO(w),N(w?.party),N(w?.actualProductType),N(w?.description),N(w?.description2),N(w?.itemCode),N(w?.efpplCode)]);
const availableStitchWOs=payload=>filteredPersonOrders(payload).filter(w=>!(confirmedPersonProfile(w)?.electra||confirmedPersonProfile(w)?.cutPackOnly));
function makeStitchPlanPatch(payload,input){
 const {workNo,identity,expected,plan}=input;
 const w=employeeOrders(payload).find(row=>T(row.workNo)===workNo);
 if(!w||confirmedPersonProfile(w)?.electra||confirmedPersonProfile(w)?.cutPackOnly||confirmedPersonProfile(w)?.inactive||stitchPlanIdentity(w)!==identity)throw Error('Work Order changed or is no longer open. Refresh and review.');
 const names=new Set(employeeChoices(payload)),allowed=new Set(stitchStepsForPlan(w)),seen=new Set();
 const old=A(w[stitchPlanField]?.steps),basket=confirmedPersonProfile(w)?.basket;
 if(basket?(!!plan?.layer&&!basketLayers.includes(plan.layer)||A(plan?.steps).some(s=>allowed.has(s?.step))&&!basketLayers.includes(plan?.layer)):!!plan?.layer)
  throw Error('Select a valid Basket Bag layer.');
 if(!plan?.revision||!Array.isArray(plan.steps)||plan.steps.some(s=>{
  if(!s||seen.has(s.step)||(allowed.has(s.step)?!names.has(s.person):!old.some(x=>x?.step===s.step&&x?.person===s.person)))return true;
  seen.add(s.step);return false;
 }))throw Error('Select a valid person for every ticked step.');
 if(old.some(x=>x?.step&&!allowed.has(x.step)&&!plan.steps.some(s=>s.step===x.step&&s.person===x.person)))throw Error('Keep the earlier assignments on this Work Order.');
 const current=stitchPlanRev(w);
 if(current===plan.revision)return {already:true};
 if(current!==expected)throw Error('Another device changed this plan. Reload Saved Plan and review before saving.');
 const rows=payload.pending.slice(),at=rows.indexOf(w);
 if(at<0)throw Error('Work Order could not be matched.');
 rows[at]={...w,[stitchPlanField]:plan};
 return {payload:{...payload,pending:rows}};
}
async function writeStitchPlan(input){
 if(typeof cloudFetch!=='function'||typeof cloudHeaders!=='function'||typeof CLOUD_URL==='undefined'||!CLOUD_URL)
  throw Error('Cloud connection is not ready.');
 if(cloudBusy)throw Error('Another save is running. Retry shortly.');
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000);
 cloudBusy=true;
 try{
  for(let attempt=0;attempt<2;attempt++){
   const before=await cloudFetch(ctrl.signal);
   if(!before||!validState(before.payload)||!Number.isSafeInteger(Number(before.version))||Number(before.version)<1)
    throw Error('Cloud read failed; no write made.');
   const change=makeStitchPlanPatch(before.payload,input);
   if(change.already)return before;
   const base=Number(before.version);
   const response=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+base,{
    method:'PATCH',signal:ctrl.signal,
    headers:{...cloudHeaders(),'Prefer':'return=representation','x-cfm-base-version':String(base)},
    body:JSON.stringify({...change,version:base+1,updated_at:new Date().toISOString()})
   });
   if(!response.ok)throw Error('Cloud did not verify save (HTTP '+response.status+').');
   const rows=await response.json();
   if(!Array.isArray(rows)||!rows.length)continue;
   const check=await cloudFetch(ctrl.signal);
   const saved=A(check?.payload?.pending).filter(r=>key(r.workNo)===key(input.workNo));
   if(!check||!validState(check.payload)||saved.length!==1||stitchPlanRev(saved[0])!==input.plan.revision)
    throw Error('Cloud receipt not verified. Reload Saved Plan before retrying.');
   return check;
  }
  throw Error('Cloud changed during save. Retry with the same plan.');
 }finally{clearTimeout(timer);cloudBusy=false}
}
let stitchedDraft=null,stitchPlanSaving=false,stitchPlanOptions='';
function selectStitchPlanWO(){
 const select=$('cfmStitchPlanWO');
 return availableStitchWOs(employeeSnapshot).find(w=>T(w.workNo)===select?.value);
}
function syncStitchPlan(){
 const select=$('cfmStitchPlanWO'),status=$('cfmStitchPlanResult');
 if(!select||stitchPlanSaving)return;
 const active=select.value;
 const items=availableStitchWOs(employeeSnapshot).map(w=>[T(w.workNo),T(w.party),T(w.description)]);
 const options=JSON.stringify(items);
 if(employeeSnapshot&&options!==stitchPlanOptions){
  select.replaceChildren(new Option('Select Work Order',''),...items.map(([wo,party])=>new Option(wo+(party?' · '+party:''),wo)));
  if(items.some(([wo])=>wo===active))select.value=active;
  stitchPlanOptions=options;
 }
 const w=selectStitchPlanWO();
 select.disabled=!employeeSnapshot;
 if(w&&(!stitchedDraft||stitchedDraft.workNo!==T(w.workNo)||(!stitchedDraft.dirty&&stitchedDraft.expected!==stitchPlanRev(w))))populateStitchPlan();
 if(employeeSnapshot&&!w&&!select.value&&stitchedDraft){stitchedDraft=null;populateStitchPlan();}
 if(stitchedDraft?.dirty&&w&&stitchedDraft.expected!==stitchPlanRev(w))
  status.textContent='A newer plan is saved. Reload Saved Plan before editing.';
 tuneStitchPlan();
}
const readPlanLayer=()=>$('cfmPlanBasketSingle')?.checked?'Single Layer':$('cfmPlanBasketDouble')?.checked?'Double Layer':'';
function populateStitchPlan(){
 const w=selectStitchPlanWO(),rows=$('cfmStitchPlanRows');
 rows.replaceChildren();
 const basket=confirmedPersonProfile(w)?.basket,layer=basket?basketLayerForOrder(w):'';
 $('cfmPlanBasketLayer').hidden=!basket;
 $('cfmPlanBasketSingle').checked=layer==='Single Layer';$('cfmPlanBasketDouble').checked=layer==='Double Layer';
 const allowed=new Set(w?stitchStepsForPlan(w):[]),prior=A(w?.[stitchPlanField]?.steps);
 const legacy=prior.filter(s=>s?.step&&!allowed.has(s.step));
 $('cfmStitchPlanLegacy').hidden=!legacy.length;
 $('cfmStitchPlanLegacy').textContent=legacy.length?'Earlier assignments kept: '+legacy.map(s=>T(s.step)+' · '+T(s.person)).join('; '):'';
 $('cfmStitchPlanProduct').textContent=w?(T(w.description)||T(w.productName)||'Stitching')+' · Order '+w.orderQty+' pcs':'';
 $('cfmStitchPlanProduct').hidden=!w;
 $('cfmStitchPlanResult').textContent=w&&stitchPlanRev(w)?
  (A(w[stitchPlanField].steps).length?'Saved plan shown.':'No steps assigned in the saved plan.'):'';
 stitchedDraft=w?{workNo:T(w.workNo),identity:stitchPlanIdentity(w),expected:stitchPlanRev(w),dirty:false,packet:null}:null;
 const names=employeeChoices(employeeSnapshot);
 if(w)for(const step of stitchStepsForPlan(w)){
  const assigned=A(w[stitchPlanField]?.steps).find(s=>s?.step===step)?.person||'';
  const row=document.createElement('div'),label=document.createElement('label'),tick=document.createElement('input'),person=document.createElement('select');
  tick.type='checkbox';tick.checked=!!assigned;tick.dataset.stitchStep=step;
  const display=displayStitchStep(w,step);person.setAttribute('aria-label','Person for '+display);
  person.replaceChildren(new Option('Select person',''),...names.map(name=>new Option(name,name)));
  if(assigned&&!names.includes(assigned))person.add(new Option(assigned+' (not active)',assigned));
  person.value=assigned;
  label.append(tick,document.createTextNode(display));row.append(label,person);rows.append(row);
 }
 tuneStitchPlan();
}
function tuneStitchPlan(){
 const rows=$('cfmStitchPlanRows'),save=$('cfmStitchPlanSave'),w=selectStitchPlanWO();
 if(!rows||!save)return;
 paintPersonProductChoice();
 const draft=stitchedDraft,locked=stitchPlanSaving||!w||!draft||draft.workNo!==T(w?.workNo);
 const names=new Set(employeeChoices(employeeSnapshot));let n=0,ok=true;
 for(const row of rows.children){
  const tick=row.querySelector('input'),person=row.querySelector('select');
  tick.disabled=locked;person.disabled=locked||!tick.checked;person.hidden=!tick.checked;
  if(tick.checked){n++;if(!names.has(person.value))ok=false}
 }
 const basket=confirmedPersonProfile(w)?.basket,layer=basket?readPlanLayer():'';
 $('cfmPlanBasketSingle').disabled=$('cfmPlanBasketDouble').disabled=!!(locked||!basket);
 save.hidden=!draft;save.textContent=n||layer||!draft?.expected?'Save Stitching Plan':'Clear Current Stitching Plan';
 save.disabled=locked||!draft.dirty||!ok||(!n&&!layer&&!draft.expected)||(basket&&n&&!layer)||draft.expected!==stitchPlanRev(w);
 $('cfmStitchPlanReload').hidden=!draft;
 $('cfmStitchPlanReload').disabled=stitchPlanSaving;
}
function mountStitchPlan(section){
 const details=document.createElement('details');details.id='cfmStitchPlan';
 details.innerHTML=`<style>
 #cfmStitchPlan{margin:8px 0;padding:9px 10px;background:#f3f9f5;border:1px solid #bdd5c8;border-radius:9px;color:#173d2e;font:13px/1.45 system-ui}
 #cfmStitchPlan summary{cursor:pointer;font-weight:750}#cfmStitchPlan label{display:flex;align-items:center;gap:7px;color:#173d2e}
 #cfmStitchPlan label[for]{margin:8px 0 4px;font-weight:700} #cfmStitchPlan select{box-sizing:border-box;width:100%;min-height:36px}
 #cfmStitchPlanRows>div{display:grid;grid-template-columns:minmax(0,1fr) minmax(95px,36%);align-items:center;gap:6px;border-bottom:1px solid #d8e7dd;min-height:38px;padding:4px 0}
 #cfmStitchPlanRows input{margin:0;width:17px;height:17px;flex:none;accent-color:#176649}
 #cfmStitchPlan button{margin:8px 6px 0 0}#cfmStitchPlan p{margin:5px 0;font-size:12px}#cfmStitchPlan [hidden]{display:none!important}
 </style><summary>Stitching Checklist · Assign Work</summary>
 <form id="cfmStitchPlanForm"><label for="cfmStitchPlanWO">Work Order</label><select id="cfmStitchPlanWO" disabled><option value="">Select Work Order</option></select>
 <p id="cfmStitchPlanProduct" hidden></p><p>Tick applicable work and select the person. This is an assignment, not Done Qty.</p>
 <fieldset id="cfmPlanBasketLayer" hidden><legend>Basket Bag layer</legend><label><input id="cfmPlanBasketSingle" type="radio" name="cfmPlanBasketLayerChoice" value="Single Layer" disabled> Single Layer</label><label><input id="cfmPlanBasketDouble" type="radio" name="cfmPlanBasketLayerChoice" value="Double Layer" disabled> Double Layer</label></fieldset>
 <p id="cfmStitchPlanLegacy" hidden></p><div id="cfmStitchPlanRows"></div>
 <button id="cfmStitchPlanSave" type="submit" hidden disabled>Save Stitching Plan</button>
 <button id="cfmStitchPlanReload" type="button" hidden>Reload Saved Plan</button>
 <p id="cfmStitchPlanResult" role="status" aria-live="polite"></p></form>`;
 const entry=section.querySelector('#cfmEmpEntry');
 if(entry)entry.before(details);else section.querySelector('.cfmPersonDashHead').after(details);
 const select=$('cfmStitchPlanWO'),rows=$('cfmStitchPlanRows'),result=$('cfmStitchPlanResult');
 select.onchange=()=>{
  if(stitchedDraft?.dirty&&!window.confirm('Discard unsaved changes to this stitching plan?')){
   select.value=stitchedDraft.workNo;return;
  }
  populateStitchPlan();
 };
 $('cfmPlanBasketLayer').onchange=rows.onchange=()=>{
  if(!stitchedDraft)return;
  stitchedDraft.dirty=true;stitchedDraft.packet=null;result.textContent='Unsaved changes';tuneStitchPlan();
 };
 $('cfmStitchPlanReload').onclick=async()=>{
  if(stitchPlanSaving||(stitchedDraft?.dirty&&!window.confirm('Discard unsaved changes and reload the saved plan?')))return;
  try{
   result.textContent='Reading saved plan…';
   const latest=await cloudFetch();
   if(!latest||!validState(latest.payload))throw Error('Could not read plan from Cloud.');
   employeeSnapshot=latest.payload;stitchedDraft=null;syncStitchPlan();if(!selectStitchPlanWO())populateStitchPlan();
  }catch(e){result.textContent=e.message||'Could not read plan.'}
 };
 $('cfmStitchPlanForm').onsubmit=async e=>{
  e.preventDefault();
  if(stitchPlanSaving||!stitchedDraft||$('cfmStitchPlanSave').disabled)return;
  const d=stitchedDraft,steps=[...rows.children].filter(row=>row.querySelector('input').checked).map(row=>({step:row.querySelector('input').dataset.stitchStep,person:row.querySelector('select').value}));
  const w=selectStitchPlanWO(),layer=confirmedPersonProfile(w)?.basket?readPlanLayer():'';
  if(!steps.length&&!layer&&!window.confirm('Clear the current stitching assignments? Earlier steps will be kept.'))return;
  const allowed=new Set(stitchStepsForPlan(w));
  steps.push(...A(w[stitchPlanField]?.steps).filter(s=>s?.step&&!allowed.has(s.step)));
  if(!d.packet)d.packet={workNo:d.workNo,identity:d.identity,expected:d.expected,
   plan:{revision:crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2),updatedAt:new Date().toISOString(),steps,...(layer?{layer}:{})}};
  stitchPlanSaving=true;select.disabled=true;tuneStitchPlan();result.textContent='Saving and verifying in Cloud…';
  let saved=false;
  try{
   const verified=await writeStitchPlan(d.packet);
   employeeSnapshot=verified.payload;stitchedDraft=null;saved=true;
   // Let the normal guarded sync receive the shared version. Do not stamp an older device state as current.
   try{if(!cloudDirty)setTimeout(()=>cloudPoll(),0)}catch(_){}
  }catch(e){result.textContent=e.message||'Save not confirmed.'}
  finally{
   stitchPlanSaving=false;syncStitchPlan();
   if(saved){result.textContent=steps.length||layer?'Stitching plan saved in Cloud. Production quantities unchanged.':'Stitching plan cleared. Production quantities unchanged.';}
  }
 };
 syncStitchPlan();
}

async function loadProgress(signal){
 const ds=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
 const day=ds.year+'-'+ds.month+'-'+ds.day,records=[];
 for(let offset=0;;offset+=200){
  const params=new URLSearchParams({select:'plan_date,department,plan',plan_date:'lte.'+day,order:'plan_date.asc,department.asc',limit:'200',offset:String(offset)});
  const r=await fetch(CLOUD_URL+'/rest/v1/cfm_department_daily_plans?'+params,{headers:cloudHeaders(),cache:'no-store',signal});
  if(!r.ok)throw Error('Department plan '+r.status);
  const page=await r.json();if(!Array.isArray(page))throw Error('Invalid department plan');
  records.push(...page);if(page.length<200)return {records,progress:readProgress(records)};
 }
}
function factoryQueueCounts(p,progress){
 if(!progress)return null;
 const active=A(p.pending).filter(w=>!w.archived&&!['DISPATCHED','CLOSED','CANCELLED','CANCELED','DELIVERED','ARCHIVED'].includes(N(w.status)));
 const counts={Cutting:0,Stitching:0,Packing:0,Delivery:0},freq=new Map();let review=0;
 for(const w of active)freq.set(key(w.workNo),(freq.get(key(w.workNo))||0)+1);
 for(const w of active){
  if(!key(w.workNo)||freq.get(key(w.workNo))!==1){review++;continue;}
  const v=progressOf(w,progress),order=Number(w.orderQty);
  if(!v||![order,v.c,v.st,v.pk,v.d].every(Number.isSafeInteger)){review++;continue;}
  const pack=Math.min(v.c,v.pk),stitch=Math.min(v.c,Math.max(v.st,pack));
  if(order>v.c)counts.Cutting++;
  if(v.c>stitch)counts.Stitching++;
  if(v.d<=v.pk&&stitch>pack)counts.Packing++;
  if(pack>v.d)counts.Delivery++;
 }
 return {counts,review};
}
function paintFactoryQueue(q){
 const status=$('cfmFactoryStatus');
 if(!status)return;
 status.textContent=q?'Work orders ready to assign · counts are not pieces'+(q.review?' · Some WOs need review':''):'Live queue unavailable · open Daily Work to refresh.';
 for(const el of document.querySelectorAll('[data-cfm-queue]')){
  const count=q?.counts[el.dataset.cfmQueue];
  el.textContent=count===undefined?'—':count+' '+(count===1?'WO':'WOs');
 }
}
function commandSummary(items,progress){
 const totals={c:0,st:0,pk:0,d:0};let planReview=0;
 const active=items.filter(x=>!['CLOSED','DISPATCHED','DELIVERED','ARCHIVED','CANCELLED','CANCELED'].includes(N(x.r.status))&&!x.r.dispatchDoneAt);
 const rows=[];
 for(const x of active){
  const v=x.stage;
  if(progress){if(!v)planReview++;else for(const field of ['c','st','pk','d']){if(Number.isSafeInteger(v[field]))totals[field]+=v[field];else planReview++;}}
  if(!(x.dispatchPending>0)||!Number.isSafeInteger(x.actual)||!Number.isSafeInteger(x.order))continue;
  const packed=Number.isSafeInteger(v?.pk)?v.pk:null;
  const ready=packed===null||x.actual>packed?null:Math.min(x.dispatchPending,packed-x.actual);
  rows.push({wo:x.r.workNo,party:x.r.party||'',packed,sent:x.actual,ready,review:ready===null});
 }
 rows.sort((a,b)=>(b.ready??-1)-(a.ready??-1)||T(a.wo).localeCompare(T(b.wo),undefined,{numeric:true}));
 return {rows,totals:progress?totals:null,planReview};
}
let wbData=null;
function paintWorkBalance(){
 const anchor=$('cfmFrontShortcuts')||$('cfmFinalFront')?.querySelector('.cfmHomeTabs');if(!anchor)return;
 let box=$('cfmWorkBalanceReport');
 if(!box){
  box=document.createElement('details');box.id='cfmWorkBalanceReport';box.style.cssText='margin:8px 12px;padding:12px;border:1px solid #c6d8e8;background:#fff;border-radius:12px;color:#183b53';
  box.innerHTML='<summary style="font-weight:800;cursor:pointer">Work Balance (WB) · Quantity Track</summary><p style="font-size:12px">Done / order · Balance = quantity waiting at that stage. Blank = no reliable quantity recorded. Finger/parts are separate, never added to bag count.</p><input type="search" id="cfmWBSearch" placeholder="WO / company / product" style="width:100%;padding:8px"><div id="cfmWBRows" style="overflow:auto;max-height:420px"></div><button type="button" id="cfmWBPrint">Print WB</button>';
  anchor.before(box);box.ontoggle=paintWorkBalance;$('cfmWBSearch').oninput=paintWorkBalance;
  $('cfmWBPrint').onclick=()=>{
   const printClone=$('cfmWBRows').cloneNode(true);printClone.querySelectorAll('details').forEach(d=>d.open=true);const content=printClone.innerHTML,win=window.open('','_blank');if(!win)return;
   win.document.write('<html><head><title>CFM Work Balance</title><style>@page{size:A4 landscape;margin:10mm}body{font:10px Arial;color:#172b40}table{width:100%;border-collapse:collapse}td,th{border:1px solid #becbd6;padding:4px;vertical-align:top}thead{display:table-header-group}tr{break-inside:avoid}small{font-size:8px}details>div{display:block!important}</style></head><body><h2>CFM · Work Balance Report</h2>'+content+'</body></html>');win.document.close();win.focus();win.print();
  };
 }
 if(!box.open)return;
 const out=$('cfmWBRows');
 if(!wbData){out.textContent='Live data unavailable. Refresh ERP.';return}
 const query=N($('cfmWBSearch').value),rows=wbData.filter(r=>!query||N([r.wo,r.party,r.product].join(' ')).includes(query)),stages=['CUTTING','STITCHING','THREAD CUTTING','GUN','PACKING','DISPATCH'];
 const cell=r=>r?'<b>'+E(r.done??'—')+'</b><br><small>Wait: '+E(r.balance??'—')+'</small>'+(r.people.length?'<br><small>'+E(r.people.map(p=>p.person+' '+p.done).join(', '))+'</small>':''):'N/A';
 out.innerHTML='<table style="width:100%;border-collapse:collapse;min-width:820px;font-size:12px"><thead><tr>'+['Work Order / Product','Order','Cutting','Stitching','Thread Cut','Gun Finish','Packing','Dispatch','Dispatch pending','Unlocated'].map(x=>'<th style="background:#edf4fa;padding:6px;border:1px solid #d8e3ed">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>{
  const parts=r.cutParts.length?'Cutting sets: '+r.cutParts.map(c=>E(c.label)+' '+E(c.done??'—')+'/'+E(c.target)).join(' · ')+'<br>':'';
  const components=parts+r.components.map(c=>E(c.label)+': '+E(c.done)+' / '+E(c.target??'—')+' '+E(c.unit)+' · pending '+E(c.left??'—')+(c.assigned?' · '+E(c.assigned):'')+(c.people.length?' · '+E(c.people.map(p=>p.person+' '+p.done).join(', ')):'')+(c.uncertain?' (older unit missing)':'')).join('<br>');
  return '<tr><td style="padding:6px;border:1px solid #d8e3ed"><b>'+E(r.wo)+'</b><br>'+E(r.party)+'<br>'+E(r.product)+(components?'<details><summary>Component quantities</summary><div>'+components+'</div></details>':'')+'</td>'+[E(r.order),...stages.map(k=>cell(r.stages.find(s=>s.process===k))),E(r.pending??'—'),E(r.unlocated??'—')+(r.conflict?'<br><small>Stage totals conflict</small>':'')].map(v=>'<td style="padding:6px;border:1px solid #d8e3ed">'+v+'</td>').join('')+'</tr>';
 }).join('')+'</tbody></table><p>'+rows.length+' open orders · unlocated balance is NOT counted twice.</p>';
}
function updateWorkBalance(payload){
 try{
  const verified=window.CFM_PENDING_BALANCES.assess(payload);
  wbData=[...verified].filter(([w,b])=>!b.excluded&&!b.shipped).map(([w,b])=>productWorkBalance(w,payload,b)).filter(Boolean);
 }catch(_){wbData=null}
 paintWorkBalance();
}
let commandData=null,commandAll=false,commandReady=false;
const commandFmt=n=>Number.isSafeInteger(n)?new Intl.NumberFormat('en-IN').format(n):'—';
function paintCommand(){
 const body=$('cfmCommandRows'),count=$('cfmCommandCount'),more=$('cfmCommandMore');
 if(!body||!count||!more)return;
 const q=N($('cfmCommandSearch')?.value),result=commandData;
 if(!result){body.innerHTML='<tr><td colspan="4">Live figures unavailable. Try refreshing the ERP.</td></tr>';count.textContent='';more.hidden=true;}
 else {
  const filtered=result.rows.filter(x=>(!commandReady||x.ready>0)&&(!q||N(x.wo+' '+x.party).includes(q))),shown=commandAll?filtered:filtered.slice(0,12);
  body.innerHTML=shown.map(x=>'<tr><td><strong>'+E(x.wo)+'</strong><small>'+E(x.party)+'</small></td><td>'+E(commandFmt(x.packed))+'</td><td>'+E(commandFmt(x.sent))+'</td><td><b'+(!x.review&&x.ready===0?' class="cfmZeroSend"':'')+'>'+E(x.review?'Review':commandFmt(x.ready))+'</b></td></tr>').join('')||'<tr><td colspan="4">No matching work orders.</td></tr>';
  count.textContent=shown.length+' of '+filtered.length+' WOs · unresolved dispatch history stays in Detailed dispatch tracker.';
  more.hidden=filtered.length<=12;more.textContent=commandAll?'Show first 12':'Show all';
 }
 for(const el of document.querySelectorAll('[data-command-plan]'))el.textContent=commandFmt(result?.totals?.[el.dataset.commandPlan]);
 if($('cfmCommandPlanNote'))$('cfmCommandPlanNote').textContent=!result?.totals?'Production plan unavailable.':result.planReview?'Records needing review are excluded from their stage total.':'Pieces recorded for open work orders.';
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
window.printDailyCuttingPlan=function(){
 const target=new URL('./cutting-print-live.html?v=pending-split-1',document.baseURI);
 const selected=$('printDate')?.value;
 if(selected)target.searchParams.set('date',selected);
 window.top.location.assign(target.href);
};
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
 try{const [s,work]=await Promise.all([cloudFetch(ctrl.signal).then(snapshot=>{if(snapshot&&validState(snapshot.payload)){window.CFM_LIVE_STOCK_DASH?.accept(snapshot.payload);window.CFM_DEPT_FIRST_DASH?.onSnapshot(snapshot.payload);}else{window.CFM_LIVE_STOCK_DASH?.fail();window.CFM_DEPT_FIRST_DASH?.fail();}return snapshot;},err=>{window.CFM_LIVE_STOCK_DASH?.fail();window.CFM_DEPT_FIRST_DASH?.fail();throw err;}),loadProgress(ctrl.signal).catch(()=>null)]);if(!s||!validState(s.payload))throw Error('Invalid Cloud snapshot');const progress=work?.progress??null;employeeSnapshot=s.payload;updateWorkBalance(s.payload);personSource={records:work?.records||[],orders:s.payload.pending,people:s.payload.departmentWork};personError=!work;syncEmployeeForm();syncStitchPlan();paintPersonProductChoice();paintDailyPeople();data=calculate(s.payload,progress);window.CFM_FACTORY_MOTION?.update(data.rows,s.payload.departmentWork);commandData=commandSummary(data.rows,progress);paintCommand();paintFactoryQueue(factoryQueueCounts(s.payload,progress));lastRead=new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});render();status.textContent='LIVE • '+lastRead+' IST · V'+s.version+(progress?'':' · Production plan unavailable')}catch(e){employeeSnapshot=null;wbData=null;paintWorkBalance();personSource=null;personError=true;syncEmployeeForm();syncStitchPlan();paintPersonProductChoice();paintDailyPeople();commandData=null;paintCommand();paintFactoryQueue(null);window.CFM_FACTORY_MOTION?.unavailable();status.textContent='Cloud read failed'+(lastRead?' · STALE: '+lastRead:'')+' · Refresh to retry';if(!lastRead)$('cfm445Rows').innerHTML='<tr><td colspan="9">Live figures unavailable.</td></tr>'}finally{clearTimeout(timer);busy=false}
}

function printableWorkOrders(payload){
 const rows=A(payload?.pending),counts=new Map();
 for(const r of rows){const id=key(r?.workNo);if(id)counts.set(id,(counts.get(id)||0)+1)}
 return rows.filter(r=>r&&counts.get(key(r.workNo))===1&&!r.archived&&!['ARCHIVED','CANCELLED','CANCELED'].includes(N(r.status)))
 .sort((a,b)=>T(b.workNo).localeCompare(T(a.workNo),undefined,{numeric:true}));
}
function workOrderPrintHTML(w,logo=''){
 const p=productDetails(w);
 const fields=[
 ['Work Order',w.workNo],['Party / Company',w.party],['PO No.',savedPO(w)],['PO Date',w.poDate||w.customerPoDate],
 ['Order Qty',w.orderQty],['Due Date',w.deliveryDate],['Product',p.description],['Specification',p.spec],
 ['EFPPL Code',p.code],['Customer Item Code',p.buyerCode],['Cloth',p.cloth],['Roll Width (inch)',p.width],
 ['Size',p.size],['Micron',p.micron],['Recorded Measurements',p.measurement],
 ];
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CFM Work Order Summary · ${E(w.workNo)}</title>
 <style>@page{size:A4 portrait;margin:12mm}*{box-sizing:border-box}body{margin:0;color:#111;font:13px/1.35 Arial,sans-serif}header{display:flex;align-items:center;gap:12px;border-bottom:2px solid #222;padding:0 0 8px;margin:0 0 10px}img{width:80px;height:46px;object-fit:contain;background:white}h1{font-size:19px;margin:4px 0 0}table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:6px 8px;border:1px solid #999;overflow-wrap:anywhere}th{width:30%;background:#eee}td{white-space:pre-wrap}tr{break-inside:avoid}.toolbar{margin:0 0 10px}@media screen{body{max-width:210mm;margin:12px auto;padding:12px}}@media print{.toolbar{display:none}}</style>
 </head><body><div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
 <header>${logo?'<img src="'+E(logo)+'" alt="Eagle logo">':''}<div><b>Eagle Filtration Product Pvt. Ltd.</b><h1>Work Order Summary</h1></div></header>
 <table><tbody>${fields.map(([label,value])=>'<tr><th scope="row">'+E(label)+'</th><td>'+E(T(value)||'Not recorded')+'</td></tr>').join('')}</tbody></table></body></html>`;
}
function mountUnifiedPrintCenter(root){
 const dialog=document.createElement('dialog');
 dialog.id='cfmUnifiedPrintCenter';dialog.setAttribute('aria-labelledby','cfmPrintCenterTitle');
 dialog.innerHTML=`<style>
 #cfmUnifiedPrintCenter{width:min(660px,calc(100% - 20px));max-height:88dvh;overflow:auto;padding:0;border:1px solid #bfd3c5;border-radius:12px;background:#fff;color:#203d31;font:13px system-ui}
 #cfmUnifiedPrintCenter::backdrop{background:#20372a66}
 #cfmUnifiedPrintCenter header{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #d3e3da;background:#f2f8f4}
 #cfmUnifiedPrintCenter h2,#cfmUnifiedPrintCenter h3{margin:0;color:#163f30;font-size:16px}#cfmUnifiedPrintCenter h3{font-size:13px;margin:0 0 6px}
 #cfmUnifiedPrintCenter main{padding:11px 13px}#cfmUnifiedPrintCenter section+section{margin-top:12px}
 #cfmUnifiedPrintCenter .cfmPrintGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
 #cfmUnifiedPrintCenter :is(button,a){box-sizing:border-box;border:1px solid #bed1c8;background:#fff;color:#174c39;min-height:36px;padding:6px 8px;border-radius:7px;font:700 12px system-ui;text-align:left;text-decoration:none;cursor:pointer}
 #cfmUnifiedPrintCenter .cfmPrintGrid :is(button,a){width:100%;min-height:48px}#cfmUnifiedPrintCenter :is(button,a):hover{background:#e9f4ed}#cfmUnifiedPrintCenter :is(button,a):focus-visible{outline:2px solid #226c50;outline-offset:2px}
 #cfmUnifiedPrintCenter small{display:block;font-size:11px;font-weight:400;color:#4b675b;margin-top:2px}
 #cfmUnifiedPrintCenter #cfmPrintWOPicker{border:1px solid #c9ddd1;border-radius:8px;background:#f4f9f6;margin:7px 0;padding:8px}
 #cfmUnifiedPrintCenter #cfmPrintWOSelect{box-sizing:border-box;width:100%;min-height:37px;margin:3px 0 6px;font:13px system-ui}
 #cfmUnifiedPrintCenter p{margin:6px 0 0;font-size:12px}#cfmUnifiedPrintCenter [hidden]{display:none!important}
 </style>
 <header><h2 id="cfmPrintCenterTitle">Print Center</h2><button type="button" id="cfmPrintMenuClose">Close</button></header>
 <main><section><h3>Production</h3><div class="cfmPrintGrid">
 <button type="button" data-print-action="wo">Work Order Summary<small>Select WO · A4 / PDF</small></button>
 <a target="_top" href="./cutting-print-live.html?v=pending-split-1">Live Cutting Register<small>Design 03 · Target and Actual Size</small></a>
 <button type="button" data-print-action="person">Daily Person Work<small>Employee-wise · date and department</small></button>
 <a target="_top" href="./department-dashboard.html?rev=employee-daily#pcombined">Combined Department Plan<small>Open Daily Work → Compact A4</small></a>
 </div><div id="cfmPrintWOPicker" hidden><label for="cfmPrintWOSelect">Select Work Order</label><select id="cfmPrintWOSelect"><option value="">Select Work Order</option></select><button type="button" data-print-action="previewWo">Preview Work Order A4</button></div></section>
 <section><h3>Packing &amp; Billing</h3><div class="cfmPrintGrid">
 <button type="button" data-print-action="packing">Packing Slip + Bundle Labels<small>Open slip preview or reprint</small></button>
 <button type="button" data-print-action="eagle">Eagle Stitch Label<small>85 × 45 mm / A4</small></button>
 <button type="button" data-print-action="docs">Bill / Challan Pending<small>Pending-document report · not an invoice</small></button>
 <button type="button" data-print-action="reports">More Print Reports<small>Cutting, stock, dispatch, batch and date ranges</small></button>
 </div></section><p id="cfmPrintMenuStatus" role="status" aria-live="polite"></p></main>`;
 document.body.append(dialog);
 const clickTarget=selector=>{const node=document.querySelector(selector);if(!node)throw Error('Print tool is still loading. Try again.');return node};
 const launch=document.createElement('button');launch.id='cfmUnifiedPrintLaunch';launch.type='button';launch.textContent='Print Center';
 root.querySelector('.cfmFactoryHeaderActions').prepend(launch);
 launch.onclick=()=>{if(!dialog.open){$('cfmPrintMenuStatus').textContent='';dialog.showModal()}};
 $('cfmPrintMenuClose').onclick=()=>dialog.close();
 dialog.addEventListener('click',e=>{
  const action=e.target.closest('[data-print-action]')?.dataset.printAction;
  if(!action)return;
  const status=$('cfmPrintMenuStatus');status.textContent='';
  try{
   if(action==='wo'){
    const sel=$('cfmPrintWOSelect'),current=sel.value,orders=printableWorkOrders(employeeSnapshot);
    if(!orders.length)throw Error('No verified Work Orders loaded. Refresh the dashboard first.');
    sel.replaceChildren(new Option('Select Work Order',''),...orders.map(w=>new Option(T(w.workNo)+' · '+T(w.party)+(savedPO(w)?' · PO '+savedPO(w):''),T(w.workNo))));
    if(orders.some(w=>T(w.workNo)===current))sel.value=current;
    $('cfmPrintWOPicker').hidden=false;sel.focus();return;
   }
   if(action==='previewWo'){
    const selected=$('cfmPrintWOSelect').value,w=printableWorkOrders(employeeSnapshot).find(x=>T(x.workNo)===selected);
    if(!w)throw Error('Select a verified Work Order first.');
    const popup=window.open('','_blank');if(!popup)throw Error('Allow pop-ups to open the print preview.');
    const logo=new URL('./icons/eagle-logo.svg?v=161',document.baseURI).href;
    popup.document.open();popup.document.write(workOrderPrintHTML(w,logo));popup.document.close();return;
   }
   if(action==='person'){
    dialog.close();
    root.querySelector('[data-cfm-open="work"]')?.click();
    $('cfmPersonDashboard').scrollIntoView({block:'start'});
    const date=$('cfmPersonDashboardDate');date.focus({preventScroll:true});return;
   }
   if(action==='docs'){
    const card=clickTarget('#view-print button[onclick="printDocsPending()"]');
    dialog.close();
    if(typeof window.showView==='function')window.showView('print');else clickTarget('#nav button[data-view="print"]').click();
    card.scrollIntoView({block:'center'});card.focus({preventScroll:true});return;
   }
   const target=action==='packing'?'#packSlipOpen': action==='eagle'?'#woLabelLaunch':action==='reports'?'#rpOpen':'';
   if(target){const btn=clickTarget(target);dialog.close();btn.click();}
  }catch(err){status.textContent=err.message;}
 });
}

function mountFinalHome(host){
 if($('cfmFinalFront'))return;
 const style=document.createElement('style');style.id='cfmFinalHomeStyle';style.textContent="#view-dashboard.cfmFinalHome.active{display:flex!important;flex-direction:column;gap:9px}\n#view-dashboard.cfmFinalHome #cfmFinalFront{order:-1000;margin:0!important;background:#fff;border:1px solid #cfdae1;border-radius:15px;box-shadow:0 8px 30px #18334613;overflow:hidden;display:block!important;color:#203746}\n#cfmFinalFront .cfmHomeTitle{background:#12394b;color:white;padding:clamp(14px,2vw,24px);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}\n#cfmFinalFront .cfmHomeTitle h2{margin:3px 0 0!important;color:white!important;font-size:clamp(22px,3vw,31px)!important;line-height:1.12}\n#cfmFinalFront .cfmHomeTitle small{color:#cae4ed;letter-spacing:.12em;font-weight:800}\n#cfmFinalFront .cfmHomeTitle button{border:1px solid #8db3c3;background:#20495b;color:#fff;border-radius:7px;padding:8px 10px;cursor:pointer}\n#cfmFinalFront .cfmHomeTabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:9px;background:#ecf3f6}\n#cfmFinalFront .cfmHomeTabs button{min-height:40px;border:1px solid #becfd8;border-radius:8px;background:#fff;color:#183d4b;font-weight:750;padding:5px;cursor:pointer}\n#cfmFinalFront .cfmHomeTabs button[aria-pressed=true]{background:#11685f;color:#fff;border-color:#11685f}\n#cfmFinalFront .cfmHomePane{padding:12px 14px 16px}\n#cfmFinalFront [hidden]{display:none!important}\n#cfmFinalFront .cfmHomePane h3{font-size:17px;margin:0 0 5px;color:#184052}\n#cfmFinalFront .cfmHomePane p{margin:3px 0 9px;font-size:13px}\n#cfmFinalFront .cfmHomeGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:9px 0}\n#cfmFinalFront .cfmHomeGrid a{display:block;min-height:58px;border:1px solid #c9dddd;border-radius:9px;padding:9px;color:#174b49!important;background:#f1f8f7;text-decoration:none;font-size:12px}\n#cfmFinalFront .cfmHomeGrid a b{display:block;font-size:15px;margin-bottom:2px}\n#view-dashboard.cfmFinalHome[data-cfm-mode=work]>:not(#cfmFinalFront),#view-dashboard.cfmFinalHome[data-cfm-mode=production]>:not(#cfmFinalFront):not(#cfm445Morning),#view-dashboard.cfmFinalHome[data-cfm-mode=dispatch]>:not(#cfmFinalFront):not(#mdPanel),#view-dashboard.cfmFinalHome[data-cfm-mode=tools]>:is(#mdPanel,#cfm445Morning){display:none!important}\n#view-dashboard.cfmFinalHome #cfm445Start{display:none!important}\n#cfmFinalFront .cfmQuickTools{margin:12px 0 0;padding:12px 0 3px;border-top:1px solid #d8e6e8}#cfmFinalFront .cfmDailyTools{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}#cfmFinalFront .cfmDailyTools button{cursor:pointer;text-align:left;border:1px solid #c9dce6;background:#f2f7fa;color:#173c51;border-radius:9px;font:inherit;min-height:50px;padding:7px 9px}#cfmFinalFront .cfmDailyTools b,#cfmFinalFront .cfmDailyTools small{display:block}#cfmFinalFront .cfmDailyTools small{margin-top:2px;color:#436170;font-size:11px}#cfmDailyToolStatus:empty{display:none}@media(max-width:620px){#cfmFinalFront .cfmDailyTools{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:620px){#cfmFinalFront .cfmHomeTabs,#cfmFinalFront .cfmHomeGrid{grid-template-columns:repeat(2,minmax(0,1fr))}#cfmFinalFront .cfmHomePane{padding:10px}#cfmFinalFront .cfmHomeTitle{padding:12px}}\n\nhtml body{--factory-ink:#241441;--factory-deep:#29164b;--factory-brand:#5730a3;--factory-light:#f4f0fb;--factory-line:#d8cdeb}\nbody.cfmFactoryTheme{background:#f7f5fb!important;color:var(--factory-ink)}\nbody.cfmFactoryTheme .topbar{background:#2a1747!important;border-bottom:1px solid #542b89!important}\nbody.cfmFactoryTheme .nav{background:#2d1b50!important}\nbody.cfmFactoryTheme .nav button.active{background:#643cb4!important;color:#fff!important}\nbody.cfmFactoryTheme .btn-primary{background:#5934a0!important;border-color:#5934a0!important;color:#fff!important}\nbody.cfmFactoryTheme input:focus-visible,body.cfmFactoryTheme button:focus-visible,body.cfmFactoryTheme a:focus-visible{outline:2px solid #8864cc;outline-offset:2px}\n#view-dashboard.cfmFinalHome #cfmFinalFront{background:#fff;border-color:#d8cdeb;color:#241441;box-shadow:0 8px 24px #29164b12}\n#cfmFinalFront .cfmHomeTitle{background:#2b174d;padding:14px 17px}\n#cfmFinalFront .cfmHomeTitle h2{font-size:clamp(24px,4vw,36px)!important}\n#cfmFinalFront .cfmHomeTitle small{color:#e1cffd}\n.cfmFactoryHeaderActions{display:flex;gap:6px;flex-wrap:wrap}\n#cfmFinalFront .cfmFactoryHeaderActions :is(a,button){border:1px solid #ae94dc;background:#3b2364;color:#fff!important;border-radius:8px;padding:7px 9px;font:700 12px system-ui;text-decoration:none}\n#cfmFinalFront .cfmHomeTabs{background:#f0eaf9}\n#cfmFinalFront .cfmHomeTabs button{border-color:#d7cbea;color:#36224e}\n#cfmFinalFront .cfmHomeTabs button[aria-pressed=true]{background:#5730a3;border-color:#5730a3;color:white}\n#cfmFinalFront .cfmHomePane h3{color:#2c184c;font-size:19px;border-left:4px solid #7842cc;padding-left:8px}\n#cfmFactoryStatus{font-size:12px;color:#52436b}\n.cfmFactoryQueue{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}\n.cfmFactoryQueue a{display:grid;grid-template-columns:34px minmax(0,1fr) auto 12px;align-items:center;gap:8px;padding:8px 10px;min-height:54px;text-decoration:none!important;color:#261540!important;background:#fcfbff;border:1px solid #d9cfed;border-radius:11px;box-sizing:border-box}\n.cfmFactoryQueue a:hover{background:#f3ecfe}\n.cfmFactoryQueue b{font-size:15px}\n.cfmQueueIcon{display:grid;place-items:center;width:33px;height:33px;border-radius:8px;background:#eee5fc;color:#482585}\n.cfmQueueIcon svg,#cfmFinalFront .cfmDailyTools svg{width:22px;height:22px}\n.cfmQueueCount{font-size:11px;white-space:nowrap;color:white;background:#6034ae;border-radius:999px;padding:5px 8px;font-weight:780}\n.cfmQueueArrow{color:#503084;font-size:22px;font-weight:750;line-height:1}\n#cfmFinalFront .cfmQuickTools{border-color:#e1d6f2}\n#cfmFinalFront .cfmDailyTools button{border-color:#d9ccec;color:#2d194e;background:#fcfbff;display:grid;grid-template-columns:27px minmax(0,1fr);column-gap:6px;align-items:center}\n#cfmFinalFront .cfmDailyTools button svg{grid-row:span 2;color:#542b97}\n#cfmFinalFront .cfmDailyTools small{color:#64577a}\n#cfmFinalFront .cfmFactoryFoot{font-size:11px;color:#615477}\n@media(max-width:650px){.cfmFactoryQueue{grid-template-columns:1fr}#cfmFinalFront .cfmHomeTitle{padding:12px}.cfmFactoryQueue b{font-size:14px}}\nbody.cfmFactoryTheme{--factory-ink:#183043;--factory-deep:#132c3d;--factory-brand:#0b6270;--factory-light:#edf6f7;--factory-line:#cfdee4;background:#f1f5f7!important;color:#183043}\nbody.cfmFactoryTheme .topbar{background:#132c3d!important;border-bottom:1px solid #1c4b60!important}\nbody.cfmFactoryTheme .nav{background:#172e3e!important}\nbody.cfmFactoryTheme .nav button.active{background:#0b6070!important;color:#fff!important}\nbody.cfmFactoryTheme .btn-primary{background:#0b6070!important;border-color:#0b6070!important;color:#fff!important}\nbody.cfmFactoryTheme :is(button,a,input):focus-visible{outline-color:#0a8490}\n#view-dashboard.cfmFinalHome #cfmFinalFront{background:#fff;border-color:#cedde4;color:#183043;box-shadow:0 8px 24px #18304310}\n#cfmFinalFront .cfmHomeTitle{background:#132c3d}\n#cfmFinalFront .cfmHomeTitle small{color:#d6e5ec}\n#cfmFinalFront .cfmFactoryHeaderActions :is(a,button){background:#1d4154;border-color:#7595a6}\n#cfmFinalFront .cfmHomeTabs{background:#e9eff3}\n#cfmFinalFront .cfmHomeTabs button{color:#244658;border-color:#c8d6de}\n#cfmFinalFront .cfmHomeTabs button[aria-pressed=true]{background:#0c6471;border-color:#0c6471;color:#fff}\n#cfmFinalFront .cfmHomePane h3,#cfmFinalFront .cfmQuickTools h3{color:#173b4b;border-left:none;padding-left:0;font-size:18px;margin:0 0 5px}\n#cfmFinalFront .cfmQuickTools{margin:0;padding:10px 14px;border-top:0;border-bottom:1px solid #d6e3e8}\n#cfmFinalFront .cfmDailyTools button{border-color:#cddde4;color:#193849;background:#f8fbfc}\n#cfmFinalFront .cfmDailyTools button svg{color:#0a6672}\n#cfmFinalFront .cfmDailyTools small,#cfmFactoryStatus,#cfmFinalFront .cfmFactoryFoot{color:#4d6879}\n.cfmFactoryQueue a{background:#f8fbfc;border-color:#d1dfe6;color:#193849!important}\n.cfmFactoryQueue a:hover{background:#eaf5f6}\n.cfmQueueCount{background:#0a6874}\n.cfmQueueIcon{background:#dceef0;color:#0b626e}\n.cfmQueueArrow{color:#24576a}\n#view-dashboard.cfmFinalHome[data-cfm-mode=dispatch]:not(.cfmCommandLegacyOpen)>#mdPanel{display:none!important}\n.cfmCommandSplit{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(260px,1fr);gap:10px}\n.cfmCommandCard{min-width:0;border:1px solid #d0dfe6;border-radius:10px;padding:11px;background:#fcfdfe;color:#193849}\n.cfmCommandHead{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}\n.cfmCommandHead p,.cfmCommandCard>p{margin:2px 0 8px!important;color:#486575;font-size:12px!important}\n.cfmCommandSearch{display:grid;gap:2px;font-size:11px}\n.cfmCommandSearch input{border:1px solid #adbfcb;border-radius:7px;background:#fff;color:#193849;padding:6px;font:inherit}\n.cfmCommandScroll{overflow:auto;max-height:54vh}\n.cfmCommandScroll table{width:100%;border-collapse:collapse;min-width:280px;font:13px system-ui}\n.cfmCommandScroll :is(th,td){padding:7px 6px;text-align:right;border-bottom:1px solid #d7e3e8;white-space:nowrap}\n.cfmCommandScroll :is(th,td):first-child{text-align:left;white-space:normal}\n.cfmCommandScroll th{background:#e5eef2;position:sticky;top:0}\n.cfmCommandScroll td:last-child b,.cfmCommandPill{background:#f9ead4;color:#744817;padding:3px 6px;border-radius:5px;font-weight:750}\n.cfmCommandScroll td small{display:block;color:#54707f;max-width:200px;font-size:11px}\n.cfmCommandActions{display:flex;gap:5px;flex-wrap:wrap;margin:8px 0}\n.cfmCommandActions button{border:1px solid #b3cbd4;background:#fff;color:#184a59;border-radius:7px;padding:6px 8px;font:700 11px system-ui;cursor:pointer}\n.cfmCommandActions button[aria-pressed=true]{background:#e3f3f4;border-color:#458592}\n.cfmCommandBreakdown{margin:8px 0}\n.cfmCommandBreakdown div{display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-top:1px solid #dce7ea}\n.cfmCommandBreakdown dd{margin:0;font-weight:750}\n.cfmCommandPlanLink{margin-top:12px!important}\n@media(max-width:850px){.cfmCommandSplit{grid-template-columns:1fr}}\n@media(max-width:560px){.cfmCommandCard{padding:8px}.cfmCommandScroll table{font-size:11px}.cfmCommandScroll :is(th,td){padding:5px 4px}}\n";document.head.append(style);
 const root=document.createElement('section');root.id='cfmFinalFront';root.innerHTML="<div class=\"cfmHomeTitle\"><div class=\"cfmCommandBrand\"><strong>CFM Plant</strong><span>Eagle Filtration</span><h2>Plant Dashboard</h2></div><div class=\"cfmFactoryHeaderActions\"><a target=\"_top\" href=\"./department-dashboard.html?rev=option-c-final&amp;dept=Cutting#cfmShiftReview\">5 PM Shift Review</a><button type=\"button\" id=\"cfmHomeSync\">Safe Sync Check</button></div></div>\n<nav class=\"cfmHomeTabs\" aria-label=\"Dashboard sections\">\n<button type=\"button\" data-cfm-open=\"work\" aria-pressed=\"false\">Daily Work</button>\n<button type=\"button\" data-cfm-open=\"production\" aria-pressed=\"false\">Production Status</button>\n<button type=\"button\" data-cfm-open=\"dispatch\" aria-pressed=\"true\">Actual Dispatch</button>\n<button type=\"button\" data-cfm-open=\"tools\" aria-pressed=\"false\">Reports &amp; Tools</button>\n</nav><section class=\"cfmQuickTools\"><h3>Daily Tools</h3><div class=\"cfmDailyTools\" aria-label=\"Daily tools\"><button type=\"button\" data-cfm-tool=\"bill\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 2h10l4 4v16H5zM14 2v5h5M8 11h8m-8 4h8m-8 4h5\"/></svg><b>Bill / Challan</b><small>Open request form</small></button><button type=\"button\" data-cfm-tool=\"cut\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"6\" cy=\"6\" r=\"3\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><path d=\"M8.5 8 21 20M8.5 16 21 4\"/></svg><b>Cutting Entry</b><small>Add actual cutting</small></button><button type=\"button\" data-cfm-tool=\"pack\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M7 5l10 4\"/></svg><b>Packing Slip</b><small>Open slip form</small></button><button type=\"button\" data-cfm-tool=\"label\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 5h10l8 8-8 8-10-10z\"/><circle cx=\"8\" cy=\"9\" r=\"1.5\"/></svg><b>Eagle Label</b><small>Open bag label</small></button></div><p id=\"cfmDailyToolStatus\" role=\"status\" aria-live=\"polite\"></p></section><div class=\"cfmHomePane\" data-cfm-pane=\"work\" hidden><h3>Work Queues</h3><p id=\"cfmFactoryStatus\" role=\"status\" aria-live=\"polite\">Loading live work order queues…</p><div class=\"cfmFactoryQueue\"><a target=\"_top\" href=\"./department-dashboard.html?rev=option-c-final&amp;dept=Cutting\"><span class=\"cfmQueueIcon\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"6\" cy=\"6\" r=\"3\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><path d=\"M8.5 8 21 20M8.5 16 21 4\"/></svg></span><b>Cutting</b><span class=\"cfmQueueCount\" data-cfm-queue=\"Cutting\">—</span><span class=\"cfmQueueArrow\" aria-hidden=\"true\">›</span></a><a target=\"_top\" href=\"./department-dashboard.html?rev=option-c-final&amp;dept=Stitching\"><span class=\"cfmQueueIcon\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 19h16v3H4zM7 16v-5h5V8H7V3h8a4 4 0 0 1 4 4v9M10 11v5m-5 0h10M16 3V1\"/></svg></span><b>Stitching</b><span class=\"cfmQueueCount\" data-cfm-queue=\"Stitching\">—</span><span class=\"cfmQueueArrow\" aria-hidden=\"true\">›</span></a><a target=\"_top\" href=\"./department-dashboard.html?rev=option-c-final&amp;dept=Packing\"><span class=\"cfmQueueIcon\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M7 5l10 4\"/></svg></span><b>Packing</b><span class=\"cfmQueueCount\" data-cfm-queue=\"Packing\">—</span><span class=\"cfmQueueArrow\" aria-hidden=\"true\">›</span></a><a target=\"_top\" href=\"./department-dashboard.html?rev=option-c-final&amp;dept=Delivery\"><span class=\"cfmQueueIcon\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 4h12v13H3zM15 8h4l3 4v5h-7\"/><circle cx=\"7\" cy=\"18\" r=\"2\"/><circle cx=\"18\" cy=\"18\" r=\"2\"/></svg></span><b>Delivery Plan</b><span class=\"cfmQueueCount\" data-cfm-queue=\"Delivery\">—</span><span class=\"cfmQueueArrow\" aria-hidden=\"true\">›</span></a></div>\n<p class=\"cfmFactoryFoot\">Thread Cutting, Gun Finishing and labelling stay in their existing records. Delivery Plan is not actual dispatch.</p></div>\n<div class=\"cfmHomePane\" data-cfm-pane=\"production\" hidden><h3>Production Status</h3><p>Cut, Stitch, Pack and Delivery Plan per WO. Delivery Plan balance is separate from what has actually shipped.</p></div>\n<div class=\"cfmHomePane\" data-cfm-pane=\"dispatch\"><div class=\"cfmCommandSplit\"><section class=\"cfmCommandCard\"><div class=\"cfmCommandHead\"><div><h3><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2 5h13v12H2zM15 9h4l3 4v4h-7\"/><circle cx=\"6\" cy=\"18\" r=\"2\"/><circle cx=\"18\" cy=\"18\" r=\"2\"/></svg>Actual Dispatch</h3><p>Sent uses confirmed dispatch records only.</p></div><label class=\"cfmCommandSearch\"><span>Find WO</span><input type=\"search\" id=\"cfmCommandSearch\" placeholder=\"WO or company\"></label></div><div class=\"cfmCommandScroll\"><table><thead><tr><th>Work Order</th><th>Packed</th><th>Sent</th><th>To Send</th></tr></thead><tbody id=\"cfmCommandRows\"><tr><td colspan=\"4\">Loading confirmed dispatch records…</td></tr></tbody></table></div><p class=\"cfmCommandHint\">To Send = recorded packed pieces minus confirmed sent pieces. It is not the whole order balance.</p><div class=\"cfmCommandActions\"><button type=\"button\" id=\"cfmCommandReady\" aria-pressed=\"false\">Ready to send only</button><button type=\"button\" id=\"cfmCommandMore\" hidden>Show all</button><button type=\"button\" id=\"cfmCommandLegacy\" aria-expanded=\"false\">Detailed dispatch tracker</button></div><small id=\"cfmCommandCount\" role=\"status\" aria-live=\"polite\"></small></section><aside class=\"cfmCommandCard\"><div class=\"cfmCommandHead\"><h3><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 10h18M8 3v4m8-4v4\"/></svg>Delivery Plan</h3><span class=\"cfmCommandPill\">Planning only</span></div><p>Recorded completion across open orders. This does not mark goods as sent.</p><h4 class=\"cfmCommandStagesTitle\">Four-Stage Breakdown</h4><dl class=\"cfmCommandBreakdown\"><div><dt>Cutting</dt><dd data-command-plan=\"c\">—</dd></div><div><dt>Stitching</dt><dd data-command-plan=\"st\">—</dd></div><div><dt>Packing</dt><dd data-command-plan=\"pk\">—</dd></div><div><dt>Delivery Plan</dt><dd data-command-plan=\"d\">—</dd></div></dl><small id=\"cfmCommandPlanNote\" role=\"status\"></small><p class=\"cfmCommandPlanLink\"><a target=\"_top\" href=\"./department-dashboard.html?rev=option-c-final&amp;dept=Delivery\">Open Delivery Plan</a></p></aside></div></div>\n<div class=\"cfmHomePane\" data-cfm-pane=\"tools\" hidden><h3>Reports &amp; Tools</h3><p>Existing reports, checklists and maintenance tools are available below. No records were removed.</p></div>";
 host.prepend(root);
 window.CFM_LIVE_STOCK_DASH?.mount(root,refresh);
 window.CFM_DEPT_FIRST_DASH?.mount(root);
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
  window.CFM_DEPT_FIRST_DASH?.showPane(mode);
  if(mode==='stock'&&$('cfm445Morning'))void refresh();
  if(mode==='production'){
   const filter=$('cfm445Filter');
   if(filter&&filter.value!=='PRODUCTION'){filter.value='PRODUCTION';filter.dispatchEvent(new Event('change'));}
   if($('cfm445Morning'))void refresh();
  }
 };
 tabs.forEach(b=>b.addEventListener('click',()=>open(b.dataset.cfmOpen)));
 root.querySelector('#cfmCommandSearch').addEventListener('input',()=>{commandAll=false;paintCommand();});
 root.querySelector('#cfmCommandReady').addEventListener('click',e=>{commandReady=!commandReady;commandAll=false;e.currentTarget.setAttribute('aria-pressed',String(commandReady));paintCommand();});
 root.querySelector('#cfmCommandMore').addEventListener('click',()=>{commandAll=!commandAll;paintCommand();});
 root.querySelector('#cfmCommandLegacy').addEventListener('click',e=>{const expanded=host.classList.toggle('cfmCommandLegacyOpen');e.currentTarget.setAttribute('aria-expanded',String(expanded));if(expanded)$('mdPanel')?.scrollIntoView({block:'start'});});
 root.querySelector('#cfmHomeSync').addEventListener('click',()=>{
  if(typeof window.CFM_SYNC_REVIEW_V427?.open==='function')window.CFM_SYNC_REVIEW_V427.open();
  else {open('tools');$('cfmSync427Open')?.click();}
 });
 document.body.classList.add('cfmFactoryTheme');host.classList.add('cfmFinalHome');mountDailyPeople(root);mountUnifiedPrintCenter(root);
 let mode=window.CFM_DEPT_FIRST_DASH?'home':'dispatch';try{if(new URLSearchParams(window.parent.location.search).get('view')==='livestock'&&window.CFM_LIVE_STOCK_DASH)mode='stock';}catch(_){}
 open(mode);
}
function mount(){
 const host=$('view-dashboard');if(!host||$('cfm445Morning'))return;
 const root=document.createElement('section');root.id='cfm445Morning';
 root.innerHTML='<style>#cfm445Morning{border:1px solid #b8cedd;border-radius:10px;padding:9px;margin:8px 0;background:#fff;color:#183b53;font:13px system-ui}#cfm445Morning *{box-sizing:border-box}#cfm445Morning button,#cfm445Morning select,#cfm445Morning input{border:1px solid #a9bdcc;border-radius:6px;padding:7px;background:white;color:#183b53;font:inherit}#cfm445Metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:8px 0}#cfm445Metrics button{text-align:left;padding:8px}#cfm445Metrics button[aria-pressed=true]{border:2px solid #17618a;background:#eef7fc}#cfm445Metrics strong,#cfm445Metrics span{display:block}#cfm445Metrics strong{font-size:22px;color:#174b75}#cfm445Metrics small{font-size:10px}#cfm445Morning table{width:100%;border-collapse:collapse;font-size:12px;min-width:840px}#cfm445Morning th,#cfm445Morning td{border:1px solid #ccdbe5;padding:6px;text-align:left;vertical-align:top}#cfm445Morning th{background:#eaf2f7;position:sticky;top:0}#cfm445Morning .cfm446Product{font-weight:750;min-width:225px;overflow-wrap:anywhere;margin-bottom:4px}#cfm445Morning .cfm446Field{font-size:11px;border-top:1px solid #e0e8ee;padding:2px 0;overflow-wrap:anywhere}#cfm445Morning .cfm446Field span{font-weight:700;color:#486779}#cfm445Morning small{color:#486779}#cfm445Morning .cfm445Controls{display:flex;flex-wrap:wrap;gap:5px;align-items:center}</style><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">DAILY PENDING CONTROL</b><button type="button" id="cfm445Refresh">Refresh</button></div><small id="cfm445Status">Reading live database…</small><div id="cfm445Metrics"></div><button type="button" id="cfm445Review" hidden></button><div class="cfm445Controls"><select id="cfm445Filter"><option value="DISPATCH">Dispatch Pending</option><option value="CUT">Cutting Pending</option><option value="PRODUCTION">Production / All WO</option><option value="BILL">Bill Request Balance</option><option value="CHALLAN">Challan Request Balance</option><option value="REVIEW">Review</option><option value="ALL">All Pending / Review</option></select><input type="search" id="cfm445Search" placeholder="Company / WO / PO" style="min-width:120px;flex:1"><span id="cfm445Count"></span></div><div style="overflow:auto;max-height:330px;margin-top:6px"><table><thead><tr><th>WO / Company / PO</th><th>Product / Full Specification</th><th>Order Qty / Production Done</th><th>Cut Bal.</th><th>Actual Sent</th><th>Dispatch Bal.</th><th>Bill Req. Bal.</th><th>Challan Req. Bal.</th><th>Due / Review</th></tr></thead><tbody id="cfm445Rows"><tr><td colspan="9">Loading…</td></tr></tbody></table></div><button type="button" id="cfm445All" hidden>Show all</button><p style="font-size:11px;margin:5px 0 0">Delivery Plan and Delivery Left are planning numbers. Actual Sent / Dispatch Bal. use confirmed dispatch records only. Bill/Challan balances are separate possible request quantities, not confirmed invoices or mandatory document counts. Uncertain history excluded from totals and listed in Review.</p>';
 root.insertAdjacentHTML('afterbegin',"<style>#cfm445Start{background:#12394b;color:#fff;border-radius:12px;padding:13px;margin:0 0 11px}#cfm445Start small{color:#cbebea;font-weight:750;letter-spacing:.09em}#cfm445Start h3{color:#fff!important;font-size:22px;margin:4px 0 9px;line-height:1.2}#cfm445Start nav{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}#cfm445Start a{background:#eef8f7;color:#11453f!important;border-radius:8px;padding:8px 9px;font-weight:800;text-decoration:none;min-height:42px;display:flex;align-items:center}#cfm445Start a:focus-visible{outline:2px solid #eafbf9;outline-offset:3px}@media(max-width:620px){#cfm445Start nav{grid-template-columns:repeat(2,minmax(0,1fr))}}</style><div id=\"cfm445Start\"><small>CFM PLANT · DAILY PRODUCTION</small><h3>Start today’s work</h3><nav aria-label=\"Open a production department\"><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Cutting\">01 Cutting</a><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Stitching\">02 Stitching</a><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Packing\">03 Packing</a><a target=\"_top\" href=\"./department-dashboard.html?rev=flow-20261203&amp;dept=Delivery\">04 Delivery Plan</a></nav></div>");
 host.prepend(root);mountFinalHome(host);
 $('cfm445Refresh').onclick=refresh;$('cfm445Search').oninput=()=>{showAll=false;render()};$('cfm445Filter').onchange=e=>{filter=e.target.value;showAll=false;render()};$('cfm445All').onclick=()=>{showAll=!showAll;render()};$('cfm445Review').onclick=()=>{filter='REVIEW';showAll=false;render()};$('cfm445Metrics').onclick=e=>{const b=e.target.closest('[data-filter]');if(b){filter=b.dataset.filter;showAll=false;render()}};
 const dashboardVisible=()=>host.getClientRects().length>0;
 refresh();setInterval(()=>{if(dashboardVisible())refresh()},60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&dashboardVisible())refresh()});
}
window.CFM_MORNING_V445={actualReportProgress,employeeOrders,productWorkBalance,workStageCount,fingerEntryBalance,regularStageProgress,historicalCuttingReport,suggestedPersonQty,confirmedPersonProfile,verifyDashboardPerson,checkWorkBalanceDispatch,updateWorkBalance,paintFinishedBags,personAutoRemark,calculate,refresh,mount,productDetails,productCell,readProgress,progressOf,factoryQueueCounts,commandSummary};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
let n=0;const timer=setInterval(()=>{mount();if($('cfm445Morning')||++n>120)clearInterval(timer)},500);
})();
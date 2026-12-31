/* Dashboard photo/entry hub. Reads the verified Cloud snapshot; stages cutting photos
 * using the existing OCR review page and guarded, verified append-only Cloud save. */
(function(root){
'use strict';
const A=v=>Array.isArray(v)?v:[],T=v=>String(v??'').trim(),N=v=>T(v).toUpperCase().replace(/\s+/g,' ');
const work=v=>{const m=N(v).match(/^CFM[- ]?(\d+)$/);return m?'CFM-'+Number(m[1]):N(v)};
const goodQty=v=>Number.isSafeInteger(Number(v))&&Number(v)>0;
const validNum=v=>T(v)!==''&&Number.isFinite(Number(v))&&Number(v)>0;
const active=r=>!r?.archived&&!r?.cancelledAt&&!r?.deleted&&!['ARCHIVED','CANCELLED','CANCELED','DELETED'].includes(N(r?.status));
const orderKey=r=>JSON.stringify([N(r.party),N(r.poNo),N(r.description),N(r.specification??r.description2),Number(r.qty??r.orderQty)]);
const rowsKey=r=>JSON.stringify([work(r.workNo),T(r.date).slice(0,10),N(r.srlNo??r.srl),N(r._redPenPart??r._photoPart??r.part??T(r.sizeLine).split('|')[0]),Number(r.length),Number(r.height??r.width),Number(r.cutQty??r.qty)]);
const slipRef=r=>T(r.slipNo??r.packingSlipNo??r.no);
function inspect(payload){
 if(!payload||!Array.isArray(payload.pending)||!Array.isArray(payload.cutting))throw Error('Cloud entry data unavailable');
 const inbox=A(payload.orderInbox),cuts=A(payload.cutting),pending=A(payload.pending),slips=A(payload.packingSlips),counts=new Map();
 for(const r of inbox.filter(r=>active(r)&&T(r.party)&&T(r.description)&&goodQty(r.qty)))counts.set(orderKey(r),(counts.get(orderKey(r))||0)+1);
 const orders=inbox.map(r=>{
  const linked=T(r.workNo)?pending.filter(w=>work(w.workNo)===work(r.workNo)&&T(w.orderInboxId)===T(r.id)&&T(r.id)):[];
  const similar=!T(r.workNo)&&active(r)&&goodQty(r.qty)&&T(r.party)&&T(r.description)?pending.filter(w=>!w.archived&&N(w.party)===N(r.party)&&N(w.poNo)===N(r.poNo)&&N(w.description)===N(r.description)&&Number(w.orderQty)===Number(r.qty)):[];
  let status=!active(r)?'CANCELLED':T(r.workNo)?linked.length===1?'WO LINKED':'VERIFY LINK':similar.length?'POSSIBLE EXISTING WO':!T(r.poNo)?'PO AWAITED':'WO PENDING';
  if(active(r)&&!T(r.workNo)&&counts.get(orderKey(r))>1)status='DUPLICATE CANDIDATE';
  return {id:T(r.id),orderNo:T(r.orderNo),party:T(r.party),poNo:T(r.poNo),product:T(r.description),qty:goodQty(r.qty)?Number(r.qty):null,workNo:T(r.workNo),status,candidates:similar.map(w=>T(w.workNo)),group:!active(r)?'':r.groupSentAt?'Group confirmed':'Group pending'};
 });
 const groups=new Map();
 for(let i=0;i<cuts.length;i++){
  const r=cuts[i];if(!active(r)||r.wastage)continue;
  const photo=!!(T(r._redPenPhotoName)||T(r._redPenFingerprint)||r._photoRowId||/PHOTO CUTTING|RED PEN PHOTO/i.test(T(r.entryType)));
  const batch=!!T(r._batchCutId);
  if(!photo&&!batch)continue;
  const key=T(r._batchCutId)?'B:'+T(r._batchCutId):T(r._redPenFingerprint)?'P:'+T(r._redPenFingerprint):'LINE:'+i;
  if(!groups.has(key))groups.set(key,{workNo:T(r.workNo),date:T(r.date),photo:T(r._redPenPhotoName)||'',kind:photo?'Photo':'Batch',lines:0,held:0,estimated:0,meterRecorded:0,actualMtr:0,duplicateRows:0,ids:new Set()});
  const g=groups.get(key);g.lines++;
  const lineId=photo?r._redPenRow??r._photoRowId:r._batchCutRow;
  if(T(lineId)){if(g.ids.has(String(lineId)))g.duplicateRows++;g.ids.add(String(lineId))}
  if(r._redPenPendingStock===true||r._physicalRollBalanceUnverified===true)g.held++;
  else if(r._stockUsageEstimated===true)g.estimated++;
  else if(r._redPenVerified===true&&r._trackSrl===true&&validNum(r._redPenUsedMtr)){
   if(r._stockCalcMode==='PHYSICAL_METER_OPERATOR_VERIFIED'){g.actualMtr+=Number(r._redPenUsedMtr);g.meterRecorded++}
   else g.meterRecorded++;
  }
 }
 const cutting=[...groups.values()].map(({ids,...g})=>({...g,actualMtr:g.duplicateRows?null:g.actualMtr,status:g.duplicateRows?'VERIFY DUPLICATE LINE':g.held?'STOCK MTR VERIFY':'CUTTING RECORD SAVED'}));
 const slipCounts=new Map();
 for(const r of slips.filter(r=>active(r)&&!r.draft&&N(slipRef(r))!=='PREVIEW ONLY')){const ref=slipRef(r);if(ref)slipCounts.set(N(ref),(slipCounts.get(N(ref))||0)+1)}
 const packing=slips.filter(r=>active(r)&&!r.draft&&N(slipRef(r))!=='PREVIEW ONLY').map(r=>({id:T(r.id),ref:slipRef(r),party:T(r.party),date:T(r.date??r.slipDate??r.createdAt).slice(0,10),status:!slipRef(r)?'VERIFY SLIP REFERENCE':slipCounts.get(N(slipRef(r)))>1?'DUPLICATE REFERENCE — VERIFY':'SAVED SLIP RECORD'}));
 return {orders,cutting,packing,counts:{inbox:orders.length,woPending:orders.filter(x=>['WO PENDING','PO AWAITED'].includes(x.status)).length,orderReview:orders.filter(x=>['POSSIBLE EXISTING WO','DUPLICATE CANDIDATE','VERIFY LINK'].includes(x.status)).length,cuttingGroups:cutting.length,meterHeld:cutting.reduce((n,r)=>n+r.held,0),packingSaved:packing.filter(x=>x.status==='SAVED SLIP RECORD').length,packingReview:packing.filter(x=>x.status!=='SAVED SLIP RECORD').length}};
}
/* Same work/date/material/part/dimensions/qty is a possible duplicate even if a photo was renamed.
 * Multiple identical pieces can be legitimate: never auto-delete or assert file identity. */
function duplicateCheck(payload,draft){
 if(!Array.isArray(payload?.cutting)||!Array.isArray(payload?.pending))return {available:false,reason:'Verified Cloud data unavailable'};
 const wo=work(draft?.workNo),date=T(draft?.date),rows=A(draft?.rows);
 const orders=payload.pending.filter(r=>work(r.workNo)===wo);
 if(!/^CFM-\d+$/.test(wo)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!rows.length||orders.length!==1)return {available:false,reason:'Choose a unique Cloud Work Order and date; read its cutting rows first'};
 const store=A(payload.store),normalized=s=>{
  const raw=N(s);
  if(!raw||!store.length)return raw;
  if(store.some(r=>N(r.srlNo)===raw))return raw;
  if(/^\d+$/.test(raw)){const matches=store.filter(r=>N(r.srlNo).match(/(\d+)$/)&&Number(N(r.srlNo).match(/(\d+)$/)[1])===Number(raw));if(matches.length===1)return N(matches[0].srlNo)}
  return raw;
 };
 const key=r=>rowsKey({...r,srlNo:normalized(r.srlNo??r.srl)});
 const set=new Map();for(const r of payload.cutting.filter(r=>active(r)&&work(r.workNo)===wo&&T(r.date).slice(0,10)===date&&!r.wastage)){const k=key(r);set.set(k,(set.get(k)||0)+1)}
 const seen=new Map(),matches=[];
 let incomplete=0;
 for(let i=0;i<rows.length;i++){
  const r=rows[i];if(!T(r.srl)||!T(r.part)||!validNum(r.length)||!validNum(r.width)||!goodQty(r.qty)){incomplete++;continue}
  const k=key({...r,workNo:wo,date}),n=(seen.get(k)||0)+1;seen.set(k,n);const count=set.get(k)||0;
  if(count||n>1)matches.push({line:i+1,cloudMatches:count,repeatedInDraft:n>1});
 }
 return {available:true,matches,incomplete,workNo:wo,date,rows:rows.length};
}
const dateOK=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const partKey=v=>{const n=N(v).replace(/[^A-Z0-9]/g,'');return ({COLLAR:'COL',BOTTOM:'BOT',FILTER:'FIL',FILTERSTITCH:'FIL',ROPE:'ROP',ROPESTITCH:'ROP'})[n]||n};
const materialKey=v=>N(v).replace(/NON[ -]?ANTI[ -]?STATIC|NON[ -]?AS|PLAIN/gi,'PL').replace(/ANTI[ -]?STATIC|ANT(?![A-Z])/gi,'AS').replace(/[^A-Z0-9]/g,'');
const rollMatches=(store,v)=>{const x=N(v);return A(store).filter(r=>{const s=N(r.srlNo);return /^\d+$/.test(x)?!!s.match(/(?:^|[/-])(\d+)$/)&&Number(s.match(/(?:^|[/-])(\d+)$/)[1])===Number(x):s===x})};
const openRoll=r=>active(r)&&!r._rollCloseV1&&!r._autoClosed&&!['CLOSED','ZERO','HOLD','BLOCKED','RESERVED','NOT PHYSICAL'].some(x=>[N(r.status),N(r.excelTrackerStatus)].includes(x));
function preparePhoto(payload,req,day,at,methods){
 if(!Array.isArray(payload?.pending)||!Array.isArray(payload?.cutting)||!Array.isArray(payload?.store)||typeof methods?.balance!=='function')throw Error('Verified Cloud data unavailable');
 const wo=work(req.workNo),date=T(req.date),photo=T(req.photoFileName).slice(0,180);
 if(req.verifiedByUser!==true||req.actualMeterEvidence!==true||!photo||!dateOK(date)||date>day)throw Error('Original checked photo and actual cutting date required.');
 const orders=payload.pending.filter(r=>work(r.workNo)===wo);
 if(orders.length!==1||!active(orders[0])||orders[0].deliveredMaterial||orders[0].dispatchDoneAt||['DISPATCHED','CLOSED'].includes(N(orders[0].status))||N(orders[0].dispatchStatus)==='DISPATCHED')throw Error('Unique active Work Order required.');
 const order=orders[0];
 if(req.workIdentity!==orderIdentity(order))throw Error('Work Order material or order details changed. Reload and recheck.');
 const rows=A(req.rows);if(!rows.length||rows.length>60)throw Error('1–60 checked Cutting lines required.');
 let seen=new Set();const prepared=[];
 const rollId=s=>{const rr=rollMatches(payload.store,s);return rr.length===1?N(rr[0].srlNo):N(s)};
 // Do not rely on a filename, old photo fingerprint or exact spelling of known part aliases.
 for(let i=0;i<rows.length;i++){
  const raw=rows[i],fail=m=>{throw Error('Row '+(i+1)+': '+m)};
  const part=T(raw.part),length=Number(raw.length),height=Number(raw.width),qty=Number(raw.qty),meter=T(raw.usedMtr)===''?null:Number(raw.usedMtr);
  if(!part||part.length>100||!validNum(raw.length)||!validNum(raw.width)||Math.max(length,height)>10000||!goodQty(qty)||qty>10000)fail('Check part, dimensions and whole quantity.');
  if(meter!==null&&(!Number.isFinite(meter)||meter<0||meter>100000))fail('Use measured MTR only, or leave blank.');
  const hits=rollMatches(payload.store,raw.srl);
  if(hits.length!==1||!T(raw.srl))fail('Unique full SRL required.');
  const stock=hits[0],id=N(stock.srlNo),pkey=partKey(part);
  if(!openRoll(stock))fail('Roll is closed or unavailable.');
  if(!validNum(stock.width)||Math.min(length,height)>Number(stock.width))fail('Part dimensions do not fit roll width.');
  if(!materialKey(order.cloth)||materialKey(order.cloth)!==materialKey(stock.quality)||!validNum(order.width)||Number(order.width)!==Number(stock.width))fail('Exact Work Order cloth quality and planned width must match SRL.');
  const dims=[length,height].sort((a,b)=>a-b).join('x'),lineKey=JSON.stringify([id,pkey,dims,qty]);
  if(seen.has(lineKey))fail('Possible duplicate within this photo; none saved.');
  seen.add(lineKey);
  for(const old of payload.cutting){
   if(work(old.workNo)!==wo||T(old.date??old.cutDate).slice(0,10)!==date||old.wastage)continue;
   const oldSerials=[old.srlNo,old.srl,old._photoPaperSrl].filter(T).map(rollId),oldDims=[Number(old.length),Number(old.height??old.width)].sort((a,b)=>a-b).join('x');
   const oldPart=partKey(old._redPenPart??old._photoPart??old.part??T(old.sizeLine).split('|')[0]);
   // The same date, roll and dimensions with no reliable part name is ambiguous.
   const sizeLeading=T(old.sizeLine).split('|')[0];
   const knownPart=old._redPenPart||old._photoPart||old.part||(T(old.sizeLine).includes('|')&&!/^\d/.test(sizeLeading));
   if((!oldSerials.length||oldSerials.includes(id))&&oldDims===dims&&Number(old.cutQty??old.qty)===qty&&(!knownPart||oldPart===pkey))fail('Possible existing duplicate cutting row; none saved.');
  }
  const cutoff=T(stock._physicalCountDate);
  const actual=meter!==null&&meter>0?meter:null;
  if(actual!==null){
   if(N(stock._physicalReconStatus)!=='COUNTED'||!dateOK(cutoff)||date<=cutoff||!validNum(stock._physicalCountMtr))fail('Measured physical baseline and a later cut date required. Leave meter blank to hold for verification.');
   if(payload.cutting.some(r=>rollId(r.srlNo)===id&&T(r.date??r.cutDate)>cutoff&&!r.wastage&&(r._redPenPendingStock===true||r._stockUsageEstimated===true||r._physicalRollBalanceUnverified===true||r._stockCalcMode!=='PHYSICAL_METER_OPERATOR_VERIFIED'||r._redPenVerified!==true||r._trackSrl!==true||!validNum(r._redPenUsedMtr))))fail('Existing stock history has unverified usage; leave meter blank to hold for verification.');
  }
  if(raw.close===true&&actual!==null&&typeof methods.close!=='function')fail('Roll closure module unavailable; leave meter blank to hold close for verification.');
  prepared.push({stock,part,length,height,qty,actual,close:raw.close===true});
 }
 // A held line on a roll prevents claiming an exact resulting balance for that roll.
 for(const p of prepared)if(p.actual!==null&&prepared.some(q=>N(q.stock.srlNo)===N(p.stock.srlNo)&&q.actual===null))throw Error('Mixed held and actual meters on the same roll. Leave all meters for that roll blank, or verify all actual usage first.');
 for(let i=0;i<prepared.length;i++)if(prepared[i].close&&prepared.slice(i+1).some(x=>N(x.stock.srlNo)===N(prepared[i].stock.srlNo)))throw Error('Mark CLOSE on last line for this SRL only.');
 const next=JSON.parse(JSON.stringify(payload)),id=T(req.id);
 if(!id)throw Error('Batch identity missing');
 const added=[],closed=[];
 for(let i=0;i<prepared.length;i++){
  const x=prepared[i],stock=next.store.find(r=>N(r.srlNo)===N(x.stock.srlNo)),before=x.actual===null?null:methods.balance(stock,next);
  if(x.actual!==null&&(!Number.isFinite(before)||before<x.actual-1e-7))throw Error('Insufficient verified live balance on '+stock.srlNo);
  const row={date,entryType:'RED PEN PHOTO VERIFIED',workNo:order.workNo,party:order.party||'',description:order.description||'',cloth:order.cloth||'',plannedWidth:order.width,
   srlNo:stock.srlNo,cutQty:x.qty,length:x.length,height:x.height,layer:1,sizeLine:x.part+' | '+x.length+' x '+x.height,cuttingBy:'Photo Entry',wastage:false,
   remark:'Verified photo: '+photo+(x.actual===null?' | STOCK METER PENDING VERIFICATION':' | Actual used MTR: '+x.actual),
   _autoPendingLinked:false,_trackSrl:x.actual!==null,_redPenPendingStock:x.actual===null,_redPenVerified:true,_redPenUsedMtr:x.actual,_redPenFingerprint:id,_redPenPhotoName:photo,_redPenCreatedAt:at,_redPenPart:x.part,_redPenRow:i+1,_cutQtyUnit:'PIECES',...(x.close?{_rollCloseRequested:true}:{}),
   ...(x.actual===null?{}:{_stockCalcMode:'PHYSICAL_METER_OPERATOR_VERIFIED',_stockCalculationBasis:'Physical meter checked against original sheet by operator',_physicalRollBalanceUnverified:false,_stockBeforeMtr:before,_stockAfterMtr:Math.max(0,before-x.actual),_stockDeductedAt:at,_stockDeductedBy:'Checked Cutting Photo'})};
  next.cutting.push(row);added.push(row);
  if(x.actual!==null&&Math.abs(methods.balance(stock,next)-(before-x.actual))>1e-6)throw Error('Computed roll balance mismatch. None saved.');
  if(x.close&&x.actual!==null){const e=methods.close(next,row,stock,before,x.actual,at,methods.device||'Photo review',{used:methods.used,balance:methods.balance});if(methods.balance(stock,next)!==0)throw Error('Roll closure did not reach zero');closed.push({srl:stock.srlNo,id:e.id,shortage:e.shortageMtr});}
 }
 return {next,added,closed,count:added.length,pendingStock:added.filter(r=>r._redPenPendingStock).length,actualMtr:added.reduce((n,r)=>n+(r._redPenUsedMtr||0),0)};
}
function orderIdentity(r){return JSON.stringify([work(r.workNo),N(r.party),N(r.poNo),N(r.description),N(r.description2),N(r.buyerItemCode),N(r.cloth),N(r.eagleCode),Number(r.width),Number(r.orderQty)])}
root.CFM_AUTO_ENTRY_INBOX={inspect,duplicateCheck,preparePhoto,orderIdentity};
if(typeof document==='undefined')return;
const frameOrigin=new URL(document.baseURI).origin;
const $=id=>document.getElementById(id),el=(tag,txt)=>{const x=document.createElement(tag);if(txt!=null)x.textContent=txt;return x};
let card,box,detail,summary,status,payload=null,photoDialog=null,photoFrame=null,viewModel,lastSnapshotAt=0;
function launch(id){const b=$(id);if(b){b.click();return}status.textContent='Existing ERP screen is still loading; try the normal dashboard shortcut.'}
function po(){try{if(typeof root.parent.openCFMPOWorkOrders==='function'){root.parent.openCFMPOWorkOrders();return}}catch(_){}const b=document.querySelector('[data-front-shortcut="po"]')||$('cfmPOOpen');if(b)b.click();else status.textContent='Use PO / Work Order shortcut in Main ERP.'}
function stage(){
 if(photoDialog){photoDialog.showModal();return}
 photoDialog=el('dialog');photoDialog.style.cssText='width:min(98vw,1200px);height:min(92vh,990px);margin:auto;padding:10px;border:1px solid #bccdd9;border-radius:10px;color:#18344b;box-sizing:border-box';
 const bar=el('div');bar.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap';
 const head=el('strong','Cutting Photo • Verified Cloud save');bar.append(head);
 const check=el('button','Check duplicates in Cloud'),close=el('button','Close review');check.type=close.type='button';bar.append(check,close);photoDialog.append(bar);
 const info=el('p','Existing browser OCR reads image suggestions on this device when its OCR library is available. Compare all fields with the original. Enter only actual measured MTR on the sheet; blank MTR saves the Cutting rows on stock hold. The checked Save verifies fresh Cloud and will block duplicates. Pending bag qty is unchanged.');info.style.cssText='font-size:12px;margin:5px 0';photoDialog.append(info);
 const receipt=el('div','Cloud duplicate check: choose a Work Order and read its rows.');receipt.setAttribute('role','status');receipt.style.cssText='font-size:12px;margin:5px 0;background:#edf4fa;padding:7px;color:#1e4359';photoDialog.append(receipt);
 photoFrame=el('iframe');photoFrame.title='Existing cutting photo OCR and review';photoFrame.style.cssText='border:0;width:100%;height:calc(100% - 122px);min-height:300px';photoFrame.src='./cutting-red-review.html?v=r468';photoDialog.append(photoFrame);
 photoFrame.addEventListener('load',()=>{try{const d=photoFrame.contentDocument;const old=d.getElementById('postLive');if(old)old.textContent='☁ Save checked Cutting & actual MTR';d.getElementById('loadOrders')?.click();const p=d.getElementById('liveStatus');if(p)p.textContent='Cloud save uses verified, actual MTR only. Blank MTR stays held.';const v=d.getElementById('verified');if(v){v.parentElement.replaceChildren(v,d.createTextNode(' I checked Work No., date, SRL, cloth quality / width, part size and Qty against the original. Any entered MTR is ACTUAL physical usage for this line, not a calculation or estimate; I checked the roll balance. Blank MTR stays held.'));v.checked=false;}d.addEventListener('input',e=>{if(e.target!==v&&v?.checked){v.checked=false;v.dispatchEvent(new Event('change',{bubbles:true}));}},true);}catch(_){}});
 check.onclick=()=>{try{
   if(!root.navigator.onLine||!lastSnapshotAt||Date.now()-lastSnapshotAt>120000){receipt.textContent='Cloud snapshot is stale or offline. Return to Dashboard and refresh before relying on duplicate checks.';return}
   const d=photoFrame.contentDocument,rows=[...d.querySelectorAll('#redRows tr')].map(tr=>Object.fromEntries([...tr.querySelectorAll('input[data-field]')].map(i=>[i.dataset.field,i.type==='checkbox'?i.checked:i.value]))).filter(r=>Object.entries(r).some(([k,v])=>k==='close'?v===true:T(v)));
   const r=duplicateCheck(payload,{workNo:d.getElementById('workNo').value,date:d.getElementById('cutDate').value,rows});
   receipt.textContent=!r.available?r.reason:r.matches.length?'REVIEW possible duplicate lines: '+r.matches.map(x=>x.line+(x.cloudMatches?' (Cloud '+x.cloudMatches+')':'')+(x.repeatedInDraft?' repeated in draft':'')).join(', ')+(r.incomplete?' · '+r.incomplete+' incomplete rows':''):'No exact duplicate found in last verified Cloud snapshot.'+(r.incomplete?' '+r.incomplete+' incomplete rows still need review.':'')+' Compare the original, then use checked Save.';
  }catch(_){receipt.textContent='Photo review not ready.'}};
 close.onclick=()=>photoDialog.close();document.body.append(photoDialog);photoDialog.showModal();
}
let posting=false;
async function postChecked(req){
 if(posting||!root.navigator.onLine||!cloudReady||cloudDirty||cloudBusy)throw Error('Cloud sync not ready; original checked local draft retained.');
 posting=true;cloudBusy=true;
 let attempted=false;
 try{
  const snap=await cloudFetch();
  if(!validState(snap?.payload)||!Number.isSafeInteger(Number(snap.version)))throw Error('Fresh Cloud unavailable.');
  const now=new Date(),parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value])),day=parts.year+'-'+parts.month+'-'+parts.day;
  const result=preparePhoto(snap.payload,req,day,now.toISOString(),{balance:srlBalance,used:physicalStockPostCountUsed,close:root.CFM_ROLL_CLOSE?.close,device:deviceLabel()});
  if(cloudDirty)throw Error('Local edits appeared during verification. Sync first.');
  const version=Number(snap.version),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),19000);
  let err;attempted=true;
  try{
   const response=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+version,{method:'PATCH',signal:controller.signal,headers:{...cloudHeaders(),Prefer:'return=representation','x-cfm-base-version':String(version)},body:JSON.stringify({payload:result.next,version:version+1,updated_at:now.toISOString()})});
   if(!response.ok)throw Error('Cloud refused checked photo save (HTTP '+response.status+')');
   const receipt=await response.json();if(!Array.isArray(receipt)||receipt.length!==1||Number(receipt[0].version)!==version+1)throw Error('Cloud version changed; save not confirmed.');
  }catch(e){err=e}finally{clearTimeout(timer)}
  const read=await cloudFetch();
  const matched=A(read?.payload?.cutting).filter(r=>r._redPenFingerprint===req.id);
  if(!validState(read?.payload)||Number(read.version)<version+1||matched.length!==result.count||result.added.some(r=>!matched.some(a=>Object.keys(r).every(k=>JSON.stringify(a[k])===JSON.stringify(r[k])))))throw Error(err?.message||'Cloud receipt not verified; do not repeat the entry until history is checked.');
  for(const e of result.closed){const r=A(read.payload.store).filter(s=>N(s.srlNo)===N(e.srl));if(r.length!==1||r[0]._rollCloseV1?.id!==e.id||N(r[0].status)!=='CLOSED'||srlBalance(r[0],read.payload)!==0)throw Error('Roll close receipt not verified; check history before retrying.');}
  try{cfmPendingAcceptBalanceSnapshot(read)}catch(_){}
  try{root.CFM_CUTTING_COMPLETION_FORM?.present(read,req.workNo,{photo:req.id})}catch(_){}
  return {ok:true,count:result.count,workNo:req.workNo,pendingStock:result.pendingStock,message:'Cloud VERIFIED: '+result.count+' Cutting lines saved; '+result.actualMtr.toFixed(3)+' actual MTR deducted once; '+result.pendingStock+' lines held. '+result.closed.length+' verified closes, '+result.closed.reduce((n,x)=>n+x.shortage,0).toFixed(3)+' MTR shortage separate. Pending bag quantity unchanged.'};
 }catch(e){return {ok:false,savedLocally:attempted,message:String(e.message||e)+(attempted?' Cloud result uncertain. Original local draft retained; verify history before retrying.':' No ERP entry saved.')}}
 finally{cloudBusy=false;posting=false;try{if(!cloudDirty)void cloudPoll()}catch(_){}}
}
root.addEventListener('message',async e=>{
 if(!photoFrame||e.source!==photoFrame.contentWindow||e.origin!==frameOrigin||!e.data)return;
 if(e.data.kind==='CFM_RED_CUT_REQUEST_ORDERS'){
  const orders=A(payload?.pending).filter(r=>/^CFM-\d+$/.test(work(r.workNo))).map(r=>({workNo:work(r.workNo),party:r.party,description:r.description,cloth:r.cloth,width:r.width,orderQty:r.orderQty,pendingQty:validNum(r.orderQty)&&T(r.cutQty)!==''&&Number.isFinite(Number(r.cutQty))?Math.max(0,Number(r.orderQty)-Number(r.cutQty)):''}));
  photoFrame.contentWindow.postMessage(payload?{kind:'CFM_RED_CUT_ORDERS_V1',orders}:{kind:'CFM_RED_CUT_ORDERS_ERROR',message:'Cloud Work Orders not verified yet. Return to dashboard and refresh.'},frameOrigin);
 }else if(e.data.kind==='CFM_RED_CUT_POST_VERIFIED_V1'){
  const reply=result=>photoFrame.contentWindow.postMessage({kind:'CFM_RED_CUT_POST_RESULT_V1',result},frameOrigin);
  try{
   const d=photoFrame.contentDocument,req=e.data.payload,wo=A(payload?.pending).filter(r=>work(r.workNo)===work(req?.workNo));
   if(!photoDialog.open||!d.getElementById('verified')?.checked||!d.getElementById('photo')?.files?.length||wo.length!==1)throw Error('Original checked photo and verified Cloud Work Order required.');
   req.actualMeterEvidence=true;req.workIdentity=orderIdentity(wo[0]);req.id='PHOTO-'+(root.crypto?.randomUUID?.()||Date.now()+'-'+Math.random());
   reply(await postChecked(req));
  }catch(e){reply({ok:false,message:String(e.message||e)})}
 }
});
function table(title,heads,list){
 const h=el('h4',title);box.append(h);if(!list.length){box.append(el('small','No records in this verified snapshot.'));return}
 const wrap=el('div'),t=el('table');wrap.style.cssText='overflow:auto;max-height:240px';t.style.cssText='border-collapse:collapse;min-width:580px;width:100%;font:12px system-ui';let tr=el('tr');for(const v of heads){const td=el('th',v);td.style.cssText='text-align:left;background:#edf4fa;padding:6px;position:sticky;top:0';tr.append(td)}t.append(tr);
 for(const row of list){tr=el('tr');for(const v of row){const td=el('td',v);td.style.cssText='padding:6px;border-bottom:1px solid #e0e9f1';tr.append(td)}t.append(tr)}wrap.append(t);box.append(wrap);
}
function mount(){
 if(card)return true;const anchor=$('cfmFrontShortcuts');if(!anchor)return false;
 card=el('section');card.id='cfmAutoEntryInbox';card.style.cssText='margin:8px 12px;padding:12px;border:1px solid #d8e3ed;background:white;border-radius:12px;color:#172b40';
 const title=el('h3','Auto Entry Inbox');title.style.margin='0 0 5px';
 summary=el('div','Awaiting verified Cloud entries…');summary.style.fontSize='13px';status=el('small','PO and packing use their existing save screens. Cutting photo saves checked rows and actual verified MTR only.');status.setAttribute('role','status');
 const tools=el('div');tools.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin:7px 0';
 for(const [label,fn] of [['PO Photo / PDF',po],['Bill / Challan Photo / PDF',()=>root.CFM_BILL_CHALLAN_INBOX?.open()],['Cutting Photo Review',stage],['Cutting Register (live)',()=>{const b=document.querySelector('[data-front-shortcut="cut"]');if(b)b.click();else status.textContent='Use Cutting Entry in Dashboard.'}],['Order Inbox',()=>launch('ocOpen')],['Packing Slip',()=>launch('packSlipOpen')]]){const b=el('button',label);b.type='button';b.className='btn btn-sm';b.onclick=fn;tools.append(b)}
 detail=el('details');const s=el('summary','Saved / pending / duplicate review');detail.append(s);box=el('div');detail.append(box);detail.ontoggle=()=>{if(detail.open)draw()};
 card.append(title,summary,tools,status,detail);anchor.before(card);return true;
}
function draw(){
 if(!mount()||!viewModel)return;
 let c=viewModel.counts;summary.textContent='Inbox '+c.inbox+' · WO pending '+c.woPending+' · order review '+c.orderReview+' · cutting records '+c.cuttingGroups+' · '+c.meterHeld+' stock MTR lines verify · packing slips '+c.packingSaved+(c.packingReview?' · slip review '+c.packingReview:'');
 if(!detail.open)return;box.replaceChildren();
 table('Order Inbox • saved database records',['Order','Party / product','PO','Qty','Work No.','Status'],viewModel.orders.map(r=>[r.orderNo,r.party+' / '+r.product,r.poNo||'—',r.qty??'—',r.workNo||r.candidates.join(', ')||'—',r.status+' '+r.group]));
 table('Cutting photo / batch records • MTR still requires verification',['Date','WO','Photo / batch','Rows','MTR verify','Physical MTR recorded','Status'],viewModel.cutting.map(r=>[r.date,r.workNo,r.photo||r.kind,r.lines,r.held,r.actualMtr?Number(r.actualMtr.toFixed(3)):'—',r.status]));
 table('Saved packing slips • no dispatch assumed from photo',['Slip','Party','Date','Status'],viewModel.packing.map(r=>[r.ref||'—',r.party,r.date,r.status]));
 box.append(el('p','Photos not uploaded or saved cannot be counted. An exact match is a duplicate candidate, not deletion authority.'));
}
function accept(p){payload=p;lastSnapshotAt=Date.now();try{viewModel=inspect(p);draw()}catch(_){viewModel=null;if(mount())summary.textContent='Cloud entry data unavailable.'}}
root.addEventListener('cfm:pending-balances-updated',e=>accept(e.detail));
let attempts=0;const mountTimer=setInterval(()=>{if(!viewModel&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload)accept(cfmPendingBalanceSnapshot.payload);if(mount()){draw();clearInterval(mountTimer)}else if(++attempts>120)clearInterval(mountTimer)},500);
})(typeof window==='undefined'?globalThis:window);

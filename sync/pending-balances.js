/* Read-only report balances. Packing Slip counts only saved actual shipment.
   Never add register components to the Work Order's linked cutting quantity. */
(function(root){
'use strict';
const norm=v=>String(v??'').trim().toUpperCase();
function wo(row){
 const key=norm(row?.workNo),match=key.match(/^(?:CFM[ /-]*)?(\d+)$/);
 return match?match[1]:key;
}
const closed=new Set(['DISPATCHED','DELIVERED','SHIPPED']);
const removed=new Set(['ARCHIVED','CANCELLED','CANCELED','VOID','VOIDED']);
const productionClosed=new Set(['COMPLETED','WORK DONE','CLOSED']);
const array=v=>Array.isArray(v)?v:[];
function assess(payload,ledger=root.CFM_BILL_DISPATCH_LEDGER){
 if(!Array.isArray(payload?.pending)||!Array.isArray(payload?.cutting)||
    !Object.hasOwn(payload,'packingSlips')||(payload.packingSlips!=null&&!Array.isArray(payload.packingSlips))||
    typeof ledger?.summarize!=='function')throw Error('Work Orders, Cutting Register or Packing Slip history could not be verified');
 const orders=payload.pending.filter(r=>r&&typeof r==='object'),counts=new Map(),slipsByWO=new Map(),cutsByWO=new Map(),result=new Map();
 const add=(map,k,row)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(row)};
 for(const o of orders){const k=wo(o);if(k)counts.set(k,(counts.get(k)||0)+1)}
 for(const slip of array(payload.packingSlips)){
  if(!slip||slip.archived||slip.deleted||slip.voided||slip.cancelled||slip.canceled||
     removed.has(norm(slip.status))||['DRAFT','PREVIEW'].includes(norm(slip.status)))continue;
  const items=array(slip.items).length?slip.items:[slip];
  for(const k of new Set(items.map(wo).filter(Boolean)))add(slipsByWO,k,slip);
 }
 for(const row of payload.cutting){
  if(row&&!row.wastage&&!row.archived&&!row.deleted&&!removed.has(norm(row.status))&&Number(row.cutQty)>0&&wo(row))add(cutsByWO,wo(row),row);
 }
 for(const o of orders){
  const k=wo(o),q=Number(o.orderQty),cut=Number(o.cutQty??0),st=norm(o.status),ds=norm(o.dispatchStatus);
  const excluded=!!o.archived||removed.has(st)||removed.has(ds);
  const sentStatus=!!o.dispatchDoneAt||o.deliveredMaterial===true||closed.has(st)||closed.has(ds);
  const v={order:q,cut,sent:null,dispatch:null,cutting:null,dispatchReview:'',cutReview:'',dispatchOpen:false,cutOpen:false,shipped:false,excluded};
  result.set(o,v);
  if(excluded)continue;
  if(!k||counts.get(k)!==1||!Number.isSafeInteger(q)||q<=0){
   if(!sentStatus){v.dispatchReview='Work Order needs review';if(st==='PENDING')v.cutReview='Work Order needs review'}
   continue;
  }
  try{
   const docNos=new Set();
   const related=(slipsByWO.get(k)||[]).map(slip=>{
    if(!String(slip.slipNo||'').trim()||/^assigned on save$/i.test(slip.slipNo))throw Error('Shipment is not from a saved numbered slip');
    if(docNos.has(norm(slip.slipNo)))throw Error('Duplicate Packing Slip number');
    docNos.add(norm(slip.slipNo));
    if(slip.party&&o.party&&norm(slip.party)!==norm(o.party))throw Error('Packing Slip party mismatch');
    const convert=item=>{
     if(wo(item)!==k)return item;
     if(item.poNo&&o.poNo&&norm(item.poNo)!==norm(o.poNo))throw Error('Packing Slip PO mismatch');
     if(item.orderQty!=null&&Number(item.orderQty)!==q)throw Error('Packing Slip order quantity mismatch');
     return {...item,workNo:o.workNo};
    };
    const items=array(slip.items);
    if(items.length&&items.filter(item=>wo(item)===k).length!==1)throw Error('Duplicate Work Order on Packing Slip');
    return items.length?{...slip,items:items.map(convert)}:convert(slip);
   });
   const shipment=ledger.summarize(o,related);
   v.sent=shipment.confirmedDispatchQty;
   v.dispatch=shipment.balanceQty;
   if(v.dispatch===0)v.shipped=true;
   else if(sentStatus){
    // Keep previously closed legacy history out of the work queue. If a saved
    // quantity contradicts that status, surface the discrepancy separately.
    v.shipped=true;v.dispatch=null;
    if(v.sent)v.dispatchReview='Partial saved dispatch conflicts with closed WO';
    else v.sent=null;
   }else if(!v.sent&&!shipment.manualVerified&&(productionClosed.has(st)||o.dispatchDate||Number(o.dispatchQty)>0)){
    v.sent=null;v.dispatch=null;v.dispatchReview='Dispatch history needs review';
   }else v.dispatchOpen=true;
  }catch(_){
   v.sent=null;v.dispatch=null;
   if(sentStatus)v.shipped=true;else v.dispatchReview='Dispatch history needs review';
  }
  if(v.shipped||st!=='PENDING'||productionClosed.has(st))continue;
  if(o.cutEntryPending){v.cutReview='Cutting done · entry pending (do not re-cut)';continue}
  if(!Number.isSafeInteger(cut)||cut<0||cut>q){v.cutReview='Cutting quantity needs review (do not re-cut)';continue}
  if(cut===q){v.cutting=0;continue}
  // A physical register entry not reflected in the WO may be a part or
  // overlap a manual total. Never guess its balance or issue another cut.
  const cuts=cutsByWO.get(k)||[];
  const linked=cuts.filter(x=>x._autoPendingLinked===true);
  if(cuts.some(x=>x._autoPendingLinked!==true)||linked.reduce((t,x)=>t+Number(x.cutQty),0)>cut){
   v.cutReview='Cutting entry verify karo (do not re-cut)';continue;
  }
  if(v.dispatchReview){v.cutReview=v.dispatchReview+' (do not re-cut)';continue}
  if(v.sent>cut){v.cutReview='Sent qty exceeds linked cutting (do not re-cut)';continue}
  v.cutting=q-cut;v.cutOpen=v.cutting>0;
 }
 return result;
}
// Owner-confirmed historical dispatch is only a planning/report overlay. Do
// not use this result for Packing Slip, bill/challan, inventory or writes.
// The original assess() remains the authority for operational documents.
function reportAssess(payload,ledger=root.CFM_BILL_DISPATCH_LEDGER){
 const result=assess(payload,ledger),audit=payload?.meta?.penReconciliation20261230;
 if(audit?.batchId!=='CFM-PEN-20261230'||audit?.status!=='REPORT_RECONCILED_POSTING_BLOCKED_BY_PACKING_SLIP_RULE'||!Array.isArray(audit.entries))return result;
 const entries=new Map(),duplicates=new Set();
 for(const a of audit.entries){
  if(a?.action!=='HISTORICAL_DISPATCH_RECONCILIATION')continue;
  const k=wo(a);if(!k)continue;
  if(entries.has(k))duplicates.add(k);else entries.set(k,a);
 }
 for(const [o,v] of result){
  const k=wo(o),a=entries.get(k);
  if(!a||v.excluded||v.shipped)continue;
  const q=Number(o.orderQty),prior=a.previousReportedDispatch,target=a.confirmedCumulativeDispatch;
  const match=!duplicates.has(k)&&norm(o.workNo)===norm(a.workNo)&&norm(o.party)===norm(a.party)&&norm(o.poNo)===norm(a.poNo)&&norm(o.description)===norm(a.description)&&norm(o.description2)===norm(a.description2)&&Number(a.orderQty)===q;
  if(!match||!Number.isSafeInteger(prior)||!Number.isSafeInteger(target)||prior<0||target<=prior||target>q){
   v.dispatchReview='Historical dispatch identity or quantity needs review';v.dispatchOpen=false;v.cutOpen=false;v.cutReview='Historical dispatch needs review (do not re-cut)';continue;
  }
  if(Number.isSafeInteger(v.sent)&&v.sent>=target)continue;
  if(!v.dispatchOpen||v.dispatchReview||v.sent!==prior){
   v.dispatchReview='Historical dispatch overlap needs review';v.dispatchOpen=false;v.cutOpen=false;v.cutReview='Historical dispatch needs review (do not re-cut)';continue;
  }
  v.historicalApplied=true;v.liveSent=v.sent;v.historicalSent=target;v.sent=target;v.dispatch=q-target;
  v.dispatchOpen=v.dispatch>0;v.shipped=v.dispatch===0;
  // Never schedule a reported dispatched quantity for another production run.
  if(v.shipped){v.cutOpen=false;v.cutting=null;v.cutReview=''}
  else if(v.cut<target){v.cutOpen=false;v.cutting=null;v.cutReview='Historical dispatch exceeds linked cutting (do not re-cut)'}
 }
 return result;
}
// Owner-requested cutting-paper follow-ups remain visible until actual
// full dispatch. These are tracking rows, not additional cutting quantities.
function cuttingFollowup(payload,results){
 const audit=payload?.meta?.cuttingPaperFollowup20261230;
 if(audit?.batchId!=='CFM-CUTTING-FOLLOWUP-20261230'||!Array.isArray(audit.entries))return [];
 const orders=[...results.keys()],seen=new Set(),out=[];
 for(const a of audit.entries){
  const key=wo(a);if(!key||seen.has(key))continue;seen.add(key);
  const matching=orders.filter(o=>wo(o)===key),o=matching[0],q=Number(a.orderQty);
  const exact=matching.length===1&&norm(o.workNo)===norm(a.workNo)&&norm(o.party)===norm(a.party)&&norm(o.poNo)===norm(a.poNo)&&norm(o.description)===norm(a.description)&&norm(o.description2)===norm(a.description2)&&Number(o.orderQty)===q;
  if(!exact){out.push({order:a,verdict:null,note:'Work Order identity changed; verify before action'});continue}
  const v=results.get(o);
  if(v.excluded||v.shipped&&v.sent===q)continue;
  out.push({order:o,verdict:v,note:v.cutReview||v.dispatchReview||(v.shipped?'Full dispatch proof needs review':v.cutOpen?'Cutting pending; refer to regular cutting plan':'Follow until full dispatch')});
 }
 return out;
}
root.CFM_PENDING_BALANCES={assess,reportAssess,cuttingFollowup};
})(typeof window==='undefined'?globalThis:window);

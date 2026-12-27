/* Roll close is an audited physical shortage adjustment, never cutting consumption. */
(function(root){
'use strict';
const N=x=>String(x??'').trim().toUpperCase(),Q=x=>Number(x);
function close(payload,cut,stock,before,actual,at,by,methods){
 if(!payload||!cut||!stock||!Array.isArray(payload.store)||!Array.isArray(payload.cutting))throw Error('Missing stock or Cutting data');
 if(cut._rollCloseV1||stock._rollCloseV1)throw Error('This Cutting line already closed a roll');
 const srl=N(stock.srlNo),matches=payload.store.filter(x=>N(x.srlNo)===srl);
 if(!srl||matches.length!==1||matches[0]!==stock||!payload.cutting.includes(cut)||N(cut.srlNo)!==srl)throw Error('Exact unique SRL and Cutting row required');
 if(cut._redPenPendingStock===true||cut._redPenVerified!==true||cut._trackSrl!==true||cut._stockCalcMode!=='PHYSICAL_METER_OPERATOR_VERIFIED'||Q(cut._redPenUsedMtr)!==actual)throw Error('Verify actual meter first');
 if(!Number.isFinite(before)||!Number.isFinite(actual)||actual<=0||before+1e-7<actual)throw Error('Actual used meter exceeds remaining stock');
 if(['HOLD','BLOCKED','RESERVED','CLOSED','ZERO'].includes(N(stock.status||stock.excelTrackerStatus)))throw Error('Roll is already closed or unavailable');
 const date=String(cut.date||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))throw Error('Cutting date missing');
 const baselineKey=stock._physicalReconStatus==='COUNTED'?'_physicalCountMtr':stock._physicalReconStatus==='ESTIMATED'?'_physicalEstimateMtr':'';
 if(!baselineKey)throw Error('Verified physical baseline required before closing roll');
 const counted=String(stock._physicalCountDate||stock._physicalEstimateBaselineDate||'2026-10-27');
 if(date<=counted)throw Error('Cutting predates physical baseline; verify historical closure separately');
 if(payload.cutting.some(x=>x!==cut&&(N(x.srlNo)===srl||N(x._photoPaperSrl)===srl)&&(x._redPenPendingStock===true||String(x.date||x.cutDate||'')>date)))throw Error('Other pending or later Cutting entries exist on this SRL. Verify those first.');
 const raw=Q(stock[baselineKey]??stock.openingMtr),used=methods.used(stock,payload),remaining=methods.balance(stock,payload);
 if(!Number.isFinite(raw)||!Number.isFinite(used)||!Number.isFinite(remaining)||Math.abs((raw-used)-(before-actual))>1e-5||Math.abs(remaining-(before-actual))>1e-5)throw Error('Stock balance changed; verify before closing');
 const shortage=Math.max(0,before-actual),log=Array.isArray(stock._stockManualLedger)?stock._stockManualLedger:[];
 const id='ROLL-CLOSE-'+String(cut._batchCutId||cut._redPenFingerprint||at)+'-'+String(cut._batchCutRow||cut._redPenRow||cut.workNo||'');
 if(log.some(x=>x.id===id)||log.some(x=>x.kind==='ROLL_SHORTAGE'&&x.after===0))throw Error('SRL already has a verified roll closure');
 const entry={id,kind:'ROLL_SHORTAGE',at,by,delta:-shortage,reason:'Verified physically empty roll after '+String(cut.workNo||'Cutting'),before:shortage,after:0,cuttingDate:date,workNo:String(cut.workNo||''),expectedBeforeMtr:before,actualUsedMtr:actual,shortageMtr:shortage};
 const next={...stock,[baselineKey]:used,status:'CLOSED',closeDate:date,_autoClosed:true,_stockManualOriginalBaselineMtr:stock._stockManualOriginalBaselineMtr??raw,_stockManualLedger:[...log,entry],_rollCloseV1:entry,updatedAt:at,updatedBy:by};
 // Mutate only after every precondition has passed.
 Object.assign(stock,next);cut._rollCloseV1={...entry,srlNo:stock.srlNo};cut._rollCloseRequested=true;
 return entry;
}
function report(payload){
 const rolls=Array.isArray(payload?.store)?payload.store:[],cuts=Array.isArray(payload?.cutting)?payload.cutting:[];
 const closed=rolls.filter(r=>r._rollCloseV1?.kind==='ROLL_SHORTAGE'&&N(r.status)==='CLOSED').map(r=>({srl:r.srlNo,quality:r.quality,party:r.supplier||r.party,billNo:r.billNo,workNo:r._rollCloseV1.workNo,date:r._rollCloseV1.cuttingDate,actual:r._rollCloseV1.actualUsedMtr,shortage:r._rollCloseV1.shortageMtr}));
 const waiting=cuts.filter(r=>r._rollCloseRequested===true&&!r._rollCloseV1).map(r=>({srl:r.srlNo,workNo:r.workNo,date:r.date}));
 return {closed,waiting,shortage:closed.reduce((n,r)=>n+(Number.isFinite(Number(r.shortage))?Number(r.shortage):0),0)};
}
root.CFM_ROLL_CLOSE={close,report};
if(typeof document==='undefined')return;
const el=(tag,txt)=>{const n=document.createElement(tag);n.textContent=txt??'';return n};
let box,last;
function mount(){
 if(box)return true;const anchor=document.getElementById('cfmFrontShortcuts');if(!anchor)return false;
 box=el('section');box.id='cfmRollCloseReport';box.style.cssText='margin:8px 12px;padding:10px 12px;background:white;border:1px solid #d8e3ed;border-radius:12px;color:#172b40';
 const head=el('h3','SRL Close & Shortage');head.style.margin='0 0 4px';const info=el('div','Checking Cloud…');info.id='cfmRollCloseInfo';info.style.fontSize='12px';
 const d=el('details'),s=el('summary','Roll-wise close / pending');s.style.marginTop='5px';const body=el('div');body.id='cfmRollCloseRows';body.style.cssText='overflow:auto;max-height:360px';d.append(s,body);d.ontoggle=paint;
 box.append(head,info,d);anchor.before(box);return true;
}
function paint(){if(!mount()||!last)return;box.querySelector('#cfmRollCloseInfo').textContent=last.closed.length+' verified CLOSE · '+last.shortage.toFixed(2)+' MTR shortage · '+last.waiting.length+' lines await verified MTR';const body=box.querySelector('#cfmRollCloseRows');if(!box.querySelector('details').open)return;body.replaceChildren();
 for(const r of last.closed){const line=el('p',[r.srl,r.quality,r.party,r.billNo?'Bill '+r.billNo:'',r.workNo,r.date,'Used '+Number(r.actual).toFixed(2)+' MTR','Short '+Number(r.shortage).toFixed(2)+' MTR','CLOSED'].filter(Boolean).join(' · '));line.style.color=Number(r.shortage)>0?'#a52323':'#166534';body.append(line)}
 for(const r of last.waiting)body.append(el('p',[r.srl,r.workNo,r.date,'Close marked — verify actual meter'].filter(Boolean).join(' · ')));
 if(!last.closed.length&&!last.waiting.length)body.append(el('p','No confirmed roll-close records yet. Old closed rolls are preserved unchanged.'));
}
root.addEventListener('cfm:pending-balances-updated',e=>{last=report(e.detail);paint()});
setInterval(()=>{if(!last&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload)last=report(cfmPendingBalanceSnapshot.payload);if(!box)paint();},5000);

})(typeof window==='undefined'?globalThis:window);

/* Guarded CFM internal record remark corrections. No counted quantities or document numbers are changed. */
(function(){
'use strict';
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const clean=x=>String(x??'').trim();
const setup={
 packing:{list:'packingSlips',id:'id',ref:'slipNo',field:'notes',label:'Packing Slip',max:400},
 accounts:{list:'accountsQtyRequests',id:'id',ref:'requestNo',field:'remark',label:'Bill / Challan Request',max:300},
 person:{list:'departmentWork',id:'cfmDailyEntryId',ref:'workNo',field:'remark',label:'Daily Person Work',max:200}
};
function match(payload,kind,id){
 const c=setup[kind],rows=Array.isArray(payload?.[c?.list])?payload[c.list]:[];
 const hits=id?rows.filter(x=>clean(x?.[c.id])===clean(id)):[];
 if(hits.length!==1)throw Error('Record missing or duplicated. Reload History before editing.');
 const row=hits[0];
 if(row.cancelledAt||row.voidedAt||row.archived||row.draft)throw Error('This is not an active saved record.');
 if(kind==='person'&&(row.reportOnly!==true||row.reconstructed))throw Error('Only saved Person Work entries can be corrected here.');
 return row;
}
function splitNote(kind,row){
 const c=setup[kind],raw=clean(row[c.field]);
 if(kind!=='person')return {prefix:'',note:raw};
 const wrapped=raw.match(/^(.+?: \d+(?: pcs)? done, total \d+\/\d+ (?:pcs|bags), pending \d+ (?:pcs|bags)\.)(?:\s+|$)/)||
  (/CHECK/.test(clean(row.process))?raw.match(/^(.+?: \d+ checked\.)(?:\s+|$)/):null);
 if(wrapped)return {prefix:wrapped[1],note:raw.slice(wrapped[1].length).trim()};
 if(row.cfmStageAutoRemarkV1||row.cfmFbdFingerPcsV1)throw Error('Automatic remark could not be separated safely. No edit made.');
 return {prefix:'',note:raw};
}
function apply(payload,kind,id,original,note,reason){
 const c=setup[kind],row=match(payload,kind,id);
 if(!same(row,original))throw Error('Another device changed this record. Reload and check before editing.');
 const old=splitNote(kind,row),remark=[old.prefix,clean(note)].filter(Boolean).join(' ');
 if(remark.length>c.max)throw Error('Remark is too long. Shorten the editable note.');
 if(remark===clean(row[c.field]))throw Error('No changes entered.');
 const why=clean(reason);
 if(why.length<3||why.length>200)throw Error('Enter a reason between 3 and 200 characters.');
 const earlier=Array.isArray(row.cfmRemarkHistoryV1)?row.cfmRemarkHistoryV1:[];
 const audit={at:new Date().toISOString(),before:row[c.field]??'',after:remark,reason:why};
 const next={...row,[c.field]:remark,cfmRemarkHistoryV1:[...earlier,audit]};
 return {next,payload:{...payload,[c.list]:payload[c.list].map(x=>x===row?next:x)}};
}
let busy=false;
async function open(kind,id,refresh){
 if(busy||!setup[kind])return;
 busy=true;let locked=false;
 try{
  const initial=await cloudFetch();
  if(!validState(initial?.payload))throw Error('Cloud is unavailable. No changes made.');
  const row=match(initial.payload,kind,id),c=setup[kind],old=splitNote(kind,row),ref=clean(row[c.ref]);
  const note=window.prompt('Edit remark only · '+c.label+' '+ref+(old.prefix?'\nAutomatic count stays unchanged.':''),old.note);
  if(note===null)return;
  if(clean(note)===old.note)return;
  const reason=window.prompt('Reason for correction:','');if(reason===null)return;
  if(clean(reason).length<3||clean(reason).length>200)throw Error('Enter a reason between 3 and 200 characters.');
  if(!window.confirm('Save the remark correction for '+ref+'? Quantities and document numbers will not change. Old printed or shared copies will not change.'))return;
  if(cloudBusy||cloudDirty)throw Error('Wait for Cloud Sync, then try again. No edit made.');
  cloudBusy=true;locked=true;
  const live=await cloudFetch(),base=Number(live?.version);
  if(!validState(live?.payload)||!Number.isSafeInteger(base)||cloudDirty)throw Error('Live Cloud could not be verified. No edit made.');
  const change=apply(live.payload,kind,id,row,note,reason);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
  let failure;
  try{
   const res=await fetch(CLOUD_URL+'/rest/v1/cfm_shared_state?id=eq.main&version=eq.'+base,{
    method:'PATCH',signal:controller.signal,headers:{...cloudHeaders(),Prefer:'return=representation','x-cfm-base-version':String(base)},
    body:JSON.stringify({payload:change.payload,version:base+1,updated_at:new Date().toISOString()})});
   if(!res.ok)throw Error('HTTP '+res.status);
  }catch(e){failure=e;}finally{clearTimeout(timer);}
  const read=await cloudFetch(),verified=match(read?.payload,kind,id);
  if(!same(verified,change.next))throw Error('Edit not verified. Refresh before retrying.'+(failure?' '+failure.message:''));
  window.alert('Remark corrected and verified in Cloud.');
  await refresh?.(read);
  try{if(!cloudDirty)setTimeout(()=>cloudPoll(),0);}catch(_){}
 }catch(e){window.alert(e.message||'Correction could not be verified.');}
 finally{if(locked)cloudBusy=false;busy=false;}
}
window.CFM_RECORD_EDIT_V1={open,apply,splitNote};
})();
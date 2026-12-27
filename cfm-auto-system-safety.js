/* Read-only safety status: existing backup, sync and guarded correction tools.
 * This view never invokes saves, backup restore, or cloud mutation automatically.
 * A read receipt is not proof that every device is synced or an owner is authenticated. */
(function(root){
'use strict';
const rows=x=>Array.isArray(x)?x:[];
const count=x=>Array.isArray(x)?x.length:x&&typeof x==='object'?Object.keys(x).length:null;
function receipt(snapshot,readAt=Date.now(),error=''){
 const n=Number(snapshot?.version);
 const valid=snapshot?.version!=null&&Number.isSafeInteger(n)&&n>=0&&['pending','cutting','store'].every(k=>Array.isArray(snapshot?.payload?.[k]));
 return {version:valid?n:null,updatedAt:valid&&Number.isFinite(Date.parse(snapshot.updated_at))?snapshot.updated_at:null,
  readAt:valid&&Number.isFinite(readAt)?readAt:null,verified:valid&&!error,error:!!error};
}
function audit(payload){
 if(!payload||typeof payload!=='object')return null;
 const work=rows(payload.pending),remarkSources=['packingSlips','accountsQtyRequests','departmentWork'];
 let remarks=0,remarkAvailable=remarkSources.every(k=>Array.isArray(payload[k]));
 for(const key of remarkSources)for(const row of rows(payload[key]))remarks+=rows(row?.cfmRemarkHistoryV1).length;
 const refs=rows(payload.packingSlipDeletedRefs),ids=rows(payload.packingSlipDeletedIds);
 const deletionRefs=Array.isArray(payload.packingSlipDeletedRefs)||Array.isArray(payload.packingSlipDeletedIds)?Math.max(refs.length,new Set(ids.filter(x=>String(x??'').trim()).map(String)).size):null;
 return {workCorrections:count(payload.workOrderCorrectionAudit),pendingAudit:count(payload.pendingWorkAudit),
  personAudit:count(payload.personWorkAudit),remarkChanges:remarkAvailable?remarks:null,packingDeletionRefs:deletionRefs,
  archivedWork:Array.isArray(payload.pending)?work.filter(x=>x?.archived===true||String(x?.status??'').trim().toUpperCase()==='ARCHIVED').length:null,
  rollClosures:Array.isArray(payload.store)?payload.store.filter(x=>x?._rollCloseV1).length:null};
}
function backupMeta(keys,available=true){
 if(!available||!Array.isArray(keys))return {known:false,count:null,latest:null};
 const valid=keys.filter(x=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&Number.isFinite(new Date(x).getTime()));
 return {known:true,count:valid.length,latest:valid.length?Math.max(...valid):null,onlyLocal:true};
}
root.CFM_AUTO_SYSTEM_SAFETY={receipt,audit,backupMeta};
if(typeof document==='undefined')return;
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e};
const nf=new Intl.NumberFormat('en-IN');
const dt=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const when=n=>Number.isFinite(n)?dt.format(new Date(n))+' IST':'—';
const fmt=n=>n==null?'Not recorded':nf.format(n);
let box,last=null,backup=backupMeta(null,false),lastBackupCheck=0,checking=false,sig='';
async function checkBackup(){
 if(checking||Date.now()-lastBackupCheck<60000)return;
 checking=true;lastBackupCheck=Date.now();
 try{
  // Existing parent backup-safe.js owns this database; don't create/upgrade it.
  const idb=root.parent.indexedDB;if(!idb||typeof idb.databases!=='function')throw Error('Read-only backup metadata unavailable');
  const databases=await idb.databases();
  if(!databases.some(d=>d.name==='cfm-auto-backups-v2')){backup=backupMeta([],true);return;}
  const keys=await new Promise((resolve,reject)=>{
   const req=idb.open('cfm-auto-backups-v2');
   req.onupgradeneeded=()=>{req.transaction.abort();reject(Error('Backup database not available'));};
   req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Backup database busy'));
   req.onsuccess=()=>{const db=req.result;try{const tx=db.transaction('history','readonly'),q=tx.objectStore('history').getAllKeys();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);tx.oncomplete=()=>db.close();tx.onabort=()=>{db.close();reject(tx.error)};}catch(e){db.close();reject(e)}};
  });
  backup=backupMeta(keys,true);
 }catch(_){backup=backupMeta(null,false)}
 finally{checking=false;paint()}
}
function mount(){
 if(box)return true;
 const anchor=document.getElementById('cfmFrontShortcuts');if(!anchor)return false;
 box=el('section');box.id='cfmAutoSystemSafety';box.style.cssText='margin:8px 12px;padding:10px 12px;background:#fff;border:1px solid #d8e3ed;border-radius:12px;color:#172b40';
 const title=el('h3','Backup, Sync & Safety');title.style.margin='0 0 4px';
 const status=el('p','Waiting for verified Cloud…');status.id='cfmSafetyReadStatus';status.style.cssText='font-size:12px;margin:5px 0';
 const back=el('p','Checking device backup history…');back.id='cfmSafetyReadBackup';back.style.cssText='font-size:12px;margin:5px 0';
 const d=el('details'),summary=el('summary','Existing audit and protected controls');d.append(summary);
 const facts=el('div');facts.id='cfmSafetyReadAudit';facts.style.cssText='font-size:12px;margin:7px 0';d.append(facts);
 const note=el('p','Guarded actions require confirmation and some keep an audit. Separate owner-only authorization has not been verified; shared access is not owner-only security. Cloud read does not prove every phone has synced.');note.style.cssText='font-size:11px;color:#92530e;margin:7px 0';d.append(note);
 const controls=el('div');controls.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
 for(const [label,action] of [['Backup / Restore tools',()=>{const b=document.querySelector('[data-front-shortcut="backup"]');if(b){b.click();return}if(typeof root.showView==='function')root.showView('backup');else status.textContent='Open More Tools → Backup.'}],['Safe Sync Check',()=>{if(root.CFM_SYNC_REVIEW_V427?.open)root.CFM_SYNC_REVIEW_V427.open();else status.textContent='Safe Sync Check unavailable.'}],['Protected Edit / Archive',()=>{if(root.CFM_WO_CORRECT_V413?.open)root.CFM_WO_CORRECT_V413.open();else status.textContent='Protected Work Order editor unavailable.'}]]){
  const b=el('button',label);b.type='button';b.className='btn btn-sm';b.onclick=action;controls.append(b);
 }
 d.append(controls);box.append(title,status,back,d);anchor.before(box);return true;
}
function paint(){
 if(!mount())return;
 const snap=typeof cfmPendingBalanceSnapshot!=='undefined'?cfmPendingBalanceSnapshot:null;
 const error=typeof cfmPendingCloudError!=='undefined'?cfmPendingCloudError:'';
 const at=last?.readAt||null;
 const r=receipt(snap,at,error), badge=document.getElementById('cloudSyncBadge'), dirty=typeof cloudDirty!=='undefined'&&cloudDirty===true;
 const busy=typeof cloudBusy!=='undefined'&&cloudBusy===true,ready=typeof cloudReady!=='undefined'&&cloudReady===true;
 const fresh=r.verified&&Number.isFinite(at)&&Date.now()-at<=120000;
 const sync=dirty?'Local edits waiting':busy?'Sync in progress':!ready?'Device sync not confirmed':typeof cloudVersion!=='undefined'&&r.version!==Number(cloudVersion)?'Device / verified Cloud version differ':'Check actual device sync status';
 const stateText=(r.version!=null?'Cloud v'+r.version+' · '+(fresh?'verified read '+when(at):'last read '+when(at)+' (not current)'):'Cloud snapshot not verified')+' · '+sync+(badge?.textContent?.trim()?' · '+badge.textContent.trim():'');
 const backupText=backup.known?(backup.count?'Local snapshot records: '+backup.count+' · latest '+when(backup.latest):'No local recovery points found on this browser'):'Device backup history could not be verified';
 const a=last?.audit??null, fingerprint=JSON.stringify([stateText,backupText,a]);
 if(sig===fingerprint)return;sig=fingerprint;
 box.querySelector('#cfmSafetyReadStatus').textContent=stateText;
 box.querySelector('#cfmSafetyReadBackup').textContent=backupText+' · device only; contents and restore not tested.';
 const content=box.querySelector('#cfmSafetyReadAudit');content.replaceChildren();
 if(!a){content.textContent='Cloud audit not verified.';return}
 for(const [label,n] of [['Work Order correction audit',a.workCorrections],['Pending audit records',a.pendingAudit],['Person work audit records',a.personAudit],['Remark edit events',a.remarkChanges],['Packing Slip deletion references',a.packingDeletionRefs],['Archived WOs',a.archivedWork],['SRL close audit records',a.rollClosures]])content.append(el('div',label+': '+fmt(n)));
 content.append(el('small','Separate record types; do not sum as unique edits. Some older actions may not have an audit.'));
}
function accept(payload){last={readAt:Date.now(),audit:audit(payload)};paint()}
root.addEventListener('cfm:pending-balances-updated',e=>accept(e.detail));
setInterval(()=>{if(mount()){if(!last&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload)last={readAt:typeof cfmPendingLastChecked!=='undefined'?cfmPendingLastChecked:null,audit:audit(cfmPendingBalanceSnapshot.payload)};paint();if(!document.hidden)void checkBackup()}},5000);
})(typeof window==='undefined'?globalThis:window);

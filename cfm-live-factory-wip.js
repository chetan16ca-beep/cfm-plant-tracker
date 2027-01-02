/* Read-only Factory WIP. Reuses verified Cloud pending snapshot; never writes data. */
(function(root){
'use strict';
const N=v=>String(v??'').trim().toUpperCase(), T=v=>String(v??'').trim();
const key=v=>N(v).replace(/^CFM[ /-]*(?=\d+$)/,'');
const qty=v=>(typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v.trim()))&&Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):null;
const stages=['cut','stitch','pack','ready','sent','unknown'];
const full=new Set(['COMPLETE STITCHING (FULL PIECES)','FULL STITCH','FULL STITCHING','COMPLETE CF BAG — ONE STITCHING PERSON']);
const removed=new Set(['ARCHIVED','DELETED','CANCELLED','CANCELED','VOID','VOIDED','DRAFT']);
function build(payload, balances=root.CFM_PENDING_BALANCES){
 if(!Array.isArray(payload?.departmentWork))throw Error('Daily Person Work history unavailable');
 const orders=(root.CFM_VERIFIED_AUTO_DATA?.balances(payload)||balances.assess(payload)), people=new Map(), ids=new Map(), rows=[], owners=new Map();
 for(const [o] of orders){const k=key(o.workNo);if(owners.has(k))owners.set(k,null);else owners.set(k,o);}
 const get=(k)=>{if(!people.has(k))people.set(k,{stitch:0,pack:0,seen:{},bad:{},notes:[]});return people.get(k)};
 for(const p of payload.departmentWork){
  if(!p||p.reconstructed===true||p.archived||p.deleted||removed.has(N(p.status))||!key(p.workNo))continue;
  const proc=N(p.process),stage=proc==='STITCHING'?'stitch':proc==='PACKING'?'pack':null;
  if(!stage)continue;
  const k=key(p.workNo),v=get(k),step=N(p.subDepartment),n=qty(p.doneQty);
  // Component operations (finger PCS, barrel, pipe, DIA, layer, etc.) are never full bags.
  if(p.cfmFbdFingerPcsV1||stage==='stitch'&&step&&!full.has(step)){v.notes.push('Component work excluded from bag count');continue;}
  if(n===0)continue;
  // Existing explicit full stitch / packing handoff records only. Report-only
  // entries without an explicit complete-piece quantity can overlap other work.
  const valid=p.reportOnly===true&&p.employeeDashboardV1===true&&
   /^CFM-DW-[A-Za-z0-9-]{10,100}$/.test(T(p.cfmDailyEntryId))&&
   (stage==='stitch'?full.has(step):p.cfmPlanCountV1===true||p.cfmStageAutoRemarkV1===true);
  const o=owners.get(k),target=qty(p.givenQty);
  if(!valid||n===null||!o||(p.party&&o.party&&N(p.party)!==N(o.party))||(p.poNo&&o.poNo&&N(p.poNo)!==N(o.poNo))||(target!==null&&target!==qty(o.orderQty))){v.bad[stage]=true;continue;}
  const id=p.cfmDailyEntryId,signature=JSON.stringify([k,stage,n,N(p.person),p.date,T(p.party),T(p.poNo),qty(p.givenQty)]);
  if(ids.has(id)){const old=ids.get(id);if(old.signature!==signature){get(old.k).bad[old.stage]=true;v.bad[stage]=true;}continue;}
  ids.set(id,{signature,k,stage});
  v.seen[stage]=true;
  v[stage]+=n;
  if(!Number.isSafeInteger(v[stage]))v.bad[stage]=true;
 }
 for(const [o,b] of orders){
  if(b.excluded||o.isDummy===true||['755','756'].includes(key(o.workNo)))continue;
  // Closed historical orders are not current factory WIP.
  if(b.shipped)continue;
  const q=qty(o.orderQty),sent=qty(b.sent),v=get(key(o.workNo));
  const row={wo:T(o.workNo),party:T(o.party),product:T(o.description),order:q,pending:null,
   cut:null,stitch:null,pack:null,ready:null,sent:null,unknown:null,notes:[]};
  rows.push(row);
  if(b.dispatchReview||q===null||q===0||sent===null||sent>q){row.notes.push(b.dispatchReview||'Order / dispatch quantity not verified');continue;}
  row.sent=sent;row.pending=q-sent;
  const cut=b.cutting!==null&&!b.cutReview?qty(q-b.cutting):(!b.cutReview&&!o.cutEntryPending&&qty(o.cutQty)===q?q:null);
  if(cut===null||cut<sent||o._photoCuttingQtyReview){row.unknown=row.pending;row.notes.push(b.cutReview||'Cut quantity not verified');continue;}
  row.cut=q-cut;
  let stitch=v.seen.stitch&&!v.bad.stitch?v.stitch:null,pack=v.seen.pack&&!v.bad.pack?v.pack:null;
  // Saved shipment proves those units passed the packing stage, but does not
  // prove any remaining bag is complete. Missing quantities are not zeroes.
  if(cut===sent){if(stitch===null&&!v.bad.stitch)stitch=sent;if(pack===null&&!v.bad.pack)pack=sent;}
  // An explicitly counted full downstream stage can establish equality only
  // where both upper and lower bounds agree.
  if(stitch===null&&pack===cut&&!v.bad.stitch)stitch=cut;
  if(pack===null&&stitch===sent&&!v.bad.pack)pack=sent;
  if(stitch!==null&&(stitch<sent||stitch>cut)||pack!==null&&(pack<sent||pack>cut)||stitch!==null&&pack!==null&&pack>stitch){
   row.unknown=cut-sent;row.notes.push('Saved stage totals disagree; remaining work not placed');continue;
  }
  if(stitch!==null)row.stitch=cut-stitch;
  if(stitch!==null&&pack!==null)row.pack=stitch-pack;
  if(pack!==null)row.ready=pack-sent;
  row.unknown=row.pending-[row.cut,row.stitch,row.pack,row.ready].reduce((a,n)=>a+(n??0),0);
  if(v.bad.stitch||v.bad.pack||row.unknown>0||row.stitch===null||row.pack===null||row.ready===null)row.notes.push('Complete-piece stage history incomplete or overlapping');
  if(v.notes.length)row.notes.push(v.notes[0]);
 }
 // One row per normalized WO. Duplicate keys are already flagged by verified pending balances.
 return rows;
}
function summarize(rows){
 const out={active:rows.length,review:0,unverifiedOrders:0,pending:0,...Object.fromEntries(stages.map(k=>[k,0]))};
 for(const r of rows){if(r.pending===null)out.unverifiedOrders++;else out.pending+=r.pending;if(r.pending===null||r.unknown>0||r.notes.some(v=>!v.startsWith('Component work')))out.review++;for(const k of stages)out[k]+=r[k]??0;}
 return out;
}
root.CFM_LIVE_FACTORY_WIP={build,summarize};
if(typeof document==='undefined')return;
const labels={cut:'Cutting baki',stitch:'Cut ready · Stitching baki',pack:'Stitched · Packing baki',ready:'Packed · Dispatch baki',sent:'Dispatched (open WOs)',unknown:'Stage verify'};
const shades={cut:'#b91c1c',stitch:'#b45309',pack:'#9a6700',ready:'#1d4ed8',sent:'#15803d',unknown:'#64748b'};
const nf=new Intl.NumberFormat('en-IN');
let last=null,lastPayload=null,checked=0,box=null,active='all',query='',askTime=0;
function el(tag,txt){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;return e}
function mount(){
 if(box)return true;
 const anchor=document.getElementById('cfmFrontShortcuts');if(!anchor)return false;
 box=el('section');box.id='cfmLiveFactoryWip';box.style.cssText='margin:8px 12px;padding:12px;border:1px solid #d8e3ed;background:white;border-radius:12px;color:#172b40';
 const h=el('h3','Live Factory WIP');h.style.margin='0 0 4px';
 const sub=el('small','Automatic · No extra entry · Cloud records');sub.style.color='#475569';
 const status=el('div','Checking verified Cloud…');status.id='cfmWipStatus';status.style.cssText='font-size:12px;margin:7px 0';
 const grid=el('div');grid.id='cfmWipGrid';grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:7px';
 const d=el('details'),s=el('summary','WO-wise balance');d.id='cfmWipDetails';d.style.marginTop='9px';d.append(s);
 const inp=el('input');inp.type='search';inp.placeholder='Search WO / party / product';inp.style.cssText='width:100%;box-sizing:border-box;margin:8px 0;padding:8px;border:1px solid #aabacb;border-radius:6px';inp.oninput=()=>{query=inp.value.toLowerCase().trim();paintRows()};
 const list=el('div');list.id='cfmWipRows';list.style.cssText='overflow:auto;max-height:440px';d.append(inp,list);
 box.append(h,sub,status,grid,d);const front=anchor.closest('#cfmFinalFront'),title=front?.querySelector('.cfmHomeTitle'),strip=front?.querySelector('.cfmDeptFrontStatus');if(title&&strip){title.after(strip,box,anchor);}else anchor.before(box);d.ontoggle=()=>{if(d.open)paintRows()};return true;
}
function paintRows(){
 if(!box||!last||!box.querySelector('details').open)return;
 const div=box.querySelector('#cfmWipRows');div.replaceChildren();
 const table=el('table');table.style.cssText='border-collapse:collapse;min-width:730px;width:100%;font-size:12px';
 const header=el('tr');for(const title of ['WO / Party','Product','Order','Pending','Cut baki','Stitch baki','Pack baki','Ready','Sent','Verify','Note']){const th=el('th',title);th.style.cssText='padding:7px;background:#edf4fa;text-align:left;position:sticky;top:0';header.append(th)}table.append(header);
 const rows=last.filter(r=>(!query||[r.wo,r.party,r.product].join(' ').toLowerCase().includes(query))&&(active==='all'||active==='unknown'?(active==='all'||r.unknown>0||r.pending===null||r.notes.some(v=>!v.startsWith('Component work'))):r[active]>0));
 for(const r of rows){const tr=el('tr');for(const val of [r.wo+' · '+r.party,r.product,r.order,r.pending,r.cut,r.stitch,r.pack,r.ready,r.sent,r.unknown,r.notes.join(' · ')]){const td=el('td',val===null?'—':typeof val==='number'?nf.format(val):val);td.style.cssText='padding:6px;border-bottom:1px solid #e2e8f0';tr.append(td)}table.append(tr)}
 div.append(rows.length?table:el('p','No matching Work Orders'));
}
function paint(){
 if(!mount()||!last)return;
 const sum=summarize(last),grid=box.querySelector('#cfmWipGrid');grid.replaceChildren();
 for(const k of stages){const b=el('button');b.type='button';b.style.cssText='text-align:left;padding:8px;border:1px solid #dbe4ed;border-left:4px solid '+shades[k]+';border-radius:8px;background:#f8fafc;color:'+shades[k];const t=el('small',labels[k]),n=el('strong',nf.format(sum[k])+(sum[k]===0&&sum.review&&['stitch','pack','ready'].includes(k)?' verified':' Nos'));n.style.cssText='display:block;font-size:21px';b.append(t,n);b.onclick=()=>{active=active===k?'all':k;box.querySelector('details').open=true;paintRows()};grid.append(b);}
 updateStatus();paintRows();
}
function updateStatus(){
 if(!box||!last)return;
 const sum=summarize(last),stale=!navigator.onLine||Date.now()-checked>90000||(typeof cfmPendingCloudError!=='undefined'&&cfmPendingCloudError);
 box.querySelector('#cfmWipStatus').textContent=(stale?'Last verified snapshot · ':'Verified Cloud · ')+nf.format(sum.active)+' open WO · '+nf.format(sum.pending)+' confirmed pending Nos · '+sum.review+' WO need review'+(sum.unverifiedOrders?' · '+sum.unverifiedOrders+' pending totals unverified':'')+' · '+new Date(checked).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'});
}
function accept(payload){
 if(last&&lastPayload===payload){checked=Date.now();updateStatus();return}
 try{last=build(payload);lastPayload=payload;checked=Date.now();paint()}catch(_){last=null;checked=0;if(mount()){box.querySelector('#cfmWipGrid').replaceChildren();box.querySelector('#cfmWipRows').replaceChildren();box.querySelector('#cfmWipStatus').textContent='Cloud history unavailable; quantities not verified';}}
}
root.addEventListener('cfm:pending-balances-updated',e=>accept(e.detail));
const tick=()=>{
 if(!mount())return;
 if(!last&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload)accept(cfmPendingBalanceSnapshot.payload);
 updateStatus();
 if(!document.hidden&&navigator.onLine&&document.getElementById('view-dashboard')?.classList.contains('active')&&Date.now()-checked>60000&&Date.now()-askTime>60000){askTime=Date.now();root.cfmPendingVerifyCloud?.();}
};
setInterval(tick,5000);tick();
})(typeof window==='undefined'?globalThis:window);

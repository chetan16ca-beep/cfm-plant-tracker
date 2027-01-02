/* Automatic production reports from the same verified snapshot. No writes or fetches. */
(function(root){
'use strict';
const T=x=>String(x??'').trim(),N=x=>T(x).toUpperCase(),A=x=>Array.isArray(x)?x:[],K=x=>N(x).replace(/^CFM[ /-]*(?=\d+$)/,'').replace(/^0+(?=\d+$)/,'');
const integer=x=>T(x)!==''&&Number.isSafeInteger(Number(x))&&Number(x)>=0?Number(x):null;
const meter=x=>T(x)!==''&&Number.isFinite(Number(x))&&Number(x)>=0?Number(x):null;
const removed=new Set(['ARCHIVED','DELETED','CANCELLED','CANCELED','VOID','VOIDED','DRAFT','PREVIEW']);
const alive=x=>x&&typeof x==='object'&&!x.archived&&!x.deleted&&!x.cancelled&&!x.canceled&&!x.voided&&!x.draft&&!removed.has(N(x.status));
function date(x){
 const s=T(x); if(/^\d{4}-\d{2}-\d{2}$/.test(s)){const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:''}
 if(!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(s)||!Number.isFinite(Date.parse(s)))return '';
 return new Date(Date.parse(s)+19800000).toISOString().slice(0,10);
}
const today=()=>date(new Date().toISOString());
const group=(m,k,x)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(x)};
const dated=(x,...keys)=>{for(const k of keys){const d=date(x[k]);if(d)return d}return ''};
function cuttingAudit(payload){
 const b=new Map(),f=new Map(),p=new Map(),flags=new Map(),rows=A(payload.cutting).filter(alive);
 const warn=(r,s)=>{if(!flags.has(r))flags.set(r,new Set());flags.get(r).add(s)};
 for(const r of rows){
  const id=T(r._batchCutId),idx=integer(r._batchCutRow),finger=T(r._batchCutFingerprint);
  if(id){if(!idx)warn(r,'Batch line ID missing');else group(b,id+'|'+idx,r);if(finger)group(f,finger,r)}
  if(T(r._photoRowId))group(p,T(r._photoRowId),r);
 }
 for(const m of [b,p])for(const records of m.values())if(records.length>1)for(const r of records)warn(r,'Duplicate saved line ID');
 for(const records of f.values())if(new Set(records.map(r=>T(r._batchCutId))).size>1)for(const r of records)warn(r,'Identical batch fingerprint with conflicting batch IDs');
 return rows.map(r=>{
  const issues=[...(flags.get(r)||[])], photo=!!(r._photoRowId||r._redPenFingerprint||/PHOTO|RED PEN/.test(N(r.entryType))),qty=integer(r.cutQty),actual=meter(r._redPenUsedMtr??r._physicalUsedMeters??r.usedMtr);
  if(r._redPenPendingStock||r._photoReviewPending||r._photoSRLReviewRequired||r._physicalRollBalanceUnverified)issues.push('Actual meter / photo / SRL verification pending');
  if(qty===null)issues.push('Cutting qty unavailable');
  const verified=actual!==null&&r._redPenPendingStock!==true&&r._redPenVerified===true&&r._trackSrl===true&&N(r._stockCalcMode)==='PHYSICAL_METER_OPERATOR_VERIFIED'&&!r._stockUsageEstimated&&!r._physicalRollBalanceUnverified;
  const kind=r._autoPendingLinked===true&&!r._photoQtyIsPartPieces&&N(r._cutQtyUnit)!=='PIECES'?'Bag qty':N(r._cutQtyUnit)==='PIECES'||r._photoQtyIsPartPieces===true||!!r._redPenPart||!!r._photoPart?'Part PCS':'Unit review';
  if(kind==='Unit review')issues.push('Quantity unit not verified');
  return {r,wo:T(r.workNo),date:dated(r,'date','cutDate'),qty,kind,actual:verified?actual:null,issues,saved:!issues.length,duplicate:issues.some(x=>/Duplicate|conflicting batch/.test(x)),source:photo?'Photo reference saved':r._batchCutId?'Saved batch; photo unknown':'Saved register; photo unknown'};
 });
}
function assess(payload,day=today(),deps=root){
 if(!Array.isArray(payload?.pending)||!Array.isArray(payload?.cutting)||!Array.isArray(payload?.departmentWork)||!Array.isArray(payload?.packingSlips))throw Error('Incomplete live Cloud snapshot');
 const matches=d=>!!d&&(/^\d{4}-\d{2}$/.test(day)?d.startsWith(day+'-'):d===day);
 const valid=(root.CFM_VERIFIED_AUTO_DATA?.balances(payload)||deps.CFM_PENDING_BALANCES.assess(payload)),wip=deps.CFM_LIVE_FACTORY_WIP.build(payload,deps.CFM_PENDING_BALANCES),wips=deps.CFM_LIVE_FACTORY_WIP.summarize(wip),audit=cuttingAudit(payload),orders=new Map(),exceptions=[],active=[...valid].filter(([o,b])=>!b.excluded&&!o.isDummy&&!['755','756'].includes(K(o.workNo)));
 const issue=(wo,kind,note)=>exceptions.push({wo:T(wo)||'—',kind,note:T(note)});
 const current=new Set(active.filter(([_,b])=>b.dispatchOpen||b.cutOpen||b.dispatchReview||b.cutReview).map(([o])=>K(o.workNo)));
 const recovery=root.CFM_MEASUREMENT_RECOVERY,approval=recovery?.directory(payload.pending);
 for(const [o,b] of active){
  group(orders,K(o.workNo),{o,b});
  if(b.dispatchReview)issue(o.workNo,'Dispatch',b.dispatchReview);
  if(b.cutReview)issue(o.workNo,'Cutting',b.cutReview);
  if(b.cutOpen&&(!Array.isArray(o.cuttingTargetSizes)||!o.cuttingTargetSizes.length||N(o.measurementStatus)==='VERIFY')&&recovery?.recover(o,payload.pending,approval)?.kind!=='recovered')issue(o.workNo,'Measurement','Approved target not available / verification required');
 }
 for(const r of wip)for(const note of r.notes||[])if(!note.startsWith('Component work'))issue(r.wo,'Stage',note);
 let oldIssueCount=0;for(const r of audit)for(const note of r.issues){if(current.has(K(r.wo))||matches(r.date))issue(r.wo,'Cutting record',note);else oldIssueCount++;}
 const dayOrders=active.filter(([o])=>matches(dated(o,'orderDate'))),undatedOrders=active.filter(([o])=>!date(o.orderDate)).length;
 const newOrders={count:dayOrders.length,qty:0,review:0,undated:undatedOrders};
 for(const [o] of dayOrders){const n=integer(o.orderQty);if(n===null||orders.get(K(o.workNo))?.length!==1)newOrders.review++;else newOrders.qty+=n}
 const cuts={bag:0,part:0,actualMtr:0,rows:0,review:0,unverifiedMtr:0,undated:audit.filter(x=>!x.date).length};
 const dayCuts=audit.filter(r=>matches(r.date));
 const bagTotals=new Map(),bagBad=new Set();for(const r of audit)if(r.kind==='Bag qty'&&!r.r.wastage){if(r.duplicate||r.qty===null)bagBad.add(K(r.wo));else bagTotals.set(K(r.wo),(bagTotals.get(K(r.wo))||0)+r.qty)}
 for(const r of dayCuts){cuts.rows++;if(r.duplicate){cuts.review++;continue}if(r.r.wastage){cuts.review++;continue}if(r.actual!==null)cuts.actualMtr+=r.actual;else cuts.unverifiedMtr++;
  if(r.qty!==null){if(r.kind==='Part PCS')cuts.part+=r.qty;else if(r.kind==='Bag qty'){const own=orders.get(K(r.wo));if(own?.length===1&&integer(own[0].o.cutQty)!==null&&!bagBad.has(K(r.wo))&&bagTotals.get(K(r.wo))<=integer(own[0].o.cutQty))cuts.bag+=r.qty;else cuts.review++}}
  if(r.issues.length)cuts.review++;
 }
 const people={entries:0,review:0,undated:0,groups:[]},pg=new Map(),ids=new Map();
 for(const r of A(payload.departmentWork).filter(alive).filter(r=>!r.reconstructed)){
  const d=dated(r,'date','workDate');if(!d){people.undated++;continue}
  if(r.cfmDailyEntryId)group(ids,T(r.cfmDailyEntryId),r);
  if(!matches(d))continue;people.entries++;
 }
 for(const r of A(payload.departmentWork).filter(alive).filter(r=>!r.reconstructed&&matches(dated(r,'date','workDate')))){
  const n=integer(r.doneQty),id=T(r.cfmDailyEntryId),own=orders.get(K(r.workNo));
  if(n===null||!id||ids.get(id)?.length!==1||r.reportOnly!==true||r.employeeDashboardV1!==true||own?.length!==1||(r.party&&N(r.party)!==N(own[0].o.party))){people.review++;continue}
  const step=N(r.subDepartment),stage=N(r.process),unit=r.cfmFbdFingerPcsV1?'Finger PCS':stage==='STITCHING'&&['COMPLETE STITCHING (FULL PIECES)','FULL STITCH','FULL STITCHING','COMPLETE CF BAG — ONE STITCHING PERSON'].includes(step)?'Full stitch recorded':stage==='PACKING'&&(r.cfmPlanCountV1===true||r.cfmStageAutoRemarkV1===true)?'Pack record qty':'Recorded operation qty (not bag total)';
  const k=[T(r.person)||'Unknown',stage,step,unit].join('|');const x=pg.get(k)||{person:T(r.person)||'Unknown',stage,step,unit,qty:0};x.qty+=n;pg.set(k,x);
 }people.groups=[...pg.values()];
 const slips=A(payload.packingSlips).filter(alive),doc=new Map(),idmap=new Map(),ship={slips:0,qty:0,review:0,noWO:0,undated:0};
 for(const s of slips){if(T(s.slipNo))group(doc,N(s.slipNo),s);if(T(s.id))group(idmap,N(s.id),s)}
 for(const s of slips){const d=dated(s,'createdAt','date');if(!d){ship.undated++;continue}if(!matches(d))continue;ship.slips++;
  if(!T(s.slipNo)||/PREVIEW|ASSIGNED ON SAVE/i.test(T(s.slipNo))||doc.get(N(s.slipNo))?.length!==1||(s.id&&idmap.get(N(s.id))?.length!==1)){ship.review++;continue}
  const items=A(s.items).length?s.items:[s];
  for(const x of items){const own=orders.get(K(x.workNo)),n=integer(x.qty??x.thisDispatched);if(x.manualNoWO||/NOT ISSUED|NO WORK ORDER/.test(N(x.workNo))){ship.noWO++;continue}
   if(n===null||own?.length!==1||own[0].b.dispatchReview||own[0].b.sent==null||own[0].b.sent<n||items.filter(z=>K(z.workNo)===K(x.workNo)).length!==1){ship.review++;continue}
   ship.qty+=n;
  }
 }
 let stock=null;try{const r=(root.CFM_VERIFIED_AUTO_DATA?.stock(payload)||deps.CFM_LIVE_STOCK_DASH.readRows(payload)),open=r.filter(x=>x.included&&x.qty>0&&x.badge!=='review');stock={rolls:open.length,measured:open.filter(x=>x.badge==='measured').reduce((s,x)=>s+x.qty,0),estimated:open.filter(x=>x.badge!=='measured').reduce((s,x)=>s+x.qty,0),review:r.filter(x=>x.badge==='review').length}}catch{}
 const paper=dayCuts.map(x=>({wo:x.wo,source:x.source,status:x.duplicate?'Duplicate / conflict':x.issues.length?'Needs review':'Saved entry',unit:x.kind,qty:x.qty,actual:x.actual,note:x.issues.join(' · ')}));
 const dedup=[...new Map(exceptions.map(x=>[JSON.stringify(x),x])).values()];
 return {day,newOrders,cuts,people,ship,stock,paper,exceptions:dedup,oldIssueCount,wip,wips,cost:{available:false,reason:'Exact actual cloth rates, labour, consumables and overhead are not in this verified Cloud snapshot. Use existing separate costing / QC records; no automatic rate assumed.'}};
}
root.CFM_AUTO_PRODUCTION_VIEWS={assess,cuttingAudit,date};
if(typeof document==='undefined')return;
let payload=null,checked=0,box=null,day=today(),report=null;
const el=(tag,txt)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;return e};
const fm=x=>x===null||x===undefined?'—':typeof x==='number'?new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(x):x;
function table(headers,rows){const w=el('div');w.style.cssText='overflow:auto;max-height:350px';const t=el('table');t.style.cssText='width:100%;border-collapse:collapse;font-size:12px';const tr=el('tr');for(const name of headers){const h=el('th',name);h.style.cssText='padding:6px;background:#e6eef3;text-align:left;white-space:nowrap';tr.append(h)}t.append(tr);for(const row of rows){const tr=el('tr');for(const val of row){const td=el('td',fm(val));td.style.cssText='padding:6px;border-bottom:1px solid #dce4eb';tr.append(td)}t.append(tr)}w.append(t);return w}
function mount(){
 if(box?.isConnected)return true;const anchor=document.getElementById('cfmFrontShortcuts');if(!anchor)return false;
 box=el('section');box.id='cfmAutoProductionViews';box.style.cssText='margin:8px 12px;padding:12px;background:white;border:1px solid #d8e3ed;border-radius:12px;color:#172b40';
 const h=el('h3','Auto Production Reports');h.style.margin='0 0 6px';const status=el('p','Waiting for verified Cloud snapshot');status.id='cfmProductionStatus';status.style.margin='4px 0';
 const d=el('details');d.append(el('summary','Day closing / Monthly MIS · exceptions · paper tracker · shift carryover'));
 const dateInput=el('input');dateInput.type='date';dateInput.value=day;dateInput.setAttribute('aria-label','Report date');const mode=el('select');mode.setAttribute('aria-label','Report period');for(const [v,t] of [['day','Daily'],['month','Monthly MIS']]){const o=el('option',t);o.value=v;mode.append(o)}mode.onchange=()=>{dateInput.type=mode.value==='month'?'month':'date';day=mode.value==='month'?today().slice(0,7):today();dateInput.value=day;rebuild()};dateInput.onchange=()=>{day=dateInput.value||(mode.value==='month'?today().slice(0,7):today());rebuild()};const b=el('button','Print report / PDF');b.type='button';b.onclick=printReport;
 const picker=el('div');picker.style.cssText='display:flex;gap:8px;margin:8px 0;align-items:center;flex-wrap:wrap';picker.append(mode,dateInput,b);
 const host=el('div');host.id='cfmProductionReport';d.append(picker,host);d.ontoggle=()=>{if(d.open)paint()};box.append(h,status,d);anchor.before(box);return true;
}
function sections(host,r){
 const p=(x)=>host.append(el('p',x)), h=x=>host.append(el('h4',x));
 h((r.day.length===7?'Monthly MIS — ':'Daily closing — ')+r.day);p('Verified record subtotals only; 0 does not prove no physical work. Pending, WIP and stock below are current, not historical day-end snapshots.');
 host.append(table(['Metric','Recorded subtotal','Review / undated'],[
 ['New order lines / Nos',fm(r.newOrders.count)+' lines / '+fm(r.newOrders.qty)+' Nos',r.newOrders.review+' review · '+r.newOrders.undated+' undated'],
 ['Linked bag cutting',fm(r.cuts.bag)+' Nos',r.cuts.review+' cutting checks · '+r.cuts.undated+' undated'],
 ['Part cutting',fm(r.cuts.part)+' PCS','Not finished bags'],
 ['Actual cutting cloth',fm(r.cuts.actualMtr)+' MTR',r.cuts.unverifiedMtr+' unverified meter lines'],
 ['Packing slips saved / actual WO shipment',fm(r.ship.slips)+' slips / '+fm(r.ship.qty)+' Nos',r.ship.review+' verify · '+r.ship.noWO+' no-WO lines excluded · '+r.ship.undated+' undated'],
 ['Person work records',r.people.entries,r.people.review+' review · '+r.people.undated+' undated'],
 ['Current pending confirmed',r.wips.pending+' Nos',r.wips.unverifiedOrders+' WO quantities unverified'],
 ['Current stock',r.stock?fm(r.stock.measured)+' measured + '+fm(r.stock.estimated)+' estimated MTR':'Unavailable',r.stock?r.stock.review+' rolls review':'—']
 ]));
 h('Person work (operation totals are not combined bag totals)');host.append(table(['Person','Process','Operation','Unit','Qty'],r.people.groups.map(x=>[x.person,x.stage,x.step,x.unit,x.qty])));
 h('Paper entry tracker — saved cutting records only');p('No physical upload inventory exists in this snapshot. An unuploaded or missing paper cannot be detected. Shared batch fingerprints are not duplicates unless separate IDs conflict.');host.append(table(['WO','Source','Status','Unit','Qty','Actual MTR','Note'],r.paper.map(x=>[x.wo,x.source,x.status,x.unit,x.qty,x.actual,x.note])));
 h('Current or selected-period exceptions');p(r.oldIssueCount+' other historical cutting checks outside this selection.');host.append(table(['WO','Area','Reason'],r.exceptions.map(x=>[x.wo,x.kind,x.note])));
 h('Current shift carryover — no manual allocation');p('Verified WIP balances only. Stage review is not a cutting instruction.');host.append(table(['WO','Party','Pending','Cut baki','Stitch baki','Pack baki','Ready','Verify'],r.wip.map(x=>[x.wo,x.party,x.pending,x.cut,x.stitch,x.pack,x.ready,x.unknown])));
 h('Actual job costing');p(r.cost.reason);
}
function paint(statusOnly=false){
 if(!mount())return;const status=box.querySelector('#cfmProductionStatus');
 if(!report){status.textContent='Verified production report unavailable';return}
 status.textContent=(Date.now()-checked>90000||!navigator.onLine?'Last verified snapshot · ':'Verified Cloud · ')+report.exceptions.length+' current / period exception checks · '+report.newOrders.count+' order lines on '+day+' · '+fm(report.cuts.actualMtr)+' actual cutting MTR subtotal';
 if(statusOnly||!box.querySelector('details').open)return;const host=box.querySelector('#cfmProductionReport');host.replaceChildren();sections(host,report);
}
function rebuild(){try{report=payload?assess(payload,day):null}catch(_){report=null}paint()}
function printReport(){if(!report){alert('No verified report available');return}const w=window.open('','_blank');if(!w){alert('Allow popups to print report');return}const d=w.document;d.title='CFM Production Report '+day;const style=d.createElement('style');style.textContent='body{font:12px system-ui;color:#172b40;margin:12mm}h4{margin:14px 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:4px}tr{break-inside:avoid}@media print{div{max-height:none!important;overflow:visible!important}}';d.head.append(style);const h=d.createElement('h2');h.textContent='Eagle Filtration · Auto Production Report';d.body.append(h);sections(d.body,report);w.focus();w.print()}
root.addEventListener('cfm:pending-balances-updated',e=>{const unchanged=payload===e.detail&&report;payload=e.detail;checked=Date.now();if(unchanged)paint(true);else rebuild()});
setInterval(()=>{if(!payload&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload){payload=cfmPendingBalanceSnapshot.payload;checked=Date.now();rebuild()}else if(!box)paint()},5000);
})(typeof window==='undefined'?globalThis:window);

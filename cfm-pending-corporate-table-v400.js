/* CFM ERP Pending Orders — approved corporate table design V400.
   Display only: all rows and totals are derived from a verified Cloud snapshot.
   Existing work order/SRL controls remain the authority for any action. */
(function(){
'use strict';
const CSS=[
'.cfm400-target{width:100%;flex:1 0 100%;margin:0 0 7px;border:1px solid #d1e3e4;border-radius:10px;background:#f4fbfa;padding:9px 12px;color:#234a57;box-sizing:border-box}',
'.cfm400-target>strong{display:block;color:#124652;font-size:14px}',
'.cfm400-target small{font-size:11px;color:#526b75;font-weight:500}',
'.cfm400-target dl{margin:6px 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(122px,1fr));gap:4px 12px}',
'.cfm400-target dl div{border-bottom:1px solid #deebeb;padding:3px 0}',
'.cfm400-target dt,.cfm400-target p{font-size:12px;margin:3px 0}',
'.cfm400-target dd{margin:2px 0;font:750 14px/1.2 system-ui;color:#12364c}',
'#view-pending.cfm400-ready{color:#173451}',
'#view-pending .cfm400{margin:0 0 12px;min-width:0;font-family:Inter,Segoe UI,Arial,sans-serif}',
'#view-pending .cfm400 *{box-sizing:border-box}',
'#view-pending .cfm400-head{display:flex;gap:14px;align-items:center;justify-content:space-between;margin:2px 0 12px}',
'#view-pending .cfm400-heading{display:flex;gap:10px;align-items:center}',
'#view-pending .cfm400-icon{display:grid;place-items:center;width:46px;height:46px;border-radius:13px;background:#e9f3ff;color:#0c54a2;font-size:26px;border:1px solid #caddf1}',
'#view-pending .cfm400-heading h2{font-size:23px!important;font-weight:850!important;color:#0c3159!important;margin:0!important}',
'#view-pending .cfm400-heading p{font-size:12px;color:#56738d;margin:3px 0 0}',
'#view-pending .cfm400-quick{position:relative}',
'#view-pending .cfm400-quick summary{list-style:none;cursor:pointer;background:linear-gradient(135deg,#007bba,#074f98);color:#fff;padding:10px 16px;border-radius:11px;box-shadow:0 4px 12px #1461a827;font-weight:800;font-size:12px;border:1px solid #2e9bcb}',
'#view-pending .cfm400-quick summary::-webkit-details-marker{display:none}',
'#view-pending .cfm400-quick[open] .cfm400-quick-panel{position:absolute;z-index:130;right:0;top:44px;min-width:245px;display:grid;gap:7px;padding:10px;background:#fff;border:1px solid #c8d9e9;border-radius:12px;box-shadow:0 10px 25px #0b39512b}',
'#view-pending .cfm400-quick-panel button{width:100%!important;white-space:normal!important;font-size:12px!important;min-height:39px;text-align:left}',
'#view-pending .cfm400-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0 0 12px}',
'#view-pending .cfm400-kpi{display:flex;align-items:center;gap:12px;padding:14px 14px;min-width:0;min-height:82px;border-radius:13px;border:1px solid #cde0ef;background:linear-gradient(110deg,#edf6ff,#deefff)}',
'#view-pending .cfm400-kpi:nth-child(2){background:linear-gradient(110deg,#f0fff5,#dff7e9);border-color:#d6ecdd}',
'#view-pending .cfm400-kpi:nth-child(3){background:linear-gradient(110deg,#fff8ec,#ffefd3);border-color:#f4e6c6}',
'#view-pending .cfm400-kpi:nth-child(4){background:linear-gradient(110deg,#fff2f4,#ffe4ea);border-color:#f2d9df}',
'#view-pending .cfm400-kpi .cfm400-kicon{display:grid;place-items:center;flex:0 0 50px;height:50px;border-radius:14px;background:#ffffff91;font-size:26px;color:#0865a0}',
'#view-pending .cfm400-kpi small{display:block;font-size:12px;line-height:1.35;font-weight:700;color:#173b57}',
'#view-pending .cfm400-kpi strong{display:block;font-size:26px;line-height:1.2;font-weight:900;color:#102f53;font-variant-numeric:tabular-nums;margin-top:3px}',
'#view-pending .cfm400-filters,.cfm400 #view-pending .filters{position:static!important;top:auto!important;display:grid!important;grid-template-columns:minmax(200px,2.4fr) minmax(125px,1fr) minmax(125px,1fr) minmax(125px,1fr) 44px!important;gap:8px!important;background:transparent!important;padding:0!important;border:0!important;box-shadow:none!important;margin:0 0 13px!important;overflow:visible!important;width:100%!important}',
'#view-pending .cfm400-filters input,#view-pending .cfm400-filters select{width:100%!important;min-width:0!important;border-radius:9px!important;border:1px solid #c5d8e7!important;background:#fff!important;padding:9px 12px!important;height:42px!important;font-size:12px!important;box-shadow:none!important;color:#163d5a!important}',
'#view-pending .cfm400-filter-refresh{border:1px solid #bdd9ed;border-radius:9px;background:#fff;color:#006db1;font:800 18px system-ui;cursor:pointer;min-height:42px}',
'#view-pending .cfm400-status{font:600 11px/1.5 system-ui;color:#516f85;margin:4px 0 10px}',
'#view-pending .cfm400-tablebox{border:1px solid #d1e1ed;border-radius:13px;box-shadow:0 4px 18px #154e6b13;background:#fff;overflow:auto}',
'#view-pending .cfm400-table{border-collapse:separate;border-spacing:0;width:100%;min-width:1040px;font-family:inherit;table-layout:auto}',
'#view-pending .cfm400-table thead th{background:#0a4386;color:#fff;font:750 11px/1.3 system-ui;text-align:left;padding:11px 9px;border-right:1px solid #ffffff20;white-space:nowrap}',
'#view-pending .cfm400-table thead th:first-child{border-top-left-radius:11px}',
'#view-pending .cfm400-table thead th:last-child{border-top-right-radius:11px}',
'#view-pending .cfm400-table tbody td{padding:10px 8px;border-top:1px solid #e0ebf3;border-right:1px solid #edf2f7;font:600 11px/1.45 system-ui;color:#23465d;vertical-align:middle;overflow-wrap:anywhere}',
'#view-pending .cfm400-table tbody tr:nth-child(even){background:#f7fbff}',
'#view-pending .cfm400-table tbody tr:hover{background:#f0f7ff}',
'#view-pending .cfm400-workno{display:inline-block;padding:5px 9px;border-radius:7px;background:#e1efff;color:#08458f;font-weight:850;white-space:nowrap}',
'#view-pending .cfm400-center{text-align:center!important}',
'#view-pending .cfm400-q{display:block;text-align:center;border-radius:6px;padding:5px 6px;font-size:13px;font-weight:900;min-width:39px;font-variant-numeric:tabular-nums;background:#dcedfd;color:#0f488e}',
'#view-pending .cfm400-q.cut{background:#dbf4e2;color:#145939}',
'#view-pending .cfm400-q.bal{background:#fce1e8;color:#ae1b36}',
'#view-pending .cfm400-stages{display:flex;align-items:flex-start;gap:3px;justify-content:center;min-width:270px}',
'#view-pending .cfm400-stage{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:42px;gap:2px;text-align:center}',
'#view-pending .cfm400-stage i{display:grid;place-items:center;width:27px;height:27px;border-radius:50%;border:1px solid #cbd9e5;background:#f3f7fb;color:#617889;font:850 15px system-ui;font-style:normal}',
'#view-pending .cfm400-stage.done i{background:#16a252;color:#fff;border-color:#16a252}',
'#view-pending .cfm400-stage.partial i{background:#e9f7fd;color:#0974ad;border-color:#70bdde}',
'#view-pending .cfm400-stage small{font:600 9px/1.15 system-ui;color:#536f83}',
'#view-pending .cfm400-stage-arrow{font:700 15px system-ui;color:#7892a4;margin:5px 0 0}',
'#view-pending .cfm400-open{min-height:34px;min-width:70px;background:#fff;border:1px solid #a9c9e5;color:#0e4e8f;border-radius:8px;padding:7px 10px;font:750 11px system-ui;cursor:pointer}',
'#view-pending .cfm400-empty{padding:20px;text-align:center;color:#54758c;background:#fff;font:650 12px/1.5 system-ui}',
'#view-pending .cfm400-bottom{display:grid;grid-template-columns:1.12fr 1fr;gap:12px;margin:13px 0}',
'#view-pending .cfm400-panel{background:#fff;border:1px solid #d3e2ed;border-radius:13px;box-shadow:0 3px 13px #174b7311;padding:13px 15px;min-width:0}',
'#view-pending .cfm400-panel h3{font:850 17px/1.3 system-ui!important;color:#0c3b6c!important;margin:0 0 11px!important}',
'#view-pending .cfm400-actions{display:flex;gap:7px;flex-wrap:wrap}',
'#view-pending .cfm400-actions button{border:1px solid #c5daeb;border-radius:8px;background:#fff;color:#214561;min-height:37px;padding:8px 10px;font:750 11px/1.3 system-ui;cursor:pointer}',
'#view-pending .cfm400-actions button:first-child{background:#075dc3;color:#fff;border-color:#075dc3}',
'#view-pending .cfm400-actions button:last-child{background:#067c9d;color:#fff;border-color:#067c9d}',
'#view-pending .cfm400-actions button:disabled{opacity:.45;cursor:not-allowed}',
'#view-pending .cfm400-selected{font:650 11px/1.4 system-ui;color:#52728a;margin:3px 0 9px;display:flex;align-items:center;gap:7px;flex-wrap:wrap}',
'#view-pending .cfm400-selected select{max-width:230px;min-height:31px;background:#fff;border:1px solid #c3d9e8;border-radius:7px;color:#214764;font:650 11px system-ui;padding:5px}',
'#view-pending .cfm400-chiprow{display:flex;gap:7px;flex-wrap:wrap}',
'#view-pending .cfm400-chip{display:inline-flex;align-items:center;padding:8px 9px;border-radius:8px;background:#e8f4ff;color:#1e5380;border:1px solid #cce2f5;font:700 11px/1.3 system-ui}',
'#view-pending .cfm400-chip.good{background:#e3f7e8;color:#20663c;border-color:#c2e9ce}',
'#view-pending .cfm400-chip.warn{background:#fff1de;color:#ae611a;border-color:#f5dcc0}',
'#view-pending .cfm400-native{background:#fff;border:1px solid #d6e5ed;border-radius:11px;margin:12px 0;overflow:hidden}',
'#view-pending .cfm400-native>summary{padding:13px;cursor:pointer;font:750 13px system-ui;color:#165780}',
'#view-pending .cfm400-native:not([open])>#pendingList{display:none!important}',
'#view-pending .cfm400-native[open]>#pendingList{padding:10px}',
'@media(max-width:1120px){#view-pending .cfm400-kpis{gap:7px}#view-pending .cfm400-kpi{padding:10px;gap:6px}#view-pending .cfm400-kpi .cfm400-kicon{flex-basis:39px;height:40px;font-size:20px}#view-pending .cfm400-kpi small{font-size:10px}#view-pending .cfm400-kpi strong{font-size:21px}}',
'@media(max-width:800px){#view-pending .cfm400-heading h2{font-size:19px!important}#view-pending .cfm400-heading p{font-size:10px}#view-pending .cfm400-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}#view-pending .cfm400-filters{grid-template-columns:repeat(2,minmax(0,1fr))!important}#view-pending .cfm400-filters #pendingSearch{grid-column:1/-1}#view-pending .cfm400-filter-refresh{grid-column:auto}#view-pending .cfm400-bottom{grid-template-columns:1fr}#view-pending .cfm400-table{min-width:0}#view-pending .cfm400-table thead{display:none}#view-pending .cfm400-table tbody{display:grid;gap:9px;padding:8px;background:#f3f8fc}#view-pending .cfm400-table tbody tr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border:1px solid #d0e2ee;background:#fff;border-radius:11px;overflow:hidden;padding:7px;gap:5px;min-width:0}#view-pending .cfm400-table tbody td{border:0;padding:5px 7px;min-width:0}#view-pending .cfm400-table tbody td:before{content:attr(data-label);display:block;color:#758a9b;font:650 10px/1.2 system-ui;margin-bottom:3px}#view-pending .cfm400-table tbody td[data-col="no"]{display:none}#view-pending .cfm400-table tbody td[data-col="wo"]{grid-column:1/3}#view-pending .cfm400-table tbody td[data-col="party"]{grid-column:1/4;font-size:13px!important;font-weight:800!important}#view-pending .cfm400-table tbody td[data-col="product"]{grid-column:2/4}#view-pending .cfm400-table tbody td[data-col="stages"]{grid-column:1/4;border-top:1px solid #e3edf4}#view-pending .cfm400-table tbody td[data-col="action"]{grid-column:1/4}#view-pending .cfm400-stages{min-width:0;justify-content:space-between;gap:2px}#view-pending .cfm400-stage{min-width:32px}#view-pending .cfm400-stage small{font-size:9px}#view-pending .cfm400-open{width:100%}}',
'@media(max-width:440px){#view-pending .cfm400{margin:0}#view-pending .cfm400-head{flex-wrap:wrap}#view-pending .cfm400-kpi{min-height:68px;padding:8px}#view-pending .cfm400-kpi .cfm400-kicon{flex-basis:32px;height:32px;font-size:18px}#view-pending .cfm400-kpi strong{font-size:19px}#view-pending .cfm400-kpi small{font-size:10px}#view-pending .cfm400-panel h3{font-size:15px!important}}',
"#view-pending #cfmPendingFinal400 .cfm400-kpi{min-height:60px;padding:8px 10px;gap:8px}#view-pending #cfmPendingFinal400 .cfm400-kpi strong{font-size:23px}",
"#view-pending #cfmPendingFinal400 .cfm400-kpi .cfm400-kicon{flex-basis:34px;height:34px;font-size:19px}",
"#view-pending #cfmPendingFinal400 .cfm400-table{min-width:760px}#view-pending #cfmPendingFinal400 .cfm400-table tbody td{padding:6px 8px;font-size:12px}",
"#view-pending #cfmPendingFinal400 .cfmPendingPO{display:block;margin-top:3px;color:#486057;font-size:11px;overflow-wrap:anywhere;white-space:normal}#view-pending #cfmPendingFinal400 .cfm400-table thead th{white-space:normal}#view-pending #cfmPendingFinal400 td[data-col=product]{min-width:125px}#view-pending #cfmPendingFinal400 td[data-col=party]{min-width:115px}",
".cfmPendingStageTag{display:inline-block;font-size:11px;line-height:1.32;padding:4px 6px;border-radius:5px;background:#edf1ef;color:#425951;font-weight:750}.cfmPendingStageTag.done{background:#e0f1e6;color:#185b43}.cfmPendingStageTag.partial{background:#fff0d7;color:#805013}",
"#cfmPendingOrderDetail{width:min(680px,95vw);max-height:88dvh;padding:0;border:1px solid #c0d1c8;border-radius:12px;background:#fff;color:#202c28;overflow:auto;box-shadow:0 12px 36px #19372c30}#cfmPendingOrderDetail::backdrop{background:#192d2770}",
"#cfmPendingOrderDetail>header,#cfmPendingOrderDetail>footer{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:12px 15px;background:#f2f7f4;border-bottom:1px solid #d1dfd8;color:#202c28}#cfmPendingOrderDetail>footer{justify-content:flex-end;border-top:1px solid #d1dfd8;border-bottom:0}#cfmPendingOrderDetail h2{margin:0;font:750 18px/1.3 system-ui;color:#202c28!important}#cfmPendingOrderDetail h3{margin:12px 0 8px;font:720 15px system-ui}",
"#cfmPendingOrderDetail button{min-height:36px;border:1px solid #a8c3b7;border-radius:6px;background:#fff;color:#176b52;font:700 12px system-ui;padding:6px 10px;cursor:pointer}#cfmPendingOrderDetail button[data-action=native]{color:#fff;background:#176b52;border-color:#176b52}",
"#cfmPendingDetailBody{padding:13px 15px}.cfmPendingDetailMeta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:0}.cfmPendingDetailMeta>div{border:1px solid #d9e5de;background:#fbfdfc;padding:7px;border-radius:6px;overflow-wrap:anywhere}.cfmPendingDetailMeta dt,.cfmPendingNote{color:#52635b;font:12px system-ui}.cfmPendingDetailMeta dd{margin:3px 0 0;font:700 13px system-ui}",
"#cfmPendingOrderDetail .cfmPendingStagesDetail{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;min-width:0}#cfmPendingOrderDetail .cfm400-stage{padding:6px 3px;border:1px solid #d9e5de;border-radius:6px;font:700 11px system-ui}#cfmPendingOrderDetail .cfm400-stage small{font-size:10px}",
"@media(max-width:800px){#view-pending #cfmPendingFinal400 .cfm400-table{min-width:0}#view-pending #cfmPendingFinal400 td[data-col=product],#view-pending #cfmPendingFinal400 td[data-col=party]{min-width:0;grid-column:1/-1}#view-pending #cfmPendingFinal400 td[data-col=wo]{grid-column:1/-1}#view-pending #cfmPendingFinal400 td[data-col=stages]{grid-column:1/3}#view-pending #cfmPendingFinal400 td[data-col=action]{grid-column:3/4;align-self:end}#view-pending #cfmPendingFinal400 td[data-col=action]:before{display:none}#view-pending #cfmPendingFinal400 td.cfm400-empty{grid-column:1/-1}#cfmPendingOrderDetail .cfmPendingStagesDetail{grid-template-columns:repeat(2,minmax(0,1fr))}}"
].join('');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=x=>String(x??'').trim().toUpperCase();
const num=x=>Math.max(0,Number(x)||0);
const fmt=x=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(x);
const isDispatch=r=>!!r&&(!!r.archived||!!r.dispatchDoneAt||norm(r.dispatchStatus)==='DISPATCHED'||['DISPATCHED','ARCHIVED'].includes(norm(r.status)));
const isOpen=r=>!!r&&!isDispatch(r)&&!r.cutEntryPending&&norm(r.status)==='PENDING'&&num(r.orderQty)>num(r.cutQty);
window.cfmPendingOpenOrder=isOpen;
let root,board,details,original,filter,partySel,productSel,workSel,statusEl,searchEl,selected='',sig='';
function cloud(){try{return typeof cfmPendingCloudRows!=='undefined'&&Array.isArray(cfmPendingCloudRows)?cfmPendingCloudRows:null}catch(_){return null}}
function matchesLocal(r){
 try{
  if(typeof state==='undefined'||!Array.isArray(state.pending))return false;
  if(typeof cfmPendingListSignature==='function'&&cfmPendingListSignature(cloud())!==cfmPendingListSignature(state.pending))return false;
  return state.pending.some(x=>norm(x.workNo)===norm(r.workNo)&&norm(x.party)===norm(r.party)&&norm(x.status)===norm(r.status)&&num(x.orderQty)===num(r.orderQty)&&num(x.cutQty)===num(r.cutQty));
 }catch(_){return false}
}
function getOrder(id){return (cloud()||[]).find(x=>norm(x.workNo)===norm(id))}
function options(select,values,title){
 const key=values.join('|');
 if(select.dataset.key===key)return;
 const old=select.value;
 select.innerHTML='<option value="">'+title+'</option>'+values.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
 select.dataset.key=key;
 if(values.includes(old))select.value=old;
}
function viewRows(all){
 const status=statusEl?.value||'OPEN',q=(searchEl?.value||'').trim().toLowerCase();
 return all.filter(r=>{
  const st=norm(r.status);
  const ok=status==='ALL'||(status==='OPEN'?isOpen(r):
    status==='CUTENTRY'?!!r.cutEntryPending&&!isDispatch(r):
    status==='COMPLETE'?st==='COMPLETED'||st==='WORK DONE':
    status==='DISPATCHED'?isDispatch(r)&&!r.archived:
    status==='ARCHIVED'?!!r.archived||st==='ARCHIVED':isOpen(r));
  if(!ok)return false;
  if(partySel.value&&String(r.party||'')!==partySel.value)return false;
  if(productSel.value&&String(r.description||'')!==productSel.value)return false;
  return !q||JSON.stringify(r).toLowerCase().includes(q);
 }).sort((a,b)=>String(b.workNo||'').localeCompare(String(a.workNo||''),undefined,{numeric:true}));
}

function partyPrintGroups(rows){
 const parties=new Map();
 for(const r of rows.filter(isOpen)){
  const name=String(r.party||'').trim()||'Party not recorded';
  if(!parties.has(name))parties.set(name,{name,rows:[],order:0,cut:0,balance:0});
  const g=parties.get(name),qty=num(r.orderQty),cut=num(r.cutQty),balance=Math.max(0,qty-cut);
  g.rows.push({wo:r.workNo,po:r.poNo||r.customerPoNo,product:r.description,qty,cut,balance,stage:latestRecordedStage(r).label});
  g.order+=qty;g.cut+=cut;g.balance+=balance;
 }
 return [...parties.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
function partyTotals(groups){return groups.reduce((s,g)=>({count:s.count+g.rows.length,order:s.order+g.order,cut:s.cut+g.cut,balance:s.balance+g.balance}),{count:0,order:0,cut:0,balance:0});}
function partyPrintHtml(groups,scope,stale,stamp){
 const grand=partyTotals(groups),count=grand.count,total=grand.balance;
 const cell=x=>'<td>'+esc(x??'—')+'</td>';
 const qty=x=>'<td class="q">'+esc(fmt(x))+'</td>';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Party-wise Pending Cutting</title><style>'+
 '@page{size:A4 landscape;margin:11mm}*{box-sizing:border-box}body{margin:0;background:#edf1f5;color:#172637;font:13px system-ui,sans-serif}.sheet{max-width:1160px;margin:16px auto;background:#fff;padding:24px}header{border-bottom:2px solid #1f3850;margin-bottom:12px;padding-bottom:8px}.brand{font-size:12px;font-weight:700;letter-spacing:.04em}h1{margin:5px 0;font-size:25px}p{margin:5px 0;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;margin:0 0 16px;table-layout:fixed}caption{text-align:left;background:#e8f0f6;font-weight:750;padding:6px 7px;border:1px solid #b6c9d9;break-after:avoid}thead{display:table-header-group}th,td{padding:5px 6px;border:1px solid #c8d3df;text-align:left;overflow-wrap:anywhere}th{background:#f1f4f7}.q{text-align:right;font-variant-numeric:tabular-nums}tr{break-inside:avoid}.sub{font-weight:750;background:#f5f7fa}.grand{break-inside:avoid;border-top:2px solid #1f3850;padding:10px 7px 0;font-weight:750}.grand strong{font-size:16px}.warn{border:1px solid #be8a30;padding:5px}.tools{margin-bottom:12px}button{padding:9px 13px;border:0;border-radius:5px;background:#12665c;color:white;font-weight:700;cursor:pointer}@media(max-width:650px){.sheet{margin:0;padding:12px}.group{overflow:auto}table{min-width:680px}}@media print{body{background:#fff;font-size:9pt}.sheet{margin:0;padding:0;max-width:none}.tools{display:none}h1{font-size:18pt}.group{overflow:visible}table{min-width:0}caption{break-after:avoid}}'+
 '</style></head><body><main class="sheet"><div class="tools"><button type="button" id="cfmPartyDoPrint">Print / Save as PDF</button></div><header><div class="brand">EAGLE FILTRATION PRODUCT PRIVATE LIMITED</div><h1>Party-wise Pending Cutting</h1><p>'+esc(scope)+'</p><p>'+esc(stamp)+' IST · '+groups.length+' '+(groups.length===1?'party':'parties')+' · '+count+' work orders · <strong>Total Cutting Balance: '+esc(fmt(total))+'</strong></p><p>Cutting Balance = Order Qty − Cut Qty. Open cutting orders only; not dispatch balance.</p>'+(stale?'<p class="warn">Last verified Cloud snapshot. The latest recheck was unavailable.</p>':'')+'</header>'+
 groups.map(g=>'<section class="group"><table><caption>'+esc(g.name)+' · '+g.rows.length+' WO · '+esc(fmt(g.balance))+' pending</caption><colgroup><col style="width:11%"><col style="width:12%"><col style="width:32%"><col style="width:9%"><col style="width:8%"><col style="width:12%"><col style="width:16%"></colgroup><thead><tr><th>Work Order</th><th>PO No.</th><th>Product</th><th class="q">Order Qty</th><th class="q">Cut Qty</th><th class="q">Cutting Bal.</th><th>Stage Status</th></tr></thead><tbody>'+
 g.rows.map(r=>'<tr>'+cell(r.wo)+cell(r.po)+cell(r.product)+qty(r.qty)+qty(r.cut)+qty(r.balance)+cell(r.stage)+'</tr>').join('')+
 '<tr class="sub"><td colspan="3">Party total</td>'+qty(g.order)+qty(g.cut)+qty(g.balance)+'<td></td></tr></tbody></table></section>').join('')+'<footer class="grand"><strong>Grand Total</strong><p>'+groups.length+' '+(groups.length===1?'party':'parties')+' · '+grand.count+' work orders</p><p>Order Qty: '+esc(fmt(grand.order))+' &nbsp; | &nbsp; Cut Qty: '+esc(fmt(grand.cut))+' &nbsp; | &nbsp; Cutting Balance: '+esc(fmt(grand.balance))+'</p></footer></main></body></html>';
}
function printPartyPending(printAll=false){
 const all=cloud(),status=board.querySelector(printAll?'#cfm400PrintAllStatus':'#cfm400PrintStatus');
 if(!all){status.textContent='Wait for verified Cloud data, then try again.';return;}
 const groups=partyPrintGroups(printAll?all:viewRows(all));
 if(!groups.length){status.textContent='No open cutting balance matches these filters.';return;}
 const out=window.open('','_blank');
 if(!out){status.textContent='Allow pop-ups for this ERP to open the print preview.';return;}
 try{
  out.opener=null;
  const scope=printAll?'All Parties · All Products · Open cutting orders (filters ignored)':[partySel.value||'All Parties',productSel.value||'All Products',searchEl?.value?'Search: '+searchEl.value.trim():''].filter(Boolean).join(' · ');
  const stale=typeof cfmPendingCloudError!=='undefined'&&!!cfmPendingCloudError;
  const stamp=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date());
  out.document.open();out.document.write(partyPrintHtml(groups,scope,stale,stamp));out.document.close();
  out.document.getElementById('cfmPartyDoPrint').addEventListener('click',()=>out.print());
  status.textContent='';out.focus();
 }catch(_){out.close();status.textContent='Print preview could not open. Please try again.';}
}

function productionStages(r){
 const q=num(r.orderQty),c=num(r.cutQty);
 return [
  ['Cutting','✂',q&&c>=q?'done':c>0?'partial':''],
  ['Stitching','▤',r.stitchingDone===true?'done':''],
  ['Thread Cut','≋',r.threadCutDone===true?'done':''],
  ['Gun Finish','✧',r.gunFinishDone===true?'done':''],
  ['Packing','⬡',r.packingDone===true?'done':'']
 ];
}
function latestRecordedStage(r){
 const stages=productionStages(r);
 const done=stages.slice().reverse().find(s=>s[2]==='done');
 if(done)return {label:done[0]+' recorded',tone:'done'};
 if(stages[0][2]==='partial')return {label:'Cutting partial',tone:'partial'};
 return {label:'No stage recorded',tone:'none'};
}
function stageItems(r){
 return '<div class="cfm400-stages cfmPendingStagesDetail">'+productionStages(r).map(p=>
  '<div class="cfm400-stage '+p[2]+'"><i aria-hidden="true">'+p[1]+'</i><strong>'+esc(p[0])+'</strong><small>'+
  (p[2]==='done'?'Recorded done':p[2]==='partial'?'Partial cut recorded':'No completion recorded')+'</small></div>').join('')+'</div>';
}
function td(col,label,html,cls=''){
 return '<td data-col="'+col+'" data-label="'+esc(label)+'" class="'+cls+'">'+html+'</td>';
}
function tableRow(r){
 const qty=num(r.orderQty),cut=num(r.cutQty),balance=Math.max(0,qty-cut),stage=latestRecordedStage(r);
 const wo=r.workNo||'—';
 return '<tr>'+
 td('wo','Work Order / PO','<b class="cfm400-workno">'+esc(wo)+'</b><small class="cfmPendingPO">PO: '+esc(String(r.poNo||'').trim()||String(r.customerPoNo||'').trim()||'Not recorded')+'</small>')+
 td('party','Party / Company',esc(r.party||'—'))+
 td('product','Product',esc(r.description||'—'))+
 td('qty','Order Qty','<span class="cfm400-q">'+fmt(qty)+'</span>','cfm400-center')+
 td('cut','Cut Qty','<span class="cfm400-q cut">'+fmt(cut)+'</span>','cfm400-center')+
 td('balance','Cutting Balance','<span class="cfm400-q bal">'+fmt(balance)+'</span>','cfm400-center')+
 td('stages','Stage Status','<span class="cfmPendingStageTag '+stage.tone+'">'+esc(stage.label)+'</span>')+
 td('action','Action','<button type="button" class="cfm400-open" aria-haspopup="dialog" aria-label="Open '+esc(wo)+' details" data-cfm400-open="'+esc(r.workNo||'')+'">Open ›</button>')+
 '</tr>';
}
let orderDialog,detailId='';
function showOrderDetails(id){
 const r=getOrder(id);if(!r||!orderDialog)return;
 detailId=id;
 orderDialog.querySelector('#cfmPendingOrderTitle').textContent=(r.workNo||'Work Order')+' · Order Details';
 const field=(k,v)=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v||'Not recorded')+'</dd></div>';
 const qty=num(r.orderQty),cut=num(r.cutQty);
 orderDialog.querySelector('#cfmPendingDetailBody').innerHTML=
  '<dl class="cfmPendingDetailMeta">'+field('Party / Company',r.party)+field('PO No.',r.poNo||r.customerPoNo)+
  field('EFPPL / Item Code',r.efpplCode||r.itemCode||r.eagleCode)+field('Product',r.description)+
  field('Order Qty',fmt(qty))+field('Cut Qty',fmt(cut))+field('Cutting Balance',fmt(Math.max(0,qty-cut)))+'</dl>'+targetSizePanel(r)+
  '<h3>Recorded production stages</h3>'+stageItems(r)+
  '<p class="cfmPendingNote">Cutting Balance = Order Qty − Cut Qty. It is not the dispatch balance. A blank stage is not proof work has not started.</p>';
 if(!orderDialog.open)orderDialog.showModal();
}
function nativeCard(id){
 return [...original.querySelectorAll('.data-card')].find(el=>norm(el.querySelector('.work')?.textContent)===norm(id))||null;
}
function openNative(id){
 selected=id;
 details.open=true;
 if(searchEl){searchEl.value=id||'';searchEl.dispatchEvent(new Event('input',{bubbles:true}))}
 if(typeof renderPending==='function')renderPending();
 sig='';draw();
 requestAnimationFrame(()=>{const c=nativeCard(id);(c||details).scrollIntoView({block:'start',behavior:'smooth'})});
}
function selectOptions(rows){
 const all=rows.filter(isOpen);
 const key=all.map(x=>x.workNo).join('|');
 if(workSel.dataset.key!==key){
  workSel.dataset.key=key;
  workSel.innerHTML='<option value="">Select Work Order</option>'+all.map(r=>'<option value="'+esc(r.workNo||'')+'">'+esc(r.workNo)+' — '+esc(r.party||'')+'</option>').join('');
 }
 if(selected&&all.some(r=>norm(r.workNo)===norm(selected)))workSel.value=selected;
 else{selected='';workSel.value=''}
}
function targetSizePanel(r){
 const ar=Array.isArray(r?.cuttingTargetSizes)?r.cuttingTargetSizes:[];
 const val=v=>{const x=String(v??'').trim();return /^\d{1,5}(?:\.\d{1,6})?$/.test(x)&&Number(x)>0?x:'';};
 const list=ar.slice(0,12).map(row=>({part:String(row?.part??'').trim(),l:val(row?.lengthIn),w:val(row?.widthIn)})).filter(o=>o.part&&o.l&&o.w);
 const savedSize=String(r?.size||r?.productSize||'').trim();
 const roll=String(r?.width??'').trim();
 const displaySize=savedSize&&!/REQUIRED|NO MATCH|NOT RECORDED/i.test(savedSize);
 return '<section class="cfm400-target" aria-label="Saved cutting sizes"><strong>Target Cutting Size <small>L × W · inches</small></strong>'+
 (list.length?'<dl>'+list.map(o=>'<div><dt>'+esc(o.part)+'</dt><dd>'+esc(o.l)+' × '+esc(o.w)+'</dd></div>').join('')+'</dl>':'<p>No part-wise target sizes saved.</p>')+
 (displaySize?'<p>Product size: <b>'+esc(savedSize)+'</b></p>':'')+
 (roll?'<p>Roll width: <b>'+esc(roll)+'</b> in <small>· not cutting size</small></p>':'')+
 '</section>';
}
function allocation(){
 const box=board.querySelector('#cfm400Allocation');
 if(!selected){box.innerHTML='<span class="cfm400-chip">Select a Work Order to view cloth allocation</span>';return}
 const matching=(cloud()||[]).filter(x=>norm(x.workNo)===norm(selected));
 if(matching.length!==1){box.innerHTML='<span class="cfm400-chip warn">No unique saved Work Order to display.</span>';return;}
 const r=matching[0],saved=targetSizePanel(r);
 if(!matchesLocal(r)){box.innerHTML=saved+'<span class="cfm400-chip warn">Cloud/local mismatch · stock allocation not shown here</span>';return}
 const area=nativeCard(selected)?.querySelector('.cfm-alloc-v104');
 if(!area){box.innerHTML=saved+'<span class="cfm400-chip">Open original work order for allocation details</span>';return}
 const chips=[...area.querySelectorAll('.chip')].map(x=>x.textContent.trim()).filter(Boolean).slice(0,7);
 box.innerHTML=saved+(chips.length?chips.map(v=>'<span class="cfm400-chip '+(/Exact Width|Allocated/i.test(v)?'good':/Alternative|SHORT/i.test(v)?'warn':'')+'">'+esc(v)+'</span>').join(''):'<span class="cfm400-chip">Allocation status not available</span>');

}
function draw(){
 if(!board||!board.isConnected||!root.classList.contains('active'))return;
 const all=cloud(),allLabel=board.querySelector('#cfm400AllSummary'),allPrint=board.querySelector('#cfm400PrintAll'),error=(typeof cfmPendingCloudError!=='undefined'&&cfmPendingCloudError)||'';
 if(!all){
  allLabel.textContent='Waiting for verified Cloud data';allPrint.disabled=true;
  board.querySelector('#cfm400Stats').innerHTML='';
  board.querySelector('#cfm400Rows').innerHTML='<tr><td colspan="8" class="cfm400-empty">'+(error?'Cloud verification unavailable — reconnect and refresh.':'Verifying live Cloud Pending Orders…')+'</td></tr>';
  board.querySelector('#cfm400Status').textContent='Waiting for verified Cloud data. No local orders have been substituted.';
  return;
 }
 const parties=[...new Set(all.map(r=>String(r.party||'').trim()).filter(Boolean))].sort();
 const products=[...new Set(all.map(r=>String(r.description||'').trim()).filter(Boolean))].sort();
 options(partySel,parties,'All Parties');
 options(productSel,products,'All Products');
 const display=viewRows(all);
 const fingerprint=JSON.stringify([all.map(x=>[x.workNo,x.poNo,x.customerPoNo,x.party,x.itemCode,x.efpplCode,x.eagleCode,x.description,x.orderQty,x.cutQty,x.status,x.dispatchStatus,x.cutEntryPending,x.archived,x.stitchingDone,x.threadCutDone,x.gunFinishDone,x.packingDone,x.cuttingTargetSizes,x.size,x.productSize,x.width]),partySel.value,productSel.value,searchEl?.value,statusEl?.value,selected,error]);
 if(sig===fingerprint)return;
 sig=fingerprint;
 const opened=all.filter(isOpen),count=opened.length,ordered=opened.reduce((s,r)=>s+num(r.orderQty),0),cut=opened.reduce((s,r)=>s+num(r.cutQty),0),balance=opened.reduce((s,r)=>s+Math.max(0,num(r.orderQty)-num(r.cutQty)),0);
 board.querySelector('#cfm400Stats').innerHTML=[
 ['▱','Open Orders',count],['✂','Total Order Qty',ordered],['▥','Total Cut Qty',cut],['▤','Cutting Balance',balance]
 ].map(v=>'<div class="cfm400-kpi"><span class="cfm400-kicon">'+v[0]+'</span><span><small>'+v[1]+'</small><strong>'+fmt(v[2])+'</strong></span></div>').join('');
 const grand=partyTotals(partyPrintGroups(opened));
 allLabel.textContent='All Parties · '+grand.count+' WO · '+fmt(grand.balance)+' cutting balance';allPrint.disabled=!grand.count;
 const visible=display.slice(0,250);
 board.querySelector('#cfm400Rows').innerHTML=visible.length?visible.map(tableRow).join(''):'<tr><td colspan="8" class="cfm400-empty">No verified Work Orders match the selected filters.</td></tr>';
 board.querySelector('#cfm400Status').textContent=(error?'Last verified Cloud snapshot • recheck unavailable':'Verified Cloud Pending • no data changed')+' · '+display.length+' results'+(display.length>250?' · First 250 shown; use Search to narrow':'')+' · Cutting Balance = Order Qty − Cut Qty · Not dispatch balance';
 selectOptions(opened);
 allocation();
}
function control(action){
 if(!selected){alert('Please select a Work Order first.');return}
 const r=getOrder(selected);
 if(!r||!isOpen(r)||!matchesLocal(r)){
  alert('This Work Order is not matched with the verified Cloud snapshot. Refresh / sync before using actions.');return;
 }
 const card=nativeCard(selected);
 let target=null;
 if(card){
  const pattern=action==='reserve'?/Reserve SRL/i:action==='best'?/Best SRL/i:action==='sop'?/Work Order SOP/i:/Track Work\s*\/\s*Batch/i;
  target=[...card.querySelectorAll('button')].find(b=>pattern.test(b.textContent||''));
 }
 if(target){target.click();return}
 details.open=true;
 if(typeof renderPending==='function')renderPending();
 const updated=nativeCard(selected);
 if(updated)updated.scrollIntoView({behavior:'smooth',block:'start'});
 alert('Open the original Work Order below to use this control. Its existing validations remain active.');
}
function init(){
 root=document.getElementById('view-pending');
 if(!root||document.getElementById('cfmPendingFinal400'))return;
 const header=root.querySelector(':scope > .section-head'),filters=root.querySelector(':scope > .filters');
 original=root.querySelector('#pendingList');
 if(!header||!filters||!original)return;
 const style=document.createElement('style');style.id='cfmPendingFinal400Css';style.textContent=CSS;document.head.appendChild(style);
 root.classList.add('cfm400-ready');
 board=document.createElement('section');board.id='cfmPendingFinal400';board.className='cfm400';
 board.innerHTML='<div class="cfm400-head"><div class="cfm400-heading"><span class="cfm400-icon">▤</span><div><h2>Pending Orders</h2><p>Open Production Orders (Cutting to Packing)</p></div></div><details class="cfm400-quick"><summary>⚡ Quick Actions ▾</summary><div class="cfm400-quick-panel"></div></details></div>'+
 '<div class="cfm400-kpis" id="cfm400Stats"></div><div class="cfm400-filterhost"></div><div class="cfm400-status" id="cfm400Status">Verifying Cloud Orders…</div>'+
 '<div class="cfm400-tablebox"><table class="cfm400-table"><thead><tr><th scope="col">Work Order / PO No.</th><th scope="col">Party / Company</th><th scope="col">Product</th><th scope="col">Order Qty</th><th scope="col">Cut Qty</th><th scope="col">Cutting Balance</th><th scope="col">Stage Status</th><th scope="col">Action</th></tr></thead><tbody id="cfm400Rows"></tbody></table></div>'+
 '<div class="cfm400-printall" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0;padding:10px 12px;border:1px solid #d1e1ed;border-radius:10px;background:#eef6f8"><strong id="cfm400AllSummary" aria-live="polite">Waiting for verified Cloud data</strong><button type="button" id="cfm400PrintAll" class="btn btn-sm" disabled>Print All Parties</button><small id="cfm400PrintAllStatus" role="status" style="color:#8a3a13"></small></div>'+
 '<div class="cfm400-bottom"><section class="cfm400-panel"><h3>▥ SRL Controls</h3><div class="cfm400-selected"><label for="cfm400WorkSelect">Work Order:</label><select id="cfm400WorkSelect"><option value="">Select Work Order</option></select></div><div class="cfm400-actions"><button type="button" data-cfm400-control="reserve">📌 Reserve SRL</button><button type="button" data-cfm400-control="best">🎯 Best SRL</button><button type="button" data-cfm400-control="sop">☑ Work Order SOP</button><button type="button" data-cfm400-control="track">📍 Track Work / Batch</button></div></section><section class="cfm400-panel"><h3>▱ Smart Cloth Allocation</h3><div class="cfm400-chiprow" id="cfm400Allocation"><span class="cfm400-chip">Select a Work Order</span></div></section></div>';
 header.before(board);
 orderDialog=document.createElement('dialog');orderDialog.id='cfmPendingOrderDetail';orderDialog.setAttribute('aria-labelledby','cfmPendingOrderTitle');
 orderDialog.innerHTML='<header><h2 id="cfmPendingOrderTitle">Order Details</h2><button type="button" data-action="close" autofocus>Close</button></header><div id="cfmPendingDetailBody"></div><footer><button type="button" data-action="native">Original Work Order Controls ›</button></footer>';
 board.append(orderDialog);
 orderDialog.addEventListener('click',e=>{
  const b=e.target.closest('button[data-action]');if(!b)return;
  const id=detailId;orderDialog.close();
  if(b.dataset.action==='native'&&id)openNative(id);
 });
 // Move, not duplicate, real ERP action buttons into the Quick Actions dropdown.
 const quick=board.querySelector('.cfm400-quick-panel');
 [...header.querySelectorAll('button')].forEach(btn=>quick.appendChild(btn));
 header.style.display='none'; // Original heading is preserved in the DOM.
 filter=filters;filter.classList.add('cfm400-filters');
 board.querySelector('.cfm400-filterhost').appendChild(filter);
 searchEl=document.getElementById('pendingSearch');statusEl=document.getElementById('pendingStatus');
 partySel=document.createElement('select');partySel.id='cfm400Party';partySel.setAttribute('aria-label','Filter by party');
 productSel=document.createElement('select');productSel.id='cfm400Product';productSel.setAttribute('aria-label','Filter by product');
 filter.append(productSel,partySel);
 const print=document.createElement('button');print.type='button';print.id='cfm400PrintParty';print.className='btn btn-sm';print.textContent='Print Party Pending';print.title='A4 print of the open cutting balance for the selected party and filters';
 print.addEventListener('click',()=>printPartyPending(false));filter.append(print);
 board.querySelector('#cfm400PrintAll').addEventListener('click',()=>printPartyPending(true));
 const printStatus=document.createElement('p');printStatus.id='cfm400PrintStatus';printStatus.setAttribute('role','status');printStatus.style.cssText='margin:5px 0;color:#8a3a13;font-weight:650';filter.after(printStatus);

 const refresh=document.createElement('button');refresh.className='cfm400-filter-refresh';refresh.type='button';refresh.textContent='↻';refresh.title='Recheck verified Cloud Pending Orders';refresh.setAttribute('aria-label','Refresh verified Pending Orders');filter.appendChild(refresh);
 details=document.createElement('details');details.className='cfm400-native';details.innerHTML='<summary>⋯ Original Work Order Details / SRL / SOP / Work Done</summary>';
 board.after(details);details.appendChild(original);
 workSel=board.querySelector('#cfm400WorkSelect');
 workSel.addEventListener('change',()=>{selected=workSel.value;sig='';draw()});
 for(const el of [searchEl,statusEl,partySel,productSel]){
  if(el){el.addEventListener('input',()=>{sig='';draw()});el.addEventListener('change',()=>{sig='';draw()})}
 }
 board.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-cfm400-open')){showOrderDetails(b.getAttribute('data-cfm400-open'));return}
  const action=b.getAttribute('data-cfm400-control');if(action)control(action);
 });
 refresh.addEventListener('click',()=>{if(typeof window.cfmPendingVerifyCloud==='function')Promise.resolve(window.cfmPendingVerifyCloud()).finally(()=>{sig='';draw()});else{sig='';draw()}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){sig='';draw()}});
 setInterval(()=>{if(root.classList.contains('active'))draw()},3000);
 draw();
 if(typeof window.cfmPendingVerifyCloud==='function')Promise.resolve(window.cfmPendingVerifyCloud()).finally(()=>{sig='';draw()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
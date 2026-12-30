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
const printNumberFormat=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
const fmt=x=>printNumberFormat.format(x);
let root,board,details,original,filter,partySel,productSel,workSel,statusEl,searchEl,selected='',sig='';
let assessedSnapshot,assessed;
function snapshot(){try{return cfmPendingBalanceSnapshot}catch(_){return null}}
function results(){
 const current=snapshot();
 if(assessedSnapshot!==current||!assessed){
  try{assessed=(window.CFM_PENDING_BALANCES.reportAssess||window.CFM_PENDING_BALANCES.assess)(current?.payload)}catch(_){assessed=null}
  assessedSnapshot=current;
 }
 return assessed;
}
const verdict=r=>results()?.get(r);
const isDispatch=r=>!!verdict(r)?.shipped;
const isOpen=r=>!!verdict(r)?.cutOpen;
function cloud(){return results()?snapshot().payload.pending:null}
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
  const ok=status==='ALL'||(status==='OPEN'?!!(verdict(r)?.dispatchOpen||verdict(r)?.dispatchReview):
    status==='CUTTING'?!!(verdict(r)?.cutOpen||verdict(r)?.cutReview):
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

function partyPrintGroups(rows,balances,mode){
 const parties=new Map(),review=[],isCut=mode==='cutting';
 for(const r of rows){
  const v=balances.get(r);
  if(!v)continue;
  const row={wo:r.workNo,po:r.poNo||r.customerPoNo,party:r.party,product:r.description};
  const hold=isCut?v.cutReview:v.dispatchReview;
  if(hold){review.push({...row,hold});continue}
  if(!(isCut?v.cutOpen:v.dispatchOpen))continue;
  const name=String(r.party||'').trim()||'Party not recorded';
  if(!parties.has(name))parties.set(name,{name,rows:[],order:0,done:0,balance:0});
  const g=parties.get(name),done=isCut?v.cut:v.sent,balance=isCut?v.cutting:v.dispatch;
  g.rows.push({...row,qty:v.order,done,balance});
  g.order+=v.order;g.done+=done;g.balance+=balance;
 }
 return {groups:[...parties.values()].sort((a,b)=>a.name.localeCompare(b.name)),review};
}
function partyPrintHtml(report,scope,mode,stamp){
 const {groups,review}=report,isCut=mode==='cutting',name=isCut?'Cutting Pending':'Dispatch Pending',done=isCut?'Cut Qty':'Reported Dispatch Qty';
 const grand=groups.reduce((s,g)=>({count:s.count+g.rows.length,order:s.order+g.order,done:s.done+g.done,balance:s.balance+g.balance}),{count:0,order:0,done:0,balance:0});
 const title='Party-wise '+name;
 const cell=x=>'<td>'+esc(x??'—')+'</td>',qty=x=>'<td class="q">'+esc(fmt(x))+'</td>';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>'+
 '@page{size:A4 landscape;margin:11mm}*{box-sizing:border-box}body{margin:0;background:#edf1f5;color:#172637;font:13px system-ui,sans-serif}.sheet{max-width:1160px;margin:16px auto;background:#fff;padding:24px}header{border-bottom:2px solid #1f3850;margin-bottom:12px;padding-bottom:8px}.brand{font-size:12px;font-weight:700;letter-spacing:.04em}h1{margin:5px 0;font-size:25px}p{margin:5px 0;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;margin:0 0 16px;table-layout:fixed}caption{text-align:left;background:#e8f0f6;font-weight:750;padding:6px 7px;border:1px solid #b6c9d9;break-after:avoid}thead{display:table-header-group}th,td{padding:5px 6px;border:1px solid #c8d3df;text-align:left;overflow-wrap:anywhere}th{background:#f1f4f7}.q{text-align:right;font-variant-numeric:tabular-nums}tr{break-inside:avoid}.sub{font-weight:750;background:#f5f7fa}.grand{break-inside:avoid;border-top:2px solid #1f3850;padding:10px 7px 0;font-weight:750}.grand strong{font-size:16px}.warn{border:1px solid #be8a30;padding:5px}.tools{margin-bottom:12px}button{padding:9px 13px;border:0;border-radius:5px;background:#12665c;color:white;font-weight:700;cursor:pointer}@media(max-width:650px){.sheet{margin:0;padding:12px}.group{overflow:auto}table{min-width:680px}}@media print{body{background:#fff;font-size:9pt}.sheet{margin:0;padding:0;max-width:none}.tools{display:none}h1{font-size:18pt}.group{overflow:visible}table{min-width:0}caption{break-after:avoid}}'+
 '</style></head><body><main class="sheet"><div class="tools"><button type="button" id="cfmPartyDoPrint">Print / Save as PDF</button> <span id="cfmPartyPrintMessage" role="status"></span></div><header><div class="brand">EAGLE FILTRATION PRODUCT PRIVATE LIMITED</div><h1>'+title+'</h1><p>'+esc(scope)+'</p><p>Verified '+esc(stamp)+' IST · '+grand.count+' work orders · <strong>'+name+': '+esc(fmt(grand.balance))+'</strong></p><p>'+
 (isCut?'Use only the Cutting Pending table to assign cutting. Verify held entries; do not cut those again.':'Order Qty minus saved dispatch and owner-confirmed historical dispatch. Historical corrections are for planning only; they do not create Packing Slips or Bill Requests. Printing or reprinting does not deduct quantity.')+'</p></header>'+
 groups.map(g=>'<section class="group"><table><caption>'+esc(g.name)+' · '+esc(fmt(g.balance))+' pending</caption><thead><tr><th>Work Order</th><th>PO No.</th><th>Product</th><th class="q">Order Qty</th><th class="q">'+done+'</th><th class="q">'+name+'</th></tr></thead><tbody>'+
 g.rows.map(r=>'<tr>'+cell(r.wo)+cell(r.po)+cell(r.product)+qty(r.qty)+qty(r.done)+qty(r.balance)+'</tr>').join('')+
 '<tr class="sub"><td colspan="3">Party total</td>'+qty(g.order)+qty(g.done)+qty(g.balance)+'</tr></tbody></table></section>').join('')+
 '<footer class="grand">Total '+name+': '+esc(fmt(grand.balance))+'</footer>'+
 (review.length?'<section class="group"><h2>Verify separately · not included in pending total</h2><table><thead><tr><th>Work Order</th><th>Party</th><th>Product</th><th>Check</th></tr></thead><tbody>'+
 review.map(r=>'<tr>'+cell(r.wo)+cell(r.party)+cell(r.product)+cell(r.hold)+'</tr>').join('')+'</tbody></table></section>':'')+
 '</main></body></html>';
}
async function printPartyPending(mode='dispatch',printAll=false){
 const status=board.querySelector(printAll?'#cfm400PrintAllStatus':'#cfm400PrintStatus');
 const out=window.open('','_blank');
 if(!out){status.textContent='Allow pop-ups for this ERP to open the print preview.';return}
 out.opener=null;
 out.document.body.textContent='Verifying latest Cloud quantities…';
 const party=printAll?'':partySel.value,product=printAll?'':productSel.value,search=printAll?'':(searchEl?.value||'').trim();
 const scope=[party||'All Parties',product||'All Products',search?'Search: '+search:''].filter(Boolean).join(' · ');
 const read=async()=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  let current;try{current=await cloudFetch(controller.signal)}finally{clearTimeout(timer)}
  const balances=(window.CFM_PENDING_BALANCES.reportAssess||window.CFM_PENDING_BALANCES.assess)(current?.payload);
  if(snapshot()&&Number(current.version)<Number(snapshot().version))throw Error('A newer ERP update arrived. Try again.');
  cfmPendingAcceptBalanceSnapshot(current);
  const rows=[...balances.keys()].filter(r=>(!party||String(r.party||'')===party)&&(!product||String(r.description||'')===product)&&
    (!search||[r.workNo,r.party,r.poNo,r.customerPoNo,r.description,r.cloth].some(v=>norm(v).includes(norm(search)))));
  const report=partyPrintGroups(rows,balances,mode);
  const stamp=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date());
  return {report,html:partyPrintHtml(report,scope,mode,stamp),revision:{version:current.version,updated_at:current.updated_at}};
 };
 const render=data=>{
  out.document.open();out.document.write(data.html);out.document.close();
  out.document.getElementById('cfmPartyDoPrint').addEventListener('click',async ev=>{
   ev.currentTarget.disabled=true;
   const message=out.document.getElementById('cfmPartyPrintMessage');
   message.textContent='Checking for dispatch and cutting updates…';
   try{
    const unchanged=typeof window.CFM_PRINT_FRESHNESS?.unchanged==='function'&&
      await window.CFM_PRINT_FRESHNESS.unchanged(data.revision,signal=>cloudFetchMeta(signal));
    if(unchanged&&!(Number(snapshot()?.version)>Number(data.revision.version))){message.textContent='';out.print();return;}
    const fresh=await read();
    if(JSON.stringify(fresh.report)!==JSON.stringify(data.report)){
     render(fresh);out.document.getElementById('cfmPartyPrintMessage').textContent='Quantities changed. Check this preview, then print again.';return;
    }
    message.textContent='';out.print();
   }catch(_){message.textContent='Cloud check failed. Do not print this older preview.'}
   finally{const b=out.document.getElementById('cfmPartyDoPrint');if(b)b.disabled=false}
  });
 };
 try{
  const data=await read();
  if(!data.report.groups.length&&!data.report.review.length){out.close();status.textContent='No '+mode+' pending matches these filters.';return}
  render(data);status.textContent='';out.focus();
 }catch(_){out.close();status.textContent='Live Cloud could not be verified. Reconnect before printing.'}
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
 const qty=num(r.orderQty),cut=num(r.cutQty),v=verdict(r),stage=latestRecordedStage(r);
 const badge=(value,review)=>'<span class="cfm400-q bal">'+(review?'Verify':value==null?'—':fmt(value))+'</span>';
 const message=v?.dispatchReview||(v?.historicalApplied?(v.shipped?'Historical dispatch confirmed (no slip)':'Historical partial dispatch · '+fmt(v.sent)+' Nos'):(v?.cutReview||(v?.shipped?'Dispatched':stage.label)));
 const wo=r.workNo||'—';
 return '<tr>'+
 td('wo','Work Order / PO','<b class="cfm400-workno">'+esc(wo)+'</b><small class="cfmPendingPO">PO: '+esc(String(r.poNo||'').trim()||String(r.customerPoNo||'').trim()||'Not recorded')+'</small>')+
 td('party','Party / Company',esc(r.party||'—'))+
 td('product','Product',esc(r.description||'—'))+
 td('qty','Order Qty','<span class="cfm400-q">'+fmt(qty)+'</span>','cfm400-center')+
 td('cut','Cut Qty','<span class="cfm400-q cut">'+fmt(cut)+'</span>','cfm400-center')+
 td('balance','Cutting Pending',badge(v?.cutting,v?.cutReview),'cfm400-center')+
 td('dispatch','Dispatch Pending',badge(v?.dispatch,v?.dispatchReview),'cfm400-center')+
 td('stages','Stage Status','<span class="cfmPendingStageTag '+stage.tone+'">'+esc(message)+'</span>')+
 td('action','Action','<button type="button" class="cfm400-open" aria-haspopup="dialog" aria-label="Open '+esc(wo)+' details" data-cfm400-open="'+esc(r.workNo||'')+'">Open ›</button>')+
 '</tr>';
}
let orderDialog,detailId='';
function showOrderDetails(id){
 const r=getOrder(id);if(!r||!orderDialog)return;
 detailId=id;
 orderDialog.querySelector('#cfmPendingOrderTitle').textContent=(r.workNo||'Work Order')+' · Order Details';
 const field=(k,v)=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v||'Not recorded')+'</dd></div>';
 const qty=num(r.orderQty),cut=num(r.cutQty),v=verdict(r);
 orderDialog.querySelector('#cfmPendingDetailBody').innerHTML=
  '<dl class="cfmPendingDetailMeta">'+field('Party / Company',r.party)+field('PO No.',r.poNo||r.customerPoNo)+
  field('EFPPL / Item Code',r.efpplCode||r.itemCode||r.eagleCode)+field('Product',r.description)+
  field('Order Qty',fmt(qty))+field('Cut Qty',fmt(cut))+field('Cutting Pending',v?.cutReview||(v?.cutting==null?'—':fmt(v.cutting)))+field('Reported Dispatch Qty',v?.sent==null?'—':fmt(v.sent))+(v?.historicalApplied?field('Historical adjustment (no slip)',fmt(v.sent-v.liveSent)):'')+field('Dispatch Pending',v?.dispatchReview||(v?.dispatch==null?'—':fmt(v.dispatch)))+'</dl>'+targetSizePanel(r)+
  '<h3>Recorded production stages</h3>'+stageItems(r)+
  '<p class="cfmPendingNote">Cutting and Dispatch are separate. Do not repeat cutting while a register entry needs review.</p>';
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
  board.querySelector('#cfm400Rows').innerHTML='<tr><td colspan="9" class="cfm400-empty">'+(error?'Cloud verification unavailable — reconnect and refresh.':'Verifying live Cloud Pending Orders…')+'</td></tr>';
  board.querySelector('#cfm400Status').textContent='Waiting for verified Cloud data. No local orders have been substituted.';
  return;
 }
 const parties=[...new Set(all.map(r=>String(r.party||'').trim()).filter(Boolean))].sort();
 const products=[...new Set(all.map(r=>String(r.description||'').trim()).filter(Boolean))].sort();
 options(partySel,parties,'All Parties');
 options(productSel,products,'All Products');
 const display=viewRows(all);
 const fingerprint=JSON.stringify([snapshot()?.version,all.map(x=>[x.workNo,x.poNo,x.customerPoNo,x.party,x.itemCode,x.efpplCode,x.eagleCode,x.description,x.orderQty,x.cutQty,x.status,x.dispatchStatus,x.cutEntryPending,x.archived,x.stitchingDone,x.threadCutDone,x.gunFinishDone,x.packingDone,x.cuttingTargetSizes,x.size,x.productSize,x.width]),partySel.value,productSel.value,searchEl?.value,statusEl?.value,selected,error]);
 if(sig===fingerprint)return;
 sig=fingerprint;
 const checked=[...results().values()],opened=all.filter(isOpen),ship=checked.filter(v=>v.dispatchOpen),cut=checked.filter(v=>v.cutOpen);
 const sum=(rows,key)=>rows.reduce((t,v)=>t+v[key],0);
 board.querySelector('#cfm400Stats').innerHTML=[
 ['▱','Dispatch Pending WOs',ship.length],['▤','Dispatch Pending Qty',sum(ship,'dispatch')],['✂','Cutting Pending Qty',sum(cut,'cutting')],['⚠','WOs to Verify',checked.filter(v=>v.cutReview||v.dispatchReview).length]
 ].map(v=>'<div class="cfm400-kpi"><span class="cfm400-kicon">'+v[0]+'</span><span><small>'+v[1]+'</small><strong>'+fmt(v[2])+'</strong></span></div>').join('');
 allLabel.textContent='All Parties · '+ship.length+' WO · '+fmt(sum(ship,'dispatch'))+' dispatch pending';allPrint.disabled=false;
 const visible=display.slice(0,250);
 board.querySelector('#cfm400Rows').innerHTML=visible.length?visible.map(tableRow).join(''):'<tr><td colspan="9" class="cfm400-empty">No verified Work Orders match the selected filters.</td></tr>';
 board.querySelector('#cfm400Status').textContent=(error?'Last verified Cloud snapshot • recheck unavailable':'Verified Cloud Pending • no data changed')+' · '+display.length+' results'+(display.length>250?' · First 250 shown; use Search to narrow':'')+' · '+checked.filter(v=>v.historicalApplied).length+' owner-confirmed old dispatch corrections reflected · Packing Slip is still mandatory for new dispatch and billing';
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
 board.innerHTML='<div class="cfm400-head"><div class="cfm400-heading"><span class="cfm400-icon">▤</span><div><h2>Pending Orders</h2><p>Cutting Pending and Dispatch Pending are separate</p></div></div><details class="cfm400-quick"><summary>⚡ Quick Actions ▾</summary><div class="cfm400-quick-panel"></div></details></div>'+
 '<div class="cfm400-kpis" id="cfm400Stats"></div><div class="cfm400-filterhost"></div><div class="cfm400-status" id="cfm400Status">Verifying Cloud Orders…</div>'+
 '<div class="cfm400-tablebox"><table class="cfm400-table"><thead><tr><th scope="col">Work Order / PO No.</th><th scope="col">Party / Company</th><th scope="col">Product</th><th scope="col">Order Qty</th><th scope="col">Cut Qty</th><th scope="col">Cutting Pending</th><th scope="col">Dispatch Pending</th><th scope="col">Stage Status</th><th scope="col">Action</th></tr></thead><tbody id="cfm400Rows"></tbody></table></div>'+
 '<div class="cfm400-printall" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0;padding:10px 12px;border:1px solid #d1e1ed;border-radius:10px;background:#eef6f8"><strong id="cfm400AllSummary" aria-live="polite">Waiting for verified Cloud data</strong><button type="button" id="cfm400PrintAll" class="btn btn-sm" disabled>Print Dispatch Pending · All</button><button type="button" id="cfm400PrintAllCutting" class="btn btn-sm">Print Cutting Pending · All</button><small id="cfm400PrintAllStatus" role="status" style="color:#8a3a13"></small></div>'+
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
 if(statusEl){
  const open=statusEl.querySelector('option[value=OPEN]');if(open)open.textContent='Dispatch Pending';
  statusEl.add(new Option('Cutting Pending / Verify','CUTTING'),1);
 }
 for(const [mode,title] of [['dispatch','Print Dispatch Pending'],['cutting','Print Cutting Pending']]){
  const print=document.createElement('button');print.type='button';print.id=mode==='dispatch'?'cfm400PrintParty':'cfm400PrintPartyCutting';print.className='btn btn-sm';print.textContent=title;
  print.addEventListener('click',()=>printPartyPending(mode));filter.append(print);
 }
 board.querySelector('#cfm400PrintAll').addEventListener('click',()=>printPartyPending('dispatch',true));
 board.querySelector('#cfm400PrintAllCutting').addEventListener('click',()=>printPartyPending('cutting',true));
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
 window.addEventListener('cfm:pending-balances-updated',()=>{sig='';draw()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&root.classList.contains('active')){sig='';draw();window.cfmPendingVerifyCloud?.()}});
 setInterval(()=>{
  if(!root.classList.contains('active')||document.hidden)return;
  if(typeof cfmPendingLastChecked!=='undefined'&&Date.now()-cfmPendingLastChecked>60000)window.cfmPendingVerifyCloud?.();
  draw();
 },3000);
 draw();
 if(typeof window.cfmPendingVerifyCloud==='function')Promise.resolve(window.cfmPendingVerifyCloud()).finally(()=>{sig='';draw()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
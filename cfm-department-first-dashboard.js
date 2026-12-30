/* Dashboard navigation only. Existing department records and workflow stay intact. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const nf=new Intl.NumberFormat('en-IN');
function go(view){
 try{if(window.parent.CFM_ERP_NAV?.open(view))return;}catch(_){}
 window.showView?.(view);
}
let root=null, card=null, lastPending=null, cloudFailed=false;
const modes=[
 ['Cutting','CUT','plan','Cutting'],
 ['Stitching','STI','plan','Stitching'],
 ['Thread Cutting','THR','person','Thread Cutting'],
 ['Gun Finishing','GUN','person','Gun Finishing'],
 ['Final QC','FQC','sop','FQC'],
 ['Packing','PKG','plan','Packing'],
 ['Labeling','LBL','label',''],
 ['Dispatch','DSP','pane','dispatch'],
 ['Store / Material','SRL','pane','stock'],
 ['Bill / Challan','BIL','docs',''],
 ['Plant Cleaning','PCL','sop','PCL'],
 ['Machine Cleaning','MCL','sop','MCL'],
 ['Electrical / Maintenance','ECL','sop','ECL'],
 ['Packing Room Cleaning','RCL','sop','RCL'],
 ['Material Receiving / QC','MR','sop','MR']
];
function orderSummary(payload){
 try{
  const balances=[...(window.CFM_PENDING_BALANCES.reportAssess||window.CFM_PENDING_BALANCES.assess)(payload).values()];
  const open=balances.filter(v=>v.dispatchOpen);
  return {work:open.length,balance:open.reduce((t,v)=>t+v.dispatch,0)};
 }catch(_){return null}
}
function paint(){
 if(!card)return;
 card.querySelector('strong').textContent=lastPending?nf.format(lastPending.work)+' open WOs':cloudFailed?'Unavailable':'Checking Cloud…';
 card.querySelector('small').textContent=lastPending?nf.format(lastPending.balance)+' Nos. dispatch pending'+(cloudFailed?' · Last check':''):'Verified Pending Orders';
}
function onSnapshot(payload){lastPending=orderSummary(payload);cloudFailed=!lastPending;paint();}
window.addEventListener('cfm:pending-balances-updated',e=>onSnapshot(e.detail));
function fail(){cloudFailed=true;paint();}
function ensurePersonMatchLink(report=$('cfmPersonDashboard')){
 if(!report||report.querySelector('#cfmPersonMatchShortcut'))return;
 const link=document.createElement('a');link.id='cfmPersonMatchShortcut';
 link.href='./department-dashboard.html?rev=7797693#pMatchWO';
 link.target='_blank';link.rel='noopener';
 link.textContent='Person Entry Match · WO & Date';
 link.style.cssText='display:inline-block;margin:6px 0 10px;padding:8px 12px;border-radius:7px;border:1px solid #b8d4c8;background:#eff8f3;color:#15513d;font-weight:750;text-decoration:none';
 const title=report.querySelector('h2,h3,h4');
 if(title)title.after(link);else report.prepend(link);
}
function mountEagleBrand(el){
 const topbar=document.querySelector('header.topbar');
 const sync=document.getElementById('cloudSyncBadge');
 const statusGroup=sync?.parentElement;
 const nextToSync=!!(topbar&&statusGroup?.parentElement===topbar);
 const target=nextToSync?topbar:(el.querySelector('.cfmHomeTitle .cfmCommandBrand')||el.querySelector('.cfmHomeTitle'));
 const brand=window.CFM_EAGLE_BRAND;
 if(!target||target.querySelector('#cfmDashboardEagleLogo')||!brand?.logoBluePath||!brand?.logoGreenPath||!brand?.wordmarkPath)return;
 const logo=document.createElement('span');
 logo.id='cfmDashboardEagleLogo';
 logo.style.cssText='display:inline-flex;align-items:center;flex:0 0 auto;max-width:100%;line-height:0';
 logo.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 630 187" width="132" height="39" role="img" aria-label="Eagle Filtration Product Pvt. Ltd. — Since 1992" focusable="false" style="display:block;max-width:100%;height:auto">'+
 '<path d="'+brand.logoBluePath+'" fill="#1f4c97" fill-rule="evenodd"/>'+
 '<path d="'+brand.logoGreenPath+'" fill="#2caa52" fill-rule="evenodd"/>'+
 '<path d="'+brand.wordmarkPath+'" transform="translate(222 26) scale(.85)" fill="#ee2737" fill-rule="evenodd"/>'+
 '<text x="223" y="121" fill="#1b9850" font-family="Arial,sans-serif" font-weight="700" font-size="19">FILTRATION PRODUCT PVT. LTD.</text>'+
 '<text x="223" y="153" fill="#1f4c97" font-family="Arial,sans-serif" font-weight="700" font-size="20">SINCE 1992</text></svg>';
 if(nextToSync){
  const rules=document.createElement('style');
  rules.textContent=`
   header.topbar > #cfmDashboardEagleLogo{display:none!important}
   body:has(#view-dashboard.active) header.topbar > #cfmDashboardEagleLogo{
    display:inline-flex!important;box-sizing:border-box;flex:0 1 224px!important;min-width:0;
    width:224px;padding:2px 6px;border:1px solid #c8dbd2;border-radius:7px;background:#fff;margin-right:8px;
   }
   header.topbar > #cfmDashboardEagleLogo svg{width:100%;max-height:54px;height:auto}
   @media(max-width:760px){
    body:has(#view-dashboard.active) header.topbar > #cfmDashboardEagleLogo{
     width:min(44vw,178px);flex-basis:min(44vw,178px)!important;padding:2px 4px;margin-right:4px
    }
    header.topbar > #cfmDashboardEagleLogo svg{max-height:43px}
   }
  `;
  document.head.append(rules);
  statusGroup.before(logo);
 }else target.prepend(logo);
}
function mount(el){
 if(root)return;
 root=el;
 mountEagleBrand(el);
 const nav=root.querySelector('.cfmHomeTabs');
 const quick=root.querySelector('.cfmQuickTools');
 if(quick)quick.dataset.cfmPane='tools';
 const strip=document.createElement('div');strip.className='cfmDeptFrontStatus';strip.setAttribute('aria-label','Live overview');
 const stock=$('cfmStockDashSummary');

 card=document.createElement('button');card.type='button';card.id='cfmDeptPending';
 card.innerHTML='<span>Pending Orders</span><strong>Checking Cloud…</strong><small>Verified Pending Orders</small>';
 card.addEventListener('click',()=>go('pending'));
 strip.append(card);if(stock)strip.append(stock);nav.before(strip);
 const shortcuts=document.createElement('nav');shortcuts.id='cfmFrontShortcuts';shortcuts.setAttribute('aria-label','Dashboard shortcuts');
 const daily=[
  ['search','Search'],['refresh','Refresh'],['alertHistory','🔔 Alerts'],['bill','Bill Request'],['challan','Challan'],['cut','Cutting Entry'],['packing','Packing Slip'],['label','Eagle Label'],['print','Fast Print'],['cuttingPrint','Cutting Paper'],['work','Daily Person Work'],['editPersonWork','Manage Person Entries'],['po','PO / Work Order'],['manageWO','Edit / Delete WO'],['manualWO','WO / Auto Size'],['pending','Pending Orders'],['store','Stock'],['srltracker','Serial / SRL']
 ];
 const more=[
  ['productionQC','QC Toolkit'],['dashboard','Dashboard'],['excel','Excel'],['docs','Documents'],['print','Print'],['backup','Backup'],['settings','Settings'],['departments','All Departments'],['orderControl','Order Control Center'],['qtyCheck','Qty Check'],['srlLabel','SRL Label'],['active','Active SRL'],['cleaning','Cleaning SOPs']
 ];
 const buttons=list=>list.map(([key,label])=>'<button type="button" data-front-shortcut="'+key+'">'+label+'</button>').join('');
 const menu=(name)=>'<details class="cfmCompactMore"><summary>'+name+'</summary><div class="cfmCompactMoreList"><button type="button" class="cfmMoreArrow" data-more-scroll="-1" aria-label="Scroll tools left">‹</button><div class="cfmMoreTrack" tabindex="0" role="group" aria-label="More Tools, scroll left or right">'+buttons(more)+'</div><button type="button" class="cfmMoreArrow" data-more-scroll="1" aria-label="Scroll tools right">›</button></div></details>';
 shortcuts.innerHTML=buttons(daily)+menu('More Tools')+'<button type="button" data-front-shortcut="home" id="cfmFrontClose" hidden>Close Details</button>';
 strip.after(shortcuts);
 const resumeDashboard=action=>{
  if($('view-dashboard')?.classList.contains('active'))return true;
  go('dashboard');
  if($('view-dashboard')?.classList.contains('active'))return true;
  return false;
 };
 const runShortcut=e=>{
  const arrow=e.target.closest('[data-more-scroll]');
  if(arrow){
   const track=arrow.parentElement.querySelector('.cfmMoreTrack');
   track?.scrollBy({left:Number(arrow.dataset.moreScroll)*Math.max(150,Math.floor(track.clientWidth*.7)),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
   return;
  }
  const control=e.target.closest('[data-front-shortcut]'),action=control?.dataset.frontShortcut;if(!action)return;
  const details=control.closest('details');if(details)details.open=false;
  const alert=$('cfmDeptFrontAlert');alert.textContent='';
  const pane=name=>root.querySelector('[data-cfm-open="'+name+'"]')?.click();
  const launch=id=>{const target=$(id);if(target)target.click();else alert.textContent='This option is loading. Try again shortly.';};
  const parentLaunch=id=>{let b;try{b=window.parent.document.getElementById(id);}catch(_){}if(b)b.click();else alert.textContent='This option is loading. Try again shortly.';};
  const rootOnly=['departments','home','work','srlLabel','active'].includes(action);
  if(rootOnly&&!resumeDashboard()){alert.textContent='Dashboard is loading. Try again shortly.';return;}
  if(action==='dashboard'){go('dashboard');pane('home');return;}
  if(['pending','srltracker','search','excel','docs','backup','settings'].includes(action)){go(action);return;}
  if(action==='departments'||action==='home'){pane(action);return;}
  if(action==='editPersonWork'){
   const report=$('view-deptwork'), date=$('deptWorkDate'), group=$('deptReportGroup'), from=$('cfmPersonDashboardDate')?.value;
   if(!report||typeof window.showView!=='function'){alert.textContent='Daily Person Work Report is loading. Try again shortly.';return;}
   if(date&&from)date.value=from;
   if(group)group.value='ALL';
   window.showView('deptwork');
   report.scrollIntoView({block:'start'});
   return;
  }
  if(action==='work'){
   const tab=root.querySelector('[data-cfm-open="work"]'),report=$('cfmPersonDashboard');
   if(!tab||!report){alert.textContent='Daily Person Work is loading. Try again shortly.';return;}
   tab.click();
   const entry=$('cfmEmpEntry');if(entry)entry.open=true;
   ensurePersonMatchLink(report);report.scrollIntoView({block:'start'});
   return;
  }
  if(action==='alertHistory'||action==='qtyCheck'){
   const page=action==='alertHistory'?'./department-dashboard.html?rev=alert-history#cfmAlertHistory':'./department-dashboard.html?rev=qty-check#cfmNextDayPlan';
   window.top.location.assign(new URL(page,document.baseURI).href);return;
  }
  if(action==='refresh'){
   if(!window.confirm('Refresh ERP? Unsaved entries may be lost.'))return;
   let button;try{button=window.parent.document.querySelector('#cfmWorkNav [data-frame-refresh]');}catch(_){}
   if(button)button.click();else alert.textContent='Refresh is unavailable. Save your work before reloading the ERP.';
   return;
  }
  if(action==='manageWO'){if(window.CFM_WO_CORRECT_V413?.open)window.CFM_WO_CORRECT_V413.open();else alert.textContent='Work Order tools are loading. Try again shortly.';return;}
  if(action==='po'){parentLaunch('cfmPOOpen');return;}
  if(action==='manualWO'){
   window.top.location.assign(new URL('./fast-work-order.html?v=430',document.baseURI).href);return;
  }
  if(action==='bill'||action==='challan'){
   go('docs');
   const type=$('billRequestType'),form=$('billRequestPreview')?.closest('.bill-request-panel');
   if(!type||!form){alert.textContent='Bill / Challan form is loading. Try again shortly.';return;}
   type.value=action==='challan'?'CHALLAN':'BILL';type.dispatchEvent(new Event('change',{bubbles:true}));
   requestAnimationFrame(()=>form.scrollIntoView({block:'start'}));return;
  }
  if(action==='cut'){
   go('cutting');
   const entry=$('view-cutting')?.querySelector('[onclick="openCuttingForm()"]');
   if(entry)entry.click();else if(typeof window.openCuttingForm==='function')window.openCuttingForm();
   return;
  }
  if(action==='productionQC'){const qc=window.CFMProductionQC;if(qc?.open)qc.open();else alert.textContent='QC Toolkit is loading. Try again shortly.';return;}
  if(action==='orderControl'){launch('ocOpen');return;}
  if(action==='print'){launch('cfmUnifiedPrintLaunch');return;}
  if(action==='cuttingPrint'){window.top.location.assign(new URL('./cutting-print-live.html?v=r480',document.baseURI).href);return;}
  if(action==='cleaning'){
   if(typeof window.cfmOpenCleaningSopToday==='function')window.cfmOpenCleaningSopToday();else alert.textContent='Cleaning SOPs are loading. Try again shortly.';
   return;
  }
  if(action==='packing'){launch('packSlipOpen');return;}
  if(action==='label'){launch('woLabelLaunch');return;}
  if(action==='store'){
   try{if(window.parent.CFM_ERP_NAV?.openStoreNow())return;}catch(_){}
   go('store');return;
  }
  if(action==='srlLabel'){
   go('store');
   requestAnimationFrame(()=>{const panel=document.querySelector('#view-store .cfmSrlSheetBar');if(panel){panel.scrollIntoView({block:'nearest'});$('storeSearch')?.focus({preventScroll:true});}});
   return;
  }
  if(action==='active'){
   const sel=$('cfmStockDashFilter'),q=$('cfmStockDashQuery');if(sel){sel.value='open';sel.dispatchEvent(new Event('change',{bubbles:true}));}if(q){q.value='';q.dispatchEvent(new Event('input',{bubbles:true}));}
   pane('stock');
  }
 };
 shortcuts.addEventListener('click',runShortcut);
 const header=document.querySelector('header.topbar');
 if(header){
  const headerMenu=document.createElement('div');headerMenu.id='cfmCompactHeaderNav';headerMenu.innerHTML=menu('More Tools');
  headerMenu.addEventListener('click',runShortcut);header.append(headerMenu);
  document.body.classList.add('cfm-compact-nav-ready');
 }
 document.addEventListener('click',e=>{for(const el of document.querySelectorAll('.cfmCompactMore[open]'))if(!el.contains(e.target))el.open=false;});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')for(const el of document.querySelectorAll('.cfmCompactMore[open]')){el.open=false;el.querySelector('summary')?.focus();}});
 const jump=document.createElement('button');jump.type='button';jump.dataset.cfmOpen='departments';jump.textContent='Departments';nav.append(jump);
 const home=document.createElement('button');home.type='button';home.dataset.cfmOpen='home';home.textContent='Overview';nav.append(home);
 const feedback=document.createElement('p');feedback.id='cfmDeptFrontAlert';feedback.setAttribute('role','status');shortcuts.after(feedback);
 const block=document.createElement('section');block.id='cfmDeptFirst';block.dataset.cfmPane='departments';block.hidden=true;block.setAttribute('aria-label','ERP departments');
 block.innerHTML='<h3>All Departments</h3><div class="cfmDeptGrid"></div><nav class="cfmDeptSecondary" aria-label="Department reports"><button type="button" data-cfm-jump="work">Daily Person Work</button><button type="button" data-cfm-jump="production">Production Status</button></nav>';
 feedback.after(block);
 const grid=block.querySelector('.cfmDeptGrid');
 for(const [name,id,kind,value] of modes){
  const node=document.createElement(kind==='plan'?'a':'button');
  node.className='cfmDeptTile';node.dataset.deptFirst=id;
  if(kind==='plan'){node.href='./department-dashboard.html?rev=eagle-white&dept='+encodeURIComponent(value);node.target='_top';}
  else node.type='button';
  const title=document.createElement('strong');title.textContent=name;
  const arrow=document.createElement('span');arrow.className='cfmDeptArrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='›';
  node.append(title,arrow);grid.append(node);
  if(kind==='plan')continue;
  node.addEventListener('click',()=>{
   $('cfmDeptFrontAlert').textContent='';
   if(kind==='sop'){
    if(typeof window.cfmOpenDepartmentSop==='function')window.cfmOpenDepartmentSop(value);
    else $('cfmDeptFrontAlert').textContent='Checklist is loading. Try again shortly.';
   }else if(kind==='pane'){root.querySelector('[data-cfm-open="'+value+'"]')?.click();}
   else if(kind==='docs'){go('docs');}
   else if(kind==='label'){
    const launch=$('woLabelLaunch');
    if(launch)launch.click();else $('cfmDeptFrontAlert').textContent='Eagle Label is loading. Try again shortly.';
   }else if(kind==='person'){
    root.querySelector('[data-cfm-open="work"]')?.click();
    const sel=$('cfmPersonDashboardDept');
    if(sel&&[...sel.options].some(option=>option.value===value)){sel.value=value;sel.dispatchEvent(new Event('change',{bubbles:true}));}
    $('cfmPersonDashboard')?.scrollIntoView({block:'start'});
   }
  });
 }
 block.querySelector('.cfmDeptSecondary').addEventListener('click',e=>{
  const mode=e.target.closest('[data-cfm-jump]')?.dataset.cfmJump;
  if(!mode)return;
  if(mode==='work'){const d=$('cfmPersonDashboardDept');if(d){d.value='';d.dispatchEvent(new Event('change',{bubbles:true}));}}
  root.querySelector('[data-cfm-open="'+mode+'"]')?.click();
 });
 window.CFM_FACTORY_MOTION?.mount(root.querySelector('.cfmHomeTitle')||feedback);
 paint();
}
function showPane(mode){
 if(mode==='work')ensurePersonMatchLink();
 const b=$('cfmFrontClose');if(b)b.hidden=mode==='home';
 for(const el of root?.querySelectorAll('[data-front-shortcut],[data-cfm-jump]')||[])el.setAttribute('aria-pressed',String((el.dataset.frontShortcut||el.dataset.cfmJump)===(mode==='stock'?'active':mode)));
}
window.CFM_DEPT_FIRST_DASH=Object.freeze({mount,onSnapshot,fail,orderSummary,showPane});
})();

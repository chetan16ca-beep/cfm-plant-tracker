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
 const pending=Array.isArray(payload?.pending)?payload.pending:null;
 if(!pending||typeof window.cfmPendingOpenOrder!=='function')return null;
 const open=pending.filter(window.cfmPendingOpenOrder);
 return {work:open.length,balance:open.reduce((t,r)=>t+Math.max(0,Number(r.orderQty)-Number(r.cutQty||0)),0)};
}
function paint(){
 if(!card)return;
 card.querySelector('strong').textContent=lastPending?nf.format(lastPending.work)+' open WOs':cloudFailed?'Unavailable':'Checking Cloud…';
 card.querySelector('small').textContent=lastPending?nf.format(lastPending.balance)+' Nos. cutting balance'+(cloudFailed?' · Last check':''):'Verified Pending Orders';
}
function onSnapshot(payload){lastPending=orderSummary(payload);cloudFailed=!lastPending;paint();}
function fail(){cloudFailed=true;paint();}
function mount(el){
 if(root)return;
 root=el;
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
 shortcuts.innerHTML='<button type="button" data-front-shortcut="work" aria-controls="cfmPersonDashboard">Daily Person Work</button><button type="button" data-front-shortcut="orderControl" aria-haspopup="dialog">Order Control Center</button><button type="button" data-front-shortcut="departments">All Departments</button><a target="_top" href="./department-dashboard.html?rev=alert-history#cfmAlertHistory" data-front-shortcut="alertHistory">🔔 Notification History</a><a target="_top" href="./department-dashboard.html?rev=qty-check#cfmNextDayPlan" data-front-shortcut="qtyCheck">Qty Check</a><button type="button" data-front-shortcut="print">Print</button><a target="_top" href="./index.html?view=store&amp;rev=store-direct2" data-front-shortcut="store">Store</a><button type="button" data-front-shortcut="packing">Packing Slip</button><button type="button" data-front-shortcut="label">Label</button><button type="button" data-front-shortcut="srlLabel">SRL Label</button><button type="button" data-front-shortcut="active">Active SRL</button><button type="button" data-front-shortcut="cleaning">Cleaning SOPs</button><button type="button" data-front-shortcut="tools">More Tools</button><button type="button" data-front-shortcut="home" id="cfmFrontClose" hidden>Close Details</button>';
 strip.after(shortcuts);
 shortcuts.addEventListener('click',e=>{
  const action=e.target.closest('[data-front-shortcut]')?.dataset.frontShortcut;if(!action)return;
  const alert=$('cfmDeptFrontAlert');alert.textContent='';
  const pane=name=>root.querySelector('[data-cfm-open="'+name+'"]')?.click();
  const launch=id=>{const control=$(id);if(control)control.click();else alert.textContent='This option is loading. Try again shortly.'};
  if(action==='departments'||action==='tools'||action==='home'){pane(action);return;}
  if(action==='work'){
   const tab=root.querySelector('[data-cfm-open="work"]'),report=$('cfmPersonDashboard');
   if(!tab||!report){alert.textContent='Daily Person Work is loading. Try again shortly.';return;}
   tab.click();
   const entry=$('cfmEmpEntry');if(entry)entry.open=true;
   report.scrollIntoView({block:'start'});
   return;
  }
  if(action==='orderControl'){launch('ocOpen');return;}
  if(action==='print'){launch('cfmUnifiedPrintLaunch');return;}
  if(action==='cleaning'){
   if(typeof window.cfmOpenCleaningSopToday==='function')window.cfmOpenCleaningSopToday();else alert.textContent='Cleaning SOPs are loading. Try again shortly.';
   return;
  }
  if(action==='packing'){launch('packSlipOpen');return;}
  if(action==='label'){launch('woLabelLaunch');return;}
  if(action==='store'){
   if(e.defaultPrevented||e.button>0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   try{if(window.parent.CFM_ERP_NAV?.openStoreNow())e.preventDefault();}catch(_){}
   return;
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
 });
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
 const b=$('cfmFrontClose');if(b)b.hidden=mode==='home';
 for(const el of root?.querySelectorAll('[data-front-shortcut],[data-cfm-jump]')||[])el.setAttribute('aria-pressed',String((el.dataset.frontShortcut||el.dataset.cfmJump)===(mode==='stock'?'active':mode)));
}
window.CFM_DEPT_FIRST_DASH=Object.freeze({mount,onSnapshot,fail,orderSummary,showPane});
})();

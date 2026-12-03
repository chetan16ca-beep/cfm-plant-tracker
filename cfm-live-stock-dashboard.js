/* Read-only Dashboard stock from the same saved Cloud snapshot as Production. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const T=v=>String(v??'').trim(), K=v=>T(v).toUpperCase();
const E=x=>T(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const meter=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2,minimumFractionDigits:2});
const length=x=>meter.format(x)+' m';
const time=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit'});
let view=null, data=null, checkedAt=null, problem=false, userRefresh=null, full=false;
function readRows(payload){
 const store=payload?.store, cutting=payload?.cutting;
 if(!Array.isArray(store)||!Array.isArray(cutting))throw Error('Stock snapshot incomplete');
 const visible=new Set(physicalStockRows(payload)), count=new Map();
 for(const r of store){const key=K(r?.srlNo);if(key)count.set(key,(count.get(key)||0)+1)}
 const usedEstimate=new Set(cutting.filter(r=>r?._stockUsageEstimated===true&&r?._redPenPendingStock!==true).map(r=>K(r.srlNo)));
 const seen=new Set(), results=[];
 for(const r of store){
  const serial=T(r?.srlNo), key=K(serial);if(!serial||seen.has(key))continue;seen.add(key);
  const kind=r._physicalReconStatus, included=visible.has(r);
  let qty=null, status='Verify', badge='review';
  if(count.get(key)>1){status='Duplicate SRL'}
  else if(kind==='NOT_PHYSICAL'){status='Not in physical stock';badge='closed'}
  else if(kind==='METER_PENDING'){status='Meter pending'}
  else if(!included){status='Not verified for physical stock'}
  else {
   const v=srlBalance(r,payload);
   if(Number.isFinite(v)&&v>=0){
    qty=v;
    if(v===0){status='No balance';badge='closed'}
    else if(kind==='ESTIMATED'){status='Estimated';badge='estimate'}
    else if(kind==='COUNTED'&&usedEstimate.has(key)){status='Usage estimated';badge='estimate'}
    else if(kind==='COUNTED'){status='Measured';badge='measured'}
    else{status='Legacy balance';badge='estimate'}
    const hold=K(r.status||r.excelTrackerStatus);
    if(qty>0&&['HOLD','BLOCKED','RESERVED','CLOSED','ZERO'].includes(hold)){status=hold==='ZERO'||hold==='CLOSED'?'Check closed status':hold;badge='review'}
   }
  }
  results.push({serial,cloth:T(r.quality||r.description||r.efpplCode)||'—',width:T(r.width),code:T(r.efpplCode),rack:T(r.rack),qty,status,badge, included});
 }
 return results.sort((a,b)=>b.serial.localeCompare(a.serial,undefined,{numeric:true,sensitivity:'base'}));
}
function setState(payload,at=new Date()){
 try {data=readRows(payload);checkedAt=at;problem=false;}catch(_){problem=true;}
 paint();
}
function fail(){problem=true;paint();}
function paint(){
 if(!view)return;
 const summary=$('cfmStockDashSummary'),status=$('cfmStockDashStatus');
 status.textContent=problem?checkedAt?'Cloud unavailable · last checked '+time.format(checkedAt)+' IST':'Cloud stock unavailable. Refresh to try again.':checkedAt?'Live Cloud · checked '+time.format(checkedAt)+' IST':'Reading saved Cloud stock…';
 if(!data){summary.textContent=problem?'Live Stock · unavailable':'Live Stock';return;}
 const last=data.find(r=>/^EFPPL03\/\d+$/i.test(r.serial));
 $('cfmStockDashLatest').textContent=last?'Latest saved SRL: '+last.serial:'';
 const eligible=data.filter(r=>r.included&&r.qty>0&&r.badge!=='review');
 const total=eligible.reduce((n,r)=>n+r.qty,0), measured=eligible.filter(x=>x.badge==='measured').reduce((n,r)=>n+r.qty,0);
 if(summary.closest('.cfmDeptFrontStatus'))summary.innerHTML='<span>Live Stock</span><strong>'+E(length(total))+'</strong><small>'+eligible.length+' rolls'+(problem?' · Last check':'')+'</small>';
 else summary.textContent='Live Stock · '+length(total)+' · '+eligible.length+' rolls'+(problem?' (last check)':'');
 $('cfmStockDashTotals').innerHTML='<span><b>'+E(length(total))+'</b> balance</span><span><b>'+E(length(measured))+'</b> measured</span><span><b>'+E(length(Math.max(0,total-measured)))+'</b> estimated / legacy</span><span><b>'+eligible.length+'</b> rolls with balance</span>';
 const q=K($('cfmStockDashQuery').value),mode=$('cfmStockDashFilter').value;
 const hits=data.filter(r=>(mode==='all'||(mode==='verify'?(r.qty==null||r.badge==='review'):r.included&&r.qty>0&&r.badge!=='review'))&&(!q||K([r.serial,r.cloth,r.code,r.width,r.rack].join(' ')).includes(q)));
 const visible=full?hits:hits.slice(0,12);
 $('cfmStockDashRows').innerHTML=visible.map(r=>'<tr><td><strong>'+E(r.serial)+'</strong></td><td>'+E(r.cloth)+(r.rack?'<small>Rack '+E(r.rack)+'</small>':'')+'</td><td>'+E(r.width||'—')+(r.width?'″':'')+'</td><td class="cfmDashStockBalance"><strong>'+(r.qty===null?'—':E(length(r.qty)))+'</strong></td><td><span class="cfmDashStockBadge '+r.badge+'">'+E(r.status)+'</span></td></tr>').join('')||'<tr><td colspan="5">No matching rolls. Choose All records to search history.</td></tr>';
 $('cfmStockDashRowCount').textContent=visible.length+' of '+hits.length+' rolls';
 const more=$('cfmStockDashMore');more.hidden=hits.length<=12;more.textContent=full?'Show first 12':'Show all '+hits.length;
}
function mount(root,refreshFn){
 if(view)return;
 userRefresh=refreshFn;
 const nav=root.querySelector('.cfmHomeTabs');if(!nav)return;
 const tab=document.createElement('button');tab.type='button';tab.dataset.cfmOpen='stock';tab.setAttribute('aria-pressed','false');tab.textContent='Live Stock';
 nav.insertBefore(tab,nav.querySelector('[data-cfm-open="tools"]'));
 const summary=document.createElement('button');summary.type='button';summary.id='cfmStockDashSummary';summary.textContent='Live Stock';summary.addEventListener('click',()=>tab.click());nav.after(summary);
 view=document.createElement('section');view.id='cfmStockDash';view.dataset.cfmPane='stock';view.hidden=true;
 view.innerHTML='<header><div><small>SRL INVENTORY</small><h3>Live Stock</h3><p id="cfmStockDashStatus" role="status">Reading saved Cloud stock…</p><p id="cfmStockDashLatest"></p></div><div><button type="button" id="cfmStockDashRefresh">Refresh</button><button type="button" id="cfmStockDashStore">Open Store</button></div></header>'+
 '<div id="cfmStockDashTotals" aria-label="Inventory totals"></div><div class="cfmDashStockControls"><label>Find roll or cloth<input id="cfmStockDashQuery" type="search" placeholder="SRL no., cloth, code, width or rack"></label><label>Show<select id="cfmStockDashFilter"><option value="open">With balance</option><option value="verify">Needs verification</option><option value="all">All records</option></select></label></div>'+
 '<div class="cfmDashStockTable"><table aria-label="Live stock by roll"><thead><tr><th scope="col">SRL No.</th><th scope="col">Cloth</th><th scope="col">Width</th><th scope="col">Balance</th><th scope="col">Status</th></tr></thead><tbody id="cfmStockDashRows"><tr><td colspan="5">Waiting for the saved stock report.</td></tr></tbody></table></div><footer><span id="cfmStockDashRowCount"></span><button id="cfmStockDashMore" type="button" hidden>Show all</button></footer>';
 summary.after(view);
 $('cfmStockDashRefresh').addEventListener('click',()=>{if(typeof userRefresh==='function')userRefresh();});
 $('cfmStockDashStore').addEventListener('click',()=>window.showView?.('store'));
 $('cfmStockDashQuery').addEventListener('input',()=>{full=false;paint();});
 $('cfmStockDashFilter').addEventListener('change',()=>{full=false;paint();});
 $('cfmStockDashMore').addEventListener('click',()=>{full=!full;paint();});
 paint();
}
window.CFM_LIVE_STOCK_DASH=Object.freeze({mount,accept:setState,fail,readRows});
})();

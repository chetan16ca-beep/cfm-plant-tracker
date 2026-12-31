/* Arrange verified automation summaries together on the actual Dashboard. No data changes. */
(function(root){
'use strict';
const ids=['cfmAutoEntryInbox','cfmBillChallanTracker','cfmMeasurementRecovery','cfmSmartCuttingGroups','cfmAutoStockViews','cfmRollCloseReport','cfmAutoProductionViews','cfmAutoCustomerViews','cfmAutoSystemSafety'];
const el=(tag,txt)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;return n};
function groups(payload){
 const m=new Map(), unknown=[],b=(root.CFM_VERIFIED_AUTO_DATA?.balances(payload)||root.CFM_PENDING_BALANCES.assess(payload));
 for(const [o,v] of b){if(!v.cutOpen)continue;const cloth=String(o.cloth||o.quality||'').trim(),w=Number(o.width),name=cloth.toUpperCase().replace(/\s+/g,'');
  if(!name||!Number.isFinite(w)||w<=0){unknown.push({wo:o.workNo,party:o.party});continue;}
  const key=name+'|'+w;if(!m.has(key))m.set(key,{cloth,width:w,qty:0,orders:[]});const g=m.get(key);g.qty+=v.cutting;g.orders.push({wo:o.workNo,party:o.party,product:o.description,qty:v.cutting});}
 return {rows:[...m.values()].sort((a,b)=>b.orders.length-a.orders.length||b.qty-a.qty||a.cloth.localeCompare(b.cloth)),unknown};
}
root.CFM_SMART_CUTTING_GROUPS={groups};
if(typeof document==='undefined')return;
let center,grid,card,last,checked=0;
function mount(){
 const front=document.getElementById('cfmFinalFront'),anchor=document.getElementById('cfmFrontShortcuts');if(!front||!anchor)return false;
 if(!center){
  center=el('section');center.id='cfmAutomationCenter';center.style.cssText='margin:8px 12px;padding:12px;border:1px solid #cddce7;border-radius:12px;background:#f5f9fc;color:#172b40';
  const title=el('h2','Automatic ERP Tools');title.style.cssText='font-size:18px;margin:0 0 4px';const sub=el('p','Existing verified records · no extra entry · expand any tool');sub.style.cssText='margin:0 0 9px;font-size:12px;color:#475569';
  grid=el('div');grid.id='cfmAutomationGrid';grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:8px;align-items:start';
  const styles=el('style');styles.textContent='#cfmAutomationGrid > section{margin:0!important;min-width:0}#cfmAutomationGrid > section:has(details[open]){grid-column:1/-1}#cfmAutomationCenter h2,#cfmAutomationCenter h3{overflow-wrap:anywhere}#cfmAutomationCenter details summary{cursor:pointer;font-weight:650}';
  center.append(styles,title,sub,grid);anchor.after(center);
  const b=el('button','Automatic ERP Tools');b.type='button';b.id='cfmAutoCenterShortcut';b.onclick=()=>center.scrollIntoView({block:'start'});anchor.prepend(b);
 }
 if(!card){
  card=el('section');card.id='cfmSmartCuttingGroups';card.style.cssText='padding:10px 12px;border:1px solid #d8e3ed;border-radius:12px;background:white;color:#172b40';
  const h=el('h3','Smart Cutting Groups');h.style.margin='0 0 4px';const p=el('p','Checking Cloud…');p.id='cfmSmartCutSummary';p.style.cssText='font-size:12px;margin:5px 0';
  const d=el('details');d.append(el('summary','Same quality & roll width work orders'));const body=el('div');body.id='cfmSmartCutBody';body.style.cssText='overflow:auto;max-height:390px';d.append(body);d.ontoggle=paint;card.append(h,p,d);grid.append(card);
 }
 // Non-invasive DOM reorder; existing panels/handlers remain the same elements.
 for(const id of ids){const node=document.getElementById(id);if(node&&node.parentElement!==grid){const next=ids.slice(ids.indexOf(id)+1).map(x=>document.getElementById(x)).find(x=>x?.parentElement===grid);if(next)grid.insertBefore(node,next);else grid.append(node)}}
 return true;
}
function paint(){if(!mount()||!last)return;const shared=last.rows.filter(x=>x.orders.length>1);
 card.querySelector('#cfmSmartCutSummary').textContent=(Date.now()-checked>90000||!navigator.onLine?'Last verified · ':'')+shared.length+' multi-WO groups · '+shared.reduce((a,r)=>a+r.orders.length,0)+' WO · '+last.unknown.length+' cloth/width missing. No auto reservation.';
 if(!card.querySelector('details').open)return;
 const body=card.querySelector('#cfmSmartCutBody');body.replaceChildren();
 for(const g of last.rows){const p=el('p',g.cloth+' · '+g.width+'″ · '+g.qty+' pending Nos · '+g.orders.length+' WO');p.style.fontWeight='750';body.append(p);for(const o of g.orders)body.append(el('div',o.wo+' · '+o.party+' · '+o.product+' · '+o.qty+' Nos'));}
 if(last.unknown.length){const p=el('p','Cloth/width unverified: '+last.unknown.map(x=>x.wo).join(', '));p.style.color='#9a3412';body.append(p);}
}
root.addEventListener('cfm:pending-balances-updated',e=>{try{last=groups(e.detail);checked=Date.now();paint()}catch(_){last=null;if(mount())card.querySelector('#cfmSmartCutSummary').textContent='Cloud data not verified';}});
setInterval(()=>{if(mount()&&!last&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload){try{last=groups(cfmPendingBalanceSnapshot.payload);checked=Date.now();paint()}catch(_){}}},2000);
})(typeof window==='undefined'?globalThis:window);

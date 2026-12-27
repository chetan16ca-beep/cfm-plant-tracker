/* Auto planning only. Read-only Cloud snapshot; stock deduction remains in existing cutting workflow. */
(function(root){
'use strict';
const T=v=>String(v??'').trim(), N=v=>T(v).toUpperCase(), quality=v=>N(v).replace(/\s+/g,'');
const width=v=>{const n=Number(T(v).replace(/\s*(?:in(?:ches)?|["″])$/i,''));return Number.isFinite(n)&&n>0?n:null};
const positive=v=>{const n=Number(v);return Number.isFinite(n)&&n>0?n:null};
const roundUp=n=>Math.ceil(Math.max(0,n)*100-1e-8)/100;
const part=v=>({COLLAR:'COL',BOTTOM:'BOT',FILTER:'FIL','FILTER BODY':'FIL'}[N(v)]||N(v));
const sum=n=>n.reduce((a,b)=>a+b,0);
function estimate(o,remaining){
 const w=width(o.width), q=quality(o.cloth||o.quality), label=[o.description,o.description2,o.actualProductType].map(N).join(' ');
 if(!w||!q||/^(?:UNKNOWN|N\/A|NA|NONE|-)$/i.test(q))return {error:'Cloth quality / roll width missing'};
 if(N(o.measurementStatus)==='VERIFY'||!Array.isArray(o.cuttingTargetSizes)||!o.cuttingTargetSizes.length)return {error:'Measurement missing or conflicted'};
 const p=o.cuttingTargetSizes.map(r=>({part:part(r.part),l:positive(r.lengthIn),w:positive(r.widthIn)}));
 if(p.some(r=>!r.l||!r.w||Math.min(r.l,r.w)>w)||new Set(p.map(x=>x.part)).size!==p.length)return {error:'Part size / roll width needs verification'};
 if(/\b(?:DBL|DOUBLE|MULTI|TRIPLE)\b|\b[23]\s*LAYERS?\b/.test(label))return {error:'Layer quantity not confirmed'};
 let counts=null,source='';
 // These are the existing user-confirmed standard recipes in the Bag Cost
 // Calculator; dimensions are taken from the saved WO, never guessed.
 if(/\bCF\s*(?:BAG|BG)\b|CENTRIFUG/.test(label)&&/\bORD(?:INARY)?\b/.test(label)&&!/(TOP\s*L|L\s*\/\s*T)/.test(label)&&p.length===3&&['COL','BOT','FIL'].every(k=>p.some(x=>x.part===k))){
  counts={COL:2,BOT:1,FIL:1};source='CF ordinary standard · area estimate';
 }else if(N(o.eagleCode)==='EFP-P0453'&&/19\s*FINGER/.test(label)&&p.length===3){
  const expected={DIA:[45,59],FINGER:[20.25,25.5],TOPLA:[6.5,6.5]};
  if(p.every(x=>expected[x.part]?.join(',')===[x.l,x.w].sort((a,b)=>a-b).join(','))){counts={DIA:1,FINGER:19,TOPLA:19};source='Approved FBD 19-finger BOM · area estimate'}
 }else if(/SPARKLER.*(?:CLOTH|PAD)/.test(label)&&p.length===1&&p[0].part==='DIA'){
  counts={DIA:1};source='Single pad · bounding square estimate';
 }
 if(!counts)return {error:'Complete standard part / layer counts unavailable'};
 const per=sum(p.map(r=>r.l*r.w*counts[r.part]))/w/39.37;
 return {need:roundUp(per*remaining),per,quality:q,cloth:T(o.cloth||o.quality),width:w,source};
}
function build(payload,balances=root.CFM_PENDING_BALANCES,stockRoot=root.CFM_LIVE_STOCK_DASH){
 const orderBalances=(root.CFM_VERIFIED_AUTO_DATA?.balances(payload)||balances.assess(payload)),stock=(root.CFM_VERIFIED_AUTO_DATA?.stock(payload)||stockRoot.readRows(payload)),groups=new Map(),review=[],details=[],recovery=root.CFM_MEASUREMENT_RECOVERY,approved=recovery?.directory(payload.pending);
 const make=(q,w,label)=>{const key=q+'|'+w;if(!groups.has(key))groups.set(key,{q,w,label,available:0,estimated:0,need:0,wo:[],hold:0,unknown:0});return groups.get(key)};
 for(const s of stock){
  const q=quality(s.cloth),w=width(s.width);if(!q||q==='—'||!w)continue;
  const g=make(q,w,T(s.cloth));
  if(s.badge==='review'){g.hold++;continue}
  if(s.included&&Number.isFinite(s.qty)&&s.qty>0){g.available+=s.qty;if(s.badge!=='measured')g.estimated+=s.qty}
 }
 for(const [o,b] of orderBalances){
  if(b.excluded||b.shipped||o.isDummy===true||['CFM-755','CFM-756'].includes(N(o.workNo)))continue;
  if(!b.cutOpen&&!b.cutReview)continue;
  const remaining=b.cutting;
  const q=quality(o.cloth||o.quality),w=width(o.width);
  if(b.cutReview||!Number.isSafeInteger(remaining)||remaining<1){
   review.push({wo:T(o.workNo),party:T(o.party),product:T(o.description),reason:b.cutReview||'Pending cutting not confirmed'});if(q&&w)make(q,w,T(o.cloth||o.quality)).unknown++;continue;
  }
  const r=recovery?.recover(o,payload.pending,approved),use=r?.kind==='recovered'?{...o,cuttingTargetSizes:r.rows,measurementStatus:'READY'}:o;
  const calc=estimate(use,remaining);if(!calc.error&&r?.kind==='recovered')calc.source+=' · approved '+r.source;
  if(calc.error){review.push({wo:T(o.workNo),party:T(o.party),product:T(o.description),reason:calc.error});if(q&&w)make(q,w,T(o.cloth||o.quality)).unknown++;continue}
  const g=make(calc.quality,calc.width,calc.cloth);g.need+=calc.need;g.wo.push(T(o.workNo));details.push({wo:T(o.workNo),party:T(o.party),product:T(o.description),remaining,...calc});
 }
 const rows=[...groups.values()].map(g=>({...g,cutGap:roundUp(g.need-g.available),buy:roundUp(g.need+50-g.available),low:g.available<50,provisional:!!(g.estimated||g.hold||g.unknown||review.length)}));
 rows.sort((a,b)=>b.cutGap-a.cutGap||b.buy-a.buy||a.label.localeCompare(b.label)||a.w-b.w);
 return {rows,review,details};
}
root.CFM_AUTO_SHORTAGE={build,estimate};
if(typeof document==='undefined')return;
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e};
const nf=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2,minimumFractionDigits:2});let box=null,last=null,checked=0;
function mount(){
 if(box){const wip=document.getElementById('cfmLiveFactoryWip');if(wip&&wip.nextElementSibling!==box)wip.after(box);return true;}const anchor=document.getElementById('cfmFrontShortcuts');if(!anchor)return false;
 box=el('section');box.id='cfmAutoShortage';box.style.cssText='margin:8px 12px;padding:10px 12px;border:1px solid #d8e3ed;background:#fff;border-radius:12px;color:#172b40';
 const h=el('h3','Auto Cloth Shortage');h.style.margin='0 0 4px';const p=el('small','Automatic · Known pending cutting + 50 MTR minimum · No manual entry');p.style.color='#475569';
 const status=el('p','Checking Cloud…');status.id='cfmShortStatus';status.style.cssText='margin:6px 0;font-size:12px';const d=el('details'),s=el('summary','Quality / width purchase plan and WO review');d.append(s);const body=el('div');body.id='cfmShortBody';body.style.cssText='overflow:auto;max-height:460px';d.append(body);d.ontoggle=()=>{if(d.open)paintDetails()};
 box.append(h,p,status,d);const wip=document.getElementById('cfmLiveFactoryWip');if(wip)wip.after(box);else anchor.before(box);return true;
}
function table(headers,rows){const t=el('table');t.style.cssText='border-collapse:collapse;min-width:650px;width:100%;font-size:12px';const h=el('tr');for(const x of headers){const th=el('th',x);th.style.cssText='padding:5px;text-align:left;background:#edf4fa';h.append(th)}t.append(h);for(const row of rows){const tr=el('tr');for(const v of row){const td=el('td',typeof v==='number'?nf.format(v):v);td.style.cssText='padding:5px;border-bottom:1px solid #e2e8f0';tr.append(td)}if(row.at(-1)==='LOW STOCK')tr.style.background='#fff1f2';t.append(tr)}return t}
function paintDetails(){if(!last||!box?.querySelector('details').open)return;const body=box.querySelector('#cfmShortBody');body.replaceChildren();
 const action=last.rows.filter(r=>r.need>0||r.low&&r.available>0||r.unknown>0);
 body.append(el('p','Planning estimate, not a purchase order. Exact grade + width; estimated stock included separately. No incoming PO deducted. Extra sewing, nesting and waste not included.'));
 body.append(table(['Quality / width','Available m','Known need m','Cut shortage m','Refill (known + 50 m)','WO review','Status'],action.map(r=>[r.label+' · '+r.w+'″',r.available,r.need,r.cutGap,r.buy,r.unknown,r.low?'LOW STOCK':r.provisional?'Provisional':'Known demand'])));
 body.append(el('h4','Auto-calculated WOs'),table(['WO','Party','Remaining Nos','Need m','Calculation'],last.details.map(x=>[x.wo,x.party,x.remaining,x.need,x.source])));
 body.append(el('h4','Uncalculated WOs — not counted in known need'),table(['WO','Party','Product','Reason'],last.review.map(x=>[x.wo,x.party,x.product,x.reason])));
}
function status(){if(!box||!last)return;const s=last.rows,known=sum(s.map(r=>r.need)),gaps=s.filter(r=>r.cutGap>0),low=s.filter(r=>r.low&&(r.available>0||r.need>0||r.unknown>0)).length;
 box.querySelector('#cfmShortStatus').textContent=(!navigator.onLine||Date.now()-checked>90000?'Last verified · ':'Live Cloud · ')+last.details.length+' WO calculated · '+nf.format(known)+' MTR known need · '+gaps.length+' known shortage groups · '+low+' stock groups below 50 m · '+last.review.length+' WO need verification. Known demand only.';
}
function accept(payload){try{if(!mount())return;last=build(payload);checked=Date.now();status();paintDetails();}catch(_){last=null;if(mount()){box.querySelector('#cfmShortStatus').textContent='Stock / WO history unavailable; no shortage calculation';box.querySelector('#cfmShortBody').replaceChildren();}}}
root.addEventListener('cfm:pending-balances-updated',e=>accept(e.detail));
setInterval(()=>{if(mount()&&!last&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload)accept(cfmPendingBalanceSnapshot.payload);status()},5000);
})(typeof window==='undefined'?globalThis:window);

/* Read-only roll lifecycle, verified-close supplier/bill summary and exact stock shortlist. */
(function(root){
'use strict';
const T=v=>String(v??'').trim(),N=v=>T(v).toUpperCase(),quality=v=>N(v).replace(/\s+/g,'');
const width=v=>{const n=Number(T(v).replace(/\s*(?:in(?:ches)?|["″])$/i,''));return Number.isFinite(n)&&n>0?n:null};
const finite=v=>v!==''&&v!=null&&Number.isFinite(Number(v));
const validDay=v=>{const x=T(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(x))return null;const d=new Date(x+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===x?x:null};
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const validDate=(v,day)=>{const x=validDay(v);return x&&x<=day?x:null};
const dateOf=(r,day)=>validDate(r?.date||r?.cutDate,day);
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
const historyRow=r=>r&&!r.wastage&&!r.archived&&!r.deleted&&!['ARCHIVED','DELETED','CANCELLED','CANCELED','VOID','VOIDED','DRAFT'].includes(N(r.status));
const confirmedUse=r=>historyRow(r)&&r._redPenPendingStock!==true&&r._stockUsageEstimated!==true&&r._redPenVerified===true&&r._trackSrl===true&&r._stockCalcMode==='PHYSICAL_METER_OPERATOR_VERIFIED'&&finite(r._redPenUsedMtr)&&Number(r._redPenUsedMtr)>0;
const blocked=r=>['HOLD','BLOCKED','RESERVED','CLOSED','ZERO','ARCHIVED','CANCELLED','CANCELED'].includes(N(r.status||r.excelTrackerStatus));
const groupKey=(q,w)=>q+'|'+w;
function build(payload,{stockRoot=root.CFM_LIVE_STOCK_DASH,balances=root.CFM_PENDING_BALANCES,asOf=today()}={}){
 if(!validDay(asOf)||!Array.isArray(payload?.store)||!Array.isArray(payload?.cutting))throw Error('Cloud stock and usage not available');
 const canonical=(root.CFM_VERIFIED_AUTO_DATA?.stock(payload)||stockRoot.readRows(payload)),rawBy=new Map(),cutsBy=new Map(),usageKeys=new Map();
 for(const r of payload.store){const k=N(r?.srlNo);if(!k)continue;if(!rawBy.has(k))rawBy.set(k,[]);rawBy.get(k).push(r)}
 for(const r of payload.cutting){if(!historyRow(r))continue;
  for(const k of new Set([N(r.srlNo),N(r._photoPaperSrl)].filter(x=>x&&x!=='W'))){if(!cutsBy.has(k))cutsBy.set(k,[]);cutsBy.get(k).push(r)}
  if(r._rollCloseV1?.id){const id=T(r._rollCloseV1.id);if(!usageKeys.has(id))usageKeys.set(id,[]);usageKeys.get(id).push(r)}
 }
 const rows=[],closures=[],shortageGroups=new Map(),matchGroups=new Map();
 const health={available:0,measured:0,estimated:0,open:0,verify:0,closed:0,notPhysical:0,new:0,inUse:0,unknownJourney:0,unknownAge:0,age30:0,age60:0,age90:0,age30Mtr:0,age60Mtr:0,age90Mtr:0,unknownAgeMtr:0,closeReview:0};
 for(const s of canonical){
  const sr=s.serial,k=N(sr),raws=rawBy.get(k)||[],r=raws[0]||{},hist=cutsBy.get(k)||[];
  const dated=hist.filter(x=>confirmedUse(x)&&N(x.srlNo)===k).map(x=>dateOf(x,asOf));
  const actualDate=dated.filter(Boolean).sort().at(-1)||null;
  const uncertain=hist.some(x=>!confirmedUse(x)||N(x.srlNo)!==k);
  const ageUncertain=dated.some(x=>!x)||hist.some(x=>!confirmedUse(x)&&(!actualDate||!dateOf(x,asOf)||dateOf(x,asOf)>actualDate));
  const receipt=validDate(r.entryDate,asOf),usable=raws.length===1&&s.included&&Number.isFinite(s.qty)&&s.qty>0&&s.badge!=='review'&&!blocked(r)&&!r._rollCloseV1;
  let journey='VERIFY',age=null,ageBasis='Unknown / verify';
  if(raws.length!==1||s.badge==='review'||(s.qty>0&&blocked(r)))health.verify++;
  else if(r._physicalReconStatus==='NOT_PHYSICAL'){journey='NOT PHYSICAL';health.notPhysical++}
  else if(s.badge==='closed'){journey='CLOSED / zero balance';health.closed++}
  else if(usable){
   health.open++;health.available+=s.qty;if(s.badge==='measured')health.measured+=s.qty;else health.estimated+=s.qty;
   if(dated.length){journey='IN USE · verified cutting';health.inUse++}
   else if(!hist.length&&receipt&&r._physicalReconStatus==='COUNTED'&&finite(r.openingMtr)&&Number(r.openingMtr)===s.qty){journey='NEW / no recorded use';health.new++}
   else if(hist.length||uncertain){journey='IN USE / verify actual';health.unknownJourney++}
   else {journey='OPEN / earlier use unknown';health.unknownJourney++}
   if(actualDate&&!ageUncertain){age=days(actualDate,asOf);ageBasis='Last verified use'}
   else if(journey.startsWith('NEW')&&!ageUncertain){age=days(receipt,asOf);ageBasis='Receipt · no recorded use'}
   if(age===null){health.unknownAge++;health.unknownAgeMtr+=s.qty}
   else if(age>=90){health.age90++;health.age90Mtr+=s.qty}
   else if(age>=60){health.age60++;health.age60Mtr+=s.qty}
   else if(age>=30){health.age30++;health.age30Mtr+=s.qty}
  }else health.verify++;
  const q=quality(s.cloth),w=width(s.width);
  const closePending=hist.some(x=>x._rollCloseRequested===true&&!x._rollCloseV1)||(r._registerCloseNeedsVerification===true&&!r._rollCloseV1&&N(r.status)!=='CLOSED');
  const row={serial:sr,cloth:s.cloth,width:s.width,qty:s.qty,badge:s.badge,stockStatus:s.status,journey,age,ageBasis,lastActualUse:actualDate,receipt,usable:usable&&!closePending,closePending,code:T(s.code),process:T(r.process),rack:T(s.rack),supplier:T(r.supplier||r.party),bill:T(r.billNo)};
  rows.push(row);
  if(row.usable&&q&&q!=='—'&&w){const g=groupKey(q,w);if(!matchGroups.has(g))matchGroups.set(g,[]);matchGroups.get(g).push(row)}
  const c=r._rollCloseV1;
  if(c){
   const match=usageKeys.get(T(c.id))||[],cut=match[0];
   // Require the exact unique linked measured cutting close and corresponding audit; never attribute causation.
   const audit=(Array.isArray(r._stockManualLedger)?r._stockManualLedger:[]).filter(x=>x.id===c.id&&x.kind==='ROLL_SHORTAGE'&&x.after===0&&finite(x.shortageMtr)&&Number(x.shortageMtr)===Number(c.shortageMtr));
   if(raws.length!==1||!c.id||c.kind!=='ROLL_SHORTAGE'||N(r.status)!=='CLOSED'||s.qty!==0||s.badge!=='closed'||!finite(c.shortageMtr)||Number(c.shortageMtr)<0||!validDate(c.cuttingDate,asOf)||audit.length!==1||match.length!==1||!confirmedUse(cut)||N(cut.srlNo)!==k||N(cut._rollCloseV1.srlNo)!==k||T(cut.workNo)!==T(c.workNo)||dateOf(cut,asOf)!==c.cuttingDate||!finite(c.actualUsedMtr)||Number(cut._redPenUsedMtr)!==Number(c.actualUsedMtr)||Number(cut._rollCloseV1.shortageMtr)!==Number(c.shortageMtr)){health.closeReview++;continue}
   const closed={serial:sr,supplier:row.supplier||'Unknown supplier',bill:row.bill||'Unknown bill',date:c.cuttingDate,workNo:T(c.workNo),used:Number(c.actualUsedMtr),shortage:Number(c.shortageMtr)};
   closures.push(closed);const key=JSON.stringify([closed.supplier,closed.bill]);if(!shortageGroups.has(key))shortageGroups.set(key,{supplier:closed.supplier,bill:closed.bill,rolls:0,shortage:0});const g=shortageGroups.get(key);g.rolls++;g.shortage+=closed.shortage;
  }
 }
 const recommendations=[],unmatched=[];
 // Only saved cutting-open WOs qualify. No quantities are assigned or reserved.
 const orderBalances=(root.CFM_VERIFIED_AUTO_DATA?.balances(payload)||balances.assess(payload));
 const sortRolls=(a,b)=>Number(b.badge==='measured')-Number(a.badge==='measured')||Number(b.journey.startsWith('IN USE'))-Number(a.journey.startsWith('IN USE'))||((a.receipt||'9999').localeCompare(b.receipt||'9999'))||a.qty-b.qty||a.serial.localeCompare(b.serial);
 for(const [o,b] of orderBalances){if(!b.cutOpen||b.excluded||b.shipped||o.isDummy===true||['CFM-755','CFM-756'].includes(N(o.workNo)))continue;
  const q=quality(o.cloth||o.quality),w=width(o.width);
  const matches=q&&w?(matchGroups.get(groupKey(q,w))||[]).filter(r=>!T(o.clothCode)||N(o.clothCode)===N(r.code)):[];
  if(!matches.length){unmatched.push({wo:T(o.workNo),cloth:T(o.cloth||o.quality),width:w,reason:!q||!w?'Exact cloth/width missing':'No verified usable exact match'});continue}
  recommendations.push({wo:T(o.workNo),party:T(o.party),cloth:T(o.cloth||o.quality),width:w,remaining:b.cutting,rolls:matches.slice().sort(sortRolls).slice(0,3),count:matches.length});
 }
 return {rows,health,closures,registerRows:readRegister(payload),shortageGroups:[...shortageGroups.values()].sort((a,b)=>b.shortage-a.shortage),recommendations,unmatched,asOf};
}
// Notebook observations are read-only. Physical usage is never inferred from paper MTR.
function readRegister(payload){
 const seen=new Set(),results=[];
 for(const p of Array.isArray(payload?.clothRegisterPages)?payload.clothRegisterPages:[]){
  const id=T(p?.id);if(!id||seen.has(id)||!Array.isArray(p.entries))continue;seen.add(id);
  for(const e of p.entries){
   if(!e||!T(e.paperSrl))continue;
   results.push({page:id,row:T(e.rowNo),recordedAt:T(p.recordedAt),period:[p.fromDate,p.throughDate].filter(Boolean).join(' to '),
    issue:T(e.issueDate),srl:T(e.paperSrl),matched:T(e.matchedSrl),party:T(e.paperParty),cloth:T(e.paperQuality),
    width:T(e.paperWidth),mtr:T(e.paperMtr),close:T(e.closeDate),used:T(e.actualUsedMtr),
    empty:e.emptyConfirmed===true,result:T(e.result)||'REVIEW'});
  }
 }
 return results;
}
root.CFM_AUTO_STOCK_VIEWS={build,readRegister};
if(typeof document==='undefined')return;
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e},fm=v=>Number.isFinite(v)?v.toLocaleString('en-IN',{maximumFractionDigits:2}):'—';
let box,last,lastPayload,verifiedAt,registerDetails,registerSearch,registerBody,registerInfo;
function mount(){
 if(box)return true;const anchor=document.getElementById('cfmFrontShortcuts');if(!anchor)return false;
 box=el('section');box.id='cfmAutoStockViews';box.style.cssText='margin:8px 12px;padding:10px 12px;border:1px solid #d8e3ed;border-radius:12px;background:white;color:#172b40';
 const h=el('h3','Stock Health & SRL Journey');h.style.margin='0 0 4px';
 const info=el('p','Waiting for verified Cloud stock…');info.id='cfmAutoStockInfo';info.style.cssText='font-size:12px;margin:6px 0';
 const reg=el('section');reg.id='cfmDailyClothRegister';reg.style.cssText='margin:9px 0;padding:11px;border:1px solid #acccd8;border-radius:10px;background:#f4fafc';
 const regHead=el('h3','Daily Cloth Register');regHead.style.cssText='margin:0 0 7px;color:#153d5a';
 const blank=el('a','🖨 Print Blank A4 • 25 entries');blank.href=new URL('./daily-cloth-register-print.html?print=1',root.top.location.href).href;blank.target='_blank';blank.rel='noopener';blank.style.cssText='display:inline-block;background:#155575;color:white;text-decoration:none;font-weight:700;padding:9px 12px;border-radius:7px';
 const shortcut=el('button','Daily Cloth Register');shortcut.id='cfmDailyClothRegisterShortcut';shortcut.type='button';shortcut.onclick=()=>reg.scrollIntoView({block:'start',behavior:'auto'});anchor.prepend(shortcut);
 registerInfo=el('p','Checking saved register pages…');registerInfo.style.cssText='font-size:12px;margin:7px 0';
 registerDetails=el('details');const rs=el('summary','View saved register entries');registerSearch=el('input');registerSearch.type='search';registerSearch.placeholder='Search SRL, supplier, quality or date';registerSearch.style.cssText='width:100%;margin:8px 0;padding:8px;border:1px solid #abc7d4;border-radius:6px';
 registerBody=el('div');registerBody.style.cssText='overflow:auto;max-height:420px';
 registerDetails.append(rs,registerSearch,registerBody);registerDetails.ontoggle=paintRegister;registerSearch.oninput=paintRegister;
 reg.append(regHead,blank,registerInfo,registerDetails);box.append(reg);
 const d=el('details'),s=el('summary','Rolls · shortage by supplier/bill · ageing · exact roll suggestions');const body=el('div');body.id='cfmAutoStockBody';body.style.cssText='max-height:500px;overflow:auto';d.append(s,body);d.ontoggle=paint;box.append(h,info,d);anchor.before(box);return true;
}
function table(headers,rows){const t=el('table');t.style.cssText='min-width:620px;width:100%;border-collapse:collapse;font-size:12px';const h=el('tr');for(const name of headers){const x=el('th',name);x.style.cssText='background:#edf4fa;text-align:left;padding:5px';h.append(x)}t.append(h);for(const row of rows){const tr=el('tr');for(const c of row){const x=el('td',typeof c==='number'?fm(c):c);x.style.cssText='padding:5px;border-bottom:1px solid #e2e8f0';tr.append(x)}t.append(tr)}return t}
function paintRegister(){
 if(!registerInfo||!last)return;
 const rows=last.registerRows||[],n=rows.filter(r=>r.result.startsWith('REVIEW')).length,reported=rows.filter(r=>r.result.includes('CLOSE REPORTED')&&!r.result.startsWith('REVIEW')).length;
 registerInfo.textContent=rows.length+' saved paper rows · '+n+' review · '+reported+' closure reports pending actual verification. Paper MTR is not consumption.';
 if(!registerDetails.open)return;
 const q=N(registerSearch.value),matches=rows.filter(r=>!q||N([r.srl,r.matched,r.party,r.cloth,r.issue,r.close,r.period,r.result].join(' ')).includes(q));
 registerBody.replaceChildren(matches.length?table(['Row / Period','Issue Date','Paper SRL / matched','Supplier','Quality','Width','Paper MTR','Close Date','Actual used','ERP status'],matches.map(r=>[r.row+' / '+r.period,r.issue||'—',r.srl+(r.matched?' / '+r.matched:''),r.party,r.cloth,r.width,r.mtr,r.close||'—',r.used||'—',r.result])):el('p','No matching saved register entries.'));
}
function status(){if(!last||!box)return;const h=last.health;const fresh=navigator.onLine&&Date.now()-verifiedAt<90000;box.querySelector('#cfmAutoStockInfo').textContent=(fresh?'Verified snapshot':'Last verified snapshot')+' · '+fm(h.available)+' MTR available ('+h.open+' SRL; measured '+fm(h.measured)+', estimated '+fm(h.estimated)+') · '+h.verify+' verify · '+h.closed+' zero/closed · '+h.notPhysical+' not physical · '+h.age90+' aged 90+ days';}
function paint(){if(!mount()||!last)return;status();paintRegister();if(!box.querySelector('#cfmAutoStockBody')?.parentElement.open)return;
 const b=box.querySelector('#cfmAutoStockBody');b.replaceChildren();const h=last.health;
 b.append(el('p','NEW / no recorded use '+h.new+' · Verified IN USE '+h.inUse+' · Unknown/open '+h.unknownJourney+' · Age 30–59 days '+h.age30+' rolls / '+fm(h.age30Mtr)+' m; 60–89 '+h.age60+' / '+fm(h.age60Mtr)+' m; 90+ '+h.age90+' / '+fm(h.age90Mtr)+' m; unknown '+h.unknownAge+' / '+fm(h.unknownAgeMtr)+' m. Age uses verified dated cutting or receipt with no recorded use; older/uncertain records are not proof of inactivity.'));
 b.append(el('h4','SRL journey'),table(['SRL','Quality / width','Balance m','Journey','Last verified use','Age / basis','Rack'],last.rows.map(r=>[r.serial,r.cloth+' · '+r.width,r.qty===null?'—':r.qty,r.journey+' · '+r.stockStatus+(r.closePending?' · CLOSE pending; not suggested':''),r.lastActualUse||'—',r.age===null?'Unknown':r.age+' d · '+r.ageBasis,r.rack||'—'])));
 b.append(el('h4','Verified close shortage by recorded supplier / bill'),el('p','This reports closure differences only; it does not identify who caused them. Missing or unmatched closure audit entries excluded: '+h.closeReview+'. Actual purchase rates not recorded in the Cloud roll schema; use the separate cloth-rate master.'));
 b.append(last.shortageGroups.length?table(['Supplier','Bill','Closed rolls','Shortage m'],last.shortageGroups.map(r=>[r.supplier,r.bill,r.rolls,r.shortage])):el('p','No verified close shortage entries yet.'));
 if(last.closures.length)b.append(table(['SRL','Supplier / bill','WO','Date','Actual used m','Shortage m'],last.closures.map(r=>[r.serial,r.supplier+' / '+r.bill,r.workNo,r.date,r.used,r.shortage])));
 b.append(el('h4','Exact cloth / width shortlist · '+last.recommendations.length+' WO matched'),el('p','Measured rolls first, then opened/used rolls where recorded. Estimated balances identified. Same roll may appear against more than one WO. Not reserved or deducted; process/code, fit/layout and required metres still need verification.'));
 b.append(table(['WO','Party','Quality / width','Cut pending Nos','Suggested SRLs / available m'],last.recommendations.map(r=>[r.wo,r.party,r.cloth+' · '+r.width,r.remaining,r.rolls.map(s=>s.serial+' '+fm(s.qty)+' m ('+[s.badge,s.code,s.process].filter(Boolean).join(' · ')+')').join(' · ')+(r.count>3?' +'+(r.count-3)+' more':'')])));
 if(last.unmatched.length)b.append(el('h4','Unmatched WOs'),table(['WO','Quality','Width','Reason'],last.unmatched.map(r=>[r.wo,r.cloth||'—',r.width||'—',r.reason])));
}
function accept(payload){try{if(last&&payload===lastPayload){verifiedAt=Date.now();status();return}last=build(payload);lastPayload=payload;verifiedAt=Date.now();paint()}catch(e){last=null;if(mount()){box.querySelector('#cfmAutoStockInfo').textContent='Stock views unavailable · verify Cloud data';box.querySelector('#cfmAutoStockBody').replaceChildren()}}}
root.addEventListener('cfm:pending-balances-updated',e=>accept(e.detail));
setInterval(()=>{if(!last&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload)accept(cfmPendingBalanceSnapshot.payload);if(last&&!box)paint();status()},5000);
})(typeof window==='undefined'?globalThis:window);

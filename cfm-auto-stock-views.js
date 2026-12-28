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
function registerClassify(row,stockRows,closures){
 if(row.result.startsWith('REVIEW')||!row.matched)return 'VERIFY';
 if(closures.some(c=>N(c.serial)===N(row.matched)))return 'CLOSED VERIFIED';
 const matched=stockRows.filter(c=>N(c.serial)===N(row.matched));
 if(row.close||matched.some(c=>c.closePending))return 'CLOSE REPORTED / VERIFY';
 if(matched.length===1&&matched[0].usable&&row.issue)return 'OPEN';
 return 'VERIFY';
}
function registerFilter(rows,stockRows,closures,q='',cloth='',state=''){
 return rows.map(r=>({...r,registerStatus:registerClassify(r,stockRows,closures)})).filter(r=>(!q||N([r.srl,r.matched,r.party,r.cloth,r.issue,r.close,r.period,r.result,r.registerStatus].join(' ')).includes(N(q)))&&(!cloth||quality(r.cloth)===cloth)&&(!state||r.registerStatus===state));
}
function registerPrintHTML(rows, snapshotLabel){
 const escape=v=>T(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pages=[];for(let i=0;i<rows.length;i+=25)pages.push(rows.slice(i,i+25));
 const review=rows.filter(r=>r.result.startsWith('REVIEW')).length;
 const headers=['No.','Issue date','Paper SRL / matched','Supplier','Cloth quality','Width (in)','Paper MTR','Close date','Actual used','Empty','ERP status'];
 const widths=[4,9,18,11,12,6,8,9,7,5,11];
 const logo="<svg width=\"49\" height=\"43\" viewBox=\"0 0 210 187\" xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M202,96L199,96L194,100L177,107L173,107L172,108L169,108L164,110L158,110L157,111L137,112L136,113L119,116L131,116L132,117L136,117L145,127L143,130L138,127L135,127L122,133L103,149L92,155L89,155L86,157L84,157L84,158L98,158L105,155L115,148L125,143L129,143L130,142L152,143L158,141L162,136L172,133L177,127L179,127L185,124L190,120L191,116L190,117L188,115L194,111L199,105L202,99Z M50,70L48,73L48,88L50,93L50,102L52,104L52,107L55,114L57,115L58,118L66,126L70,128L73,128L74,129L85,128L89,124L89,115L87,110L84,106L78,101L75,100L73,97L71,97L56,83L51,74Z M66,123L67,122L73,122L74,123L72,126Z M67,119L68,118L71,119L69,121Z M72,112L73,113L73,117L72,118L70,116Z M57,112L59,111L62,114L62,116L61,117L57,114Z M67,110L69,109L70,111L69,112Z M56,101L57,102L56,105L55,104Z M66,98L74,103L81,110L85,118L83,122L81,123L79,122L77,114L73,107L72,107L68,102L64,100Z M59,96L61,93L63,94L62,97Z M54,87L55,86L57,88L55,89Z M53,82L54,84L52,86L51,84Z M52,5L43,14L38,22L36,28L36,44L35,45L30,39L26,30L26,27L23,29L20,35L19,44L18,45L19,53L21,58L27,65L27,67L26,68L17,62L8,52L7,53L6,59L10,72L19,82L28,88L27,89L20,88L9,81L8,81L8,85L11,92L16,98L24,104L26,104L34,108L33,110L23,109L23,111L34,120L42,124L56,129L65,131L59,127L53,121L47,111L46,105L44,101L44,73L45,72L45,67L46,66L47,59L48,58L50,59L52,66L58,77L70,89L80,96L91,106L96,116L95,131L89,140L82,145L79,145L76,147L68,148L67,149L69,152L77,156L95,149L109,136L112,130L112,125L113,124L113,120L112,119L113,118L107,109L98,99L92,94L89,89L87,88L77,76L70,66L69,63L66,60L60,48L56,37L56,32L54,26L54,19L55,18L55,13L57,8L57,3Z\" fill=\"#185293\" fill-rule=\"evenodd\"/><path d=\"M9,105L9,122L11,126L12,132L20,147L35,164L42,168L45,171L64,180L68,180L76,183L102,183L120,178L131,172L136,168L147,157L152,147L135,162L118,171L115,171L110,173L101,173L100,174L90,173L86,171L83,171L65,161L43,157L37,153L35,153L33,151L34,150L37,150L40,152L47,152L52,154L56,154L61,157L63,157L62,152L55,144L43,138L38,138L27,133L19,125L13,114L10,104Z M63,29L62,31L78,30L79,31L97,32L100,34L103,34L116,40L118,40L123,44L126,45L134,51L141,59L144,61L150,69L160,88L164,100L164,104L165,106L168,105L168,88L167,87L166,79L160,66L160,64L150,49L143,43L142,41L134,35L114,25L111,25L106,23L98,23L97,22L79,23L75,25L72,25L65,29Z\" fill=\"#30a857\" fill-rule=\"evenodd\"/></svg>";
 const sheet=(part,i)=>`<main class="sheet"><header>${logo}<div><strong>EAGLE FILTRATION PRODUCT PVT. LTD.</strong><small>Manufacturing | Store &amp; Material Control</small></div><div class="ref">CFM / STORE<br>RECORDED REGISTER</div></header><h1>DAILY CLOTH ROLL ISSUE &amp; CLOSING REGISTER</h1><div class="meta">Saved paper rows: ${rows.length} &nbsp; | &nbsp; Review: ${review} &nbsp; | &nbsp; ${escape(snapshotLabel)}<br>Register period: ${escape([...new Set(part.map(r=>r.period).filter(Boolean))].join(' / '))}</div><table><colgroup>${widths.map(w=>'<col style="width:'+w+'%">').join('')}</colgroup><thead><tr>${headers.map(h=>'<th>'+escape(h)+'</th>').join('')}</tr></thead><tbody>${part.map((r,j)=>'<tr>'+[i*25+j+1,r.issue,r.srl+(r.matched&&r.matched!==r.srl?' / '+r.matched:''),r.party,r.cloth,r.width,r.mtr,r.close,r.used,r.empty?'YES':'',[r.registerStatus,r.result].filter(Boolean).join(' · ')].map(v=>'<td>'+escape(v)+'</td>').join('')+'</tr>').join('')}</tbody></table><p>Paper MTR is not consumption. Close reported does not establish physical closing or shortage. Blank fields remain unverified.</p><footer><span>EAGLE | CFM DAILY REGISTER</span><span>Page ${i+1} / ${pages.length}</span></footer></main>`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CFM - Saved Cloth Register</title><style>@page{size:A4 portrait;margin:7mm}*{box-sizing:border-box}body{margin:0;background:#eaf0f4;color:#223747;font-family:Arial,sans-serif}.toolbar{text-align:center;padding:12px;background:#183d5d;position:sticky;top:0}.toolbar button{font-weight:700;border:0;border-radius:5px;padding:9px 18px;color:#183d5d;background:white}.sheet{width:196mm;background:white;margin:10px auto;padding:0}header{display:flex;align-items:center;gap:9px;border-bottom:1.6pt solid #183d5d;padding:4px 0 5px}header strong{font-size:11pt;color:#183d5d}header small{display:block;font-size:8pt;color:#5d7381}.ref{margin-left:auto;text-align:right;font-size:8pt;white-space:nowrap}h1{text-align:center;font-size:11pt;color:#183d5d;margin:5px 0}.meta{background:#eaf1f5;border:1px solid #8f9da6;padding:5px;font-size:8pt;margin-bottom:4px}table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:7pt}th,td{border:.5pt solid #8f9da6;text-align:center;vertical-align:middle;overflow-wrap:anywhere;padding:2px}th{height:9mm;background:#eaf1f5;color:#183d5d;font-size:7pt}td{height:7.5mm}p{font-size:7pt;color:#526875}footer{border-top:.6pt solid #183d5d;display:flex;justify-content:space-between;font-size:7pt;padding-top:4px}@media print{body{background:white}.toolbar{display:none}.sheet{margin:0;width:100%;break-after:page}.sheet:last-child{break-after:auto}header,.meta,table{print-color-adjust:exact;-webkit-print-color-adjust:exact}tr{break-inside:avoid}}</style></head><body><div class="toolbar"><button id="print">Print Saved Register A4</button> <button id="close">Close</button></div>${pages.map(sheet).join('')}</body></html>`;
}
root.CFM_AUTO_STOCK_VIEWS={build,readRegister,registerPrintHTML,registerClassify,registerFilter};
if(typeof document==='undefined')return;
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e},fm=v=>Number.isFinite(v)?v.toLocaleString('en-IN',{maximumFractionDigits:2}):'—';
let box,last,lastPayload,verifiedAt,registerDetails,registerSearch,registerBody,registerInfo,registerPrint,registerCloth,registerState;
function mount(){
 if(box)return true;const anchor=document.getElementById('cfmFrontShortcuts');if(!anchor)return false;
 box=el('section');box.id='cfmAutoStockViews';box.style.cssText='margin:8px 12px;padding:10px 12px;border:1px solid #d8e3ed;border-radius:12px;background:white;color:#172b40';
 const h=el('h3','Stock Health & SRL Journey');h.style.margin='0 0 4px';
 const info=el('p','Waiting for verified Cloud stock…');info.id='cfmAutoStockInfo';info.style.cssText='font-size:12px;margin:6px 0';
 const reg=el('section');reg.id='cfmDailyClothRegister';reg.style.cssText='margin:9px 0;padding:11px;border:1px solid #acccd8;border-radius:10px;background:#f4fafc';
 const regHead=el('h3','Daily Cloth Register');regHead.style.cssText='margin:0 0 7px;color:#153d5a';
 const blank=el('a','🖨 Print Blank A4 • 25 entries');blank.href=new URL('./daily-cloth-register-print.html?print=1',root.top.location.href).href;blank.target='_blank';blank.rel='noopener';blank.style.cssText='display:inline-block;background:#155575;color:white;text-decoration:none;font-weight:700;padding:9px 12px;border-radius:7px';
 registerPrint=el('button','🖨 Print Saved Register A4');registerPrint.type='button';registerPrint.disabled=true;registerPrint.style.cssText='margin:4px 0 4px 6px;background:#17633f;color:white;border:0;border-radius:7px;font-weight:700;padding:9px 12px';registerPrint.onclick=()=>{
  const rows=visibleRegisterRows();if(!rows.length)return;
  const w=root.open('','_blank');if(!w){registerInfo.textContent='Allow pop-ups to print saved register.';return}
  try{const label='Last verified: '+new Date(verifiedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' | '+(registerCloth.value||'All cloth')+' / '+(registerState.value||'All status');w.document.open();w.document.write(registerPrintHTML(rows,label));w.document.close();w.opener=null;w.document.getElementById('print').onclick=()=>w.print();w.document.getElementById('close').onclick=()=>w.close();w.focus();w.print()}catch(e){w.close();registerInfo.textContent='Print unavailable. Please retry.'}
 };
 const shortcut=el('button','Daily Cloth Register');shortcut.id='cfmDailyClothRegisterShortcut';shortcut.type='button';shortcut.onclick=()=>reg.scrollIntoView({block:'start',behavior:'auto'});anchor.prepend(shortcut);
 registerInfo=el('p','Checking saved register pages…');registerInfo.style.cssText='font-size:12px;margin:7px 0';
 registerDetails=el('details');const rs=el('summary','View saved register entries');registerSearch=el('input');registerSearch.type='search';registerSearch.placeholder='Search SRL, supplier, quality or date';registerSearch.style.cssText='width:100%;margin:8px 0;padding:8px;border:1px solid #abc7d4;border-radius:6px';
 const filterBar=el('div');filterBar.style.cssText='display:flex;gap:7px;flex-wrap:wrap;margin:6px 0';
 registerCloth=el('select');registerCloth.setAttribute('aria-label','Cloth quality');registerCloth.append(new Option('All cloth',''));
 registerState=el('select');registerState.setAttribute('aria-label','Roll status');for(const state of ['','OPEN','CLOSED VERIFIED','CLOSE REPORTED / VERIFY','VERIFY'])registerState.append(new Option(state||'All status',state));
 for(const f of [registerCloth,registerState]){f.style.cssText='padding:8px;border:1px solid #abc7d4;border-radius:6px;background:white;max-width:100%';f.onchange=()=>{registerDetails.open=true;paintRegister()}}
 filterBar.append(registerCloth,registerState);
 registerBody=el('div');registerBody.style.cssText='overflow:auto;max-height:420px';
 registerDetails.append(rs,registerSearch,registerBody);registerDetails.ontoggle=paintRegister;registerSearch.oninput=paintRegister;
 reg.append(regHead,blank,registerPrint,filterBar,registerInfo,registerDetails);box.append(reg);
 const d=el('details'),s=el('summary','Rolls · shortage by supplier/bill · ageing · exact roll suggestions');const body=el('div');body.id='cfmAutoStockBody';body.style.cssText='max-height:500px;overflow:auto';d.append(s,body);d.ontoggle=paint;box.append(h,info,d);anchor.before(box);return true;
}
function table(headers,rows){const t=el('table');t.style.cssText='min-width:620px;width:100%;border-collapse:collapse;font-size:12px';const h=el('tr');for(const name of headers){const x=el('th',name);x.style.cssText='background:#edf4fa;text-align:left;padding:5px';h.append(x)}t.append(h);for(const row of rows){const tr=el('tr');for(const c of row){const x=el('td',typeof c==='number'?fm(c):c);x.style.cssText='padding:5px;border-bottom:1px solid #e2e8f0';tr.append(x)}t.append(tr)}return t}
function visibleRegisterRows(){
 return last?registerFilter(last.registerRows||[],last.rows||[],last.closures||[],registerSearch.value,registerCloth.value,registerState.value):[];
}
function paintRegister(){
 if(!registerInfo||!last)return;
 const rows=last.registerRows||[],n=rows.filter(r=>r.result.startsWith('REVIEW')).length,reported=rows.filter(r=>r.result.includes('CLOSE REPORTED')&&!r.result.startsWith('REVIEW')).length;
 const prev=registerCloth.value,cloths=[...new Set(rows.map(r=>quality(r.cloth)).filter(Boolean))].sort();
 if(cloths.join('|')!==Array.from(registerCloth.options).slice(1).map(o=>o.value).join('|')){registerCloth.replaceChildren(new Option('All cloth',''),...cloths.map(q=>new Option(q,q)));registerCloth.value=cloths.includes(prev)?prev:''}
 const matches=visibleRegisterRows();registerPrint.disabled=!matches.length;registerPrint.textContent='🖨 Print Saved A4 • '+matches.length+' entries';
 const counts=registerFilter(rows,last.rows,last.closures).reduce((a,r)=>(a[r.registerStatus]=(a[r.registerStatus]||0)+1,a),{});
 registerInfo.textContent=matches.length+' shown / '+rows.length+' saved paper rows · '+(counts.OPEN||0)+' open · '+(counts['CLOSED VERIFIED']||0)+' closed verified · '+(counts['CLOSE REPORTED / VERIFY']||0)+' close reported · '+(counts.VERIFY||0)+' verify. Paper MTR is not consumption.';
 if(!registerDetails.open)return;
 registerBody.replaceChildren(matches.length?table(['Row / Period','Issue Date','Paper SRL / matched','Supplier','Quality','Width','Paper MTR','Close Date','Actual used','ERP status'],matches.map(r=>[r.row+' / '+r.period,r.issue||'—',r.srl+(r.matched?' / '+r.matched:''),r.party,r.cloth,r.width,r.mtr,r.close||'—',r.used||'—',r.registerStatus+' · '+r.result])):el('p','No matching saved register entries.'));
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
function accept(payload){try{if(last&&payload===lastPayload){verifiedAt=Date.now();status();return}last=build(payload);lastPayload=payload;verifiedAt=Date.now();paint()}catch(e){last=null;if(mount()){registerPrint.disabled=true;box.querySelector('#cfmAutoStockInfo').textContent='Stock views unavailable · verify Cloud data';box.querySelector('#cfmAutoStockBody').replaceChildren()}}}
root.addEventListener('cfm:pending-balances-updated',e=>accept(e.detail));
setInterval(()=>{if(!last&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload)accept(cfmPendingBalanceSnapshot.payload);if(last&&!box)paint();status()},5000);
})(typeof window==='undefined'?globalThis:window);

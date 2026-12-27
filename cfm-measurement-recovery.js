/* Exact approved measurement recovery. Never overwrites Work Order data or guesses cutting sizes. */
(function(root){
'use strict';
const T=x=>String(x??'').trim(),N=x=>T(x).replace(/\s+/g,' ').toUpperCase();
const company=x=>{const s=N(x);return /^(ALIVUS|ALIVUS LIFE SCIENCES?(?: (?:PVT )?(?:LTD|LIMITED))?)$/.test(s)?'ALIVUS LIFE SCIENCES':s};
const ignored=o=>!o||o.archived||o.isDummy||o.dummy||o._photoCuttingQtyReview||['CANCELLED','CANCELED','DUMMY','DELETED','ARCHIVED'].includes(N(o.status));
const signature=rows=>JSON.stringify(rows.map(x=>[N(x.part),Number(x.lengthIn),Number(x.widthIn)]).sort((a,b)=>a[0].localeCompare(b[0])));
function approvalKey(o){
 if(root.CFM_MEASUREMENT_MASTER?.key)return root.CFM_MEASUREMENT_MASTER.key(o);
 const raw=N(o?.description),matches=raw.match(/^(\d{5,12})\s*[-:]?\s+(?=\S)/),desc=matches?raw.slice(matches[0].length):raw;
 const code=N(o?.eagleCode),customer=company(o?.party),extra=N(o?.description2).split('|').map(s=>s.trim()).filter(s=>s&&!/^BUYER PO CODE\s*:/i.test(s)).join(' | '),buyer=N(o?.buyerItemCode||o?.partyProductCode||matches?.[1]),cloth=N(o?.cloth),w=Number(o?.width);
 if(!code||!customer||!desc||!cloth||!Number.isFinite(w)||w<=0||o?.buyerItemCode&&matches&&N(o.buyerItemCode)!==matches[1])return '';
 return JSON.stringify([code,customer,buyer,desc,extra,cloth,w]);
}
function validRows(raw){
 try {const r=root.CFM_TARGET_SIZES.normalizeRows(raw,{strict:true});return Array.isArray(raw)&&r.length===raw.length&&new Set(r.map(x=>N(x.part))).size===r.length?r:[];}catch(_){return [];}
}
function directory(history){
 const out=new Map();
 for(const h of history){
  if(ignored(h)||!h.workNo||h.cuttingMasterApproval?.v!==1)continue;
  const key=approvalKey(h),a=h.cuttingMasterApproval,r=validRows(h.cuttingTargetSizes),entry=out.get(key||a.key)||{valid:[],conflict:false};
  if(!key||key!==a.key||!r.length||signature(r)!==a.signature||T(a.reference).length<2||T(a.reference).length>120){entry.conflict=true;if(a.key&&a.key!==key){const other=out.get(a.key)||{valid:[],conflict:false};other.conflict=true;out.set(a.key,other);}}
  else entry.valid.push({rows:r,source:T(h.workNo),ref:T(a.reference),sig:a.signature});
  out.set(key||a.key,entry);
 }
 return out;
}
function equipment(o){
 const token=N(o?.buyerItemCode||o?.partyProductCode);
 if(/^[A-Z]{1,8}[-/]?\d{2,8}$/.test(token))return token.replace(/[-/]/g,'');
 const description=N([o?.description,o?.description2].filter(Boolean).join(' '));
 const explicit=description.match(/\b(CF|FBD|SCF|MCF|ICFG|CFG|IFBD|NF|RNF|SNF)\s*(?:NO\.?\s*|[-/]\s*)(\d{2,8})(?![\d."])/);
 return explicit?(explicit[1]+explicit[2]):'';
}
function candidate(o,master){
 const code=N(o?.eagleCode),eq=equipment(o);
 if(code)return master.filter(m=>N(m.code)===code).slice(0,4);
 if(!eq)return [];
 const hits=master.filter(m=>{
  const p=N(m.product).replace(/[-/\s]/g,'');
  return p.includes(eq)||eq.startsWith('CF')&&/^CF\d{3,8}$/.test(eq)&&new RegExp('CFBAG'+eq.slice(2)+'(?!\\d)').test(p);
 });
 // Candidate-only, never assign by similar title, numeric equipment ID or party alias.
 return hits.slice(0,5);
}
function recover(o,history,approve=directory(history)){
 if(ignored(o)||N(o.measurementStatus)==='VERIFY')return {kind:'verify',reason:'Existing measurement conflict / review'};
 const own=validRows(o.cuttingTargetSizes);
 if(own.length)return {kind:'saved',rows:own,reason:!T(o.cloth)||!(Number(o.width)>0)?'Saved size · cloth / roll width missing':'Saved target sizes'};
 if(Array.isArray(o.cuttingTargetSizes)&&o.cuttingTargetSizes.length)return {kind:'verify',reason:'Existing incomplete target rows kept unchanged'};
 if(!T(o.cloth)||!(Number(o.width)>0))return {kind:'missing',reason:'Cloth quality / roll width missing'};
 const key=approvalKey(o),e=approve.get(key);
 if(e?.conflict||e&&new Set(e.valid.map(x=>x.sig)).size>1)return {kind:'verify',reason:'Conflicting approved master versions'};
 const others=history.filter(h=>h!==o&&h.workNo!==o.workNo);
 const repeat=root.CFM_AUTO_MEASUREMENT?.repeat(o,others,root.CFM_TARGET_SIZES.normalizeRows);
 if(repeat?.status==='conflict')return {kind:'verify',reason:'Identical historical order has conflicting saved sizes'};
 if(e?.valid?.length){
  const a=e.valid.find(x=>x.source!==o.workNo);
  if(a&&repeat?.status==='ready'&&signature(repeat.rows)!==a.sig)return {kind:'verify',reason:'Historical and approved dimensions disagree'};
  if(a)return {kind:'recovered',rows:a.rows,source:a.source,ref:a.ref,reason:'Exact approved master · automatic reference'};
 }
 if(repeat?.status==='ready'){
  const src=others.find(x=>x.workNo===repeat.workNo);
  if(src?.measurementStatus==='READY')return {kind:'reference',rows:repeat.rows,source:repeat.workNo,reason:'Exact historical target; approval not established'};
 }
 return {kind:'missing',reason:'No exact approved measurement available'};
}
function build(payload,master=root.CFM_FAST_EAGLE_MASTER_V417?.rows||[]){
 const history=payload.pending||[],approved=directory(history),balances=(root.CFM_VERIFIED_AUTO_DATA?.balances(payload)||root.CFM_PENDING_BALANCES.assess(payload)),list=[];
 for(const [o,b] of balances){
  if(!b.cutOpen&&!b.cutReview)continue;
  const r=b.cutReview?{kind:'held',reason:b.cutReview}:recover(o,history,approved);
  const suggestions=['missing','verify','held','reference'].includes(r.kind)?candidate(o,master):[];
  list.push({wo:T(o.workNo),party:T(o.party),product:T(o.description),cloth:T(o.cloth),width:T(o.width),pending:b.cutting,...r,suggestions});
 }
 return list;
}
root.CFM_MEASUREMENT_RECOVERY={approvalKey,directory,recover,build,candidate,equipment};
if(typeof document==='undefined'||document.getElementById('pages'))return;
const el=(tag,txt)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;return n};
let box,last,checked=0;
function mount(){
 if(box)return true;const anchor=document.getElementById('cfmFrontShortcuts');if(!anchor)return false;
 box=el('section');box.id='cfmMeasurementRecovery';box.style.cssText='margin:8px 12px;padding:10px 12px;background:white;border:1px solid #d8e3ed;border-radius:12px;color:#172b40';
 const head=el('h3','Auto Measurement Recovery');head.style.margin='0 0 4px';const info=el('div','Checking Cloud…');info.id='cfmRecoveryStatus';info.style.fontSize='12px';
 const d=el('details'),s=el('summary','WO-wise measurement & material status');s.style.marginTop='5px';const body=el('div');body.id='cfmRecoveryRows';body.style.cssText='overflow:auto;max-height:460px';d.append(s,body);d.ontoggle=paint;
 box.append(head,info,d);anchor.before(box);return true;
}
function paint(){
 if(!mount()||!last)return;
 const counts=k=>last.filter(x=>x.kind===k).length,material=last.filter(x=>['saved','recovered'].includes(x.kind)&&(!x.cloth||!(Number(x.width)>0))).length,stale=Date.now()-checked>90000||!navigator.onLine;
 box.querySelector('#cfmRecoveryStatus').textContent=(stale?'Last verified · ':'Verified Cloud · ')+counts('recovered')+' recovered · '+counts('saved')+' saved sizes · '+material+' need cloth/width · '+(counts('missing')+counts('verify')+counts('reference'))+' sizes not approved · '+counts('held')+' cutting holds. No guesses or record changes.';
 if(!box.querySelector('details').open)return;
 const body=box.querySelector('#cfmRecoveryRows');body.replaceChildren();
 const table=el('table');table.style.cssText='border-collapse:collapse;min-width:750px;width:100%;font-size:12px';const h=el('tr');for(const v of ['WO / Party','Product / Cloth','Status','Auto reference / candidate (not cutting instruction)']){const th=el('th',v);th.style.cssText='padding:6px;background:#edf4fa;text-align:left';h.append(th)}table.append(h);
 for(const r of last){const tr=el('tr'),ref=[r.source?'Source '+r.source:'',r.ref||'',r.rows?.map(x=>x.part+': '+x.lengthIn+' × '+x.widthIn+' in').join(' | '),...r.suggestions.map(s=>'Verify candidate '+s.code+' · '+s.product+' · '+s.measurement)].filter(Boolean).join(' · ');
  for(const v of [r.wo+' · '+r.party,r.product+' · '+(r.cloth||'cloth missing')+' · '+(r.width||'width missing'),r.reason,ref||'No approved reference']){const td=el('td',v);td.style.cssText='padding:6px;border-bottom:1px solid #e2e8f0';tr.append(td)}table.append(tr)}
 body.append(table);
}
function accept(payload){try{last=build(payload);checked=Date.now();paint()}catch(_){last=null;if(mount())box.querySelector('#cfmRecoveryStatus').textContent='Cloud / measurement master unavailable';}}
root.addEventListener('cfm:pending-balances-updated',e=>accept(e.detail));
setInterval(()=>{if(!last&&typeof cfmPendingBalanceSnapshot!=='undefined'&&cfmPendingBalanceSnapshot?.payload)accept(cfmPendingBalanceSnapshot.payload);else if(!box)paint();},6000);
})(typeof window==='undefined'?globalThis:window);

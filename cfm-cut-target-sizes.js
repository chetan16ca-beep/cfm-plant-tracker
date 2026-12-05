
/* Per-Work-Order design targets. No API calls; the existing save flow owns persistence. */
(function(root){
'use strict';
const txt=v=>String(v??'').trim(),norm=v=>txt(v).replace(/\s+/g,' ').toUpperCase();
const presets={
 'CF BAG':['COL','BOT','FIL','PATTA'],
 FBD:['DIA','FINGER','TOPLA','PATTA'],
 RNF:['DIA','DIWAL','KONA','COL'],
 SNF:['BOTTOM','DIWAL','KONA'],
 BASKET:['DIA','DIWAL1','DIWAL2','COL'],
 'JET MILL FINGER BAG':['DIA','FINGER','COL'],
 'MICRONIZER JET MILL':['1st Layer','2nd Layer','3rd Layer'],
 'JET MILL':[],
 'ANF / ANFD':['1st Joint','2nd Joint'],'SPARKLER FILTER CLOTH':['Dia'],
 'FILTER PRESS':['Top cloth','Bottom cloth']
};
const scopedFamilies=new Set(['RNF','SNF','CF BAG','FBD','BASKET','JET MILL FINGER BAG','MICRONIZER JET MILL']);
function familyFor(order){
 const o=order||{},selected=norm(o.actualProductType);
 if(selected==='OTHER')return selected;
 if(/^(?:BASKET(?: FILTER BAG)?|BFB)$/.test(selected))return 'BASKET';
 if(/MICRON+I[ZS]ER/.test(selected))return 'MICRONIZER JET MILL';
 if(/\bJET[\s-]*MILL\b.*\bFINGER\b/.test(selected))return 'JET MILL FINGER BAG';
 if(Object.hasOwn(presets,selected))return selected;
 const code=norm(o.productFamilyCode||o.efpplCode);
 if(/^EFPPL-1\d{3}-FBD(?:-|$)/.test(code))return 'FBD';
 if(/^EFPPL-2\d{3}-CF(?:-|$)/.test(code))return 'CF BAG';
 const fromCode={'EFPPL-3000-RNF':'RNF','EFPPL-3001-SNF':'SNF','EFPPL-3002-BFB':'BASKET','EFPPL-3005-JM-FINGER':'JET MILL FINGER BAG','EFPPL-3006-JM-MICRONIZER':'MICRONIZER JET MILL'};
 if(Object.hasOwn(fromCode,code))return fromCode[code];
 const s=[o.description,o.description2,o.item,o.product,o.productName].map(txt).join(' ').toUpperCase();
 const rules=[
 [/SPARKLER.*CLOTH/,'SPARKLER FILTER CLOTH'],[/\bANFD?\b/,'ANF / ANFD'],
 [/\bBASKET\b|\bBFB\b/,'BASKET'],[/MICRON+I[ZS]ER/,'MICRONIZER JET MILL'],
 [/\bJET[\s-]*MILL\b.*\bFINGER\b|\bFINGER\b.*\bJET[\s-]*MILL\b/,'JET MILL FINGER BAG'],
 [/\bJET[\s-]*MILL\b/,'JET MILL'],
 [/\bFBD\b|FINGER\s*BAG/,'FBD'],[/\bSNF\b/,'SNF'],[/\bRNF\b/,'RNF'],
 [/\bCF[\s-]*BAG\b|CENTRIFUGE|\bCF[\s-]*\d/,'CF BAG'],
 [/FILTER\s*PRESS|FILTER\s*PRES\b/,'FILTER PRESS']
 ];
 return rules.find(([re])=>re.test(s))?.[1]||'';
}
function partsFor(order){return [...(presets[familyFor(order)]||[])];}
const positive=v=>/^(?:\d{1,6}(?:\.\d{1,4})?|\.\d{1,4})$/.test(v)&&Number(v)>0;
function normalizeRows(items,{strict=false}={}){
 if(!Array.isArray(items))return [];
 const out=[],used=new Set();
 if(strict&&items.length>5)throw Error('Maximum 5 Cutting Target Size rows per Work Order.');
 items.slice(0,5).forEach((item,index)=>{
  const slot=Number(item?.slot??index),part=txt(item?.part),lengthIn=txt(item?.lengthIn),widthIn=txt(item?.widthIn);
  if(!lengthIn&&!widthIn)return;
  if(!Number.isSafeInteger(slot)||slot<0||slot>4||used.has(slot)||!part||part.length>32||!positive(lengthIn)||!positive(widthIn)){
    if(strict)throw Error('Cutting Target Size, line '+(index+1)+': enter part name and both positive sizes in inches.');
    return;
  }
  used.add(slot);out.push({slot,part,lengthIn,widthIn});
 });
 return out.sort((a,b)=>a.slot-b.slot);
}
function joinForPrint(order,fallback,verifiedTargets){
 const manual=normalizeRows(order?.cuttingTargetSizes);
 const slots=new Map(manual.map(x=>[x.slot,x])),manualParts=new Set(manual.map(x=>partKey(x.part)));
 const parts=partsFor(order),labels=familyFor(order)?parts:fallback;
 const verifiedByPart=new Map([...verifiedTargets].map(([k,v])=>[partKey(k),v]));
 return Array.from({length:5},(_,idx)=>{
  const explicit=slots.get(idx);
  if(explicit)return {part:explicit.part,size:explicit.lengthIn+' × '+explicit.widthIn};
  const part=labels[idx]||'';
  if(manualParts.has(partKey(part)))return {part:'',size:''};
  return {part,size:part?verifiedByPart.get(partKey(part))||'':''};
 });
}

const alias={
 COL:'Collar',COLLAR:'Collar',BOT:'Bottom',BOTTOM:'Bottom',
 DIWAL:'Filter',WALL:'Filter',FIL:'Filter','FILTER BODY':'Filter',FILTER:'Filter',
 DIWAL1:'Diwal1','DIWAL 1':'Diwal1','DIWAL-1':'Diwal1',WALL1:'Diwal1','WALL 1':'Diwal1',
 DIWAL2:'Diwal2','DIWAL 2':'Diwal2','DIWAL-2':'Diwal2',WALL2:'Diwal2','WALL 2':'Diwal2',
 DOME:'Dome',PATTA:'Patta',PATTI:'Patti','DOME / PATTA':'Dome / Patta',ROPE:'Rope','ROPE / PIPE':'Rope / Pipe',
 DIA:'Dia',FINGER:'Finger',TOPLA:'Topla',KONA:'Kona',CIRCLE:'Circle',TOP:'Top',
 'ROPE HOUSE':'Rope House','ROPE GHR':'Rope House','NADA GHAR':'Rope House',
 'TOP CLOTH':'Top cloth','BOTTOM CLOTH':'Bottom cloth',
 '1ST JOINT':'1st Joint','2ND JOINT':'2nd Joint',
 '1ST LAYER':'1st Layer','1 ST LAYER':'1st Layer','LAYER 1':'1st Layer','FIRST LAYER':'1st Layer',
 '2ND LAYER':'2nd Layer','2 ND LAYER':'2nd Layer','LAYER 2':'2nd Layer','SECOND LAYER':'2nd Layer',
 '3RD LAYER':'3rd Layer','3 RD LAYER':'3rd Layer','LAYER 3':'3rd Layer','THIRD LAYER':'3rd Layer'
};
const own=(obj,k)=>Object.hasOwn(obj,k)?obj[k]:undefined;
const partKey=v=>norm(own(alias,norm(v))||v);
function deriveMasterTargets(text){
 const seen=new Map(),conflicts=new Set();
 let unmapped=0;
 const unassigned=[];
 for(const piece of txt(text).split(/[|;\n]+/).filter(s=>s.trim())){
  // Single values, shorthand and unlabeled product dimensions are reference notes.
  const x=piece.trim().match(/^([^:]{1,64}):\s*((?:\d{1,6}(?:\.\d{1,4})?|\.\d{1,4}))\s*(in(?:ch(?:es)?)?\b|["″])?\s*[x×]\s*((?:\d{1,6}(?:\.\d{1,4})?|\.\d{1,4}))\s*(in(?:ch(?:es)?)?\b|["″])?\s*$/i);
  if(!x||!positive(x[2])||!positive(x[4])){unmapped++;continue;}
  const label=norm(x[1]);
  const base=label.replace(/\s*-\s*\d+(?:\.\d+)?\s*["″]?(?:\s*[+X×]\s*\d+(?:\.\d+)?\s*["″]?)*$/,'').trim();
  const part=own(alias,label)||own(alias,base);if(!part){unmapped++;unassigned.push({label:txt(x[1]),lengthIn:x[2],widthIn:x[4]});continue;}
  const k=partKey(part),previous=seen.get(k);
  const candidate={part,lengthIn:x[2],widthIn:x[4],review:!x[5]||label!==base};
  if(previous&&(previous.lengthIn!==candidate.lengthIn||previous.widthIn!==candidate.widthIn)){conflicts.add(k);continue}
  if(!previous||previous.review&&!candidate.review)seen.set(k,candidate);
 }
 return {rows:[...seen].filter(([k])=>!conflicts.has(k)).map(([,pair])=>pair),conflicts:conflicts.size,unmapped,unassigned};
}
function repeatParty(v){
 const s=norm(v).replace(/[^A-Z0-9]+/g,' ').trim();
 return /^(ALIVUS|ALIVUS LIFE SCIENCES?(?: (?:PVT )?(?:LTD|LIMITED))?)$/.test(s)?'ALIVUS LIFE SCIENCES':s;
}
function repeatIdentity(r){
 const desc=norm(r?.description),prefix=desc.match(/^(\d{5,12})\s*[-:]?\s+(?=\S)/);
 return {party:repeatParty(r?.party),desc:prefix?desc.slice(prefix[0].length):desc,
  detail:norm(r?.description2).split('|').map(s=>s.trim()).filter(s=>s&&!/^BUYER PO CODE\s*:/i.test(s)).join(' | '),
  buyer:norm(r?.buyerItemCode||r?.partyProductCode||prefix?.[1]),eagle:norm(r?.eagleCode),cloth:norm(r?.cloth)};
}
function findRepeatTargets(order,history){
 const a=repeatIdentity(order);
 if(!a.party||!a.desc||!a.buyer&&!a.eagle)return {status:'empty'};
 const found=[];
 for(const h of Array.isArray(history)?history:[]){
  if(!h?.workNo||['CANCELLED','CANCELED'].includes(norm(h.status)))continue;
  const b=repeatIdentity(h);
  if(a.party!==b.party||a.desc!==b.desc||a.detail!==b.detail||a.buyer&&b.buyer&&a.buyer!==b.buyer||a.eagle&&b.eagle&&a.eagle!==b.eagle||a.cloth&&b.cloth&&a.cloth!==b.cloth)continue;
  if(!(a.eagle&&a.eagle===b.eagle||a.buyer&&a.buyer===b.buyer))continue;
  let rows;try{rows=normalizeRows(h.cuttingTargetSizes,{strict:true});}catch(_){continue;}
  if(!rows.length||new Set(rows.map(r=>partKey(r.part))).size!==rows.length)continue;
  const signature=JSON.stringify(rows.map(r=>[partKey(r.part),Number(r.lengthIn),Number(r.widthIn)]).sort((x,y)=>x[0].localeCompare(y[0])));
  found.push({wo:txt(h.workNo),eagle:b.eagle,rows,signature});
 }
 if(!found.length)return {status:'empty'};
 if(new Set(found.map(x=>x.signature)).size>1||new Set(found.map(x=>x.eagle).filter(Boolean)).size>1)return {status:'conflict',workNos:found.slice(-5).map(x=>x.wo)};
 found.sort((x,y)=>y.wo.localeCompare(x.wo,'en',{numeric:true}));
 return {status:'ready',workNo:found[0].wo,rows:found[0].rows};
}
const hostState=new WeakMap();
const getLines=host=>Array.from(host.querySelectorAll('[data-ct-line]'));
function controls(line){return {part:line.querySelector('[data-ct-part]'),lengthIn:line.querySelector('[data-ct-length]'),widthIn:line.querySelector('[data-ct-width]')}}
function draftNeedsReview(line){
 const state=line.cfmAutoTarget;
 if(!state?.review)return false;
 const f=controls(line);
 return Boolean(txt(f.lengthIn.value)||txt(f.widthIn.value))&&!(line.cfmEdited?.has('lengthIn')&&line.cfmEdited?.has('widthIn'));
}
function reviewVisibility(host){
 const box=host.querySelector('[data-ct-review-row]');
 if(!box)return;
 box.hidden=!getLines(host).some(draftNeedsReview);
 if(box.hidden)host.querySelector('[data-ct-confirm]').checked=false;
}
function removeUntouchedAuto(lines){
 for(const line of lines){
  const old=line.cfmAutoTarget;if(!old)continue;
  const f=controls(line),edits=line.cfmEdited||new Set(),manualDims=edits.has('lengthIn')&&edits.has('widthIn');
  for(const k of ['part','lengthIn','widthIn']){
   if(!edits.has(k)&&f[k].value===old[k]&&(k!=='part'||!manualDims)){
    f[k].value=k==='part'&&!edits.size?f[k].dataset.suggested||'':'';
    if(k==='part'&&f[k].value==='')f[k].dataset.suggested='';
   }
  }
  line.cfmAutoTarget=null;
  if(!edits.size)line.cfmEdited=new Set();
 }
}
function applyEagle(host,order,master){
 if(!host)return;
 mount(host);
 const code=norm(master?.code),state=hostState.get(host)||{};
 const status=norm(master?.status),measurement=txt(master?.measurement),lines=getLines(host),family=familyFor(order);
 const expected=new Map(partsFor(order).map(name=>[partKey(name),name]));
 const signature=JSON.stringify([family,code,status,measurement,master?.historyWorkNo,master?.conflictWorkNos,master?.historyRows,master?.approvedReference,master?.historyNeedsReview]);
 if(state.signature!==signature){
  const codeChanged=!!state.code&&state.code!==code;
  removeUntouchedAuto(lines);
  host.querySelector('[data-ct-confirm]').checked=false;
  suggest(host,order);
  const parsed=master?.historyRows?.length?{rows:master.historyRows.map(r=>({...r,review:!!master.historyNeedsReview})),conflicts:0}:status==='READY'&&code?deriveMasterTargets(measurement):{rows:[],conflicts:0};
  let used=0,preserved=0;
  if(scopedFamilies.has(family)&&!master?.historyRows?.length){
   const allowed=[];
   for(const item of parsed.rows){
    const display=expected.get(partKey(item.part));
    if(display)allowed.push({...item,part:display});
    else{
     parsed.unassigned??=[];
     parsed.unassigned.push({label:item.part,lengthIn:item.lengthIn,widthIn:item.widthIn});
     parsed.unmapped=(parsed.unmapped||0)+1;
    }
   }
   parsed.rows=allowed;
  }
  for(const raw of parsed.rows){
   const key=partKey(raw.part),item={...raw,part:expected.get(key)||raw.part};
   const sameLine=lines.find(line=>partKey(controls(line).part.value)===key);
   if(sameLine&&(sameLine.cfmEdited?.size||txt(controls(sameLine).lengthIn.value)||txt(controls(sameLine).widthIn.value))){preserved++;continue}
   const destination=sameLine||lines.find(line=>{
    const f=controls(line);
    return !line.cfmEdited?.size&&!txt(f.part.value)&&!txt(f.lengthIn.value)&&!txt(f.widthIn.value);
   })||lines.find(line=>{
    const f=controls(line);
    return !line.cfmEdited?.size&&!line.cfmAutoTarget&&f.part.value===f.part.dataset.suggested&&!txt(f.lengthIn.value)&&!txt(f.widthIn.value)
     &&!parsed.rows.some(other=>partKey(other.part)===partKey(f.part.value));
   });
   if(!destination)continue;
   const f=controls(destination);
   if(destination.cfmEdited?.size||txt(f.lengthIn.value)||txt(f.widthIn.value)){preserved++;continue}
   f.part.value=item.part;f.lengthIn.value=item.lengthIn;f.widthIn.value=item.widthIn;
   destination.cfmAutoTarget=item;used++;
  }
  const hint=host.querySelector('[data-ct-source]'), reference=host.querySelector('[data-ct-master-reference]');
  if(reference){
   const show=Boolean(code&&measurement&&status==='READY'&&!master?.historyRows?.length);
   reference.hidden=!show;
   reference.querySelector('[data-ct-ref-value]').textContent=show?measurement:'';
   reference.cfmPairs=show?(parsed.unassigned||[]):[];
   const picker=reference.querySelector('[data-ct-pick-pair]');
   picker.replaceChildren(new Option('Choose saved L × W pair',''),...reference.cfmPairs.map((x,i)=>new Option(x.label+' · '+x.lengthIn+' × '+x.widthIn,String(i))));
   reference.querySelector('[data-ct-assign]').hidden=!reference.cfmPairs.length;
   const allButton=reference.querySelector('[data-ct-use-all]');
   allButton.disabled=false;
   allButton.textContent='Load all '+reference.cfmPairs.length+' sizes';
   reference.querySelector('[data-ct-pair-status]').textContent='';
  }
  if(master?.conflictWorkNos?.length)hint.textContent='Saved sizes disagree ('+master.conflictWorkNos.join(', ')+'). Nothing filled. Verify the approved size.';
  else if(master?.historyWorkNo)hint.textContent=(master.approvedReference?'Approved Master ('+master.approvedReference+') · ':master.historyNeedsReview?'Historical suggestion · verify · ':'')+master.historyWorkNo+' · '+used+' target '+(used===1?'row':'rows')+' filled'+(preserved?' · your manual entries kept':'')+'.';
  else if(!code)hint.textContent='Choose Eagle Code for auto sizes, or type your own below.';
  else if(status==='VERIFY')hint.textContent='Multiple saved variants for '+code+'. Nothing filled automatically. Check the approved drawing or enter sizes manually.';
  else if(status!=='READY')hint.textContent='No verified sizes for '+code+'. Enter targets manually.';
  else if(!parsed.rows.length)hint.textContent=parsed.unassigned?.length
   ?'Saved sizes found for '+code+'. Load them together, then name the matching parts.'
   :'No clear part + size pairs for '+code+'. Check the Eagle source note below and enter the confirmed part sizes.';
  else{
   hint.textContent='Eagle '+code+' · '+used+' target '+(used===1?'row':'rows')+' filled'+(preserved?' · manual rows kept':'')+
    (parsed.conflicts?' · conflicting parts skipped':'')+(parsed.unmapped?' · remaining notes need review':'')+'.';
  }
  if(codeChanged&&lines.some(line=>line.cfmEdited?.size))hint.textContent+=' Verify any manual entries for the new code.';
  hostState.set(host,{signature,code});
  reviewVisibility(host);
 }
}

function mount(host){
 if(!host||host.dataset.targetEditor)return;
 host.dataset.targetEditor='1';
 host.innerHTML='<section class="cfm-target-editor" aria-label="Cutting Target Size"><h3>Cutting Target Size <small>Inches · optional</small></h3>'+
 '<p>Check each part’s Length × Width. You can type or edit any target. Saved sizes print on Design 03.</p>'+
 '<p data-ct-source role="status" aria-live="polite">Choose Eagle Code for auto sizes, or type your own below.</p>'+
 '<div data-ct-master-reference hidden style="margin:6px 0 10px;padding:8px 10px;border-left:3px solid #8baac5;background:#eff5fa;font-size:.85em;overflow-wrap:anywhere"><strong>Eagle source note (reference only)</strong><div data-ct-ref-value></div><div data-ct-assign hidden style="margin-top:6px"><button type="button" class="btn btn-primary" style="color:white;background:#1c5687" data-ct-use-all>Load all sizes</button><details style="margin-top:6px"><summary>Load one size instead</summary><select aria-label="Choose Eagle size pair" data-ct-pick-pair></select><select aria-label="Assign to target line" data-ct-pick-slot><option value="">Target line</option>'+Array.from({length:5},(_,i)=>'<option value="'+i+'">Line '+(i+1)+'</option>').join('')+'</select><button type="button" data-ct-use-pair>Use size on line</button></details><span role="status" style="display:block;margin-top:4px" data-ct-pair-status></span></div></div>'+
 '<div class="cfm-target-grid" aria-hidden="true"><b>Part / Operation</b><b>Length (in)</b><b>Width (in)</b></div>'+
 Array.from({length:5},(_,i)=>'<div class="cfm-target-grid" data-ct-line="'+i+'">'+
 '<input data-ct-part maxlength="32" aria-label="Target part '+(i+1)+'" placeholder="Part '+(i+1)+'">'+
 '<input data-ct-length maxlength="11" inputmode="decimal" aria-label="Target length '+(i+1)+' in inches" placeholder="L">'+
 '<input data-ct-width maxlength="11" inputmode="decimal" aria-label="Target width '+(i+1)+' in inches" placeholder="W"></div>').join('')+
 '<label class="cfm-target-review" data-ct-review-row hidden><input type="checkbox" data-ct-confirm> I matched each size to the correct part and checked inches and Length × Width order.</label></section>';
 const reference=host.querySelector('[data-ct-master-reference]');
 const liveHint=reference.querySelector('[data-ct-pair-status]');
 const bulkButton=reference.querySelector('[data-ct-use-all]');
 bulkButton.addEventListener('click',()=>{
  const liveLines=getLines(host);
  const included=new Set(liveLines.map(line=>line.cfmAutoTarget?.sourcePairIndex).filter(n=>Number.isInteger(n)));
  const pending=(reference.cfmPairs||[]).map((pair,index)=>({pair,index})).filter(x=>!included.has(x.index));
  if(!pending.length){liveHint.textContent='All saved pairs have already been added.';bulkButton.disabled=true;return;}
  const slots=liveLines.filter(line=>{
   const f=controls(line);
   return !line.cfmAutoTarget&&!line.cfmEdited?.size&&!txt(f.lengthIn.value)&&!txt(f.widthIn.value)
    &&(!txt(f.part.value)||f.part.value===f.part.dataset.suggested);
  });
  if(pending.length>slots.length){
   liveHint.textContent='Not enough empty target lines. Nothing was changed. Use “Load one size instead” if needed.';
   return;
  }
  pending.forEach(({pair,index},i)=>{
   const line=slots[i],f=controls(line);
   // A generic Eagle label does not identify the part. Never pair it with
   // the suggested name by row order. Leave the part blank for confirmation.
   f.part.value='';f.part.dataset.suggested='';
   f.lengthIn.value=pair.lengthIn;f.widthIn.value=pair.widthIn;
   line.cfmAutoTarget={part:'',lengthIn:pair.lengthIn,widthIn:pair.widthIn,review:true,sourcePairIndex:index};
  });
  host.querySelector('[data-ct-confirm]').checked=false;
  reviewVisibility(host);
  bulkButton.disabled=true;
  liveHint.textContent=pending.length+' sizes loaded. Enter the matching part names and confirm inches and L × W before saving.';
  controls(slots[0]).part.focus();
 });
 reference.querySelector('[data-ct-use-pair]').addEventListener('click',()=>{
  const pairId=reference.querySelector('[data-ct-pick-pair]').value, slot=reference.querySelector('[data-ct-pick-slot]').value;
  const pair=pairId===''?null:reference.cfmPairs?.[Number(pairId)];
  const line=slot===''?null:getLines(host)[Number(slot)];
  if(!pair||!line){liveHint.textContent='Choose the saved size and target line.';return;}
  const f=controls(line);
  if(!txt(f.part.value)){liveHint.textContent='Type the part name on that line first.';f.part.focus();return;}
  if(txt(f.lengthIn.value)||txt(f.widthIn.value)||line.cfmEdited.has('lengthIn')||line.cfmEdited.has('widthIn')){
   liveHint.textContent='That line already has a size or a manual edit. Use an empty line or edit it directly.';return;
  }
  f.lengthIn.value=pair.lengthIn;f.widthIn.value=pair.widthIn;
  line.cfmAutoTarget={part:f.part.value,lengthIn:pair.lengthIn,widthIn:pair.widthIn,review:true,sourcePairIndex:Number(pairId)};
  host.querySelector('[data-ct-confirm]').checked=false;reviewVisibility(host);
  liveHint.textContent='Size added to '+txt(f.part.value)+'. Confirm the inches and order before saving.';
 });
 for(const line of getLines(host)){
  line.cfmEdited=new Set();
  for(const [name,field] of Object.entries(controls(line)))field.addEventListener('input',()=>{line.cfmEdited.add(name);reviewVisibility(host)});
 }
}
function suggest(host,order){
 if(!host)return;
 const labels=partsFor(order);
 const lines=Array.from(host.querySelectorAll('[data-ct-line]'));
 for(const [i,line] of lines.entries()){
  const field=line.querySelector('[data-ct-part]'),length=line.querySelector('[data-ct-length]'),width=line.querySelector('[data-ct-width]');
  if(line.cfmEdited?.has('part')||length.value.trim()||width.value.trim())continue;
  if(!field.value.trim()||field.value===field.dataset.suggested){
   field.value=labels[i]||'';field.dataset.suggested=field.value;
  }
 }
}
function collect(host){
 if(!host||host.dataset.targetEditor!=='1')throw Error('Cutting Target Size fields are not ready. Reload Work Order before saving.');
 const lines=getLines(host);
 if(lines.some(draftNeedsReview)&&!host.querySelector('[data-ct-confirm]').checked)throw Error('Check the suggested Cutting Target Sizes and tick the inch and L × W confirmation below the size table.');
 const rows=lines.map((line,i)=>({slot:i,
  part:line.querySelector('[data-ct-part]').value,lengthIn:line.querySelector('[data-ct-length]').value,widthIn:line.querySelector('[data-ct-width]').value
 }));
 return normalizeRows(rows,{strict:true});
}
root.CFM_TARGET_SIZES={partsFor,normalizeRows,joinForPrint,deriveMasterTargets,findRepeatTargets,mount,suggest,applyEagle,collect};
})(typeof window==='undefined'?globalThis:window);

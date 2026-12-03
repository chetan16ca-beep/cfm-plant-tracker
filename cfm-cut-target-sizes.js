
/* Per-Work-Order design targets. No API calls; the existing save flow owns persistence. */
(function(root){
'use strict';
const txt=v=>String(v??'').trim(),norm=v=>txt(v).replace(/\s+/g,' ').toUpperCase();
const presets={
 'CF BAG':['Collar','Bottom','Filter','Dome / Patta','Rope'],FBD:['Dia','Finger','Topla'],
 RNF:['Dia','Collar','Filter'],SNF:['Bottom','Filter','Kona'],
 'MICRONIZER JET MILL':['1st Layer','2nd Layer','3rd Layer','Rope / Pipe'],
 'ANF / ANFD':['1st Joint','2nd Joint'],'SPARKLER FILTER CLOTH':['Dia'],
 'FILTER PRESS':['Top cloth','Bottom cloth']
};
function partsFor(order){
 const o=order||{},selected=norm(o.actualProductType);
 if(selected==='OTHER')return [];
 if(Object.hasOwn(presets,selected))return [...presets[selected]];
 const s=[o.description,o.description2,o.item,o.product,o.productName].map(txt).join(' ').toUpperCase();
 const rules=[
 [/SPARKLER.*CLOTH/,'SPARKLER FILTER CLOTH'],[/\bANFD?\b/,'ANF / ANFD'],
 [/\bFBD\b|FINGER\s*BAG/,'FBD'],[/MICRONI[ZS]ER|JET\s*MILL/,'MICRONIZER JET MILL'],
 [/\bSNF\b/,'SNF'],[/\bRNF\b/,'RNF'],[/\bCF[\s-]*BAG\b|CENTRIFUGE|\bCF[\s-]*\d/,'CF BAG'],
 [/FILTER\s*PRESS|FILTER\s*PRES\b/,'FILTER PRESS']
 ];
 return [...(presets[rules.find(([re])=>re.test(s))?.[1]]||[])];
}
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
 const slots=new Map(manual.map(x=>[x.slot,x])),manualParts=new Set(manual.map(x=>norm(x.part)));
 return Array.from({length:5},(_,idx)=>{
  const explicit=slots.get(idx);
  if(explicit)return {part:explicit.part,size:explicit.lengthIn+' × '+explicit.widthIn};
  const part=fallback[idx]||'';
  if(manualParts.has(norm(part)))return {part:'',size:''};
  return {part,size:verifiedTargets.get(norm(part))||''};
 });
}
function mount(host){
 if(!host||host.dataset.targetEditor)return;
 host.dataset.targetEditor='1';
 host.innerHTML='<section class="cfm-target-editor" aria-label="Cutting Target Size"><h3>Cutting Target Size <small>Inches · optional</small></h3>'+
 '<p>Fill each part’s Length × Width. Saved sizes print on Design 03. Leave a row blank if its size is not confirmed.</p>'+
 '<div class="cfm-target-grid" aria-hidden="true"><b>Part / Operation</b><b>Length (in)</b><b>Width (in)</b></div>'+
 Array.from({length:5},(_,i)=>'<div class="cfm-target-grid" data-ct-line="'+i+'">'+
 '<input data-ct-part maxlength="32" aria-label="Target part '+(i+1)+'" placeholder="Part '+(i+1)+'">'+
 '<input data-ct-length maxlength="11" inputmode="decimal" aria-label="Target length '+(i+1)+' in inches" placeholder="L">'+
 '<input data-ct-width maxlength="11" inputmode="decimal" aria-label="Target width '+(i+1)+' in inches" placeholder="W"></div>').join('')+'</section>';
}
function suggest(host,order){
 if(!host)return;
 const labels=partsFor(order);
 const lines=Array.from(host.querySelectorAll('[data-ct-line]'));
 for(const [i,line] of lines.entries()){
  const field=line.querySelector('[data-ct-part]'),length=line.querySelector('[data-ct-length]'),width=line.querySelector('[data-ct-width]');
  if(length.value.trim()||width.value.trim())continue;
  if(!field.value.trim()||field.value===field.dataset.suggested){
   field.value=labels[i]||'';field.dataset.suggested=field.value;
  }
 }
}
function collect(host){
 if(!host||host.dataset.targetEditor!=='1')throw Error('Cutting Target Size fields are not ready. Reload Work Order before saving.');
 const rows=Array.from(host.querySelectorAll('[data-ct-line]')).map((line,i)=>({slot:i,
  part:line.querySelector('[data-ct-part]').value,lengthIn:line.querySelector('[data-ct-length]').value,widthIn:line.querySelector('[data-ct-width]').value
 }));
 return normalizeRows(rows,{strict:true});
}
root.CFM_TARGET_SIZES={partsFor,normalizeRows,joinForPrint,mount,suggest,collect};
})(typeof window==='undefined'?globalThis:window);

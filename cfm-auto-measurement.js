/* Exact, read-only measurement matching for Fast Work Order. Never guesses dimensions. */
(function(root){
'use strict';
const norm=s=>String(s??'').trim().toUpperCase().replace(/\\"/g,'"').replace(/[″“”]/g,'"').replace(/\s+/g,' ');
const party=s=>norm(s).replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim().replace(/\s+(?:PRIVATE LIMITED|PVT LTD|LIMITED|LTD)$/,'');
const spec=s=>norm(s).replace(/"/g,'').replace(/\b(\d+)\s*MICRON\b/g,'$1 MICRON').replace(/\s*([|:×])\s*/g,' $1 ').replace(/\s+/g,' ').trim();
const exactParty=(a,b)=>!!party(a)&&party(a)===party(b);
const product=(s,p)=>{let t=spec(s),prefix=spec(p)+' - ';return t.startsWith(prefix)?t.slice(prefix.length):t};
function masterMatches(o,rows){
 const d=spec(o?.description),e=spec(o?.description2),full=[d,e].filter(Boolean).join(' | ');
 return (rows||[]).filter(x=>exactParty(o.party,x.party)&&[full,...(!e?[d]:[])].includes(product(x.product,x.party)));
}
function resolveMaster(o,rows){
 const code=norm(o.eagleCode),exact=masterMatches(o,rows);
 let candidates=code?(rows||[]).filter(x=>norm(x.code)===code):exact;
 if(code&&candidates.length>1){const scoped=exact.filter(x=>norm(x.code)===code);if(scoped.length)candidates=scoped;else{const sameParty=candidates.filter(x=>exactParty(o.party,x.party));if(sameParty.length)candidates=sameParty}}
 if(!candidates.length)return {status:'REQUIRED',code,source:code?'No matching Eagle Code':'No exact party + full product match'};
 const signatures=new Set(candidates.map(x=>JSON.stringify([norm(x.code),norm(x.status),norm(x.measurement)])));
 if(signatures.size!==1)return {status:'VERIFY',code,source:'Multiple saved variants; verify company and product'};
 const m=candidates[0],resolved=norm(m.code);
 if(m.status!=='READY'||!m.measurement)return {status:m.status==='VERIFY'?'VERIFY':'REQUIRED',code:code||'',source:'Measurement not uniquely verified'};
 return {status:'READY',code:resolved,measurement:m.measurement,source:code?'Exact Eagle Code '+resolved:'Exact party + full product · '+resolved,auto:!code};
}
function repeat(o,rows,normalize){
 if(!party(o.party)||!spec(o.description)||!norm(o.cloth)||!(Number(o.width)>0))return {status:'empty'};
 const a=spec(o.description),b=spec(o.description2),code=norm(o.eagleCode),buyer=norm(o.buyerItemCode);
 // No blind match on a generic product name: require a detail, specific size/identifier, or an item code.
 if(!b&&!code&&!buyer&&!/\d/.test(a))return {status:'empty'};
 const found=[];
 for(const h of rows||[]){
  if(!h?.workNo||h.archived||h.dummy||h.isDummy||['DELETED','CANCELLED','CANCELED','DUMMY'].includes(norm(h.status)))continue;
  if(!exactParty(o.party,h.party)||a!==spec(h.description)||b!==spec(h.description2)||norm(o.cloth)!==norm(h.cloth)||Number(o.width)!==Number(h.width))continue;
  if(code&&norm(h.eagleCode)!==code||buyer&&norm(h.buyerItemCode)!==buyer)continue;
  let sizes;try{sizes=normalize(h.cuttingTargetSizes,{strict:true})}catch(_){continue}
  if(!sizes.length||new Set(sizes.map(x=>norm(x.part))).size!==sizes.length)continue;
  const sig=JSON.stringify(sizes.map(x=>[norm(x.part),Number(x.lengthIn),Number(x.widthIn)]).sort((x,y)=>x[0].localeCompare(y[0])));
  found.push({workNo:h.workNo,rows:sizes,code:norm(h.eagleCode),buyer:norm(h.buyerItemCode),sig});
 }
 if(!found.length)return {status:'empty'};
 if(new Set(found.map(x=>x.sig)).size>1||new Set(found.map(x=>x.code)).size>1||new Set(found.map(x=>x.buyer)).size>1)return {status:'conflict',workNos:found.map(x=>x.workNo)};
 found.sort((x,y)=>y.workNo.localeCompare(x.workNo,'en',{numeric:true}));
 return {...found[0],status:'ready'};
}
function cuttingRefs(o,rows){
 if(!party(o.party)||!spec(o.description))return [];
 return (rows||[]).filter(h=>exactParty(o.party,h.party)&&spec(h.description)===spec(o.description)&&Number(h.length)>0&&Number(h.height)>0&&h.workNo&&!h._photoReviewPending&&!h._photoSRLReviewRequired)
 .slice(-8).map(h=>({workNo:h.workNo,cloth:h.cloth,width:h.plannedWidth,length:h.length,height:h.height,part:h._photoPart||h.part||'',qty:h.cutQty}));
}
const part=s=>({COL:'COLLAR',BOT:'BOTTOM',FIL:'FILTER',WALL:'FILTER',DIWAL:'FILTER',PATTA:'PATTA',PATTI:'PATTA'}[norm(s)]||norm(s));
function consistent(master,history){return master.every(x=>!history.some(y=>part(x.part)===part(y.part)&&(Number(x.lengthIn)!==Number(y.lengthIn)||Number(x.widthIn)!==Number(y.widthIn))))}
root.CFM_AUTO_MEASUREMENT={resolveMaster,repeat,cuttingRefs,consistent};
})(globalThis);

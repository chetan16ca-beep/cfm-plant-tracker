/* Company PO templates. Extract drafts only; never convert units or post an order. */
(function(){
'use strict';
const legacy=window.cfmPOExtractV3;if(typeof legacy!=='function')return;
const clean=s=>String(s||'').replace(/[–—−]/g,'-').replace(/[|\t\u00a0]/g,' ').replace(/\s+/g,' ').trim();
const value=(s,re)=>(s.match(re)||[])[1]||'';
const DD='(?:\\d{1,2}[.\\/-](?:\\d{1,2}|[A-Za-z]{3})[.\\/-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2})';
const date1=new RegExp('\\b('+DD+')\\b','i');
const dateLabel=l=>new RegExp(l+'\\s*[:. ]*('+DD+')\\b','i');
const number='(?:\\d{1,3}(?:,\\d{3})+|\\d{1,7})(?:\\.0+)?';
const uom='(?:NOS?\\.?|PCS?\\.?|PIECES?|EA|EACH|UNITS?)';
const after=new RegExp('(?:^|\\s)('+number+')\\s+('+uom+')(?=\\s|$)','i');
const before=new RegExp('(?:^|\\s)('+uom+')\\s+('+number+')(?=\\s|$)','i');
const area=new RegExp('(?:^|\\s)('+number+')\\s+(S\\.?\\s*F\\.?|SQ\\.?\\s*(?:FT|FEET|M)|SQM|M2)(?=\\s|$)','i');
const hdr=/(?:(?:MATERIAL|ARTICLE|ITEM|PRODUCT|GOODS|DESCRIPTION|SPECIFICATION|S\.?(?:R|L)))/i;
const qhdr=/\b(?:QUANTITY|QTY)\b/i;
const stop=/^(?:TOTAL\b|GRAND\s+TOTAL|TOTAL\s+BASIC|AMOUNT\s+(?:IN|CHARGEABLE)|OTHER TERMS|TERMS\s*(?:&|AND)|(?:PURCHASE ORDER )?TERMS AND CONDITIONS|COMMERCIAL TERMS|DECLARATION|SPECIAL INSTRUCTIONS|SPECIAL CONDITIONS|FOR\s+(?:BBELL|HETERO)|REMARKS\s*:|NOTE\s*:|TAXES\s*:|WITH BEST REGARDS)\b/i;
const filler=/^(?:CODE(?: DESCRIPTION)?|UOM|U\/M|UNIT|RATE(?: PER)?|AMOUNT|INR|BRAND|DESCRIPTION|HSN\s*(?:\/SAC)?(?:\s*CODE)?|NO\.?)$/i;
const nums=s=>Number(String(s).replace(/,/g,''));
const names=[
 ['Willowood Industries Pvt. Ltd.',/\bW[I1]L{1,3}OWOOD\b/i,'willow'],
 ['BBELL Industry LLP',/\bBBELL\b/i,'bbell'],
 ['Sthree Chemicals Private Limited',/\bSTHREE\s+CHEMICALS\b/i,'sthree'],
 ['Hetero Labs Ltd',/\bHETERO\s+LABS\b/i,'hetero'],
 ['RPG Life Sciences Limited',/\bRPG\s+LIFE\s+SCIENCES\b/i,'rpg'],
 ['Vishwakarma Engineering Industries',/\bVISHWAKARMA\b/i,'vei'],
 ['Torrent Pharmaceuticals Ltd',/\bTORRENT\s+PHARMA/i,'torrent'],
 ['Alivus Life Sciences Ltd',/\bALIVUS\s+LIFE\s+SCIENCES\b/i,'alivus'],
 ['Reine Lifescience',/\bREINE\s+LIFESCIENCE\b/i,'reine'],
 ['Grasim Industries Ltd - Epoxy Division',/\bGRASIM\s+INDUSTRIES\b/i,'grasim'],
 ['Allchem Lifescience Ltd',/\bALLCHEM\s+LIFESCIENCE\b/i,'allchem'],
 ['Alex Pharmachem Private Limited',/\bALEX\s+PHARMACHEM\b/i,'alex'],
 ['Sun Pharmaceutical Industries Ltd',/\bSUN\s+PHARMACEUTICAL\s+INDUSTRIES\b/i,'sun'],
 ['Finorchem Limited',/\bFINORCHEM\b/i,'finor']
];
const dateMap={Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12};
function iso(raw){
 const s=String(raw||'');let d,m,y,a;
 if((a=s.match(/^(\d{4})-(\d{2})-(\d{2})$/))){[,y,m,d]=a.map(Number);}
 else if((a=s.match(/^(\d\d?)[.\/-](\d\d?|[a-z]{3})[.\/-](\d{2}|\d{4})$/i))){
  d=+a[1];m=+a[2]||dateMap[a[2][0].toUpperCase()+a[2].slice(1).toLowerCase()];y=+a[3]+(a[3].length===2?2000:0);
 }else return '';
 return Number.isInteger(y)&&y>=2000&&y<=2099&&m>=1&&m<=12&&d>=1&&d<=new Date(Date.UTC(y,m,0)).getUTCDate()?[y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-'):'';
}
function meta(lines,id){
 const header=lines.slice(0,150), poList=[], dates=[];
 const candidates=id==='sthree'?[/\bVOUCHER\s+NO\.?\s*[: ]*([0-9][0-9/-]{4,30})\b/i]:id==='vei'?[/\bP\s*\.?\s*O\s*\.?\s*NO\.?\s*[: ]*(VEI\s*\/\s*\d+\s*\/\s*\d{2}-\d{2})/i]:id==='reine'?[/\b(RLS\s+ENG\s*[-/]\s*\d{2,20})\b/i]:[/\b(?:PURCHASE\s+ORDER\s+(?:NO\.?|NUMBER)|P\s*\.?\s*O\s*\.?\s*(?:NO\.?|NUMBER)|ORDER\s+NO\.?)\s*[: ]*([A-Z0-9][A-Z0-9/-]{3,45})\b/i];
 for(let i=0;i<header.length;i++){
  const l=header[i],n=header[i+1]||'';
  for(const r of candidates){const v=value(l,r)||value(l+' '+n,r);if(/\d/.test(v))poList.push(v.toUpperCase().replace(/\s*\/\s*/g,'/').replace(/\s+/g,' '));}
  if(id==='sthree'&&/\bVOUCHER\s+NO\.?\b/i.test(l)){const v=value(n,/^([0-9][0-9/-]{4,30})\b/);if(v)poList.push(v);}
  if(id==='alivus'&&/\bPO\s*\.?\s*NO\.?\b/i.test(l)&&/\bPO\s*DATE\b/i.test(l)){
   const a=n.match(new RegExp('\\b(\\d{6,15})\\s+('+DD+')\\b','i'));if(a){poList.push(a[1]);dates.push(iso(a[2]));}
  }
  let d=value(l,dateLabel('(?:\\bPURCHASE\\s+ORDER\\s+DATE|\\bP\\s*\\.?\\s*O\\s*\\.?\\s*(?:DATE|DT)|^DATED)'));
  if(!d&&id==='sthree'&&/\bVOUCHER\s+NO\b/i.test(l))d=value(n,date1);
  if(!d&&id==='bbell')d=value(l,dateLabel('^DATED'));
  if(!d&&id==='reine'&&/\bRLS\s+ENG\b/i.test(l))d=value(l,date1);
  if(!d&&['sun','vei','finor'].includes(id)&&(/\bP\s*\.?\s*O\s*\.?\s*NO\b/i.test(l)||/PURCHASE\s+ORDER\s+NO/i.test(l)))d=value(l,dateLabel('\\bDATE'));
  if(!d&&id==='rpg'&&/PURCHASE\s+ORDER\s+NO/i.test(l))d=value(l,dateLabel('\\bDT'));
  if(iso(d))dates.push(iso(d));
  if(qhdr.test(l)&&hdr.test(l))break;
 }
 const unique=a=>[...new Set(a)].filter(Boolean);
 return {po:unique(poList).length===1?unique(poList)[0]:'',date:unique(dates).length===1?unique(dates)[0]:''};
}
function read(raw){
 const lines=String(raw||'').split(/\r?\n/).map(clean).filter(Boolean);
 const top=lines.slice(0,220).join(' ');
 if(!/\b(?:PURCHASE\s+ORDER|P\s*\.?\s*O\s*\.?\s*NO)\b/i.test(top))return null;
 const profile=names.map(p=>[p,lines.slice(0,105).findIndex(l=>p[1].test(l))]).filter(([,i])=>i>=0).sort((a,b)=>a[1]-b[1])[0]?.[0];if(!profile)return null;
 const [party,,id]=profile;
 const found=new Map(),warnings=new Set(), info=meta(lines,id);
 let section=false,row=null, held='',pendingGrasim=null, pendingSun='', pageContinuation=false, headerMode=false, skipDesc=false;
 const nosCode=['willow','hetero','alivus','rpg','grasim','sun','finor'];
 const dateOnLine=s=>iso(value(s,date1));
 function flush(){
  if(!row)return;
  const r=row;row=null;
  if(!r.spec.length)warnings.add('Line '+r.sourceLine+': specification needs checking.');
  if(r.sourceUnit)warnings.add('Line '+r.sourceLine+' has '+r.sourceQty+' '+r.sourceUnit+' on the PO; enter the confirmed production piece count separately. No unit conversion was applied.');
  if(!r.qty&&!r.sourceUnit)warnings.add('Line '+r.sourceLine+': check ordered quantity on the original.');
  const z={itemCode:r.itemCode,description:r.spec.join('\n').slice(0,600),qty:r.qty,deliveryDate:r.deliveryDate,sourceLine:r.sourceLine};
  if(r.sourceUnit)z.description+=(z.description?'\n':'')+'PO quantity: '+r.sourceQty+' '+r.sourceUnit;
  if(!found.has(z.sourceLine))found.set(z.sourceLine,z);
  else if(JSON.stringify(found.get(z.sourceLine))!==JSON.stringify(z)){
   warnings.add('Conflicting copies of line '+z.sourceLine+'. Check the original.');
   found.set(z.sourceLine,{...found.get(z.sourceLine),qty:null});
  }
 }
 function start(n,code='',date=''){
  flush();row={sourceLine:+n,itemCode:code,spec:[],qty:null,deliveryDate:date};skipDesc=false;
  if(held){held.split('\n').forEach(add);held='';}
 }
 function add(s){
  const l=clean(s);
  if(l&&l.length>=2&&!filler.test(l)&&!row.spec.some(text=>text.toUpperCase().replace(/\s/g,'')===l.toUpperCase().replace(/\s/g,'')))row.spec.push(l);
 }
 function setqty(n){
  const q=nums(n);
  if(!Number.isSafeInteger(q)||q<1||q>100000)return;
  if(row.qty&&row.qty!==q){row.qty=null;row.badQty=true;warnings.add('Conflicting quantity on line '+row.sourceLine+'.');}
  else if(!row.badQty)row.qty=q;
 }
 function eat(s){
  let line=s;
  if(!row)return;
  const a=line.match(area);
  if(a){row.sourceQty=a[1];row.sourceUnit=a[2];row.qty=null;line=line.slice(0,a.index);}
  const date=dateOnLine(line);
  if(date&&!row.deliveryDate){row.deliveryDate=date;line=line.replace(date1,' ');}
  if(id==='willow'){
   const q=line.match(/\b\d{6,10}\s+(\d{1,6}(?:\.0+)?)\s+(?:₹\s*)?\d[\d,]*\.\d{2}\s+(?:EA|NOS?|PC)\b/i);
   if(q){setqty(q[1]);line=line.slice(0,q.index);}
  }else if(id==='bbell'||id==='alivus'||id==='sun'){
   const q=line.match(before);if(q){setqty(q[2]);line=line.slice(0,q.index);}
  }else{
   const q=line.match(after);if(q){
    if(id!=='hetero'||/GROSS\s+PRICE/i.test(line))setqty(q[1]);
    line=line.slice(0,q.index);
   }
  }
  line=clean(line).replace(/(?:\s+)?\b(?:HSN(?:\/SAC)?\s*CODE|TAX CODE|GST RATE|GROSS PRICE|BASIC PRICE|CGST|SGST|IGST|LAND[E]?D COST|FREE DELIVERY)\b.*$/i,'').replace(/\s+\d+\s*%\s*$/,'').trim();
  if(id==='allchem')line=line.replace(/^ITEM\s+NAME\s*:\s*/i,'').replace(/^\d{6,10}\s+AS\s+ACTUAL$/i,'');
  if(id==='torrent')line=line.replace(/^MATERIAL\s+NO\s*:\s*[A-Z0-9]+\s*/i,'');
  if(id==='vei'){const q=line.match(/^(.*\D)\s+(\d{1,5})$/);if(q){setqty(q[2]);line=q[1];}}
  if(!skipDesc&&(/[a-z]{2}/i.test(line)||/^[\d]+["″]/.test(line))&&!/^\d[\d., ]+$/.test(line))add(line);
 }
 for(let i=0;i<lines.length;i++){
  const l=lines[i],n=lines[i+1]||'', span=lines.slice(i,i+4).join(' ');
  if(/^=== PO PAGE \d+ ===$/.test(l)){
   if(id==='sun'&&row){pageContinuation=true;headerMode=true;skipDesc=false;}
   else{flush();section=false;}
   continue;
  }
  if(id==='sun'&&pageContinuation&&headerMode){
   if(/(?:IND\.?\s*NO\.?\s*\/\s*PR|\b(?:FILTER|CARTRIDGE|MICRON|PTFE|MEMBRANE|GASKET|POLYESTER|INPUT SIZE)\b)/i.test(l)&&!/ITEM\s+CODE/i.test(l)){headerMode=false;section=true;}
   else if(stop.test(l)){flush();pageContinuation=false;headerMode=false;section=false;continue;}
   else continue;
  }
  if(hdr.test(l)&&qhdr.test(span)&&/\b(?:DESCRIPTION|ITEM|MATERIAL|GOODS)\b/i.test(span)&&/(?:SR\b|S\.?NO\b|SL\b|ITEM\s+MATERIAL|ITEM\s+CODE|MATERIAL\s+CODE|MATERIAL\/SERVICE|DESCRIPTION|^NO\b)/i.test(l)){
   if(!section){section=true;continue;}
   if(!row||l.length<100&&qhdr.test(l)&&/\bDESCRIPTION\b/i.test(l))continue;
  }
  if(!section||filler.test(l))continue;
  if(stop.test(l)){flush();section=false;held='';continue;}
  if(/^PAGE\s+(?:NO\.?\s*)?\d+\s+(?:OF|\/)\s*\d+/i.test(l))continue;
  let a;
  if(id==='grasim'&&(a=l.match(new RegExp('^(\\d{6,12})\\s+\\d{6,10}\\s+('+number+')(?=\\s|$)')))){pendingGrasim=a;continue;}
  if(id==='grasim'&&pendingGrasim&&(a=l.match(/^(\d{1,3})\s+(.+)$/))){start(a[1],pendingGrasim[1]);if(/\b(?:NO|NOS|EA)\b/i.test(l)){setqty(pendingGrasim[2]);eat(a[2].split(/\s+(?:NO|NOS|EA)\s+/i)[0]);}else eat(a[2]);pendingGrasim=null;continue;}
  if(id==='torrent'&&(a=l.match(/^(\d{1,3})\s+MATERIAL\s+(?:NO|NUMBER)\.?\s*:\s*([A-Z0-9/-]{4,24})(?:\s+(.*))?$/i))){start(a[1],a[2]);eat(a[3]||'');continue;}
  if(id==='allchem'&&(a=l.match(/^(\d{1,3})\s+ITEM\s+CODE\s*:\s*([A-Z0-9/-]{4,24})(?:\s+(.*))?$/i))){start(a[1],a[2]);eat(a[3]||'');continue;}
  if(nosCode.includes(id)&&(a=l.match(/^(\d{1,3})\s+(\d{5,14})(?:\s+(.*))?$/))){start(a[1],a[2]);eat(a[3]||'');continue;}
  if(id==='sun'&&!row&&/^(?:FILTER|CARTRIDGE)\b/i.test(l)){held=held?held+' '+l:l;continue;}
  if(id==='sun'&&row&&(a=l.match(/^([A-Z]{2,30}[:,].+?)\s+(EA|NOS?|PCS?)\s+(\d+(?:\.0+)?)(?=\s|$)/i))){eat(l);continue;}
  if(id==='rpg'&&(a=l.match(new RegExp('^(\\d{1,3})(?:\\s+('+DD+'))?\\s+(.*)$','i')))&&after.test(a[3])){start(a[1],'',iso(a[2]));eat(a[3]);continue;}
  if(id==='bbell'&&(a=l.match(new RegExp('^(\\d{1,3})\\s+('+DD+')\\s+(.+)$','i')))){start(a[1],'',iso(a[2]));eat(a[3].replace(/\b\d{7,10}\s+(?=(?:NOS?|EA|PCS?)\b)/i,''));continue;}
  if((['sthree','alex','vei','reine'].includes(id))&&(a=l.match(/^(\d{1,3})[.)]?\s+(.+)$/))&&/^(?:[A-Z]{2,}|\d{1,2}[.\/-])/i.test(a[2])&&!date1.test(a[1])){start(a[1]);eat(a[2]);continue;}
  if(!row){if(id==='willow'&&/^(?:CENTRIFUG|ANFD|FBD|CLOTH|FILTER|MICRON)/i.test(l))held=held?held+'\n'+l:l;continue;}
  if(/^DEL(?:IVERY|IVERED)\s+(?:DATE|SCHEDULE)\b|^SCHED\.?\s*DATE\b|^DUE\s+ON\b/i.test(l)){
   const d=dateOnLine(l)||dateOnLine(n);if(d)row.deliveryDate=d;else if(/^DELIVERY SCHEDULE/i.test(l))warnings.add('Check delivery schedule for line '+row.sourceLine+'.');skipDesc=true;continue;
  }
  if(/^(?:HSN|(?:INPUT\s+)?[ICS]GST|GST\b|ITEM\s+TOTAL|TAX|MAKE\s*:|MODEL\s+NO\s*:|BASIC PRICE|TOTAL NET|UNIT PRICE|FOR\s+1\.0+\s+EA|REGD\.?\s+OFF)/i.test(l)){if(id==='sun'&&/^HSN/.test(l))skipDesc=true;continue;}
  if(date1.test(l)&&/^\d/.test(l)){const d=dateOnLine(l);if(d&&!row.deliveryDate)row.deliveryDate=d;continue;}
  if(/^DELIVERY\s*:/i.test(l)&&!dateOnLine(l))continue;
  eat(l);
 }
 flush();
 const items=[...found.values()].sort((a,b)=>a.sourceLine-b.sourceLine);
 if(!items.length)warnings.add('No complete table rows could be read. Enter lines from the original PO.');
 if(!info.po)warnings.add('Check the original PO number; do not use vendor, quotation or requisition number.');
 if(!info.date)warnings.add('Check the original PO date.');
 const dates=items.map(x=>x.deliveryDate), deliveryDate=dates.length&&dates.every(x=>x&&x===dates[0])?dates[0]:'';
 return {party,po:info.po,date:info.date,deliveryDate,found:items,expected:{},warnings:[...warnings],needsReview:warnings.size>0,lines:lines.length,profile:party+' PO'};
}
window.cfmPOCompanyLayouts=read;
window.cfmPOExtractV3=function(raw){return read(raw)||legacy(raw);};
})();

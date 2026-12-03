/* Acutaas SAP Business One purchasing format. Draft data only. */
(function(){
'use strict';
const old=window.cfmPOExtractV3;
if(typeof old!=='function')return;
const clean=x=>String(x||'').replace(/[‐‑‒–—]/g,'-').replace(/[\u00a0\t|]/g,' ').replace(/\s+/g,' ').trim();
const qRx=/(?:^|\s)(\d{1,3}(?:,\d{3})+|\d{1,6})(?:\.0+)?\s*[,;)]?\s+(NOS?\.?|PCS?\.?|PIECES?|EA|UNITS?)\b/i;
const first=(x,re)=>(x.match(re)||[])[1]||'';
const dateRx=/(\d{1,2}[-/ ](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-/ ]\d{4}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{4}-\d{2}-\d{2})/i;
function iso(s){
 let m=String(s||'').match(/^(\d{1,2})[-/ ](\d{1,2}|[a-z]{3})[-/ ](\d{4})$/i),d,mo,y;
 if(m){d=+m[1];mo=/^\d+$/.test(m[2])?+m[2]:['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[2].toLowerCase())+1;y=+m[3];}
 else if((m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})$/))){y=+m[1];mo=+m[2];d=+m[3];}else return '';
 if(y<2000||mo<1||mo>12||d<1||d>new Date(Date.UTC(y,mo,0)).getUTCDate())return '';
 return [y,String(mo).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
}
const startRow=/^(\d{1,3})\s*[.)\-]?\s*([A-Z][A-Z0-9/_-]{3,29})\b\s*(.*)$/i;
function profile(raw){
 const lines=String(raw||'').split(/\r?\n/).map(clean).filter(Boolean), top=lines.slice(0,140).join('\n');
 if(!/\bACUTAAS\s+CHEMICALS\s+LIMITED\b/i.test(top)||
   !/\b(?:PURCHASE\s+ORDER|ORDER\s*NUMB[EO]R)\b/i.test(top)||!(/\bITEM\s+CODE\b/i.test(top)&&/\bDESCRIPTION\b/i.test(top)))return null;
 const poRx=/\bORD[EO]R\s*NUMB[EO]R\b\s*[:#-]?\s*([A-Z0-9]{2,8}\s*\/\s*\d{3,14})\b/i;
 const poValues=[...new Set(lines.slice(0,120).map((l,i)=>first(l+'\n'+(lines[i+1]||''),poRx)).filter(Boolean).map(x=>x.toUpperCase().replace(/\s*\/\s*/,' / ')))];
 const po=poValues.length===1?poValues[0]:'';
 const dateLine=lines.findIndex(l=>/\bORD[EO]R\s*DATE\b/i.test(l));
 const date=dateLine>=0?iso(first(lines[dateLine]+' '+(lines[dateLine+1]||''),dateRx)):'';
 let inside=false,working=null,skipBlock=false;
 const byNo=new Map(),warn=new Set();
 function flush(){
  if(!working)return;
  const r=working;working=null;
  const description=r.spec.join('\n').trim().slice(0,600), quantity=Number(r.qty)||null;
  if(!description||!quantity)warn.add('Line '+r.lineNo+': verify description and quantity');
  const next={description,itemCode:r.itemCode,qty:quantity,deliveryDate:r.deliveryDate,sourceLine:r.lineNo};
  if(byNo.has(r.lineNo)){
   const prior=byNo.get(r.lineNo);
   if(JSON.stringify(prior)!==JSON.stringify(next)){warn.add('Conflicting readings for line '+r.lineNo+'. Compare it with the PO.');byNo.set(r.lineNo,{...prior,qty:null});}
  }else byNo.set(r.lineNo,next);
 }
 for(let i=0;i<lines.length;i++){
  const line=lines[i], next=lines[i+1]||'';
  if(/^=== PO PAGE /.test(line)){flush();inside=false;continue;}
  if(/\bITEM\s+CODE\b/i.test(line)&&/\bDESCRIPTION\b/i.test(lines.slice(i,i+5).join(' '))){inside=true;continue;}
  if(!inside)continue;
  if(/^(?:TOTAL\b|GRAND\s+TOTAL|TERMS\s*(?:&|AND)|AMOUNT\s+IN\s+WORDS|REMARKS[ :]*$)/i.test(line)){flush();inside=false;continue;}
  const start=line.match(startRow);
  if(start&&!dateRx.test(line)&&/\d/.test(start[2])&&Number(start[1])>0&&Number(start[1])<=999){
   flush();skipBlock=false;
   working={lineNo:Number(start[1]),itemCode:start[2],spec:[],qty:null,deliveryDate:''};
   if(start[3])take(start[3],next);
   continue;
  }
  if(!working)continue;
  if(/^DELIVERY\s*DATE\b/i.test(line)||(/^(?:DEL|DELL|DELIVERY)\.?$/i.test(line)&&/^DATE\b/i.test(next))){
   working.deliveryDate=iso(first([line,next,lines[i+2]||''].join(' '),dateRx));skipBlock=true;continue;
  }
  if(/^(?:HSN\s*[/I]?\s*SAC|HSN|[ICS]GST|GST|TAX|DISCOUNT)\b/i.test(line)){skipBlock=true;continue;}
  if(!skipBlock)take(line,next);
 }
 flush();
 function take(line,next){
  const match=line.match(qRx), standalone=/^(?:\d{1,3}(?:,\d{3})+|\d{1,6})(?:\.0+)?\s*[,;)]?$/.test(line);
  const q=match||((standalone&&/^(?:NOS?\.?|PCS?\.?|PIECES?|EA|UNITS?)$/i.test(next))?(line+' '+next).match(qRx):null);
  if(q){
   const amount=Number(q[1].replace(/,/g,''));
   if(amount>0&&amount<=100000){if(working.qty&&working.qty!==amount){working.qty=null;warn.add('Line '+working.lineNo+': conflicting quantity');}else working.qty=amount;}
   if(!standalone&&match.index>0){const front=line.slice(0,match.index).trim();if(/[a-z]/i.test(front))working.spec.push(front);}
   return;
  }
  if(standalone||/^(?:NOS?\.?|PCS?\.?|PIECES?|EA|UNITS?)$/i.test(line)||!/[A-Za-z0-9]/.test(line))return;
  // If UOM is missing, separate readable product text from the price columns
  // but do not try to guess which number represented the ordered quantity.
  const tail=line.match(/^(.+?)\s+\d[\d,]*\.\d{2}(?:\s+\d[\d,]*\.\d{2})+\s*$/);
  const product=tail?tail[1]:line;
  if(/[A-Za-z]/.test(product)&&!/^\d/.test(product))working.spec.push(product);
 }
 const found=[...byNo.values()].sort((a,b)=>a.sourceLine-b.sourceLine);
 if(!found.length)warn.add('No confident product table rows. Enter each PO line manually.');
 if(found.some((r,i)=>r.sourceLine!==i+1))warn.add('PO line numbers have a gap. Check for missing items.');
 const codes=[...new Set(found.map(r=>r.itemCode.toUpperCase()))];
 if(codes.some((a,i)=>codes.slice(i+1).some(b=>a.length===b.length&&[...a].filter((c,j)=>c!==b[j]).length===1&&a.replace(/[S5]/g,'5').replace(/[O0]/g,'0').replace(/[I1]/g,'1')===b.replace(/[S5]/g,'5').replace(/[O0]/g,'0').replace(/[I1]/g,'1')))){
  warn.add('Similar-looking item codes detected. Confirm each code on the original PO (S/5, O/0, I/1).');
 }
 if(!po)warn.add('Check the Order Number. Do not use the Vendor Reference.');
 if(!date)warn.add('Check the Order Date.');
 const allDates=found.map(x=>x.deliveryDate);
 const common=found.length&&allDates.every(x=>x&&x===allDates[0])?allDates[0]:'';
 if(found.length&&allDates.some(x=>!x))warn.add('Verify the delivery date for each item.');
 return {profile:'Acutaas • SAP PO',party:'Acutaas Chemicals Limited',po,date,deliveryDate:common,found,expected:{},warnings:[...warn],needsReview:warn.size>0,lines:lines.length};
}
window.cfmPOExtractAcutaas=profile;
window.cfmPOExtractV3=function(raw){return profile(raw)||old(raw);};
})();

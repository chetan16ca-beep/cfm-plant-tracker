/* Private on-device import of Vendor Cloth Rate Master JSON backups. No network requests. */
(function(g){
'use strict';
const STORE='cfm-bag-private-cloth-rates-v1';
const clean=x=>String(x??'').trim(), norm=x=>clean(x).toUpperCase().replace(/\s+/g,' ');
const exactDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
function normalize(raw){
 if(!Array.isArray(raw))throw Error('Choose Cloth Rates → Excel → Download JSON Backup.');
 if(raw.length>25000)throw Error('Too many records in backup.');
 const groups=new Map();let skipped=0,conflicts=0;
 for(const r of raw){
  if(!r||typeof r!=='object'){skipped++;continue;}
  const x={vendor:clean(r.vendor),code:clean(r.code),quality:clean(r.quality),eagle:clean(r.eagle),width:Number(r.width),rate:Number(r.rate),unit:norm(r.unit),date:clean(r.date),invoice:clean(r.invoice),updatedAt:Number(r.updatedAt)||0,status:clean(r.status)};
  if(!x.vendor||!(x.code||x.quality)||!Number.isFinite(x.width)||x.width<=0||x.width>200||!Number.isFinite(x.rate)||x.rate<=0||x.unit!=='MTR'||!exactDate(x.date)||!/^VERIFIED\b/i.test(x.status)){skipped++;continue;}
  const key=JSON.stringify([norm(x.vendor),norm(x.code),norm(x.quality),x.width,x.unit]);
  const old=groups.get(key);
  if(!old||x.date>old.date||x.date===old.date&&x.updatedAt>old.updatedAt)groups.set(key,{...x,ambiguous:false});
  else if(x.date===old.date&&x.updatedAt===old.updatedAt&&x.rate!==old.rate)old.ambiguous=true;
 }
 const rows=[...groups.values()].filter(x=>{if(x.ambiguous){conflicts++;return false}return true}).sort((a,b)=>(a.eagle||a.quality||a.code).localeCompare(b.eagle||b.quality||b.code)||a.width-b.width||a.vendor.localeCompare(b.vendor));
 return {rows,skipped,conflicts};
}
function load(){try{const a=JSON.parse(localStorage.getItem(STORE)||'null');return a&&Array.isArray(a.rows)?a:null}catch{return null}}
function save(data){localStorage.setItem(STORE,JSON.stringify(data))}
g.CFM_BAG_RATES={normalize,load,save,STORE};
})(typeof window!=='undefined'?window:globalThis);

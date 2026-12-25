/* Read-only reuse of the existing approved Excel lookup. Historic dimensions remain estimates until checked. */
(function(g){'use strict';
const U=x=>String(x??'').toUpperCase();
function family(p){const x=U(p);if(/BALLOON/.test(x))return'FBD Balloon Bag';if(/MICRON+I[ZS]ER|JET[ -]*MILL|JM FINGER/.test(x))return'Jet Mill / Micronizer';if(/FBD|FINGER BAG/.test(x))return'FBD Finger Bag';if(/CF\s*(?:BAG|BG|\d)|CENTRIFUG/.test(x))return /TOP\s*(?:L\/?T|LIFT)|\bL\s*\/\s*T\b/.test(x)?'CF Bag Top L/T':'CF Bag Ordinary';if(/\bANFD?\b/.test(x))return'ANFD Filter Cloth';if(/FILTER\s*PRESS|FILTER\s*PRES\b/.test(x))return'Filter Press Cloth';if(/\bRNF\b/.test(x))return'RNF Filter Bag';if(/\bSNF\b/.test(x))return'SNF Bag';if(/BASKET|\bBFB\b/.test(x))return'Basket Filter Bag';if(/DUST\s*COLLECTOR|DUST.*BAG/.test(x))return'Dust Collector Bag';if(/CANDLE/.test(x))return'Candle Filter Bag';if(/RVPD|RCVD/.test(x))return'RVPD Bag';if(/SPARKLER/.test(x))return'Sparkler Filter Cloth Pad';return'';}
function entries(product){return (g.CFM_FAST_EAGLE_MASTER_V417?.rows||[]).filter(r=>r.status==='READY'&&family(r.product)===product&&r.measurement);}
function part(name,l,w,pcs=1,layers=1){return {name,l,w,pcs,layers,unit:'in',active:true}}
function parse(row,product){if(!row||row.status!=='READY'||family(row.product)!==product)return null;
 const fragments=String(row.measurement).split(/\s*\|\s*/);if(!fragments.length||fragments.length>12)return null;
 const mm=/\bMM\b/i, rows=[];for(const frag of fragments){let m=frag.match(/^([^:]{1,100}):\s*(\d+(?:\.\d+)?)\s*(?:["″]|in)?\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:["″]|in)?\s*$/i);if(!m||mm.test(m[1]))return null;let l=Number(m[2]),w=Number(m[3]);if(!(l>0&&w>0&&l<=400&&w<=400))return null;let label=m[1].trim(),other=family(label);if(other&&other!==product)return null;rows.push({label,l,w});}
 const equal=(a,b)=>a.l===b.l&&a.w===b.w;const square=r=>Math.abs(r.l-r.w)<1e-8;
 if(['ANFD Filter Cloth','Sparkler Filter Cloth Pad','Filter Press Cloth'].includes(product)){if(!rows.every(r=>equal(r,rows[0])))return null;const r=rows[0];return [part(product==='ANFD Filter Cloth'?'Single cloth':product==='Sparkler Filter Cloth Pad'?'Single DIA cloth':'Front + back',r.l,r.w,product==='Filter Press Cloth'?2:1)];}
 if(product.startsWith('CF Bag')){if(rows.length===2&&square(rows[0])&&!square(rows[1])){let [a,b]=rows;return [part('COL',a.l,a.w,2),part('BOT',a.l,a.w),part('FIL',b.l,b.w)];}
 const names=rows.map(r=>U(r.label).match(/^(COL(?:LAR)?|BOT(?:TOM)?|FIL(?:TER)?|DOME|PATTA|PATTI|ROPE HOUSE|ROPE)(?:[\s-]|$)/)?.[1]);if(!names.every(Boolean)||!names.some(n=>n.startsWith('COL'))||!names.some(n=>n.startsWith('BOT'))||!names.some(n=>n.startsWith('FIL')))return null;
 // Bare rope diameter/length notation is not a fabric cutting rectangle.
 if(names.some(n=>n==='ROPE'))return null;
 return rows.map((r,i)=>part(names[i],r.l,r.w,names[i].startsWith('COL')?2:1));}
 if(product==='FBD Finger Bag'){const count=U(row.product).match(/\b(12|19|24|31|37)\s*(?:FING|FIN)/)?.[1];if(!count)return null;const n=Number(count);let named=rows.map(r=>U(r.label).match(/^(DIA|FINGER|TOPLA|PATTA|PATTI)(?:[\s-]|$)/)?.[1]);if(named.every(Boolean)&&['DIA','FINGER','TOPLA'].every(k=>named.includes(k)))return rows.map((r,i)=>part(named[i],r.l,r.w,['FINGER','TOPLA'].includes(named[i])?n:1));if(rows.length===3&&square(rows[0])&&square(rows[2])&&rows[0].l>rows[1].l&&rows[2].l<rows[1].l)return [part('DIA',rows[0].l,rows[0].w),part('Finger',rows[1].l,rows[1].w,n),part('Topla',rows[2].l,rows[2].w,n)];return null;}
 const base={ 'RNF Filter Bag':['DIA','DIWAL','KONA','COL'],'SNF Bag':['Bottom','DIWAL','KONA'],'Basket Filter Bag':['DIA','DIWAL-1','DIWAL-2','COL'],'RVPD Bag':['Body cloth','DIA','Collar'],'Jet Mill / Micronizer':['1st layer','2nd layer','3rd layer','Pipe','Rope'] }[product]||[];
 if(!base.length||rows.length<2||rows.length>base.length)return null;
 // The historical labels may be generic; use source order as a proposed mapping, not an approved drawing.
 return rows.map((r,i)=>part(base[i],r.l,r.w));
}
function cylinder(d,l,seam,bottom){if(!(d>0&&l>0&&seam>=0)||typeof bottom!=='boolean')return null;let out=[{name:'Body cloth',l,w:Math.PI*d+seam,unit:'mm',pcs:1,layers:1,active:true}];if(bottom)out.push({name:'Bottom DIA',l:d,w:d,unit:'mm',pcs:1,layers:1,active:true});return out;}
g.CFM_BAG_MASTER={family,entries,parse,cylinder};
})(typeof window!=='undefined'?window:globalThis);

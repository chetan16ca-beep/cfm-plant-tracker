/* Fast Print: read only. Version metadata is a shortcut, never a substitute for
   a complete verified snapshot when the remote version or timestamp changes. */
(function(root){
'use strict';
function stamp(row){
 const version=Number(row?.version),updated=String(row?.updated_at??'').trim();
 if(!Number.isSafeInteger(version)||version<=0||!updated||!Number.isFinite(Date.parse(updated)))return null;
 return {version,updated_at:updated};
}
function same(a,b){
 const x=stamp(a),y=stamp(b);
 return !!(x&&y&&x.version===y.version&&x.updated_at===y.updated_at);
}
async function readMeta(read){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),7000);
 try{return stamp(await read(ctrl.signal));}catch(_){return null;}finally{clearTimeout(timer);}
}
async function unchanged(snapshot,read){return same(snapshot,await readMeta(read));}
root.CFM_PRINT_FRESHNESS=Object.freeze({stamp,same,unchanged});
})(typeof window==='undefined'?globalThis:window);

/* Share read-only derived values only for the exact already verified Cloud snapshot.
   Mutable local state and unrecognized objects always use fresh calculations. */
(function(root){
'use strict';
function create(getCurrent,assess,stockRows){
 let ref=null,seenBalances=null,seenStock=null;
 function cached(payload,key,calc){
  if(!payload||payload!==getCurrent())return calc(payload);
  if(ref!==payload){ref=payload;seenBalances=seenStock=null;}
  if(key==='b'){if(!seenBalances)seenBalances=assess(payload);return seenBalances;}
  if(!seenStock)seenStock=stockRows(payload);return seenStock;
 }
 return {balances:p=>cached(p,'b',assess),stock:p=>cached(p,'s',stockRows)};
}
root.CFM_VERIFIED_AUTO_DATA_FACTORY={create};
if(typeof window==='undefined')return;
root.CFM_VERIFIED_AUTO_DATA=create(
 ()=>typeof cfmPendingBalanceSnapshot!=='undefined'?cfmPendingBalanceSnapshot?.payload:null,
 p=>root.CFM_PENDING_BALANCES.assess(p),p=>root.CFM_LIVE_STOCK_DASH.readRows(p)
);
})(typeof window==='undefined'?globalThis:window);

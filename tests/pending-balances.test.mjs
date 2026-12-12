import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../sync/bill-dispatch-ledger.js';
import '../sync/pending-balances.js';
const {assess}=globalThis.CFM_PENDING_BALANCES;
const order=(p={})=>({workNo:'CFM-826',party:'Example',poNo:'Sample PO',status:'PENDING',orderQty:49,cutQty:0,...p});
const slip=(qty,n=1,fields={})=>({id:'sample-'+n,slipNo:'EFPPL/PS/2026/'+n,workNo:'CFM-826',orderQty:49,thisDispatched:qty,...fields});
const check=(o,packingSlips=[],cutting=[])=>assess({pending:[o],packingSlips,cutting}).get(o);
test('a saved partial or final dispatch uses the same ledger without double-subtracting cutting',()=>{
 const cut=order({cutQty:49});
 assert.deepEqual([check(cut,[slip(30)]).dispatch,check(cut,[slip(30)]).cutting],[19,0]);
 const full=check(cut,[slip(30),slip(19,2)]);
 assert.equal(full.shipped,true);assert.equal(full.dispatch,0);assert.equal(full.dispatchOpen,false);assert.equal(full.cutOpen,false);
});
test('CFM-826-like paper entries are review only, not a second cutting assignment',()=>{
 const o=order();
 const rows=[{workNo:'CFM-826',cutQty:40,_autoPendingLinked:false,_photoPart:'Top cloth'},{workNo:'826',cutQty:9,_photoPart:'Bottom cloth'}];
 const r=check(o,[],rows);
 assert.equal(r.cutOpen,false);assert.match(r.cutReview,/Cutting entry verify/);assert.equal(r.cutting,null);assert.equal(r.dispatch,49);
 assert.equal(check(order({cutQty:49}),[],rows).cutting,0);
});
test('unverified dispatch indicators hold cutting; cut-entry-pending is never re-cut',()=>{
 assert.equal(check(order({cutEntryPending:true})).cutOpen,false);
 assert.equal(check(order(),[slip(7)]).cutOpen,false);
 assert.equal(check(order({dispatchDate:'2026-12-11'})).dispatchOpen,false);
 assert.equal(check(order({status:'COMPLETED',cutQty:49})).dispatchOpen,false);
 assert.equal(check(order({status:'DISPATCHED'})).dispatchOpen,false);
});
test('linked cuts, drafts, voids and other WO shipments do not count twice',()=>{
 const o=order({cutQty:20});
 const r=check(o,[slip(4,1,{status:'DRAFT'}),slip(9,2,{status:'VOIDED'}),slip(3,3,{workNo:'CFM-827'})],[{workNo:'CFM-826',cutQty:20,_autoPendingLinked:true}]);
 assert.deepEqual([r.dispatch,r.cutting],[49,29]);
});
test('combined quantities apply per WO and stale mismatch or duplicate slips are review only',()=>{
 const o=order({cutQty:49});
 const combined=slip(99,2,{items:[{workNo:'CFM-824',qty:69,orderQty:69},{workNo:'826',qty:30,orderQty:49}]});
 assert.equal(check(o,[combined]).dispatch,19);
 assert.equal(check(o,[slip(30),slip(19,2,{slipNo:slip(30).slipNo})]).dispatch,null);
 assert.equal(check(o,[slip(6,1,{poNo:'Wrong PO'})]).dispatchOpen,false);
});
test('manual history legacy identity is preserved and duplicate WO numbers never auto-balance',()=>{
 const o=order({cutQty:49});o.manualDispatchHistory=[{identity:globalThis.CFM_BILL_DISPATCH_LEDGER.identity(o),additionalQty:10}];
 assert.equal(check(o,[slip(30)]).dispatch,9);
 const duplicate=order({workNo:'826'});const duplicates=assess({pending:[o,duplicate],packingSlips:[],cutting:[]});
 assert.equal(duplicates.get(o).dispatchOpen,false);assert.equal(duplicates.get(duplicate).cutOpen,false);
});

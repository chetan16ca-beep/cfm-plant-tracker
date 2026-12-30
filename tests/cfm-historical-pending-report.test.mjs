import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const root=vm.createContext({});
vm.runInContext(read('sync/pending-balances.js'),root);
const api=root.CFM_PENDING_BALANCES;
const row={workNo:'CFM-100',party:'ABC',poNo:'PO1',description:'Filter cloth',description2:'Details',orderQty:10,cutQty:0,status:'PENDING'};
const entry={workNo:row.workNo,party:row.party,poNo:row.poNo,description:row.description,description2:row.description2,orderQty:10,action:'HISTORICAL_DISPATCH_RECONCILIATION',previousReportedDispatch:2,confirmedCumulativeDispatch:7};
const payload=(entries=[entry],r=row)=>({pending:[r],cutting:[],packingSlips:[],meta:{penReconciliation20261230:{batchId:'CFM-PEN-20261230',status:'REPORT_RECONCILED_POSTING_BLOCKED_BY_PACKING_SLIP_RULE',entries}}});
const ledger=sent=>({summarize:()=>({confirmedDispatchQty:sent,balanceQty:10-sent,manualVerified:true})});
test('report only applies cumulative historical dispatch; underlying row and actual slip ledger never change',()=>{
 const p=payload(),before=JSON.stringify(p);
 const original=api.assess(p,ledger(2)).get(row),v=api.reportAssess(p,ledger(2)).get(row);
 assert.equal(original.sent,2);assert.equal(original.dispatch,8);
 assert.equal(v.sent,7);assert.equal(v.liveSent,2);assert.equal(v.dispatch,3);assert.equal(v.historicalApplied,true);
 assert.equal(v.cutOpen,false);assert.match(v.cutReview,/do not re-cut/);assert.equal(JSON.stringify(p),before);
});
test('full historical correction leaves pending queue, without marking official record dispatched',()=>{
 const p=payload([{...entry,confirmedCumulativeDispatch:10}]);
 const v=api.reportAssess(p,ledger(2)).get(row);
 assert.equal(v.shipped,true);assert.equal(v.dispatchOpen,false);assert.equal(v.dispatch,0);assert.equal(v.cutOpen,false);
 assert.equal(row.status,'PENDING');assert.equal(api.assess(p,ledger(2)).get(row).dispatch,8);
});
test('if actual saved dispatch reaches or exceeds target, never subtract twice',()=>{
 for(const n of [7,8,10]){const v=api.reportAssess(payload(),ledger(n)).get(row);assert.equal(v.sent,n);assert.equal(v.dispatch,10-n);assert.equal(v.historicalApplied,undefined)}
});
test('identity change, duplicated evidence, or intermediate live dispatch goes to review',()=>{
 for(const [p,n] of [[payload([{...entry,party:'WRONG'}]),2],[payload([entry,entry]),2],[payload(),4],[payload(),1]]){
 const v=api.reportAssess(p,ledger(n)).get(row);assert.equal(v.dispatchOpen,false);assert.match(v.dispatchReview,/review/);assert.equal(v.historicalApplied,undefined)
 }
});
test('archive exclusions are not counted as historical shipments and unrelated orders are unchanged',()=>{
 const archived={...row,archived:true,status:'ARCHIVED'};
 assert.equal(api.reportAssess(payload([entry],archived),ledger(2)).get(archived).excluded,true);
 const v=api.reportAssess(payload([],row),ledger(2)).get(row);assert.equal(v.dispatch,8);
});
test('only report UI accesses report overlay; bill and packing ledger remain intact',()=>{
 assert.match(read('cfm-pending-corporate-table-v400.js'),/reportAssess/);
 assert.doesNotMatch(read('sync/bill-dispatch-ledger.js'),/penReconciliation20261230|reportAssess/);
 assert.doesNotMatch(read('cfm-packing-slip-dispatch-v355.js'),/reportAssess/);
 assert.doesNotMatch(read('cfm-advanced-bill-request-v444.js'),/reportAssess/);
});

test('cutting print and top dashboard use the owner-confirmed report overlay; stock, bill and packing still use actual records',()=>{
 const print=read('cutting-print-live.js');
 assert.match(print,/audit%3Apayload-%3Emeta-%3EpenReconciliation20261230/);
 assert.match(print,/CFM_PENDING_BALANCES.reportAssess/);
 assert.match(read('cfm-department-first-dashboard.js'),/reportAssess/);
 assert.match(read('cutting-print-live.html'),/pending-balances\.js\?v=r480/);
 assert.doesNotMatch(read('cfm-cutting-completion-form.js'),/reportAssess/);
});

test('follow-up remains after cutting is verified and disappears only at actual full dispatch',()=>{
 const r={...row,cutQty:10};const p=payload([],r);p.meta.cuttingPaperFollowup20261230={batchId:'CFM-CUTTING-FOLLOWUP-20261230',entries:[entry]};
 let v=api.reportAssess(p,ledger(4));let list=api.cuttingFollowup(p,v);assert.equal(list.length,1);assert.equal(list[0].verdict.cutting,0);assert.equal(list[0].verdict.dispatch,6);
 v=api.reportAssess(p,ledger(10));assert.equal(api.cuttingFollowup(p,v).length,0);
});
test('changed identity is held for review and never guessed',()=>{
 const p=payload([],row);p.meta.cuttingPaperFollowup20261230={batchId:'CFM-CUTTING-FOLLOWUP-20261230',entries:[{...entry,party:'Different'}]};
 const list=api.cuttingFollowup(p,api.reportAssess(p,ledger(1)));assert.equal(list.length,1);assert.equal(list[0].verdict,null);assert.match(list[0].note,/identity changed/);
});

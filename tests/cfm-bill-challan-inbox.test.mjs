import test from 'node:test';
import assert from 'node:assert/strict';
import '../cfm-bill-challan-inbox.js';
const api=globalThis.CFM_BILL_CHALLAN_INBOX;
const base=()=>({pending:[{workNo:'CFM-718',party:'TEST COMPANY',poNo:'VERBLE',orderQty:10,efpplCode:'EFPPL-001',description:'CF BAG'}],packingSlips:[{id:'s1',slipNo:'PK/TEST/1',party:'TEST COMPANY',source:'MANUAL CONFIRMED SHIPMENT',workNo:'CFM-718',poNo:'VERBLE',thisDispatched:10}],accountsQtyRequests:[{type:'BILL'}],store:[],cutting:[]});
const read=(type='BILL',no='B-1',q=4,po='',ref='PK/TEST/1')=>api.parse((type==='BILL'?'TAX INVOICE\nInvoice No: ':'DELIVERY CHALLAN\nChallan No: ')+no+'\nDate: 31/12/2026\nParty: TEST COMPANY\n'+(po?'PO No: '+po+'\n':'')+ref+'\nCFM-718 EFPPL-001 Qty '+q+' Nos\nTotal Qty: '+q);
const save=(p,d,hash='a')=>api.prepare(p,{...d,hash:hash.repeat(64),checked:true},'2026-12-31T10:00:00Z','2026-12-31');
test('request alone does not imply billing, verbal separate',()=>{const [r]=api.tracker(base());assert.equal(r.category,'VERBAL');assert.equal(r.bill,0);assert.equal(r.unrecorded,10);assert.equal(r.status,'DOCUMENT NOT RECORDED')});
test('exact issued challan keeps all quantity unbilled',()=>{const p=base(),r=save(p,read('CHALLAN','D-1',10));assert.deepEqual({...r.next,billChallanDocumentsV1:undefined},{...p,billChallanDocumentsV1:undefined});const [v]=api.tracker(r.next);assert.equal(v.challan,10);assert.equal(v.bill,0);assert.equal(v.unrecorded,10)});
test('partial bill and later PO linked only to document ledger',()=>{let p=save(base(),read('CHALLAN','D-1',10),'a').next;p=save(p,read('BILL','B-1',4,'PO-100'),'b').next;const [v]=api.tracker(p);assert.equal(v.bill,4);assert.equal(v.unrecorded,6);assert.equal(v.trackedPO,'PO-100');assert.equal(v.category,'PO AVAILABLE');assert.equal(p.pending[0].poNo,'VERBLE');p=save(p,read('BILL','B-2',6,'PO-100'),'c').next;assert.equal(api.tracker(p)[0].status,'BILLED')});
test('bill can be matched to previously saved challan without slip number',()=>{const p=save(base(),read('CHALLAN','D-1',10),'a').next;const d=read('BILL','B-1',4,'','Challan No: D-1');assert.equal(save(p,d,'b').record.allocations[0].slipId,'s1')});
test('duplicate doc no and duplicate file blocked',()=>{const p=save(base(),read(),'a').next;assert.throws(()=>save(p,read(),'b'),/already/);assert.throws(()=>save(p,read('BILL','B-2',1),'a'),/already/)});
test('excess partial bill and different customer blocked',()=>{const p=save(base(),read(),'a').next;assert.throws(()=>save(p,read('BILL','B-2',7),'b'),/excess/);assert.throws(()=>save(p,{...read('BILL','B-2',1),party:'OTHER'},'b'),/unique/)});
test('packing only or request rejected, unmatched and ambiguous held',()=>{assert.throws(()=>api.parse('BILL REQUEST\nBill No: 1'));const p=base();p.packingSlips.push({...p.packingSlips[0],id:'s2',slipNo:'PK/TEST/2'});assert.throws(()=>api.match(p,{...read(),slips:[]}),/reference/);assert.throws(()=>api.match(p,{...read(),slips:['PK/TEST/1','PK/TEST/2']}),/unique/)});
test('incomplete or off-by-one total, missing original check refused',()=>{const d=read();assert.throws(()=>save(base(),{...d,conflict:true}));assert.throws(()=>api.prepare(base(),{...d,hash:'a'.repeat(64)},'2026-12-31T10:00Z','2026-12-31'));assert.equal(api.parse('Invoice No: B-1\nDate: 31/12/2026\nParty: TEST COMPANY\nPK/TEST/1\nCFM-718 Qty 3 Nos\nTotal Qty 4').conflict,true)});
test('PO conflict not allowed; no PO source without later evidence remains without PO',()=>{const p=base();p.pending[0].poNo=p.packingSlips[0].poNo='PO-X';assert.throws(()=>save(p,read('BILL','B-1',1,'PO-Y')),/PO differs/);p.pending[0].poNo=p.packingSlips[0].poNo='';assert.equal(api.tracker(p)[0].category,'WITHOUT PO')});
test('duplicate slip or archived order held',()=>{const p=base();p.packingSlips.push({...p.packingSlips[0]});assert.equal(api.tracker(p)[0].status,'VERIFY SOURCE');assert.throws(()=>save(p,read()));});
test('challan request is tracked but is not an issued document',()=>{const p=base();p.accountsQtyRequests=[{type:'CHALLAN',sourcePackingSlip:{id:'s1',slipNo:'PK/TEST/1'},items:[{workNo:'CFM-718',qty:10}]}];const [r]=api.tracker(p);assert.equal(r.challanRequested,true);assert.equal(r.challan,0);assert.equal(r.bill,0);assert.match(r.status,/CHALLAN REQUESTED/)});
test('exact partial invoice against challan reduces challan balance only',()=>{const p=save(base(),read('CHALLAN','D-1',10),'a').next;const d=read('BILL','B-1',4,'PO-1','Challan No: D-1');const r=save(p,d,'b');assert.equal(api.tracker(r.next)[0].challanBalance,6);assert.equal(api.tracker(r.next)[0].trackedPO,'PO-1');assert.throws(()=>save(r.next,read('BILL','B-2',7,'PO-1','Challan No: D-1'),'c'),/excess/);});
test('historical verbal dispatch remains visible after WO PO is added; exact bill confirms later PO',()=>{
 const p=base();p.pending[0].poNo='PO-LATER';
 let [r]=api.tracker(p);assert.equal(r.held,false);assert.equal(r.dispatchCategory,'VERBAL');assert.equal(r.category,'VERBAL');assert.equal(r.currentPO,'PO-LATER');assert.equal(r.unrecorded,10);
 assert.throws(()=>save(p,read('BILL','B-1',4,'OTHER-PO')),/PO differs/);
 const next=save(p,read('BILL','B-1',4,'PO-LATER')).next;[r]=api.tracker(next);
 assert.equal(r.dispatchCategory,'VERBAL');assert.equal(r.category,'PO AVAILABLE');assert.equal(r.trackedPO,'PO-LATER');assert.equal(r.unrecorded,6);
 assert.equal(next.packingSlips[0].poNo,'VERBLE');
});
test('explicit blank slip remains without PO despite later WO update; missing slip PO held',()=>{
 const p=base();p.packingSlips[0].poNo='';p.pending[0].poNo='PO-LATER';
 let [r]=api.tracker(p);assert.equal(r.category,'WITHOUT PO');assert.equal(r.unrecorded,10);
 [r]=api.tracker(save(p,read('BILL','B-1',4,'PO-LATER')).next);
 assert.equal(r.dispatchCategory,'WITHOUT PO');assert.equal(r.category,'PO AVAILABLE');assert.equal(r.unrecorded,6);
 delete p.packingSlips[0].poNo;[r]=api.tracker(p);assert.equal(r.category,'PO SOURCE UNKNOWN');assert.equal(r.held,true);
});
test('real historical PO conflict remains held and a later WO PO alone cannot allocate a bill',()=>{
 const p=base();p.pending[0].poNo='PO-LATER';assert.throws(()=>save(p,read('BILL','B-1',4,'PO-LATER','')),/unique/);
 p.packingSlips[0].poNo='PO-OLD';assert.equal(api.tracker(p)[0].held,true);
});
test('later actual PO does not lose a 10-piece challan; 4 billed leaves 6 against original dispatch',()=>{
 let p=save(base(),read('CHALLAN','D-1',10),'a').next;p.pending[0].poNo='PO-LATER';
 assert.equal(api.tracker(p)[0].challanBalance,10);
 p=save(p,read('BILL','B-1',4,'PO-LATER','Challan No: D-1'),'b').next;
 const [r]=api.tracker(p);assert.equal(r.dispatchCategory,'VERBAL');assert.equal(r.trackedPO,'PO-LATER');assert.equal(r.challanBalance,6);assert.equal(r.unrecorded,6);
 assert.throws(()=>save(p,read('BILL','B-2',7,'PO-LATER','Challan No: D-1'),'c'),/excess/);
});

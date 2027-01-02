import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const packing=read('cfm-packing-combined-bundles-v407.js');
function sidecar(record,options={}){
 const mounted=[],children=[],styles=[];
 const node=()=>({setAttribute(){},append(...x){children.push(...x)},before(x){children.push(x)}});
 const scroll=node(),doc={querySelector:()=>scroll,createElement:node,head:{append(x){styles.push(x)}}};
 const c=vm.createContext({window:{CFM_ADV_BILL_V444:{mountPackingRequest:(host,r)=>mounted.push({host,r})}}});
 vm.runInContext(packing.slice(packing.indexOf('function attachBillRequest('),packing.indexOf('function open(record,options=')),c);
 return {result:c.attachBillRequest({document:doc},record,options),mounted,styles,children};
}
const saved={id:'a',slipNo:'PS-1',source:'MANUAL CONFIRMED SHIPMENT',workNo:'CFM-101',party:'Test',thisDispatched:3};
test('saved slip gets a single screen-only Bill Request panel, never printed with packing slip',()=>{
 const h=sidecar(saved);
 assert.equal(h.result,true);assert.equal(h.mounted.length,1);assert.equal(h.mounted[0].r,saved);
 assert.equal(h.mounted[0].host.id,'cfm407BillRequest');
 assert.match(h.styles[0].textContent,/@media print\{[^}]+\}#cfm407BillRequest\{display:none!important\}/);
 assert.match(h.styles[0].textContent,/@media screen and \(max-width:760px\)/);
});
test('draft, historical and bill attachment previews never expose Bill Request sidecar',()=>{
 for(const [r,o] of [[{...saved,draft:true},{}],[{...saved,source:'HISTORICAL'},{}],[{...saved,id:''},{}],[saved,{billAttachment:{billNo:'1'}}]]){
  const h=sidecar(r,o);assert.equal(h.result,false);assert.equal(h.mounted.length,0);
 }
});
test('single and combined save show request only after confirmed Cloud append',()=>{
 const s=read('cfm-packing-slip-dispatch-v355.js'),m=read('cfm-packing-multi-v408.js');
 assert.match(s,/await directPackingAppend\(latest,record,documentNo\)[\s\S]*?showPackingBill\(record\)/);
 assert.match(m,/await window\.CFM_DIRECT_PACK_APPEND_V436\(latest,record,docNo\)[\s\S]*?mountPackingRequest\?\.\(\$\('cfm408AccountRequest'\),record\)/);
 assert.match(s,/id="packSlipSummary"[^\n]+id="packSlipAccountRequest" hidden/);
});
test('request draft uses exact confirmed partial shipment, and duplicate requests blocked',()=>{
 const src=read('cfm-advanced-bill-request-v444.js');
 const c=vm.createContext({setInterval:()=>0,window:{CFM_BILL_DISPATCH_LEDGER:{summarize:()=>({confirmedDispatchQty:3,balanceQty:7,needsLegacyReview:false,manualVerified:true})}},document:{readyState:'loading',addEventListener(){},getElementById(){return null}}});
 vm.runInContext(src,c);
 const api=c.window.CFM_ADV_BILL_V444,wo={workNo:'CFM-101',party:'Test',poNo:'PO1',description:'CF Bag',description2:'5 micron',orderQty:10,itemCode:'EFPPL-2000-CF-48-TLT'};
 const slip={...saved,poNo:'PO1',operator:'Office',partyAddress:'Verified customer shipping address'};
 const p={pending:[wo],packingSlips:[slip],accountsQtyRequests:[]};
 const before=JSON.stringify(p),made=api.buildPackingRequest(p,slip,'BILL','Office');
 assert.equal(made.req.items[0].qty,3);assert.equal(made.req.sourcePackingSlip.id,'a');assert.equal(made.req.sourcePackingSlip.slipNo,'PS-1');assert.match(api.format(made.req),/Packing Slip No\.: PS-1/);
 assert.equal(JSON.stringify(p),before);
 api.transition(p,made.req);assert.equal(p.accountsQtyRequests.length,1);
 assert.throws(()=>api.buildPackingRequest(p,slip,'BILL','Office'),/already has a request/);
 assert.throws(()=>api.buildPackingRequest(p,{...slip,id:'other'},'BILL','Office'),/not confirmed/);
});

test('packing history Copy Bill Request is adjacent to Bill Request and never posts',async()=>{
 const src=read('cfm-advanced-bill-request-v444.js'),dispatch=read('cfm-packing-slip-dispatch-v355.js');
 assert.match(dispatch,/data-kind="bill">Bill Request<\/button> <button[^\n]+data-kind="bill-copy"/);
 assert.match(dispatch,/api\.copyPackingRequest\(item,m=>say\(m\)\)/);
 let payload,clipboard=[],messages=[],writes=0,reads=0;
 const c=vm.createContext({setInterval:()=>0,window:{CFM_BILL_DISPATCH_LEDGER:{summarize:()=>({confirmedDispatchQty:3,balanceQty:7,needsLegacyReview:false,manualVerified:true})}},document:{readyState:'loading',addEventListener(){},getElementById(){return null}},validState:p=>Boolean(p),cloudFetch:async()=>{reads++;return {payload}},fetch:()=>{writes++;throw Error('Unexpected write')},navigator:{clipboard:{writeText:async t=>clipboard.push(t)}},prompt:()=>{throw Error('Unexpected prompt')}});
 vm.runInContext(src,c);
 const api=c.window.CFM_ADV_BILL_V444,wo={workNo:'CFM-101',party:'Test',poNo:'PO1',description:'CF Bag',description2:'5 micron',orderQty:10,itemCode:'EFPPL-2000-CF-48-TLT'};
 const slip={...saved,poNo:'PO1',operator:'Office',partyAddress:'Verified customer shipping address'};
 payload={pending:[wo],packingSlips:[slip],accountsQtyRequests:[]};
 assert.equal(await api.copyPackingRequest(slip,x=>messages.push(x)),false);assert.equal(clipboard.length,0);
 const made=api.buildPackingRequest(payload,slip,'BOTH','Office');api.transition(payload,made.req);
 const before=JSON.stringify(payload);assert.equal(await api.copyPackingRequest(slip,x=>messages.push(x)),true);
 assert.equal(clipboard.length,1);assert.match(clipboard[0],/Packing Slip No\.: PS-1/);assert.match(clipboard[0],/WO CFM-101 \| Request Qty: 3 Nos\./);assert.match(clipboard[0],/Total Request Qty: 3 Nos\./);assert.match(clipboard[0],/Order Qty: 10 Nos\./);assert.doesNotMatch(clipboard[0],/Internal request only/);assert.match(clipboard[0],/Requested By:/);assert.doesNotMatch(clipboard[0],/Ship-to/);assert.match(clipboard[0],/EFPPL Code: EFPPL-2000-CF-48-TLT/);
 assert.equal(JSON.stringify(payload),before);assert.equal(writes,0);
 assert.equal(await api.copyPackingRequest({...slip,id:'wrong'},x=>messages.push(x)),null);
 payload.accountsQtyRequests.push({...payload.accountsQtyRequests[0],id:'second',requestNo:'REQ-2'});
 assert.equal(await api.copyPackingRequest(slip,x=>messages.push(x)),null);assert.equal(clipboard.length,1);
 assert.match(messages.at(-1),/Multiple saved requests/);assert.ok(reads>=4);
});

function pricingFixture(){
 const src=read('cfm-advanced-bill-request-v444.js'),c=vm.createContext({setInterval:()=>0,window:{CFM_BILL_DISPATCH_LEDGER:{summarize:()=>({confirmedDispatchQty:3,balanceQty:7,needsLegacyReview:false,manualVerified:true})}},document:{readyState:'loading',addEventListener(){},getElementById(){return null}}});
 vm.runInContext(src,c);
 const wo={workNo:'CFM-101',party:'Test',poNo:'VERBLE',description:'CF Bag',description2:'5 micron',orderQty:10,rate:'266.40',itemCode:'EFPPL-2000-CF-48-TLT'};
 const slip={...saved,poNo:'VERBLE',operator:'Office',partyAddress:'Verified address'};
 const p={pending:[wo],packingSlips:[slip],accountsQtyRequests:[],billChallanDocumentsV1:[{kind:'CHALLAN',no:'DC-123',party:'TEST',allocations:[{slipId:'a',slipNo:'PS-1',wo:'CFM-101',qty:3}]}]};
 return {api:c.window.CFM_ADV_BILL_V444,wo,slip,p};
}
test('approved easy request format preserves PO and shows product code',()=>{
 const {api,wo,slip,p}=pricingFixture(),req=api.buildPackingRequest(p,slip,'BILL','Office').req;
 const out=api.formatPackingCopy(req,slip,p);
 assert.match(out,/EAGLE FILTRATION PRODUCT PVT\. LTD\./);assert.match(out,/\*PO: Verbal \(no written PO\)\*/);assert.match(out,/Challan No\.: DC-123/);
 assert.match(out,/Request Qty: 3 Nos\./);assert.match(out,/Rate: ₹266\.40 \| Amount: ₹799\.20/);
 assert.match(out,/Total Basic: ₹799\.20/);assert.match(out,/Order Qty: 10 Nos\./);assert.match(out,/Requested By: Office/);assert.doesNotMatch(out,/Ship-to/);assert.match(out,/EFPPL Code: EFPPL-2000-CF-48-TLT/);
 assert.equal(api.poLabel('9300911354'),'9300911354');assert.equal(api.poLabel('VERBL'),'VERBL');assert.equal(api.poLabel(''),'WITHOUT PO');
 assert.equal(api.format(req,p),api.formatPackingCopy(req,slip,p));
});
test('rate only from exact current WO; missing, zero and material rate never treated as sales',()=>{
 const {api,wo,slip,p}=pricingFixture();delete wo.rate;wo.clothRate=800;
 const req=api.buildPackingRequest(p,slip,'BILL','Office').req,out=api.formatPackingCopy(req,slip,p);
 assert.match(out,/Rate: Rate Pending \| Amount: Pending/);assert.match(out,/Total Basic: RATE \/ QTY PENDING/);assert.doesNotMatch(out,/₹0\.00|₹800/);
 for(const bad of ['',0,-1,'1,200','123.456','INR 200',true])assert.equal(api.basicRatePaise(bad),null);
});
test('verified rate snapshot cannot drift during request save; old copy never edits history',()=>{
 const {api,wo,slip,p}=pricingFixture(),req=api.buildPackingRequest(p,slip,'BILL','Office').req;assert.equal(req.items[0].basicRate,266.4);
 wo.rate=300;assert.throws(()=>api.transition(p,req),/basic rate changed/);assert.equal(p.accountsQtyRequests.length,0);
 wo.rate=266.4;const rec=api.transition(p,req),before=JSON.stringify(p);wo.rate=300;assert.match(api.format(rec,p),/Rate: ₹266\.40/);wo.rate=266.4;assert.equal(JSON.stringify(p),before);
 const old={...rec,items:rec.items.map(({basicRate,rateBasis,...i})=>i)};assert.match(api.format(old,p),/Rate source: Current matching WO/);
 wo.description2='Different spec';assert.match(api.format(old,p),/Rate Pending/);
});

test('bill, challan and combined saved request copy use compact format with exact stored product code',()=>{
 const {api,wo,slip,p}=pricingFixture();
 for(const type of ['BILL','CHALLAN','BOTH']){
  const req=api.buildPackingRequest(p,slip,type,'Chetan').req;
  const savedReq={...req,requestNo:'REQ-00038',createdAt:'2026-12-08T09:00:00Z'};
  const before=JSON.stringify(savedReq),out=api.formatPackingCopy(savedReq,slip,p);
  assert.match(out,/REQ-00038/);assert.match(out,/Request Date: 08 Dec 2026/);
  assert.match(out,/Requested By: Chetan/);assert.match(out,/Product: CF Bag/);assert.match(out,/Specification: 5 micron/);
  assert.match(out,/Qty left to request: 0 Nos\./);assert.match(out,/Total Request Qty: 3 Nos\./);
  assert.match(out,/EFPPL Code: EFPPL-2000-CF-48-TLT/);assert.doesNotMatch(out,/Internal request only/);
  assert.equal(savedReq.items[0].code,wo.itemCode);assert.equal(JSON.stringify(savedReq),before);
 }
});

test('missing legacy request code is filled only from exact current work order',()=>{
 const {api,wo,slip,p}=pricingFixture(),req=api.buildPackingRequest(p,slip,'BILL','Office').req;
 delete req.items[0].code;
 assert.match(api.format(req,p),/EFPPL Code: EFPPL-2000-CF-48-TLT/);
 wo.description2='Different spec';assert.match(api.format(req,p),/EFPPL Code: VERIFY CODE/);
 assert.match(api.format(req),/EFPPL Code: VERIFY CODE/);
});

test('single and combined packing slip use the same premium print columns and preserve bundle identity',()=>{
 const c=vm.createContext({window:{},document:{readyState:'loading',addEventListener(){}}});
 vm.runInContext(packing,c);
 const api=c.window.CFM_PACK_COMBINED_V407;
 const one={...saved,partyAddress:'Verified factory address',createdAt:'2027-01-02',poNo:'PO-1',poDate:'2027-01-01',customerItemNo:'Cust-1',efpplCode:'EFPPL-001',description:'Filter bag',description2:'Spec',size:'48',micron:'2',orderQty:5,previousDispatched:0,balanceAfter:2,totalDispatched:3,bundleCount:1,bundleQtys:[3]};
 const two={...one,slipNo:'PS-2',workNo:'MULTI',thisDispatched:3,items:[{workNo:'CFM-101',poNo:'PO-1',poDate:'2027-01-01',customerItemNo:'Cust-1',efpplCode:'EFPPL-001',description:'Filter bag',size:'48',micron:'2',qty:2,orderQty:2,previousDispatched:0,balanceAfter:0},{workNo:'CFM-102',poNo:'PO-2',customerItemNo:'Cust-2',efpplCode:'EFPPL-002',description:'Second bag',size:'36',micron:'5',qty:1,orderQty:1,previousDispatched:0,balanceAfter:0}],bundleContents:[{qty:3,items:[{itemIndex:0,qty:2},{itemIndex:1,qty:1}]}]};
 for(const rec of [one,two]){
  const before=JSON.stringify(rec),html=api.html(rec,{},{});assert.equal(JSON.stringify(rec),before);
  assert.match(html,/cfm407-products cfm407-uniform/);assert.match(html,/Verified factory address/);assert.match(html,/EFPPL-001/);assert.match(html,/Cust-1/);assert.match(html,/PO-1/);assert.match(html,/2027-01-01/);assert.match(html,new RegExp(rec.slipNo+'/B01'));
  assert.match(html,/<th>SIZE<\/th><th>MICRON<\/th><th>BUNDLE QTY<\/th>/);assert.match(html,/ORDER \/ PREV \/ BAL\./);
 }
 assert.match(api.html(two,{},{}),/EFPPL-002/);assert.match(api.html(two,{},{}),/Cust-2/);
});

test('global saved slip list supports closed orders, exact slip search and combined item WO',()=>{
 const src=read('cfm-packing-slip-dispatch-v355.js');
 const c=vm.createContext({up:x=>String(x||'').trim().toUpperCase()});
 vm.runInContext(src.slice(src.indexOf('function isSavedBillSlip('),src.indexOf('function showPackingBill(')),c);
 vm.runInContext(src.slice(src.indexOf('function cloudHistoryRows('),src.indexOf('function renderCloudHistory(')),c);
 const rows=[{...saved,slipNo:'PS-00136',party:'JRD',createdAt:'2027-01-02',packingSlipSerial:136},
 {...saved,id:'b',slipNo:'PS-00135',source:'MANUAL CONFIRMED COMBINED SHIPMENT',party:'Other',items:[{workNo:'CFM-985'}],createdAt:'2027-01-01'},
 {...saved,id:'d',slipNo:'DRAFT',draft:true}];
 const f=(row,all,q)=>Array.from(c.cloudHistoryRows(rows,row,all,q),x=>x.id);
 assert.deepEqual(f(null,true,''),['a','b']);
 assert.deepEqual(f(null,true,'00136'),['a']);
 assert.deepEqual(f(null,true,'CFM-985'),['b']);
 assert.deepEqual(f({party:'JRD'},false,''),['a']);
 assert.match(src,/id="packSlipBillList"[^>]*>📄 Saved Slips \/ Bill Request/);
 assert.match(src,/id="packSlipHistorySearch"/);
});
test('uncertain packing response retries verification reads, never repeat PATCH',()=>{
 const src=read('cfm-packing-slip-dispatch-v355.js');
 const block=src.slice(src.indexOf('async function directPackingAppend('),src.indexOf('window.CFM_DIRECT_PACK_APPEND_V436='));
 assert.equal((block.match(/method:'PATCH'/g)||[]).length,1);
 assert.match(block,/for\(let attempt=0;attempt<3;attempt\+\+\)/);
 assert.match(block,/const live=await cloudFetch\(\)/);
});

test('approved JRD 18x18 Filter Press Cloth maps uniquely to EFPPL-4005',()=>{
 const c=vm.createContext({window:{},document:{readyState:'loading',addEventListener(){}}});
 vm.runInContext(read('cfm-efppl-master-v330.js'),c);
 const api=c.window.CFM_EFPPL,code='EFPPL-4005-FPC-18X18';
 for(const desc of ['FILTER PRESS CLOTH 18" x 18" | 400 GSM','Filter Press Cloth 18×18','Filter Press Cloth 18 inch X 18 inch'])assert.equal(api.findCode(desc)?.code,code);
 assert.equal(api.byCode(code)?.description,'Filter Press Cloth 18" x 18"');
 assert.equal(api.master.filter(x=>x.itemNo==='4005').length,1);
 assert.equal(api.findCode('CF Bag 18" Ordinary')?.code,'EFPPL-2009-CF-18-ORD');
 assert.equal(api.findCode('Sparkler Filter Cloth Pad 18 x 18'),null);
 assert.equal(api.findCode('Filter Press Cloth 26" x 30"')?.code,'EFPPL-4000-FPC-26X30');
 assert.equal(api.findCode('Filter Press Cloth 18 x 19'),null);
});

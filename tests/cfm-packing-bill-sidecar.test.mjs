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
 assert.equal(made.req.items[0].qty,3);assert.equal(made.req.sourcePackingSlip.id,'a');assert.equal(made.req.sourcePackingSlip.slipNo,'PS-1');assert.match(api.format(made.req),/Packing Slip: PS-1/);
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
 assert.equal(clipboard.length,1);assert.match(clipboard[0],/Packing Slip: PS-1/);assert.match(clipboard[0],/WO: CFM-101/);assert.match(clipboard[0],/Qty: 3 Nos\./);assert.match(clipboard[0],/Total Qty: 3 Nos\./);assert.doesNotMatch(clipboard[0],/Order Qty: 10|Ship-to|Internal request|Requested By/);
 assert.equal(JSON.stringify(payload),before);assert.equal(writes,0);
 assert.equal(await api.copyPackingRequest({...slip,id:'wrong'},x=>messages.push(x)),null);
 payload.accountsQtyRequests.push({...payload.accountsQtyRequests[0],id:'second',requestNo:'REQ-2'});
 assert.equal(await api.copyPackingRequest(slip,x=>messages.push(x)),null);assert.equal(clipboard.length,1);
 assert.match(messages.at(-1),/Multiple saved requests/);assert.ok(reads>=4);
});

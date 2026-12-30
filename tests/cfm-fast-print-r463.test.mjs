import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const helper=read('sync/print-freshness.js'),stamp={version:100,updated_at:'2026-12-26T12:31:53.481Z'};
function context(ext={}){const c=vm.createContext({window:{},AbortController,setTimeout,clearTimeout,console,...ext});vm.runInContext(helper,c);return c}
test('metadata shortcut requires exact valid version AND timestamp; rejection falls back',async()=>{
 const h=context().window.CFM_PRINT_FRESHNESS;
 assert.equal(await h.unchanged(stamp,async()=>({...stamp})),true);
 for(const x of [{...stamp,version:101},{...stamp,updated_at:'2026-12-26T12:31:54Z'},{version:100},null])assert.equal(await h.unchanged(stamp,async()=>x),false);
 assert.equal(await h.unchanged(stamp,async()=>{throw Error('offline')}),false);
});
function pendingHarness(){
 let full=0,meta=0,prints=0,write=0,latest=100,qty=4,failMeta=false,listener;
 const nodes={cfmPartyDoPrint:{disabled:false,addEventListener(k,fn){listener=fn}},cfmPartyPrintMessage:{textContent:''}};
 const out={document:{body:{},open(){},write(){write++},close(){},getElementById:id=>nodes[id]},print(){prints++},focus(){},close(){}};
 const c=context({board:{querySelector:()=>({textContent:''})},partySel:{value:''},productSel:{value:''},searchEl:{value:''},norm:x=>String(x??'').toUpperCase(),snapshot:()=>null,cfmPendingAcceptBalanceSnapshot(){},partyPrintGroups:rows=>({groups:rows,review:[]}),partyPrintHtml:()=>'<preview>',cloudFetch:async()=>{full++;return {version:latest,updated_at:stamp.updated_at,payload:{pending:[{workNo:'TEST',qty}]}}},cloudFetchMeta:async()=>{meta++;if(failMeta)throw Error('offline');return {...stamp,version:latest}}});
 c.window.open=()=>out;c.window.CFM_PENDING_BALANCES={assess:p=>new Map(p.pending.map(r=>[r,{}]))};
 const src=read('cfm-pending-corporate-table-v400.js');vm.runInContext(src.slice(src.indexOf('async function printPartyPending('),src.indexOf('function productionStages(')),c);
 return {c,nodes,click:()=>listener({currentTarget:nodes.cfmPartyDoPrint}),stats:()=>({full,meta,prints,write}),update:()=>{latest++;qty++},fail:()=>{failMeta=true}};
}
test('unchanged pending preview uses one full read and a lightweight check only',async()=>{
 const h=pendingHarness();await h.c.printPartyPending();await h.click();assert.deepEqual(h.stats(),{full:1,meta:1,prints:1,write:1});
});
test('changed pending quantities redraw and require operator to print again',async()=>{
 const h=pendingHarness();await h.c.printPartyPending();h.update();await h.click();
 assert.deepEqual(h.stats(),{full:2,meta:1,prints:0,write:2});assert.match(h.nodes.cfmPartyPrintMessage.textContent,/Quantities changed/);
 await h.click();assert.equal(h.stats().prints,1);
});
test('unavailable metadata falls back to original full validation, never blindly prints',async()=>{
 const h=pendingHarness();await h.c.printPartyPending();h.fail();await h.click();assert.deepEqual(h.stats(),{full:2,meta:1,prints:1,write:1});
});
function cuttingHarness(withFollowup=false,customOrders=null){
 const nodes={},alerts=[];let prints=0,meta=0,full=0,latest=100,qty=10;
 function element(id){return nodes[id]??= {id,value:id==='perPage'?'4':'',checked:id==='onlyOpen'||withFollowup&&id==='includeFollowup',innerHTML:'',textContent:'',children:[],classList:{toggle(){}},append(...x){this.children.push(...x)},appendChild(x){this.children.push(x)},replaceChildren(){this.children=[]}}}
 const doc={getElementById:element,createDocumentFragment:()=>({children:[],appendChild(x){this.children.push(x)},append(x){this.children.push(x)}}),createElement:t=>({tag:t,children:[],append(...x){this.children.push(...x)}})};
 const c=context({document:doc,location:{search:'?date=2026-12-26'},URLSearchParams,alert:x=>alerts.push(x),fetch:async u=>{if(u.includes('select=version,updated_at')){meta++;return {ok:true,json:async()=>[{...stamp,version:latest}]}}full++;return {ok:true,json:async()=>[{...stamp,version:latest,pending:customOrders||[{workNo:'CFM-TEST',party:'TEST',description:'CF Bag 48 Ordinary',orderQty:qty,cutQty:0}],cutting:[],packingSlips:[]}]}}});
 c.window.print=()=>prints++;
 c.window.CFM_TARGET_SIZES={joinForPrint:()=>[]};
 c.window.CFM_PENDING_BALANCES={cuttingFollowup:()=>withFollowup?[{order:{workNo:'CFM-FOLLOW',party:'Test Company',description:'Tracked filter',orderQty:10},verdict:{cut:5,sent:3,dispatch:7},note:'Verify before cutting'}]:[],reportAssess:p=>new Map(p.pending.map(r=>[r,{cutOpen:true,cutting:r.orderQty,sent:0}]))};
 const src=read('cutting-print-live.js').replace(/\nload\(\);\n\}\)\(\);\s*$/, '\nwindow.testLoad=load;\n})();');
 vm.runInContext(src,c);return{nodes,alerts,load:()=>c.window.testLoad(),stats:()=>({full,meta,prints}),update:()=>{latest++;qty++}};
}
test('cutting page faster final print preserves selected report and blocks changed cloud balances',async()=>{
 const h=cuttingHarness();await h.load();h.nodes.all.onclick();const markup=h.nodes.pages.innerHTML;assert.match(markup,/CFM-TEST/);await h.nodes.print.onclick();assert.equal(h.nodes.pages.innerHTML,markup);assert.deepEqual(h.stats(),{full:1,meta:1,prints:1});
 h.update();await h.nodes.print.onclick();assert.deepEqual(h.stats(),{full:2,meta:2,prints:1});assert.match(h.alerts.at(-1),/changed/);assert.notEqual(h.nodes.pages.innerHTML,markup);
});
test('packing history queries read-only projection, and print preserves all bundle checks',()=>{
 const history=read('cfm-packing-history-all-v418.js'),packing=read('cfm-packing-combined-bundles-v407.js');
 assert.match(history,/pending%3Apayload-%3Epending%2CpackingSlips%3Apayload-%3EpackingSlips/);
 assert.match(history,/if\(!payload\)\{const ctrl=.*cloudFetch\(ctrl.signal\)/);
 assert.doesNotMatch(history,/method:\s*['"](PATCH|POST|DELETE|PUT)/);
 assert.match(packing,/if\(!p.bundle.verified\)throw Error/);
 assert.match(packing,/Array\.from\(\{length:n\}/);
 assert.match(packing,/scales.push\(scale\)/);
 assert.match(packing,/slips\[i\]\.style\.transform="scale\("\+scales\[i\]/);
});

test('owner follow-up is printed even with no cutting selection, without creating a cutting register row',async()=>{
 const h=cuttingHarness(true);await h.load();assert.match(h.nodes.pages.innerHTML,/CUTTING FOLLOW-UP/);assert.match(h.nodes.pages.innerHTML,/CFM-FOLLOW/);assert.doesNotMatch(h.nodes.pages.innerHTML,/RED-PEN CUTTING REGISTER/);await h.nodes.print.onclick();assert.equal(h.stats().prints,1);
});

test('saved size notes are visible without Eagle code and not promoted to approved targets',async()=>{
 const h=cuttingHarness(false,[
 {workNo:'CFM-882',party:'Willowood',description:'ANFD Filter Cloth',description2:'RCVD 1302 Discharge',orderQty:3,cutQty:0,measurementStatus:'VERIFY',measurementAuto:'TOP ROUND: 60″ | HEIGHT: 24″ | BOTTOM ROUND: 34″'},
 {workNo:'CFM-883',party:'Willowood',description:'ANFD Filter Cloth',description2:'RCVD 1301 Charging',orderQty:3,cutQty:0,measurementStatus:'VERIFY',measurementAuto:'CUTTING REF: 55″ R x 65″ H | READY REF: 38″ R x 62″ H'},
 {workNo:'CFM-967',party:'REGAL U-1',description:'Basket Filter Bag Double Layer',orderQty:10,cutQty:0,measurementStatus:'READY',measurementAuto:'BODY (both layers): 32 x 52 in | DIA (both layers): 17 x 17 in'},
 {workNo:'CFM-881',party:'Willowood',description:'ANFD Filter Cloth',orderQty:3,cutQty:0,measurementStatus:'REQUIRED',measurementAuto:'MEASUREMENT REQUIRED'}
 ]);await h.load();h.nodes.all.onclick();const html=h.nodes.pages.innerHTML;
 assert.match(html,/SAVED SIZE REFERENCE — VERIFY BEFORE CUTTING: TOP ROUND: 60″/);
 assert.ok(html.includes('CUTTING REF: 55″ R x 65″ H | READY REF: 38″ R x 62″ H'));
 assert.ok(html.includes('BODY (both layers): 32 x 52 in'));
 assert.match(html,/SIZE NOT CONFIRMED/);
 assert.equal((html.match(/<article class=/g)||[]).length,2);
 assert.doesNotMatch(html,/<td class="target">[^<]*60″/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read = p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const src=read('chunks/s2-008.txt');
const stock=src.slice(src.indexOf('function stockBalanceSource('),src.indexOf('function storeStatus('));
const normalize=s=>String(s||'').trim().toUpperCase().replace(/\s+/g,' ');
const num=v=>Number.isFinite(Number(v))?Number(v):0;
function ledger(){
 const state={pending:[{workNo:'CFM-10'},{workNo:'CFM-10'}],store:[
  {srlNo:' R1 ',width:50,openingMtr:20,_physicalReconStatus:'COUNTED',_physicalCountMtr:15,_physicalCountDate:'2026-10-27'},
  {srlNo:'R1',width:80,openingMtr:99},
  {srlNo:'R2',width:60,openingMtr:30,excelLiveBalanceMtr:12},
  {srlNo:'R3',width:50,openingMtr:25,_physicalReconStatus:'NOT_PHYSICAL'},
  {srlNo:'R4',width:50,openingMtr:25,_physicalReconStatus:'METER_PENDING'},
  {srlNo:'R5',width:50,openingMtr:25,_physicalReconStatus:'ESTIMATED',_physicalEstimateMtr:5,_physicalEstimateBaselineDate:'2026-11-01'}
 ],cutting:[
  {srlNo:'r1',date:'2026-10-26',cutQty:1,length:50,height:50},
  {srlNo:'r1',date:'2026-10-28',cutQty:2,length:50,height:50},
  {srlNo:'r1',date:'2026-11-02',_redPenVerified:true,_redPenUsedMtr:2},
  {srlNo:'r1',date:'2026-11-03',_redPenPendingStock:true,length:100,height:100,cutQty:20},
  {srlNo:'r1',date:'2026-11-03',wastage:true,length:100,height:100,cutQty:20},
  {srlNo:'R2',date:'2026-11-03',_trackSrl:true,_redPenVerified:true,_redPenUsedMtr:3},
  {srlNo:'R5',date:'2026-12-03',_redPenVerified:true,_redPenUsedMtr:6}
 ]};
 const ctx=vm.createContext({state,num,normalize});
 vm.runInContext(stock,ctx);
 return {state,ctx};
}
test('indexed ledger preserves original formulas, first duplicate, baselines and unverified cuts',()=>{
 const {state,ctx}=ledger();
 let plain=vm.runInContext('state.store.map(r=>[srlBalance(r),srlUsedMtr(r.srlNo),physicalStockPostCountUsed(r)])',ctx);
 let indexed=vm.runInContext('withCfmLedgerIndex(()=>state.store.map(r=>[srlBalance(r),srlUsedMtr(r.srlNo),physicalStockPostCountUsed(r)]))',ctx);
 assert.deepEqual(plain,indexed);
 assert.equal(indexed[0][0],15-(2*50*50/50/39.37+2));
 assert.equal(indexed[2][0],9);assert.equal(indexed[3][0],0);assert.equal(indexed[4][0],0);assert.equal(indexed[5][0],0);
 state.cutting.push({srlNo:'R1',date:'2026-12-26',_redPenVerified:true,_redPenUsedMtr:1});
 assert.equal(vm.runInContext('withCfmLedgerIndex(()=>srlBalance(state.store[0]))',ctx),indexed[0][0]-1);
 assert.throws(()=>vm.runInContext('withCfmLedgerIndex(()=>{throw Error("test")})',ctx),/test/);
 assert.equal(vm.runInContext('cfmLedgerReadIndex',ctx),null);
});
function pollContext(){
 const source=src.slice(src.indexOf('async function cloudPoll()'),src.indexOf('const $=id=>document.getElementById'));
 let resolveMeta, reads=0, backups=0, renders=0;
 const c={state:{pending:[]},cloudBusy:false,cloudDirty:false,cloudVersion:10,cloudReady:true,localMutationSeq:0,document:{hidden:false,getElementById:()=>null},AbortController,setTimeout,clearTimeout,num,clone:structuredClone,cloudFetchMeta:()=>{reads++;return new Promise(r=>resolveMeta=r)},cloudFetch:async()=>({version:12,payload:{pending:[{workNo:'TEST'}]}}),validState:()=>true,cfmAllowCloudReplacement:async()=>true,cfmShowRestoredWorkNumbersWithoutOverwrite:()=>{},window:{parent:{cfmSaveBackup:async()=>{backups++}}},ensureExcelMasterData:()=>{},syncDerivedState:()=>{},safeStorage:{setItem(){}},STORAGE_KEY:'test',renderAll:()=>{renders++},setCloudBadge:()=>{},genericUpdateNotification:()=>({title:'test',body:'test'}),showLocalNotification:()=>{},console};
 vm.createContext(c);vm.runInContext(source,c);
 return {c,resolve:()=>resolveMeta({version:11}),stats:()=>({reads,backups,renders})};
}
test('one poll at a time and no refresh over newly saved local work',async()=>{
 let {c,resolve,stats}=pollContext();let p=c.cloudPoll();await c.cloudPoll();assert.equal(stats().reads,1);
 c.localMutationSeq++;resolve();await p;
 assert.equal(stats().renders,0);assert.equal(c.cloudVersion,10);assert.equal(c.cloudPoll.inFlight,false);
});
test('safe poll uses version of exact fetched payload, not earlier metadata',async()=>{
 let {c,resolve,stats}=pollContext();let p=c.cloudPoll();resolve();await p;
 assert.deepEqual(stats(),{reads:1,backups:1,renders:1});assert.equal(c.cloudVersion,12);assert.equal(c.state.pending[0].workNo,'TEST');assert.equal(c.cloudPoll.inFlight,false);
});
test('cache-first only on current release source chunks; pages and other versions use network',async()=>{
 const sw=read('sw.js'), listeners={}, entries=new Map(); let fetches=0;
 const ctx=vm.createContext({URL,Request,Response,console,self:{registration:{scope:'https://test.invalid/cfm/'},addEventListener:(k,v)=>listeners[k]=v},caches:{open:async()=>({match:async k=>entries.get(typeof k==='string'?k:k.url),put:async(k,r)=>entries.set(typeof k==='string'?k:k.url,r)})},fetch:async()=>{fetches++;return new Response('fresh')}});
 vm.runInContext(sw,ctx);
 const request=(path,mode='cors')=>({url:'https://test.invalid/cfm/'+path,mode,destination:'',method:'GET'});
 async function get(path,mode){const r=request(path,mode);let p;listeners.fetch({request:r,respondWith:x=>p=x});return p;}
 const release=sw.match(/const RELEASE='([^']+)'/)[1];
 await get('chunks/s2-008.txt?v='+release+'-pending-split-1');await get('chunks/s2-008.txt?v='+release+'-pending-split-1');assert.equal(fetches,1);
 await get('chunks/s2-008.txt?v=r000');await get('chunks/s2-008.txt?v=r000');assert.equal(fetches,3);
 await get('index.html','navigate');await get('index.html','navigate');assert.equal(fetches,5);
 await get('cfm-release.json');await get('cfm-release.json');assert.equal(fetches,7);
});

test('R509 release pinned scripts and styles use one fetch per URL, never cache old or unversioned assets',async()=>{
 const sw=read('sw.js'),listeners={},entries=new Map();let hits=0;
 const ctx=vm.createContext({URL,Request,Response,console,self:{registration:{scope:'https://test.invalid/cfm/'},addEventListener:(k,v)=>listeners[k]=v},caches:{open:async()=>({match:async k=>entries.get(typeof k==='string'?k:k.url),put:async(k,r)=>entries.set(typeof k==='string'?k:k.url,r)})},fetch:async()=>{hits++;return new Response('fresh')}});
 vm.runInContext(sw,ctx);const release=sw.match(/const RELEASE='([^']+)'/)[1];
 async function get(path,mode='cors'){let p;listeners.fetch({request:{url:'https://test.invalid/cfm/'+path,mode,destination:'',method:'GET'},respondWith:x=>p=x});return p}
 for(const path of ['cfm-pending-corporate-table-v400.js','sync/pending-balances.js','cfm-release-info.css']){await get(path+'?v='+release);await get(path+'?v='+release)}assert.equal(hits,3);
 for(const path of ['cfm-pending-corporate-table-v400.js?v=r508','cfm-pending-corporate-table-v400.js','cfm-pending-corporate-table-v400.js?v='+release+'&extra=1','index.html?v='+release,'cfm-release.json?v='+release]){await get(path);await get(path)}assert.equal(hits,13);
});
test('R509 unchanged verified pending snapshot skips costly row scan; controls, errors and new snapshots invalidate',()=>{
 const source=read('cfm-pending-corporate-table-v400.js'),draw=source.slice(source.indexOf('function draw(){'),source.indexOf(' const all=cloud(),allLabel='));
 let fullScans=0;
 const context=vm.createContext({board:{isConnected:true},root:{classList:{contains:()=>true}},current:{version:1},lastDrawSnapshot:null,sig:'',partySel:{value:''},productSel:{value:''},searchEl:{value:''},statusEl:{value:'OPEN'},selected:'',cfmPendingCloudError:'',snapshot:()=>context.current,cloud:()=>{fullScans++}});
 vm.runInContext(draw+' cloud();lastDrawSnapshot=current;sig=controls();}',context);
 for(let i=0;i<1000;i++)context.draw();assert.equal(fullScans,1);
 context.searchEl.value='CFM-985';context.draw();context.draw();assert.equal(fullScans,2);
 context.current={version:2};context.draw();assert.equal(fullScans,3);
 context.cfmPendingCloudError='offline';context.draw();assert.equal(fullScans,4);
 context.cfmPendingCloudError='';context.draw();assert.equal(fullScans,5);
 context.sig='';context.draw();assert.equal(fullScans,6);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const window={},document={readyState:'loading',addEventListener(){},getElementById(){return null}};
for(const f of ['sync/bill-dispatch-ledger.js','sync/pending-balances.js','cfm-morning-dashboard-v445.js'])vm.runInNewContext(fs.readFileSync(new URL('../'+f,import.meta.url),'utf8'),{window,document,setInterval:()=>1,clearInterval(){}});
const api=window.CFM_MORNING_V445;
const H='Complete stitching (full pieces)';
const rec=(process,subDepartment,doneQty,id,extra={})=>({workNo:'CFM-1000',party:'ABC',process,subDepartment,doneQty,cfmDailyEntryId:'CFM-DW-TEST0000000'+id,reportOnly:true,employeeDashboardV1:true,person:'A',date:'2026-12-30',...extra});
const payload=(desc='CF Bag 48',qty=10,cut=8,sent=2)=>({pending:[{workNo:'CFM-1000',party:'ABC',description:desc,orderQty:qty,cutQty:cut,status:'PENDING'}],cutting:[],packingSlips:sent?[{id:'s1',slipNo:'PS/001',party:'ABC',items:[{workNo:'CFM-1000',qty:sent,orderQty:qty}]}]:[],departmentWork:[]});
const wb=p=>JSON.parse(JSON.stringify(api.productWorkBalance(p.pending[0],p)));
test('CF demo disjoint balances reconcile 10 original, 2 sent, 8 pending',()=>{
 const p=payload();p.departmentWork=[rec('STITCHING',H,6,1),rec('THREAD CUTTING','',5,2),rec('GUN','',4,3),rec('PACKING','',3,4)];
 const before=JSON.stringify(p),r=wb(p);assert.deepEqual(r.stages.map(x=>x.balance),[2,2,1,1,1,1]);assert.equal(r.pending,8);assert.equal(r.unlocated,0);assert.equal(JSON.stringify(p),before);
 const g=api.regularStageProgress(p.pending[0],'GUN','',p);assert.equal(g.target,10);assert.equal(g.done,4);assert.equal(g.left,1);
});
test('FBD 2 x 19 auto side munda, Topla and hook targets, not bag output',()=>{
 const p=payload('FBD 19 Finger',2,2,0),f={cfmFbdFingerPcsV1:{perBag:19,bagQty:2}};
 p.departmentWork=[rec('STITCHING','Finger Munda',35,1,f),rec('STITCHING','Topla / Hook Preparation',38,2,f),rec('STITCHING','Hook Attachment / Die Fitting',19,3,f)];
 const g=api.fingerEntryBalance(p.pending[0],'STITCHING','Hook Attachment / Die Fitting',p);assert.equal(g.target,38);assert.equal(g.done,19);assert.equal(g.left,16);
 const w=wb(p);assert.equal(w.order,2);assert.equal(w.stitched,null);assert.equal(w.components[0].left,3);assert.equal(w.components[3].left,19);
 p.departmentWork.push(...['DIA Stitching','Collar Patta on Die','Collar Stitching','Kaccha / Pakka'].map((step,i)=>rec('STITCHING',step,1,4+i)));
 assert.equal(wb(p).stitched,1);
 p.departmentWork.push(rec('STITCHING',H,1,11));assert.equal(wb(p).stitched,1);
});
test('repeat WO does not inherit previous WO work; separate worker and duplicate IDs',()=>{
 const p=payload();p.departmentWork=[rec('STITCHING',H,4,1),rec('STITCHING',H,2,2,{person:'B'}),rec('STITCHING',H,9,3,{workNo:'CFM-999'}),rec('STITCHING',H,4,1)];
 const r=wb(p);assert.equal(r.stitched,6);assert.deepEqual(r.full.people,[{person:'A',done:4},{person:'B',done:2}]);
 p.departmentWork[3].doneQty=5;assert.equal(wb(p).stitched,null);
});
test('missing upstream quantity not fabricated and transitive conflict not treated as reconciled',()=>{
 const p=payload();p.departmentWork=[rec('THREAD CUTTING','',9,1),rec('PACKING','',3,2)];const r=wb(p);assert.equal(r.conflict,true);assert.equal(r.unlocated,8);assert.ok(r.stages.every(s=>s.balance===null));
 p.departmentWork=[];assert.equal(wb(p).unlocated,6);
});
test('Sparkler skips stitch/thread/gun; basket double layer remains order units',()=>{
 const p=payload('Sparkler Filter Cloth Pad',10,8,2);p.departmentWork=[rec('PACKING','',4,1)];assert.deepEqual(wb(p).stages.map(s=>s.process),['CUTTING','PACKING','DISPATCH']);assert.equal(wb(p).unlocated,0);
 const basket=payload('Basket filter double layer',10,10,0);assert.equal(wb(basket).components[0].target,10);
});
test('Jet layer count from exact specification; conflict does not invent a layer count',()=>{
 assert.equal(api.confirmedPersonProfile({description:'Jet Mill Micronizer Double layer'}).steps.includes('3rd Layer Stitching'),false);
 assert.equal(api.confirmedPersonProfile({description:'Jet Mill Micronizer'}).layerUnknown,true);
});
test('conflicting FBD variant and older ambiguous finger units stop unsafe entry',()=>{
 const p=payload('FBD 19 Finger',2,2,0);p.pending[0].fingerCount=37;assert.ok(api.fingerEntryBalance(p.pending[0],'STITCHING','Topla / Hook Preparation',p).error);
 delete p.pending[0].fingerCount;p.departmentWork=[rec('STITCHING','Topla / Hook Preparation',19,1)];assert.ok(api.fingerEntryBalance(p.pending[0],'STITCHING','Topla / Hook Preparation',p).error);
});
test('new workflow blocks dispatch above packing and unknown packing; historical slip flow preserved',()=>{
 const p=payload();p.pending[0].orderDate='2026-12-31';
 assert.throws(()=>api.checkWorkBalanceDispatch(p,p.pending[0],2,2),/Packing quantity not recorded|Stage quantities disagree|cannot exceed Packing/);
 p.departmentWork=[rec('STITCHING',H,6,1),rec('THREAD CUTTING','',5,2),rec('GUN','',4,3),rec('PACKING','',3,4)];
 assert.doesNotThrow(()=>api.checkWorkBalanceDispatch(p,p.pending[0],1,2));
 assert.throws(()=>api.checkWorkBalanceDispatch(p,p.pending[0],2,2),/cannot exceed Packing/);
 delete p.pending[0].orderDate;assert.doesNotThrow(()=>api.checkWorkBalanceDispatch(p,p.pending[0],2,2));
});
test('new stage with missing predecessor cannot save a fabricated quantity',()=>{
 const p=payload('CF Bag',10,8,0);p.pending[0].orderDate='2026-12-31';
 assert.equal(api.regularStageProgress(p.pending[0],'PACKING','',p).left,0);
 assert.equal(api.regularStageProgress(p.pending[0],'STITCHING',H,p).left,8);
});
test('FBD form auto remark matches save validator for all three finger steps',()=>{
 const p=payload('FBD 19 Finger',2,2,0);p.customPersons=['A'];
 for(const step of ['Finger Munda','Topla / Hook Preparation','Hook Attachment / Die Fitting']){
  const g=api.fingerEntryBalance(p.pending[0],'STITCHING',step,p);
  const r={...rec('STITCHING',step,1,step.length),remark:api.personAutoRemark(g,1),givenQty:38,pendingQty:37,poNo:'',cfmFbdFingerPcsV1:{perBag:19,bagQty:2},cfmWorkBalanceV1:true};
  assert.doesNotThrow(()=>api.verifyDashboardPerson(r,p));
  assert.match(r.remark,/pending 37 pcs/);
 }
});
test('new FBD shows numeric 0 finished and waits at stitch; Kaccha takes only complete available sets',()=>{
 const p=payload('FBD 19 Finger',2,2,0);p.pending[0].orderDate='2026-12-31';
 const f={cfmFbdFingerPcsV1:{perBag:19,bagQty:2}};
 p.departmentWork=[rec('STITCHING','Finger Munda',35,1,f),rec('STITCHING','Topla / Hook Preparation',38,2,f),rec('STITCHING','Hook Attachment / Die Fitting',19,3,f),...['DIA Stitching','Collar Patta on Die','Collar Stitching'].map((step,i)=>rec('STITCHING',step,1,4+i))];
 const w=wb(p);assert.equal(w.stitched,0);assert.equal(w.stages[1].balance,2);assert.equal(w.unlocated,0);
 assert.deepEqual(w.cutParts.map(x=>x.target),[2,38,38,2]);
 assert.equal(api.regularStageProgress(p.pending[0],'STITCHING','Kaccha / Pakka',p).left,1);
});
test('historical confirmed cutting person report releases next person work, not stock or dispatch',()=>{
 const p=payload('CF Bag 48 Top L/T',2,0,0),w=p.pending[0];
 w.orderDate='2026-12-29';p.customPersons=['A'];
 const cut=rec('CUTTING','',2,21,{cfmPlanCountV1:true,cfmStageAutoRemarkV1:true,givenQty:2,person:'Sumit',poNo:''});
 p.departmentWork=[cut,rec('STITCHING',H,1,22)];
 const before=JSON.stringify(p),v=api.regularStageProgress(w,'STITCHING',H,p,'2026-12-31');
 assert.equal(v.target,2);assert.equal(v.done,1);assert.equal(v.left,1);assert.match(v.note,/Daily cutting report: 2 Nos · Cutting Register: 0 Nos/);
 assert.equal(api.suggestedPersonQty(v),'1');assert.equal(wb(p).cut,0);assert.equal(wb(p).conflict,true);
 assert.equal(JSON.stringify(p),before);
 const entry=rec('STITCHING',H,1,23,{date:'2026-12-31',givenQty:2,pendingQty:0,poNo:'',cfmWorkBalanceV1:true,cfmStageAutoRemarkV1:true,remark:api.personAutoRemark(v,1)});
 assert.doesNotThrow(()=>api.verifyDashboardPerson(entry,p));
 p.departmentWork.push(entry);const done=api.regularStageProgress(w,'STITCHING',H,p,'2026-12-31');assert.equal(done.left,0);assert.equal(api.suggestedPersonQty(done),'');assert.equal(wb(p).cut,0);
});
test('historical report fallback excludes future, incomplete, duplicate-conflicting and new orders',()=>{
 const p=payload('CF Bag 48',2,0,0),w=p.pending[0];w.orderDate='2026-12-29';
 const cut=rec('CUTTING','',2,30,{cfmPlanCountV1:true,cfmStageAutoRemarkV1:true,givenQty:2,poNo:''});
 p.departmentWork=[cut,rec('STITCHING',H,1,31)];
 const available=(day='2026-12-31')=>api.regularStageProgress(w,'STITCHING',H,p,day).left;
 assert.equal(available('2026-12-29'),0);assert.equal(available(),1);
 p.departmentWork.push({...cut,doneQty:1});assert.equal(available(),0);p.departmentWork.pop();
 cut.cfmPlanCountV1=false;assert.equal(available(),0);cut.cfmPlanCountV1=true;
 w.orderDate='2026-12-31';assert.equal(available(),0);
 assert.equal(api.suggestedPersonQty({left:0}),'');assert.equal(api.suggestedPersonQty({left:4,error:'review'}),'');
 assert.equal(api.suggestedPersonQty({left:5,checked:true}),'');assert.equal(api.suggestedPersonQty({left:4}),'4');
});
test('already fully shipped order allows only missing actual late records, never suggesting production',()=>{
 const p=payload('CF Bag 48',2,0,2),w=p.pending[0];p.customPersons=['A'];
 w.orderDate='2027-01-01';w.status='DISPATCHED';
 assert.equal(api.employeeOrders(p).length,0);assert.equal(api.employeeOrders(p,true).length,1);
 const g=api.regularStageProgress(w,'STITCHING',H,p,'2027-01-02');
 assert.equal(g.left,2);assert.equal(g.done,0);assert.equal(g.lateEntry,true);assert.equal(api.suggestedPersonQty(g),'');
 const r=rec('STITCHING',H,2,61,{date:'2027-01-02',givenQty:2,pendingQty:0,poNo:'',cfmWorkBalanceV1:true,cfmStageAutoRemarkV1:true,cfmLatePersonWorkV1:true,remark:api.personAutoRemark(g,2)});
 assert.doesNotThrow(()=>api.verifyDashboardPerson(r,p));assert.throws(()=>api.verifyDashboardPerson({...r,cfmPlanCountV1:true},p),/Late entry/);
 const stock=JSON.stringify(p.cutting),slips=JSON.stringify(p.packingSlips);p.departmentWork.push(r);
 assert.equal(api.regularStageProgress(w,'STITCHING',H,p).left,0);
 assert.throws(()=>api.verifyDashboardPerson({...r,cfmDailyEntryId:'CFM-DW-LATE-DUPLICATE-123'},p),/Stage balance changed|Available at this stage/);
 assert.equal(JSON.stringify(p.cutting),stock);assert.equal(JSON.stringify(p.packingSlips),slips);assert.equal(wb(p).sent,2);
 for(const stage of ['CUTTING','THREAD CUTTING','GUN','PACKING'])assert.equal(api.regularStageProgress(w,stage,'',p).left,2);
 p.pending[0].status='ARCHIVED';assert.equal(api.employeeOrders(p,true).length,0);
});
test('actual work override is explicit report only and capped; strict normal stage stays unchanged',()=>{
 const p=payload('CF Bag 48',2,0,0),w=p.pending[0];w.orderDate='2027-01-01';p.customPersons=['A'];
 const normal=api.regularStageProgress(w,'STITCHING',H,p,'2027-01-02');assert.equal(normal.left,0);
 const a=api.actualReportProgress(w,'STITCHING',H,p,normal);assert.equal(a.left,2);assert.equal(a.actualReport,true);assert.equal(api.suggestedPersonQty(a),'');
 const r=rec('STITCHING',H,2,62,{date:'2027-01-02',givenQty:2,pendingQty:0,poNo:'',cfmWorkBalanceV1:true,cfmStageAutoRemarkV1:true,cfmActualPersonReportV1:true,remark:api.personAutoRemark(a,2)});
 assert.throws(()=>api.verifyDashboardPerson({...r,cfmActualPersonReportV1:false},p),/Stage balance changed|Available at this stage/);
 assert.throws(()=>api.verifyDashboardPerson({...r,cfmPlanCountV1:true},p),/Actual work reporting/);
 assert.doesNotThrow(()=>api.verifyDashboardPerson(r,p));
 p.departmentWork.push(r);assert.equal(api.actualReportProgress(w,'STITCHING',H,p,api.regularStageProgress(w,'STITCHING',H,p)),null);assert.equal(wb(p).sent,0);
});
test('shipped FBD permits late finger logging up to confirmed finger target, not auto plan',()=>{
 const p=payload('FBD 19 Finger',2,0,2),w=p.pending[0];w.orderDate='2027-01-01';p.customPersons=['A'];
 const g=api.fingerEntryBalance(w,'STITCHING','Finger Munda',p,'2027-01-02');
 assert.equal(g.left,38);assert.equal(g.lateEntry,true);assert.equal(api.suggestedPersonQty(g),'');
 const r=rec('STITCHING','Finger Munda',19,63,{date:'2027-01-02',givenQty:38,pendingQty:19,poNo:'',cfmFbdFingerPcsV1:{perBag:19,bagQty:2},cfmWorkBalanceV1:true,cfmLatePersonWorkV1:true,remark:api.personAutoRemark(g,19)});
 assert.doesNotThrow(()=>api.verifyDashboardPerson(r,p));p.departmentWork.push(r);
 assert.equal(api.fingerEntryBalance(w,'STITCHING','Finger Munda',p).left,19);
});
test('partial shipment proves historical reporting floor only for shipped amount',()=>{
 const p=payload('CF Bag 48',5,0,2),w=p.pending[0];w.orderDate='2027-01-01';
 const a=api.regularStageProgress(w,'STITCHING',H,p);
 assert.equal(a.left,2);assert.equal(a.lateEntry,true);assert.equal(api.suggestedPersonQty(a),'');
});
test('owner-confirmed exact nonwoven PNF cut-pack route requires actual packing and no fake stitching',()=>{
 const p=payload('PNF Filter Bag - 36" - 5 micron',1,1,0),w=p.pending[0];
 Object.assign(w,{orderDate:'2027-01-01',cloth:'Non-woven',itemCode:'EFPPL-3004-PNFB',actualProductType:'Pressure Nutch Filter Bag'});
 w.cfmCutPackRouteV1={kind:'CUT_PACK_ONLY',confirmedBy:'Chetan',sourceMessageId:'Sentinel_45f2555fffdc8191a7396880cd24a3ef',workNo:w.workNo,party:w.party,itemCode:w.itemCode,description:w.description};
 assert.deepEqual(wb(p).stages.map(s=>s.process),['CUTTING','PACKING','DISPATCH']);assert.equal(wb(p).stitched,null);
 assert.throws(()=>api.checkWorkBalanceDispatch(p,w,1,0),/cannot exceed Packing/i);
 assert.equal(api.regularStageProgress(w,'PACKING','',p).left,1);
 assert.equal(api.regularStageProgress(w,'STITCHING',H,p).left,0);
 p.departmentWork=[rec('PACKING','',1,72)];assert.doesNotThrow(()=>api.checkWorkBalanceDispatch(p,w,1,0));
 p.departmentWork.push(rec('STITCHING',H,1,73));assert.throws(()=>api.checkWorkBalanceDispatch(p,w,1,0),/Stage quantities disagree/);
 p.departmentWork.pop();w.cfmCutPackRouteV1.party='Other';assert.equal(api.confirmedPersonProfile(w).cutPackOnly,undefined);assert.throws(()=>api.checkWorkBalanceDispatch(p,w,1,0),/Stage quantities disagree|cannot exceed Packing/);
});
test('physically confirmed packing can be saved before evening production reporting without changing production',()=>{
 const p=payload('RNF Filter Bag',2,1,1),w=p.pending[0];w.orderDate='2027-01-01';
 p.departmentWork=[rec('STITCHING',H,1,1),rec('THREAD CUTTING','',1,2),rec('GUN','',1,3),rec('PACKING','',1,4)];
 const before=JSON.stringify(p);
 assert.throws(()=>api.checkWorkBalanceDispatch(p,w,1,1),/cannot exceed Packing|Stage quantities disagree/);
 assert.doesNotThrow(()=>api.checkWorkBalanceDispatch(p,w,1,1,true));
 assert.throws(()=>api.checkWorkBalanceDispatch(p,w,2,1,true),/exceeds remaining/);
 assert.throws(()=>api.checkWorkBalanceDispatch(p,w,0,1,true),/exceeds remaining/);
 assert.throws(()=>api.checkWorkBalanceDispatch(p,w,1,-1,true),/exceeds remaining/);
 assert.equal(JSON.stringify(p),before);
 w.status='CANCELLED';assert.throws(()=>api.checkWorkBalanceDispatch(p,w,1,1,true),/cancelled or archived/);
});
test('direct packing save requires matched physical confirmation for late entry, preserves every stage and stock',async()=>{
 const p=payload('RNF Filter Bag',2,1,1),w=p.pending[0];w.orderDate='2027-01-01';p.store=[{srlNo:'TEST',openingMtr:80}];p.packingSlipGlobalSequence=1;
 p.departmentWork=[rec('STITCHING',H,1,1),rec('THREAD CUTTING','',1,2),rec('GUN','',1,3),rec('PACKING','',1,4)];
 let server={version:10,payload:structuredClone(p)},writes=0;
 const win={CFM_MORNING_V445:api,CFM_PACK_UNIQUE_V414:{verify(x,d){assert.equal(x.packingSlips.filter(s=>s.slipNo===d.slipNo).length,1)}}};
 const ctx={window:win,document:{readyState:'loading',addEventListener(){},getElementById(){return null}},cloudBusy:false,cloudDirty:true,
  validState:x=>Array.isArray(x.pending),clone:structuredClone,cloudFetch:async()=>structuredClone(server),
  CLOUD_URL:'https://test.invalid',cloudHeaders:()=>({}),AbortController,setTimeout:()=>1,clearTimeout(){},
  fetch:async(url,opts)=>{writes++;assert.match(url,/version=eq\.10$/);const req=JSON.parse(opts.body);server={version:req.version,payload:req.payload};return {ok:true,json:async()=>[server]}}};
 vm.runInNewContext(fs.readFileSync(new URL('../cfm-packing-slip-dispatch-v355.js',import.meta.url),'utf8'),ctx);
 const r={id:'new-slip',slipNo:'PS-002',workNo:w.workNo,party:w.party,source:'MANUAL CONFIRMED SHIPMENT',thisDispatched:1,previousDispatched:1,draft:false};
 const num={slipNo:r.slipNo,serial:2};
 await assert.rejects(win.CFM_DIRECT_PACK_APPEND_V436(server,r,num),/cannot exceed Packing|Stage quantities disagree/);
 await assert.rejects(win.CFM_DIRECT_PACK_APPEND_V436(server,{...r,cfmPhysicalReadyV1:true,physicalReadyConfirmedAt:'2027-01-02',physicalReadyConfirmedQty:2},num),/cannot exceed Packing|Stage quantities disagree/);
 assert.equal(writes,0);
 const result=await win.CFM_DIRECT_PACK_APPEND_V436(server,{...r,cfmPhysicalReadyV1:true,physicalReadyConfirmedAt:'2027-01-02',physicalReadyConfirmedQty:1},num);
 assert.equal(writes,1);assert.equal(result.payload.packingSlips.length,2);
 for(const k of ['pending','cutting','store','departmentWork'])assert.deepEqual(result.payload[k],p[k]);
 assert.equal(result.payload.packingSlips[1].physicalReadyConfirmedQty,1);
});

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

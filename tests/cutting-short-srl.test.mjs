import {test} from 'node:test';
import assert from 'node:assert/strict';
globalThis.window={};
globalThis.document={readyState:'loading',addEventListener(){}};
globalThis.srlBalance=r=>r.testBalance??30;
await import('../cfm-compact-cut-grid.js');
const {resolveRoll,transition}=window.CFM_COMPACT_CUTTING_BATCH;
const active={srlNo:'EFPPL03/0127',quality:'333 AS',width:'38',status:'OPEN',_physicalReconStatus:'ESTIMATED'};
const closed={srlNo:'EFPPL03/0299',quality:'333 AS',width:'112.5',status:'CLOSED',_physicalReconStatus:'NOT_PHYSICAL'};
test('299 shows closed record and width; it cannot be selected for cutting',()=>{
 const hit=resolveRoll('299',{store:[active,closed]});
 assert.equal(hit.row.srlNo,'EFPPL03/0299');
 assert.equal(hit.width,112.5);
 assert.equal(hit.reason,'CLOSED');
 assert.equal(hit.usable,false);
});
test('short matches are exact, tolerate leading zeros and canonicalize only a unique roll',()=>{
 const other={...active,srlNo:'EFPPL04/0127'};
 const payload={store:[active,closed]};
 assert.equal(resolveRoll('27',payload).row,null);
 assert.equal(resolveRoll('0127',payload).row,active);
 assert.equal(resolveRoll('127',{store:[active,other]}).usable,false);
 assert.equal(resolveRoll('EFPPL04/0127',{store:[active,other]}).row,other);
 assert.equal(resolveRoll(' eFpPl03/0127 ',payload).balance,30);
});
test('zero, reserved and unreconciled rolls cannot be used',()=>{
 for(const record of [{...active,testBalance:0},{...active,excelTrackerStatus:'HOLD'},{...active,_physicalReconStatus:'METER_PENDING'},{...active,width:''}])
  assert.equal(resolveRoll('127',{store:[record]}).usable,false);
});
test('save stores the full serial and still rejects a closed one on a fresh snapshot',()=>{
 const o={workNo:'CFM-9001',party:'SAMPLE',orderQty:5,width:38,status:'PENDING'};
 const payload={pending:[o],cutting:[],store:[active,closed]};
 const req={id:'demo',supervisor:'demo',verified:true,workNo:o.workNo,workIdentity:JSON.stringify([o.workNo,o.party,'','','','',38]),rows:[{srl:'127',date:'2026-12-12',operator:'demo',part:'COL',length:'10',width:'8',qty:1,layer:1}]};
 assert.throws(()=>transition(payload,{...req,rows:[{...req.rows[0],srl:'299'}]},'2026-12-12','demo'),/CLOSED/);
 assert.equal(payload.cutting.length,0);
 assert.equal(transition(payload,req,'2026-12-12','demo').count,1);
 assert.equal(payload.cutting[0].srlNo,'EFPPL03/0127');
 assert.equal(payload.cutting[0]._trackSrl,false);
});

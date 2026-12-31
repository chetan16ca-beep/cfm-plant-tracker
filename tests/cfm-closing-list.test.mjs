import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const window={};
const ctx=vm.createContext({window,document:{readyState:'loading',addEventListener(){}}});
vm.runInContext(fs.readFileSync(new URL('../cfm-store-layout.js',import.meta.url),'utf8'),ctx);
const api=window.CFM_CLOSING_LIST;
const r=(srlNo,status,closeDate,other={})=>({srlNo,status,closeDate,quality:'333 AS',width:52,openingMtr:88,...other});
test('all saved historical closures only, no inferred closure from zero or missing balance',()=>{
 const payload={store:[r('EFPPL03/0346','CLOSED','2026-12-31',{_cuttingClosureConsumptionNeedsReconciliation:true,_cuttingClosureVarianceMtr:81.748}),r('EFPPL03/0001','CLOSED','2026-07-23'),r('EFPPL03/0002','OPEN','',{excelLiveBalanceMtr:0}),r('EFPPL03/0003','READY','',{_physicalReconStatus:'NOT_PHYSICAL'}),r('EFPPL03/0004','CLOSED','')],cutting:[]};
 const before=JSON.stringify(payload);const m=api.rows(payload);assert.equal(m.rows.length,3);assert.equal(m.rows[0].serial,'EFPPL03/0346');assert.equal(m.rows[0].balance,0);assert.equal(m.rows[0].variance,81.748);assert.equal(m.rows[0].shortage,null);assert.equal(JSON.stringify(payload),before);
 assert.equal(api.filter(m.rows,{from:'2026-12-01'}).length,1);assert.equal(api.filter(m.rows,{query:'0346 333'}).length,1);assert.equal(api.filter(m.rows,{cloth:'333 AS'}).length,3);
 assert.match(api.table(m.rows),/EFPPL03\/0346/);assert.match(api.table(m.rows),/31\/12\/2026/);
 payload.store.push(r('EFPPL03/0005','CLOSED','2027-01-01'));assert.equal(api.rows(payload).rows.length,4);
});
test('duplicates excluded, actual shortage distinct from unverified variance; markup escaped',()=>{
 const model=api.rows({store:[r('E1','CLOSED','2026-12-31'),r('E1','OPEN',''),r('E2','CLOSED','2026-12-30',{supplier:'<img onerror=x>',_rollCloseV1:{kind:'ROLL_SHORTAGE',shortageMtr:5}})]});
 assert.equal(model.duplicates,1);assert.equal(model.rows.length,1);assert.equal(model.rows[0].shortage,5);assert.equal(model.rows[0].variance,null);assert.match(api.table(model.rows),/&lt;img onerror=x&gt;/);
});

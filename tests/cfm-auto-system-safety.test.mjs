import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../cfm-auto-system-safety.js',import.meta.url),'utf8'),ctx);
const {receipt,audit,backupMeta}=ctx.CFM_AUTO_SYSTEM_SAFETY;
test('verified snapshot receipt and unavailable state',()=>{
 const p={pending:[],cutting:[],store:[]};
 const r=receipt({version:2554,updated_at:'2026-12-26T12:00:00Z',payload:p},1234);
 assert.equal(r.verified,true);assert.equal(r.version,2554);assert.equal(r.readAt,1234);
 assert.equal(receipt({version:2554,payload:p},1234,'failed').verified,false);
 assert.equal(receipt({version:2554,payload:{pending:[]}},1234).version,null);
 assert.equal(receipt({version:null,payload:p}).verified,false);
});
test('known audit categories neither conflate nor count missing history as zero',()=>{
 const source={pending:[{status:'ARCHIVED'},{archived:true,status:'ARCHIVED'},{}],store:[{_rollCloseV1:{}},{}],
 packingSlips:[{cfmRemarkHistoryV1:[{}]}],accountsQtyRequests:[{cfmRemarkHistoryV1:[{},{}]}],departmentWork:[],
 workOrderCorrectionAudit:[{},{}],pendingWorkAudit:[{}],personWorkAudit:{a:[],b:[]},packingSlipDeletedIds:['x','x','y'],packingSlipDeletedRefs:[{},{}]};
 const before=JSON.stringify(source),a=audit(source);
 assert.equal(a.archivedWork,2);assert.equal(a.rollClosures,1);assert.equal(a.remarkChanges,3);
 assert.equal(a.workCorrections,2);assert.equal(a.pendingAudit,1);assert.equal(a.personAudit,2);
 assert.equal(a.packingDeletionRefs,2);
 assert.equal(audit({pending:[]}).workCorrections,null);assert.equal(audit({pending:[]}).remarkChanges,null);
 assert.equal(JSON.stringify(source),before);
});
test('backup check only counts actual local metadata keys and never implies remote restore',()=>{
 assert.equal(backupMeta(null,false).known,false);
 assert.equal(backupMeta([],true).count,0);
 const b=backupMeta([100,500,'not key',0,Infinity]);
 assert.equal(b.count,2);assert.equal(b.latest,500);assert.equal(b.onlyLocal,true);
});

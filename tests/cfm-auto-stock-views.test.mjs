import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../cfm-auto-stock-views.js',import.meta.url),'utf8'),ctx);
const build=(payload,canonical,orders=[])=>ctx.CFM_AUTO_STOCK_VIEWS.build(payload,{stockRoot:{readRows:()=>canonical},balances:{assess:()=>orders},asOf:'2026-12-27'});
const roll=(srlNo,more={})=>({srlNo,quality:'333 AS',width:50,status:'OPEN',_physicalReconStatus:'COUNTED',entryDate:'2026-07-01',openingMtr:100,...more});
const line=(r,more={})=>({srlNo:r.srlNo,date:'2026-09-01',workNo:'CFM-100',_redPenVerified:true,_trackSrl:true,_stockCalcMode:'PHYSICAL_METER_OPERATOR_VERIFIED',_redPenUsedMtr:45,...more});
const live=(r,qty,badge='measured')=>({serial:r.srlNo,cloth:r.quality,width:String(r.width),qty,badge,included:true,status:badge==='closed'?'No balance':'Measured'});
test('actual use age, exact matching, no reservations or mutation',()=>{
 const a=roll('A'),b=roll('B',{width:60}),c=roll('C',{quality:'333 PL'}),d=roll('D',{status:'HOLD'});
 const p={store:[a,b,c,d],cutting:[line(a)]},canon=[live(a,55),live(b,100),live(c,100),live(d,100,'review')];
 const before=JSON.stringify(p);
 const x=build(p,canon,[[{workNo:'CFM-100',cloth:'333AS',width:50},{cutOpen:true,cutting:5}],[{workNo:'CFM-101',cloth:'333 AS',width:50},{cutOpen:true,cutting:2}]]);
 assert.equal(x.health.available,255);assert.equal(x.health.verify,1);assert.equal(x.health.age90,3);assert.equal(x.rows[0].journey,'IN USE · verified cutting');
 assert.equal(x.rows[0].age,117);assert.equal(x.recommendations.length,2);assert.equal(x.recommendations[0].count,1);assert.equal(x.recommendations[0].rolls[0].serial,'A');
 assert.equal(x.recommendations[1].rolls[0].qty,55);assert.equal(JSON.stringify(p),before);
});
test('uncertain later use and invalid date never imply dead stock',()=>{
 const a=roll('A'),b=roll('B',{entryDate:'2026-02-30'}),c=roll('C');
 const p={store:[a,b,c],cutting:[line(a),line(a,{date:'2026-12-26',_stockUsageEstimated:true}),line(c,{date:'2026-99-99'})]};
 const x=build(p,[live(a,55),live(b,100),live(c,55)]);
 assert.equal(x.health.unknownAge,3);assert.equal(x.health.age90,0);
});
test('verified close shortage groups by supplier/bill only with matching actual cut and audit',()=>{
 const c={id:'close1',kind:'ROLL_SHORTAGE',cuttingDate:'2026-12-01',workNo:'CFM-100',actualUsedMtr:45,shortageMtr:5,after:0};
 const a=roll('A',{status:'CLOSED',supplier:'TIRUPATI',billNo:'16',_rollCloseV1:c,_stockManualLedger:[c]});
 const b=roll('B',{status:'CLOSED',supplier:'TIRUPATI',billNo:'17',_rollCloseV1:{...c,id:'unverified'}});
 const x=build({store:[a,b],cutting:[line(a,{date:c.cuttingDate,_rollCloseV1:{...c,srlNo:'A'}})]},[live(a,0,'closed'),live(b,0,'closed')]);
 assert.equal(x.closures.length,1);assert.equal(x.shortageGroups[0].bill,'16');assert.equal(x.shortageGroups[0].shortage,5);assert.equal(x.health.closeReview,1);assert.equal(x.health.closed,2);
});
test('duplicate and physically absent stock not shortlisted; unmatched and no manual reserve',()=>{
 const a=roll('A'),b=roll('B',{_physicalReconStatus:'NOT_PHYSICAL'}),c=roll('C',{_physicalReconStatus:'ESTIMATED'});
 const x=build({store:[a,{...a},b,c],cutting:[]},[live(a,100,'review'),{...live(b,null,'closed'),included:false},live(c,50,'estimate')],[
 [{workNo:'CFM-100',cloth:'333 AS',width:50},{cutOpen:true,cutting:2}],
 [{workNo:'CFM-101',cloth:'333 AS',width:38},{cutOpen:true,cutting:2}],
 [{workNo:'CFM-102',cloth:'333 AS',width:50},{cutOpen:false,cutReview:'verify'}]]);
 assert.equal(x.health.estimated,50);assert.equal(x.health.notPhysical,1);assert.equal(x.recommendations[0].rolls[0].serial,'C');assert.equal(x.unmatched.length,1);
});
test('unverified CLOSE marks retain stock balance but exclude roll from recommendations',()=>{
 const a=roll('A');
 const x=build({store:[a],cutting:[{...line(a),_redPenPendingStock:true,_rollCloseRequested:true}]},[live(a,100)],[[{workNo:'CFM-100',cloth:'333 AS',width:50},{cutOpen:true,cutting:1}]]);
 assert.equal(x.health.available,100);assert.equal(x.rows[0].closePending,true);assert.equal(x.recommendations.length,0);assert.equal(x.unmatched.length,1);
});
test('paper register saved rows preserve conflicting IDs and unknown use without stock mutation',()=>{
 const p={store:[],cutting:[],clothRegisterPages:[{id:'photo1',fromDate:'2026-12-07',throughDate:'2026-12-28',entries:[{rowNo:1,paperSrl:'E576',paperQuality:'333 UPR',paperMtr:100,result:'ALREADY SAVED',actualUsedMtr:null},{rowNo:2,paperSrl:'E576',paperQuality:'7636',paperMtr:61,result:'REVIEW: conflict',actualUsedMtr:null}]}]};
 const before=JSON.stringify(p),x=build(p,[]);
 assert.equal(x.registerRows.length,2);assert.equal(x.registerRows[1].mtr,'61');assert.equal(x.registerRows[1].used,'');assert.equal(x.registerRows[1].result,'REVIEW: conflict');assert.equal(JSON.stringify(p),before);
});
test('paper-reported closure with unknown actual usage is excluded from automatic roll recommendation, not deducted',()=>{
 const a=roll('A',{_registerCloseReportedDate:'2026-12-25',_registerCloseNeedsVerification:true});
 const x=build({store:[a],cutting:[]},[live(a,100)],[[{workNo:'CFM-100',cloth:'333 AS',width:50},{cutOpen:true,cutting:1}]]);
 assert.equal(x.health.available,100);assert.equal(x.rows[0].closePending,true);assert.equal(x.recommendations.length,0);
});

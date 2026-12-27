import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../cfm-auto-entry-inbox.js',import.meta.url),'utf8'),ctx);
const api=ctx.CFM_AUTO_ENTRY_INBOX;
const make=()=>({pending:[{workNo:'CFM-5',party:'ABC',description:'Bag 5',orderQty:2,poNo:'PO-1',orderInboxId:'a'}],orderInbox:[{id:'a',workNo:'CFM-5',orderNo:'ORD-1',party:'ABC',description:'Bag 5',qty:2,poNo:'PO-1'},{id:'b',party:'ABC',description:'Bag 5',qty:2,poNo:'PO-1'},{id:'c',party:'XYZ',description:'Bag',qty:3}],store:[{srlNo:'EFPPL03/0010'}],cutting:[{workNo:'CFM-5',date:'2026-12-26',srlNo:'EFPPL03/0010',_redPenPart:'COL',length:20,height:30,cutQty:2,_redPenFingerprint:'same',_redPenRow:1,_redPenVerified:true,_trackSrl:true,_stockCalcMode:'PHYSICAL_METER_OPERATOR_VERIFIED',_redPenUsedMtr:5},{workNo:'CFM-5',date:'2026-12-26',srlNo:'EFPPL03/0010',_redPenPart:'BOT',length:20,height:30,cutQty:2,_redPenFingerprint:'same',_redPenRow:2,_redPenPendingStock:true,_redPenUsedMtr:2}],packingSlips:[{id:'a',slipNo:'P-1'},{id:'b',slipNo:'p-1'},{id:'c',slipNo:'P-2'},{id:'d',slipNo:'P-3',deleted:true}]});
test('reads records only; does not count estimated or unresolved MTR as actual',()=>{
 const p=make(),before=JSON.stringify(p);const r=api.inspect(p);assert.equal(JSON.stringify(p),before);assert.equal(r.orders[0].status,'WO LINKED');assert.equal(r.orders[1].status,'DUPLICATE CANDIDATE');assert.equal(r.orders[2].status,'PO AWAITED');assert.equal(r.cutting.length,1);assert.equal(r.cutting[0].lines,2);assert.equal(r.cutting[0].actualMtr,5);assert.equal(r.cutting[0].held,1);assert.equal(r.counts.packingSaved,1);assert.equal(r.counts.packingReview,2);
});
test('an identical batch fingerprint can legitimately have distinct lines, but repeated line IDs warn',()=>{
 const p=make();p.cutting.push({...p.cutting[0]});const r=api.inspect(p);assert.equal(r.cutting[0].duplicateRows,1);assert.equal(r.cutting[0].status,'VERIFY DUPLICATE LINE');
});
test('photo renamed or short unique SRL cannot hide a duplicate candidate',()=>{
 const r=api.duplicateCheck(make(),{workNo:'CFM-5',date:'2026-12-26',rows:[{srl:'10',part:'COL',length:20,width:30,qty:2},{srl:'EFPPL03/0010',part:'COL',length:20,width:30,qty:2},{srl:'',part:'BOT',length:20,width:30,qty:2}]});assert.equal(r.available,true);assert.equal(r.matches.length,2);assert.equal(r.matches[0].cloudMatches,1);assert.equal(r.matches[1].repeatedInDraft,true);assert.equal(r.incomplete,1);
});
test('no false duplicate across work order/date, missing Cloud stops check',()=>{
 let p=make();let r=api.duplicateCheck(p,{workNo:'CFM-5',date:'2026-12-27',rows:[{srl:'10',part:'COL',length:20,width:30,qty:2}]});assert.equal(r.matches.length,0);assert.equal(api.duplicateCheck({},{}).available,false);assert.throws(()=>api.inspect({pending:[]}));
});
const day='2026-12-27',at='2026-12-27T06:00:00.000Z';
const stockPayload=()=>({pending:[{workNo:'CFM-5',party:'ABC',description:'CF bag',poNo:'1',cloth:'8036 AS',width:60,orderQty:12,cutQty:0}],store:[{srlNo:'EFPPL03/0010',quality:'8036 AS',width:60,status:'OPEN',_physicalReconStatus:'COUNTED',_physicalCountDate:'2026-10-27',_physicalCountMtr:50}],cutting:[],packingSlips:[{slipNo:'P-1'}]});
const req=(p,rows=[{srl:'10',part:'COL',length:30,width:60,qty:2,usedMtr:'3'}])=>({id:'PHOTO-1',workNo:'CFM-5',date:day,photoFileName:'sheet.jpg',verifiedByUser:true,actualMeterEvidence:true,workIdentity:api.orderIdentity(p.pending[0]),rows});
const balance=(s,p)=>Number(s._physicalCountMtr)-p.cutting.filter(r=>r.srlNo===s.srlNo&&r.date>s._physicalCountDate&&!r._redPenPendingStock).reduce((n,r)=>n+(r._redPenUsedMtr||0),0);
const run=(p,r=req(p))=>api.preparePhoto(p,r,day,at,{balance});
test('checked actual physical usage appends one row; pending, store and packing untouched',()=>{
 const p=stockPayload(),before=JSON.stringify(p),r=run(p);
 assert.equal(JSON.stringify(p),before);assert.equal(r.actualMtr,3);assert.equal(r.pendingStock,0);assert.equal(r.added[0]._stockBeforeMtr,50);assert.equal(r.added[0]._stockAfterMtr,47);assert.equal(r.added[0]._autoPendingLinked,false);assert.equal(JSON.stringify(r.next.pending),JSON.stringify(p.pending));assert.equal(JSON.stringify(r.next.store),JSON.stringify(p.store));assert.equal(JSON.stringify(r.next.packingSlips),JSON.stringify(p.packingSlips));
 assert.throws(()=>run(r.next,{...req(r.next),photoFileName:'renamed.jpg',id:'PHOTO-2'}),/duplicate/);
});
test('blank meter saves row on hold and leaves stock unchanged',()=>{
 const p=stockPayload(),r=run(p,req(p,[{srl:'10',part:'COL',length:30,width:60,qty:1,usedMtr:''}]));
 assert.equal(r.pendingStock,1);assert.equal(r.actualMtr,0);assert.equal(r.added[0]._trackSrl,false);assert.equal(balance(r.next.store[0],r.next),50);
});
test('future date, baseline cutoff, estimated baseline, closed roll, quality/width mismatch all fail closed',()=>{
 for(const [change,expected] of [
  [p=>{p.store[0]._physicalCountDate=day},/baseline/],
  [p=>{p.store[0]._physicalReconStatus='ESTIMATED'},/baseline/],
  [p=>{p.store[0].status='CLOSED'},/closed/],
  [p=>{p.store[0].quality='8036 PL'},/quality/],
  [p=>{p.store[0].width=50},/quality/],
  [p=>{p.store.push({...p.store[0],srlNo:'EFPPL02/0010'})},/Unique/]
 ]){const p=stockPayload();change(p);assert.throws(()=>run(p),expected)}
 const p=stockPayload();assert.throws(()=>run(p,{...req(p),date:'2026-12-28'}),/date/);assert.throws(()=>run(p,{...req(p),actualMeterEvidence:false}),/checked/);
});
test('duplicate rows and insufficient grouped balance reject the complete batch',()=>{
 const p=stockPayload(),r=req(p);r.rows.push({...r.rows[0],part:'COLLAR',length:60,width:30});assert.throws(()=>run(p,r),/duplicate/);assert.equal(p.cutting.length,0);
 const tooMuch=req(p);tooMuch.rows[0].usedMtr=30;tooMuch.rows.push({...tooMuch.rows[0],part:'BOT'});assert.throws(()=>run(p,tooMuch),/Insufficient/);assert.equal(p.cutting.length,0);
});
test('unverified past meter and mixed held/actual on same roll do not claim exact balance',()=>{
 const p=stockPayload();p.cutting.push({workNo:'CFM-4',srlNo:'EFPPL03/0010',date:'2026-12-26',_redPenPendingStock:true});assert.throws(()=>run(p),/unverified usage/);
 p.cutting=[];const r=req(p);r.rows.push({...r.rows[0],part:'BOT',usedMtr:''});assert.throws(()=>run(p,r),/Mixed held/);
});
test('checked photo CLOSE with actual meter records separate shortage atomically; pending/packing unchanged',()=>{
 vm.runInContext(fs.readFileSync(new URL('../cfm-roll-close.js',import.meta.url),'utf8'),ctx);
 const p=stockPayload(),before=JSON.stringify(p),r=req(p,[{srl:'10',part:'COL',length:30,width:60,qty:2,usedMtr:'45',close:true}]);
 const used=(s,x)=>x.cutting.filter(r=>r.srlNo===s.srlNo&&r.date>s._physicalCountDate&&!r._redPenPendingStock).reduce((n,r)=>n+(r._redPenUsedMtr||0),0);
 const out=api.preparePhoto(p,r,day,at,{balance,used,close:ctx.CFM_ROLL_CLOSE.close,device:'test'});
 assert.equal(JSON.stringify(p),before);assert.equal(out.actualMtr,45);assert.equal(out.closed[0].shortage,5);assert.equal(out.next.store[0]._physicalCountMtr,45);assert.equal(out.next.store[0].status,'CLOSED');assert.equal(balance(out.next.store[0],out.next),0);assert.equal(out.next.cutting[0]._redPenUsedMtr,45);assert.equal(JSON.stringify(out.next.pending),JSON.stringify(p.pending));assert.equal(JSON.stringify(out.next.packingSlips),JSON.stringify(p.packingSlips));
});
test('CLOSE without actual meter stays held and cannot close',()=>{const p=stockPayload(),out=run(p,req(p,[{srl:'10',part:'COL',length:30,width:60,qty:2,usedMtr:'',close:true}]));assert.equal(out.closed.length,0);assert.equal(out.pendingStock,1);assert.equal(out.added[0]._rollCloseRequested,true);assert.equal(balance(out.next.store[0],out.next),50)});
test('srcdoc bridge uses inherited document base origin, not null location origin; order variant identity changes',()=>{const s=fs.readFileSync(new URL('../cfm-auto-entry-inbox.js',import.meta.url),'utf8');assert.match(s,/frameOrigin=new URL\(document.baseURI\).origin/);assert.match(s,/e.origin!==frameOrigin/);assert.doesNotMatch(s,/e.origin!==location.origin/);const p=stockPayload();const id=api.orderIdentity(p.pending[0]);p.pending[0].description2='changed micron';assert.notEqual(api.orderIdentity(p.pending[0]),id)});

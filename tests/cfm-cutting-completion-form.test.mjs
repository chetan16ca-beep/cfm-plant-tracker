import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ctx=vm.createContext({URL});
vm.runInContext(readFileSync(new URL('../cfm-cutting-completion-form.js',import.meta.url),'utf8'),ctx);
const {make,render}=ctx.CFM_CUTTING_COMPLETION_FORM;
const fixture=()=>({version:42,payload:{pending:[{workNo:'CFM-880',party:'Willowood & Co',description:'Filter Press 39 x 45',description2:'10 micron',orderQty:10,itemCode:'EFPPL-4001',cloth:'938',width:50}],cutting:[{workNo:'CFM-880',party:'Willowood & Co',entryType:'BATCH CUTTING PARTS',date:'2026-12-28',cutQty:22,length:39,height:45,_redPenPart:'Filter',srlNo:'EFPPL03/0200',_batchCutId:'A',_redPenPendingStock:true},{workNo:'CFM-880',party:'Willowood & Co',entryType:'RED PEN PHOTO VERIFIED',date:'2026-12-28',cutQty:2,length:7,height:8,_redPenPart:'SnAp Ring',srlNo:'EFPPL03/0201',_redPenFingerprint:'PH',_stockCalcMode:'PHYSICAL_METER_OPERATOR_VERIFIED',_redPenUsedMtr:0.2},{workNo:'CFM-880',party:'Other',cutQty:9,length:99,height:99,_redPenPart:'COL'},{workNo:'CFM-880',party:'Willowood & Co',entryType:'PLAN TRANSCRIPTION',cutQty:8,_redPenPart:'Bottom'}]}});
test('saved exact work order only, quantity not derived from parts, no mutation',()=>{
 const snap=fixture(),before=JSON.stringify(snap),m=make(snap,'880',{batch:'A'});
 assert.equal(m.rows.length,1);assert.equal(m.rows[0].field,'Filter');assert.equal(m.rows[0].dims,'39 × 45');assert.equal(m.rows[0].qty,22);assert.equal(m.rows[0].meter,'VERIFY');assert.equal(m.orderQty,10);assert.equal(m.pending,'');assert.equal(JSON.stringify(snap),before);
 assert.throws(()=>make(snap,'999'));assert.throws(()=>make(snap,'880',{batch:'X'}));
});
test('photo actual only, original report layout and blank signature',()=>{
 const snap=fixture(),m=make(snap,'880',{photo:'PH'});assert.equal(m.rows[0].meter,'0.200');assert.equal(m.rows[0].field,'Snap Ring');
 const h=render(m,'https://example.org/erp/');
 for(const x of ['Work Order No.','Drawing No.','Filter','Center Hole Size','Grow Size','Production Manager Sign','EFPPL03/0201','0.200','Willowood &amp; Co','Page 1 of 1'])assert.ok(h.includes(x),x);
 assert.ok(!h.includes('EFPPL03/0200'));
});
test('all dates preserve unlabelled part and paginate; invalid data refused',()=>{
 const snap=fixture();snap.payload.cutting.push(...Array.from({length:11},(_,i)=>({workNo:'CFM-880',party:'Willowood & Co',entryType:'ADDITIONAL CUTTING',date:'2026-12-27',cutQty:1,length:11,height:12,srlNo:'R'+i})));
 const m=make(snap,'880');assert.equal(m.rows.length,13);const h=render(m,'https://example.org/');assert.ok(h.includes('Page 3 of 3'));assert.ok(h.includes('Unlabelled part'));assert.throws(()=>make({version:null,payload:{pending:[],cutting:[]}},'880'));
});
test('dashboard folder auto-indexes saved exact orders and isolates unmatched history',()=>{
 const snap=fixture();snap.payload.cutting.push({workNo:'CFM-123',party:'Historical Customer',description:'Old CF bag',cutQty:1,length:25,height:30,entryType:'ADDITIONAL CUTTING',_redPenPart:'COLL'},{workNo:'CFM-456',party:'Plan only',entryType:'CUTTING PLAN INCOMPLETE',cutQty:1});
 const before=JSON.stringify(snap),api=ctx.CFM_CUTTING_COMPLETION_FORM,a=api.archive(snap);
 assert.equal(a.workCount,2);assert.equal(a.entries.length,3);
 assert.equal(api.archiveFilter(a,'Willowood & Co','880').length,1);
 assert.equal(api.archiveFilter(a,'','old cf').length,1);
 assert.equal(api.archiveFilter(a,'','456').length,0);
 const old=a.entries.find(x=>x.workNo==='CFM-123'),m=api.archiveModel(snap,old.id);
 assert.equal(m.party,'Historical Customer');assert.equal(m.rows[0].field,'COL');assert.match(m.selected,/VERIFY identity/);
 const conflict=a.entries.find(x=>x.party==='Other');const cm=api.archiveModel(snap,conflict.id);
 assert.equal(cm.party,'Other');assert.equal(cm.rows.length,1);assert.equal(cm.orderQty,'');
 const verified=a.entries.find(x=>x.exact);assert.equal(api.archiveModel(snap,verified.id).rows.length,2);
 assert.equal(JSON.stringify(snap),before);
});
test('clear phone view preserves original A4 print and normalizes only explicit paper-row suffix',()=>{
 const snap=fixture(),api=ctx.CFM_CUTTING_COMPLETION_FORM;
 snap.payload.cutting.push({workNo:'CFM-880',party:'Willowood & Co',entryType:'PHOTO CUTTING UPDATE',cutQty:4,length:50,height:50,_redPenPart:'BOT (paper row 2)',srlNo:'EFPPL03/0307'});
 const m=make(snap,'880');assert.equal(m.rows.at(-1).field,'Bottom');
 const h=render(m,'https://example.org/','compact');
 assert.ok(h.includes('data-view="compact"'));assert.ok(h.includes('class="compact-preview"'));assert.ok(h.includes('class="a4-preview"'));assert.ok(h.includes('BOT (paper row 2)'));assert.ok(h.includes('EFPPL03/0307'));assert.ok(h.includes('Actual cutting details · 3 rows'));assert.ok(h.includes('@media print{.compact-preview{display:none!important}.a4-preview{display:block!important'));assert.ok(h.includes('Production Manager Sign'));
 assert.ok(render(m,'https://example.org/','a4').includes('data-view="a4"'));
});
test('original A4 preview defaults to fit-width on phone and print remains unscaled',()=>{
 const api=ctx.CFM_CUTTING_COMPLETION_FORM,m=make(fixture(),'880');
 for(const width of [320,360,390,430,720,1200]){assert.ok(api.fitScale(width)>0);assert.ok(1062*api.fitScale(width)<=width-16+1e-8);assert.ok(api.fitScale(width)<=1)}
 const h=render(m,'https://example.org/');
 assert.ok(h.includes('data-view="a4"'));
 assert.ok(h.includes('width:1062px;max-width:none'));
 assert.ok(h.includes('zoom:var(--cfm-a4-scale'));
 assert.ok(h.includes('zoom:1!important'));
 assert.ok(h.includes('size:A4 landscape'));
});
test('unlabelled historical dimensions and quantities appear in upper L x W without guessing a part',()=>{
 const api=ctx.CFM_CUTTING_COMPLETION_FORM,snap={version:2594,payload:{pending:[],cutting:[{workNo:'CFM-554',party:'REGAL',description:'REGAL - BASKET FILTER BAG DBL',cutQty:15,length:32,height:51,srlNo:'CFM-126',remark:'PDF CUTTING PLAN 11-09-2026'},{workNo:'CFM-554',party:'REGAL',description:'REGAL - BASKET FILTER BAG DBL',cutQty:15,length:16,height:16,srlNo:'CFM-126'},{workNo:'CFM-554',party:'REGAL',description:'REGAL - BASKET FILTER BAG DBL',cutQty:15,length:25,height:25,srlNo:'CFM-126'}]}};
 const a=api.archive(snap),m=api.archiveModel(snap,a.entries[0].id);
 assert.equal(m.rows.length,3);assert.ok(m.rows.every(r=>r.field===''&&r.part==='Unlabelled part'));assert.equal(m.hasPlanSource,true);
 const h=render(m,'https://example.org/'),form=h.split('<table class="form">')[1].split('</table>')[0];
 assert.ok(form.includes('L × W / other*'));assert.ok(form.includes('32 × 51 *<br>16 × 16 *<br>25 × 25 *'));assert.ok(form.includes('15<br>15<br>15'));assert.ok(form.includes('CFM-126<br>CFM-126<br>CFM-126'));assert.ok(h.includes('No part assigned'));assert.ok(h.includes('Recorded dimensions are not proof of physical production'));
});

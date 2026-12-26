import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const window={CFM_LIVE_STOCK_DASH:{readRows:p=>p.store.map(r=>({serial:r.srlNo,qty:r.testBalance,included:r.testIncluded,badge:r.testBadge,status:r.testStatus}))}};
const context=vm.createContext({window,URL,document:{readyState:'loading',addEventListener(){}},physicalStockPostCountUsed:(r,p)=>r.testUsed,physicalStockBaseline:r=>r.testBaseline,cuttingUsedMtr:r=>r.testMtr});
for(const f of ['cfm-cloth-qr.js','cfm-store-layout.js'])vm.runInContext(readFileSync(new URL(f,root),'utf8'),context,{filename:f});
const api=window.CFM_CLOTH_SCAN;
test('SRL + QR parser maps exact canonical roll; refuses foreign links',()=>{
 for(const x of ['E625','625','EFPPL03/0625',api.rollLink('E625')])assert.equal(api.parse(x),'EFPPL03/0625');
 for(const x of ['EFPPL03/06255','https://evil.example/?clothSrl=625','https://chetan16ca-beep.github.io/other/?clothSrl=625','',null,'W'])assert.equal(api.parse(x),null);
});
test('read-only roll model uses existing live balance and distinguishes earlier usage',()=>{
 const p={store:[{srlNo:'EFPPL03/0625',openingMtr:100,_physicalReconStatus:'COUNTED',_physicalCountDate:'2026-12-01',testBalance:75,testIncluded:true,testBadge:'measured',testStatus:'Measured',testUsed:25,testBaseline:100}],cutting:[{srlNo:'EFPPL03/0625',date:'2026-11-30',testMtr:10},{srlNo:'EFPPL03/0625',date:'2026-12-25',testMtr:25},{srlNo:'EFPPL03/0625',date:'2026-12-26',testMtr:40,_redPenPendingStock:true}]};
 const before=JSON.stringify(p);const m=api.model(p,'E625');assert.equal(m.live.qty,75);assert.equal(m.used,25);assert.equal(m.history.length,3);assert.equal(m.history[0].mtr,null);assert.match(m.history[2].basis,/earlier physical count/);assert.equal(JSON.stringify(p),before);
 assert.throws(()=>api.model({...p,store:[...p.store,...p.store]},'625'),/Duplicate/);
 assert.throws(()=>api.model(p,'626'),/not found/);
});
test('closed / unverified status never treated as available; QR label keeps canonical serial',()=>{
 const p={store:[{srlNo:'EFPPL03/0625',testBalance:0,testIncluded:false,testBadge:'review',testStatus:'Verify'}],cutting:[]};
 assert.equal(api.model(p,'625').good,false);
 const svg=window.CFM_CLOTH_QR.svg(api.rollLink('625'));assert.match(svg,/<svg class="qr"/);assert.match(svg,/<path d=/);
 const html=window.CFM_STORE_LABEL.html(p.store[0]);assert.match(html,/EFPPL03\/0625/);assert.match(html,/<svg class="qr"/);
 assert.doesNotMatch(window.CFM_STORE_LABEL.html(p.store[0],true),/class="qr"/);
});

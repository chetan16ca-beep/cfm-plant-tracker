import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('CFM menu opens integrated same-origin module without leaving live form',()=>{
 assert.match(read('index.html'),/href="\.\/electra\/index\.html\?rev=r459" target="_blank" rel="noopener">Electra DXF \/ CNC/);
 assert.match(read('electra/index.html'),/\.\.\/index\.html\?view=dashboard/);
});
test('selected WO label handoff imports once and expires without rewriting work orders',()=>{
 const html=read('electra/layout.html');
 const code=html.match(/\(function importSelectedLabel\(\)\{[\s\S]*?\}\)\(\);/)[0];
 const id='a1234567-1111-2222-3333-123456789abc';
 const key='cfm-electra-label-handoff:'+id;
 const val={created:Date.now(),workNo:'001',itemCode:'DEMO-ITEM-001',product:'CF BAG 18',micron:'1'};
 let loaded,removed=false,clean=false;const msg={};
 const context=vm.createContext({plainMode:true,location:{hash:'#cfm-label='+id,pathname:'/electra/layout.html',search:'?format=wo'},history:{state:null,replaceState(){clean=true}},localStorage:{getItem(k){assert.equal(k,key);return JSON.stringify(val)},removeItem(k){assert.equal(k,key);removed=true}},Date,JSON,Number,plainLabel:()=>({labelMode:'wo',w:85,h:45}),loadForm:j=>loaded=j,result:true,$:()=>msg});
 vm.runInContext(code,context);assert.equal(loaded.rows[0].itemCode,val.itemCode);assert.equal(loaded.rows[0].qty,1);assert.equal(loaded.rows[0].micron,'1');assert.ok(removed&&clean);
 val.created=Date.now()-180000;loaded=undefined;
 vm.runInContext(code,context);assert.equal(loaded,undefined);assert.match(msg.textContent,/expired/);
});
test('Eagle label quantity and DXF marking and cut separation',()=>{
 const c=vm.createContext({});for(const f of ['geometry.js','eagle-label-data.js','eagle-label.js'])vm.runInContext(read('electra/'+f),c);
 const p=vm.runInContext('eaglePlan(1270,10,10,20,true)',c);
 assert.equal(p.count,20);assert.equal(p.length,80);assert.equal(p.ents.filter(e=>e.layer==='CUT_OUTER').length,80);
 assert.equal(vm.runInContext('eaglePlan(1270,10,10,1,false).ents.some(e=>e.layer==="CUT_OUTER")',c),false);
});

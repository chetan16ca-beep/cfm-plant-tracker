import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../cfm-pin-gate.js',import.meta.url),'utf8');
function run(d,session){
 const urls=[],fetched=[],doc={documentElement:{style:{}},readyState:'complete',getElementById:()=>null};
 const root={URL,CFM_PIN_CLIENT:{device:()=>d,check:async()=>session,clearSession(){},lock:async()=>{}},fetch:async u=>{fetched.push(u);return 'ok'}};
 const c=vm.createContext({window:root,document:doc,URL,location:{href:'https://chetan16ca-beep.github.io/cfm-plant-tracker/index.html',replace:u=>urls.push(u)},confirm:()=>true});
 vm.runInContext(src,c);return {root,doc,urls,fetched,c};
}
test('staged gate permits existing non-enrolled devices until cutover',async()=>{
 const t=run(null,null);assert.equal(await t.root.cfmPinReady,true);assert.deepEqual(t.urls,[]);
});
test('enrolled device cannot load REST data until valid server session',async()=>{
 const t=run({login:'lala'},null);assert.equal(await t.root.cfmPinReady,false);
 assert.equal(t.urls[0],'https://chetan16ca-beep.github.io/cfm-plant-tracker/pin-login.html');
 assert.equal(t.doc.documentElement.style.visibility,'hidden');
 await assert.rejects(t.root.fetch('https://soluxixriexliipfnznc.supabase.co/rest/v1/cfm_shared_state'),/CFM PIN required/);
 assert.equal(t.fetched.length,0);
});
test('valid server session opens ERP with authenticated display name',async()=>{
 const t=run({login:'lala'},{name:'Lala Bhai',deviceLabel:'Mobile 1',login:'lala'});
 assert.equal(await t.root.cfmPinReady,true);assert.equal(t.root.CFM_PIN_SESSION.name,'Lala Bhai');assert.equal(t.doc.documentElement.style.visibility,'');
 assert.equal(await t.root.fetch('https://soluxixriexliipfnznc.supabase.co/rest/v1/cfm_shared_state'),'ok');
});
test('installed ERP always has explicit PIN access, while existing sessions have lock',async()=>{
 const b={textContent:'',disabled:true},urls=[],doc={documentElement:{style:{}},readyState:'complete',getElementById:id=>id==='cfmPinLockBtn'?b:null};
 const runButton=async(d,session)=>{
  const root={URL,CFM_PIN_CLIENT:{device:()=>d,check:async()=>session,clearSession(){},lock:async()=>{root.locked=true}},fetch:async()=>{}};
  vm.runInContext(src,vm.createContext({window:root,document:doc,URL,location:{href:'https://chetan16ca-beep.github.io/cfm-plant-tracker/index.html',replace:u=>urls.push(u)},confirm:()=>true}));
  await root.cfmPinReady;return root;
 };
 let root=await runButton(null,null);assert.match(b.textContent,/PIN Setup/);assert.equal(b.disabled,false);await b.onclick();assert.equal(root.locked,undefined);assert.match(urls.at(-1),/pin-login.html$/);
 root=await runButton({login:'cfm'},{name:'CFM',login:'cfm'});assert.match(b.textContent,/CFM · Lock/);await b.onclick();assert.equal(root.locked,true);
});
test('same-app setup accepts private link without writing device before server verification',()=>{
 const page=fs.readFileSync(new URL('../pin-login.html',import.meta.url),'utf8'),index=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(index,/id="cfmPinLockBtn"/);assert.match(page,/id="setupLinkForm"/);assert.match(page,/u.origin!==here.origin\|\|u.pathname!==here.pathname/);
 assert.doesNotMatch(page,/api\.saveDevice\(d\)/);assert.match(page,/await api.unlock\(d,pin,enrol\?invite:''\)/);
});

test('legacy page URL variable cannot break enrolled-device cloud reads or notification fetch',async()=>{
 const t=run({login:'cfm'},{name:'CFM',login:'cfm'});
 await t.root.cfmPinReady;
 vm.runInContext("const URL = 'legacy-state-endpoint';",t.c);
 const notification='https://soluxixriexliipfnznc.supabase.co/functions/v1/cfm-shift-push';
 const cloud='https://soluxixriexliipfnznc.supabase.co/rest/v1/cfm_shared_state';
 assert.equal(await t.root.fetch(notification),'ok');
 assert.equal(await t.root.fetch(cloud),'ok');
 assert.deepEqual(t.fetched,[notification,cloud]);
});
test('department dashboard keeps native URL constructor and opens direct alert section',()=>{
 const html=fs.readFileSync(new URL('../department-dashboard.html',import.meta.url),'utf8');
 assert.doesNotMatch(html,/\b(?:const|let|var) URL\s*=/);
 assert.match(html,/const CFM_STATE_URL=/);
 assert.match(html,/cfm-pin-gate\.js\?v=r494/);
 assert.match(html,/location.hash==='#cfmBackgroundAlerts'/);
});

test('department auto-plan reads renamed state endpoint without shadowing native URLs',()=>{
 const source=fs.readFileSync(new URL('../cfm-next-day-plan.js',import.meta.url),'utf8');
 assert.match(source,/typeof CFM_STATE_URL==='string'\?CFM_STATE_URL/);
 assert.match(source,/snapshotUrl:stateUrl/);
});

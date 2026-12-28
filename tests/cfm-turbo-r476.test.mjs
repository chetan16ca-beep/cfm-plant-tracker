import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('compressed shell exactly matches all source chunks, integrity hash and original fallback retained',()=>{
 const index=read('index.html'),groups=JSON.parse(index.match(/const groups=(\[\[.*?\]\]);/)[1]);
 const chunks=Buffer.concat(groups.flat().map(p=>fs.readFileSync(new URL('../'+p,import.meta.url))));
 const unpacked=gunzipSync(fs.readFileSync(new URL('../cfm-shell-r476.gz',import.meta.url)));
 assert.deepEqual(unpacked,chunks);
 assert.ok(index.includes(createHash('sha256').update(chunks).digest('hex')));
 assert.match(index,/if\(bundle===null\)await Promise\.all/);
 assert.match(index,/window\.cfmSafetyReady/);
 assert.ok(fs.statSync(new URL('../cfm-shell-r476.gz',import.meta.url)).size<chunks.length/4);
});
function harness(meta,previous={version:10,updated_at:'2026-12-28T00:00:00Z',payload:{pending:[]}}){
 const s=read('chunks/s2-008.txt');const start=s.indexOf('let cfmPendingCloudRows='),end=s.indexOf('function renderPending()');
 let metaReads=0,fullReads=0,events=0,lastEvent;
 const ctx=vm.createContext({window:{dispatchEvent(e){events++;lastEvent=e.detail}},CustomEvent:class{constructor(name,x){this.detail=x.detail}},AbortController,setTimeout,clearTimeout,document:{hidden:false},validState:p=>!!p?.pending,$:()=>null,cloudFetchMeta:async()=>{metaReads++;if(meta instanceof Error)throw meta;return meta},cloudFetch:async()=>{fullReads++;return {version:11,updated_at:'2026-12-28T01:00:00Z',payload:{pending:[{workNo:'NEW'}]}}}});
 vm.runInContext(s.slice(start,end),ctx);ctx.old=previous;vm.runInContext('cfmPendingBalanceSnapshot=old',ctx);
 return {async run(){await ctx.window.cfmPendingVerifyCloud();return{metaReads,fullReads,events,lastEvent,version:vm.runInContext('cfmPendingBalanceSnapshot.version',ctx)}}};
}
test('unchanged exact metadata uses existing verified snapshot, no full payload transfer',async()=>{
 const r=await harness({version:10,updated_at:'2026-12-28T00:00:00Z'}).run();assert.deepEqual([r.metaReads,r.fullReads,r.events,r.version],[1,0,1,10]);
});
test('changed/missing/failed metadata falls back to full verified read, not stale data',async()=>{
 for(const meta of [{version:11,updated_at:'x'},{version:10,updated_at:'changed'},{version:10},null,new Error('offline')]){const r=await harness(meta).run();assert.equal(r.fullReads,1);assert.equal(r.version,11);assert.equal(r.lastEvent.pending[0].workNo,'NEW')}
});
test('blank register direct print has 25 blank rows and A4 portrait, not a download',()=>{
 const h=read('daily-cloth-register-print.html'),s=read('cfm-auto-stock-views.js');assert.equal((h.match(/class="n"/g)||[]).length,25);assert.match(h,/@page\{size:A4 portrait/);assert.match(h,/window.print\(\)/);assert.match(s,/daily-cloth-register-print\.html\?print=1/);
});

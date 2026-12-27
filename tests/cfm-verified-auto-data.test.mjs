import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../cfm-verified-auto-data.js',import.meta.url),'utf8'),ctx);
test('reuse only exact current verified snapshot, never cache mutable noncurrent data',()=>{let current={version:1},b=0,s=0;const cache=ctx.CFM_VERIFIED_AUTO_DATA_FACTORY.create(()=>current,p=>{b++;return {version:p.version}},p=>{s++;return [p.version]});
const first=cache.balances(current);assert.equal(cache.balances(current),first);cache.stock(current);cache.stock(current);assert.equal(b,1);assert.equal(s,1);
const local={version:1};cache.balances(local);local.version=2;assert.equal(cache.balances(local).version,2);assert.equal(b,3);
current={version:2};assert.equal(cache.balances(current).version,2);assert.equal(b,4);cache.stock(current);assert.equal(s,2);});

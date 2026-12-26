'use strict';
const CACHE='cfm-bag-calculator-install-v8';
const SHELL=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','../cfm-fast-eagle-measurements-v417.js','../bag-cost-master.js','../bag-rate-import.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('cfm-bag-calculator-install-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const u=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(u.origin!==scope.origin||(!u.pathname.startsWith(scope.pathname)&&!['../cfm-fast-eagle-measurements-v417.js','../bag-cost-master.js','../bag-rate-import.js'].some(p=>u.pathname===new URL(p,scope).pathname)))return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(new URL('./index.html',scope).href,copy));}return r}).catch(()=>caches.match(new URL('./index.html',scope).href)));return;}
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});

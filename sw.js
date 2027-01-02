// CFM PWA: network-first for live ERP UI; offline fallback only.
// No IndexedDB, localStorage, Supabase order/stock changes.
const RELEASE='r509';
const CACHE='cfm-plant-ui-'+RELEASE;
const BASE=self.registration.scope;
const SHELL=[BASE+"cfm-workorder-pdf-folder.js?v=r509",BASE+"pin-login.html",BASE+"cfm-pin-client.js?v=r509",BASE+"cfm-pin-gate.js?v=r509",BASE+'cfm-shell-r476.gz?v=r509',BASE+'daily-cloth-register-print.html',BASE+'daily-cloth-register.pdf',BASE+'cfm-cutting-completion-form.js',BASE+'cfm-compact-cut-grid.js',BASE+'cfm-verified-auto-data.js',BASE+'cfm-measurement-recovery.js',BASE+'cfm-auto-stock-views.js',BASE+'cfm-auto-production-views.js',BASE+'cfm-auto-customer-views.js',BASE+'cfm-auto-system-safety.js',BASE+'cfm-auto-entry-inbox.js',BASE+'cfm-bill-challan-inbox.js?v=r509',BASE+'cfm-dashboard-automation-layout.js',BASE+'cfm-roll-close.js',BASE+'cfm-auto-shortage.js',BASE+'cfm-live-factory-wip.js',BASE+'electra/drawing-ui.js',BASE+'electra/drawing.html',BASE+'electra/drawing.js',BASE+'electra/eagle-brand.svg',BASE+'electra/eagle-label-data.js',BASE+'electra/eagle-label.html',BASE+'electra/eagle-label.js',BASE+'electra/geometry.js',BASE+'electra/index.html',BASE+'electra/layout.html',BASE+'electra/quick.html',BASE+'electra/quick.js',BASE+'index.html',BASE+'po-workorder.html',BASE+'fast-work-order.html',BASE+'cfm-auto-measurement.js',BASE+'cfm-cut-target-sizes.js',BASE+'cfm-approved-measurements.js',BASE+'cfm-fast-eagle-measurements-v417.js',BASE+'cfm-efppl-master-v330.js',BASE+'cfm-order-control-v443.js',BASE+'cfm-eagle-measurement-dropdown-v416.js',BASE+'cfm-store-srl-master-v350.js',BASE+'cfm-cloth-qr.js',BASE+'cfm-store-layout.js?v=r509',BASE+'cfm-eagle-brand-v361.js',BASE+'cfm-workorder-stitch-label-v352.js',BASE+'cfm-stitch-label-helper-v451.js',BASE+'cfm-all-report-print-v452.js',BASE+'cfm-packing-unique-number-v414.js',BASE+'cfm-packing-slip-dispatch-v355.js',BASE+'cfm-packing-slip-preview-v401.js',BASE+'cfm-packing-combined-bundles-v407.js',BASE+'cfm-packing-multi-v408.js',BASE+'cfm-packing-no-wo-v409.js',BASE+'cfm-packing-history-all-v418.js',BASE+'sync/bill-dispatch-ledger.js',BASE+'sync/print-freshness.js?v=r463',BASE+'cfm-advanced-bill-request-v444.js',BASE+'cfm-morning-dashboard-v445.js',BASE+'cfm-manual-dispatch-v447.js',BASE+'cfm-morning-dispatch-v445.js',BASE+'cfm-packing-mixed-bundle-v411.js',BASE+'cfm-workorder-correction-v413.js',BASE+'cfm-workorder-save-verification-v419.js',BASE+'cfm-packing-label-preview-v404.js',BASE+'cfm-packing-single-format-v402.js',BASE+'cfm-pending-corporate-table-v400.js',BASE+'cfm-legacy-packing-letterhead-v366.js',BASE+'manifest.json',BASE+'cfm-plant-production-sop.js',BASE+'cfm-daily-person-safe-cloud-v424.js',BASE+'cfm-sop-register.js',BASE+'cfm-department-sop-v319.js',BASE+'cfm-unique-measurement-print.js',BASE+'cfm-noncf-measurements-excel.js',BASE+'icons/icon-192.svg',BASE+'icons/icon-512.svg'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(async cache=>{
    for(let i=0;i<SHELL.length;i+=6){await Promise.all(SHELL.slice(i,i+6).map(async url=>{try{await cache.add(new Request(url,{cache:'no-store'}))}catch(e){}}));}
  }));
  // Do not take over open forms. A new worker activates when prior ERP tabs close.
});

self.addEventListener('activate',event=>{
  // Keep existing storage and offline UI caches untouched. This worker only reads its release cache.
  event.waitUntil(self.clients.claim());
});
const appBase=new URL(BASE);
function isModulePage(url){
  const module=url.pathname.slice(appBase.pathname.length);
  return module===''||/^(?:electra\/)?[a-z0-9-]+\.html$/i.test(module);
}
function offlineUnavailable(){
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ERP screen unavailable offline</title><style>body{font:16px system-ui;margin:32px;max-width:42rem}small{color:#466}</style><h1>This ERP screen is not available offline</h1><p>Reconnect and reopen the same screen. Your ERP records have not been cleared.</p><small>CFM ERP · '+RELEASE.toUpperCase()+'</small></html>';
 return new Response(html,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}
async function currentAsset(request,url){
  if(url.pathname.endsWith('/cfm-release.json'))return fetch(request,{cache:'no-store'});
  const cache=await caches.open(CACHE);
  const isPage=request.mode==='navigate'&&isModulePage(url);
  const isChunk=url.pathname.startsWith(new URL('chunks/',BASE).pathname);
  const cacheKey=isPage?new URL(url.pathname,BASE).href:request;
  // Only immutable, explicitly versioned source chunks for this release.
  // Never cache-first HTML, live database requests, or a different release.
  const v=url.searchParams.get('v');
  const pinned=isChunk&&/\/s[1-4]-\d{3}\.txt$/.test(url.pathname)&&
    [RELEASE,RELEASE+'-store-direct2',RELEASE+'-store-stock-tile',RELEASE+'-pending-split-1'].includes(v);
  const pinnedBundle=url.pathname===new URL('cfm-shell-r476.gz',BASE).pathname&&v===RELEASE;
  // R509: only immutable, release-pinned UI scripts/styles. No data/API, HTML,
  // generic query strings, or previous-version cache hits.
  const module=url.pathname.slice(appBase.pathname.length);
  const pinnedModule=url.search==='?v='+RELEASE&&/^(?:cfm-[a-z0-9-]+|sync\/[a-z0-9-]+)\.(?:js|css)$/i.test(module);
  if(pinned||pinnedBundle||pinnedModule){const hit=await cache.match(cacheKey);if(hit)return hit;}
  try{
    const response=await fetch(request,{cache:'no-store'});
    if(response.ok&&response.type!=='opaque')try{await cache.put(cacheKey,response.clone());}catch(_){}
    return response;
  }catch(_){
    // Never serve index.html in place of a missing standalone module. Also don't
    // substitute an older code chunk with a different release query.
    const cached=await cache.match(cacheKey);
    if(cached)return cached;
    if(isPage&&url.pathname===appBase.pathname){
      const home=await cache.match(new URL('index.html',BASE).href);if(home)return home;
    }
    if(isPage)return offlineUnavailable();
    if(!isChunk&&request.destination==='image')return Response.error();
    return Response.error();
  }
}
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin===appBase.origin&&url.pathname.startsWith(appBase.pathname))event.respondWith(currentAsset(request,url));
});

function notificationOptions(payload={}){
  return {
    body:payload.body||'New plant update',
    icon:BASE+'icons/icon-192.svg',
    badge:BASE+'icons/icon-192.svg',
    tag:payload.tag||('cfm-'+Date.now()),
    renotify:payload.renotify!==false,
    vibrate:[180,80,180],
    data:{url:payload.url||BASE,...(payload.data||{})},
    actions:[{action:'open',title:'Open ERP'}]
  };
}
self.addEventListener('message',event=>{
  const d=event.data||{};
  if(d.type==='CFM_SHIFT_CAPABILITY_V1'){event.ports?.[0]?.postMessage(true);return;}
  // Legacy clients may request immediate activation; leave their open forms undisturbed.
  if(d.type==='SHOW_NOTIFICATION'){
    event.waitUntil(self.registration.showNotification(d.title||'CFM Plant Tracker',notificationOptions(d)));
  }
});
self.addEventListener('push',event=>{
  let payload={};
  try{payload=event.data?event.data.json():{}}catch(e){payload={body:event.data?event.data.text():'New update'}}
  event.waitUntil(self.registration.showNotification(payload.title||'CFM Plant Tracker',notificationOptions(payload)));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  if(event.notification.data?.kind==='cfm-shift-review'){
    let target;
    try{
      const u=new URL(event.notification.data.url,BASE);
      const review=new URL('department-dashboard.html',BASE);
      if(u.origin!==review.origin||u.pathname!==review.pathname||u.hash!=='#cfmShiftReview')return;
      target=u.href;
    }catch(_){return;}
    event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
      const review=list.find(c=>c.url===target&&'focus' in c);
      if(review)return review.focus();
      // Leave existing Work Order and Department Work edits untouched.
      return clients.openWindow?.(target);
    }));
    return;
  }
  const target=(event.notification.data&&event.notification.data.url)||BASE;
  event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const client of list){
      if('focus' in client){
        client.navigate(target).catch(()=>{});
        return client.focus();
      }
    }
    return clients.openWindow?clients.openWindow(target):undefined;
  }));
});

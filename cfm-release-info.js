/* Release status only. It neither reloads pages automatically nor modifies ERP data. */
(function(){
'use strict';
const stamp=document.querySelector('meta[name="cfm-release"]')?.content;
if(!stamp)return;
const revision=String(stamp).match(/^r\d{3,6}$/i);
if(!revision)return;
const current=revision[0].toLowerCase();
const readUrl=new URL('./cfm-release.json',document.baseURI);
let banner, status, refresh, inFlight=false, mode='current';
function paint(value){
 if(!status)return;
 mode=value;
 status.textContent=value==='updated'?'Update available · '+current.toUpperCase():value==='unverified'?current.toUpperCase()+' · Live version not verified':value==='offline'?current.toUpperCase()+' · Offline copy':current.toUpperCase();
 banner.dataset.status=value;
 refresh.hidden=value==='current';
}
async function check(){
 if(inFlight||!navigator.onLine){if(!navigator.onLine)paint('offline');return;}
 inFlight=true;const c=new AbortController(),timer=setTimeout(()=>c.abort(),7000);
 try{
  const u=new URL(readUrl);u.searchParams.set('check',String(Date.now()));
  const result=await fetch(u,{cache:'no-store',signal:c.signal});
  if(!result.ok)throw Error('Release check unavailable');
  const live=(await result.json()).release;
  if(!/^r\d{3,6}$/i.test(String(live)))throw Error('Unexpected release');
  paint(String(live).toLowerCase()!==current?'updated':'current');
 }catch(_){paint(navigator.onLine?'unverified':'offline');}
 finally{clearTimeout(timer);inFlight=false}
}
function start(){
 const existing=document.getElementById('cfmUpdateVersion');
 banner=document.createElement('div');banner.className='cfmReleaseNote';banner.setAttribute('aria-label','ERP software release');
 status=document.createElement('span');status.setAttribute('role','status');
 refresh=document.createElement('button');refresh.type='button';refresh.textContent='Check / Reload';
 refresh.onclick=async()=>{
  if(mode==='offline'||mode==='unverified'){await check();if(mode!=='updated')return;}
  if(!confirm('Save any unfinished entries before reloading. Reload this ERP screen now?'))return;
  const u=new URL(location.href);u.searchParams.set('cfmRefresh',String(Date.now()));location.replace(u.href);
 };
 banner.append(status,refresh);
 if(existing){existing.dataset.release=current;banner.classList.add('cfmReleaseShellNote');document.body.append(banner);}
 else document.body.prepend(banner);
 paint(navigator.onLine?'current':'offline');
 window.addEventListener('online',check);window.addEventListener('offline',()=>paint('offline'));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
 check();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();

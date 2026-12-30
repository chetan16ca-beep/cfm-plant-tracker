/* CFM staged device PIN: gateway credentials are server-verified. Existing cloud access is unchanged until cutover. */
(function(root){
'use strict';
const URL='https://soluxixriexliipfnznc.supabase.co/functions/v1/cfm-pin-gateway-v1',ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNvbHV4aXhyaWV4bGlpcGZuem5jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA1NTM3OTgsImV4cCI6MjEwNjEyOTc5OH0.Jnk36EO3AYNBXufFuMr2zotXEIDYIOM2NVwPkuhTDa0';
const DEVICE='cfm.pin.device.v1',SESSION='cfm.pin.session.v1';
function get(storage,key){try{return JSON.parse(storage.getItem(key)||'null')}catch(_){return null}}
function device(){return get(localStorage,DEVICE)}
function session(){return get(sessionStorage,SESSION)}
function random(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')}
async function call(body){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),15000);
 try{const res=await fetch(URL,{method:'POST',headers:{Authorization:'Bearer '+ANON,apikey:ANON,'Content-Type':'application/json'},cache:'no-store',signal:ctl.signal,body:JSON.stringify(body)});const r=await res.json();if(!r?.ok)throw Error(r?.message||'PIN service unavailable');return r}
 catch(e){throw Error(e.name==='AbortError'?'PIN service time-out. Retry.':e.message)}
 finally{clearTimeout(timer)}
}
function saveDevice(d){localStorage.setItem(DEVICE,JSON.stringify(d));if(device()?.device!==d.device)throw Error('Device storage unavailable. Enable browser storage.')}
function saveSession(s){sessionStorage.setItem(SESSION,JSON.stringify(s));if(session()?.token!==s.token)throw Error('Session storage unavailable.')}
function clearSession(){try{sessionStorage.removeItem(SESSION)}catch(_){}}
async function check(){const d=device(),s=session();if(!d||!s||d.login!==s.login||!s.token||Date.parse(s.expiresAt)<=Date.now())return null;try{const r=await call({action:'check',token:s.token});if(r.login!==d.login)return null;return {...r,token:s.token}}catch(_){return null}}
async function unlock(d,pin,invite=''){const r=await call({action:invite?'enroll':'login',login:d.login,device:d.device,pin,...(invite?{invite}:{})});saveDevice(d);saveSession(r);return r}
async function lock(){const s=session();clearSession();if(s?.token)try{await call({action:'logout',token:s.token})}catch(_){}}
root.CFM_PIN_CLIENT=Object.freeze({device,session,random,saveDevice,unlock,check,lock,clearSession});
})(window);

/* Stage one: enforce the application PIN for enrolled devices, without disabling existing clients. */
(function(root){
'use strict';
const api=root.CFM_PIN_CLIENT;if(!api){root.cfmPinReady=Promise.resolve(true);return}
const d=api.device();if(!d){root.cfmPinReady=Promise.resolve(true);return}
document.documentElement.style.visibility='hidden';
const nativeFetch=root.fetch.bind(root);
root.fetch=async(input,init)=>{
 const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);
 if(url.origin==='https://soluxixriexliipfnznc.supabase.co'&&url.pathname.startsWith('/rest/v1/')){
  if(!(await root.cfmPinReady))throw Error('CFM PIN required');
 }
 return nativeFetch(input,init);
};
root.cfmPinReady=(async()=>{
 const session=await api.check();
 if(!session){api.clearSession();location.replace(new URL('pin-login.html',location.href).href);return false}
 root.CFM_PIN_SESSION=Object.freeze(session);document.documentElement.style.visibility='';
 const add=()=>{const nav=document.getElementById('cfmWorkNav');if(!nav||document.getElementById('cfmPinLockBtn'))return;
 const b=document.createElement('button');b.type='button';b.id='cfmPinLockBtn';b.textContent='🔒 '+session.name+' · Lock';b.title='Lock this ERP device';b.onclick=async()=>{if(!confirm('Save any unfinished entry before locking. Lock ERP now?'))return;b.disabled=true;await api.lock();location.replace(new URL('pin-login.html',location.href).href)};nav.appendChild(b);};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',add,{once:true});else add();
 return true;
})();
})(window);

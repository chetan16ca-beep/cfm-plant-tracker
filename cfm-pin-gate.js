/* Stage one: enforce the application PIN for enrolled devices, without disabling existing clients. */
(function(root){
'use strict';
const api=root.CFM_PIN_CLIENT;if(!api){root.cfmPinReady=Promise.resolve(true);return}
function mountAccess(session=null){
 const add=()=>{
  const b=document.getElementById('cfmPinLockBtn');if(!b)return;
  b.textContent=session?'🔒 '+session.name+' · Lock':'🔒 PIN Setup / Login';
  b.title=session?'Lock this ERP device':'Register this installed ERP using its private setup link';
  b.disabled=false;
  b.onclick=async()=>{if(!confirm('Save any unfinished entry before continuing. '+(session?'Lock ERP now?':'Open PIN setup in this ERP?')))return;
   b.disabled=true;if(session)await api.lock();location.replace(new root.URL('pin-login.html',location.href).href);};
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',add,{once:true});else add();
}
const d=api.device();if(!d){root.cfmPinReady=Promise.resolve(true);mountAccess();return}
document.documentElement.style.visibility='hidden';
const nativeFetch=root.fetch.bind(root);
root.fetch=async(input,init)=>{
 const url=new root.URL(typeof input==='string'||input instanceof root.URL?input:input.url,location.href);
 if(url.origin==='https://soluxixriexliipfnznc.supabase.co'&&url.pathname.startsWith('/rest/v1/')){
  if(!(await root.cfmPinReady))throw Error('CFM PIN required');
 }
 return nativeFetch(input,init);
};
root.cfmPinReady=(async()=>{
 const session=await api.check();
 if(!session){api.clearSession();location.replace(new root.URL('pin-login.html',location.href).href);return false}
 root.CFM_PIN_SESSION=Object.freeze(session);document.documentElement.style.visibility='';
 mountAccess(session);
 return true;
})();
})(window);

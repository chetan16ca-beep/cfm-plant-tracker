import webpush from "npm:web-push@3.6.7";
const origin="https://chetan16ca-beep.github.io";
const app=origin+"/cfm-plant-tracker/";
const fcm=/^https:\/\/fcm\.googleapis\.com\/fcm\/send\/[A-Za-z0-9_:\-.]{12,500}$/;
const safeToken=/^[A-Za-z0-9_-]{12,100}$/;
const backend=Deno.env.get("SUPABASE_URL");
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const baseHeaders={"content-type":"application/json","cache-control":"no-store"};
function response(status,body,cors=false){
 return new Response(JSON.stringify(body),{status,headers:{...baseHeaders,...(cors?{"access-control-allow-origin":origin,"vary":"Origin"}:{})}});
}
function same(a,b){
 if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;
 let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;
}
async function hash(s){
 return [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(v=>v.toString(16).padStart(2,"0")).join("");
}
async function db(path,method="GET",body,more={}){
 if(!backend||!service)throw Error("configuration");
 const r=await fetch(backend+"/rest/v1/"+path,{method,headers:{...baseHeaders,apikey:service,authorization:"Bearer "+service,...more},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(7000),redirect:"error"});
 if(!r.ok)throw Error("database");
 if(r.status===204)return null;
 return await r.json();
}
function normalizeSub(s){
 const p=s?.keys?.p256dh,a=s?.keys?.auth;
 if(typeof s?.endpoint!=="string"||!fcm.test(s.endpoint)||typeof p!=="string"||!/^B[A-Za-z0-9_-]{86}$/.test(p)||typeof a!=="string"||!/^[A-Za-z0-9_-]{22}$/.test(a))return null;
 return {endpoint:s.endpoint,keys:{p256dh:p,auth:a}};
}
const dateFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"});
function day(){
 const p=Object.fromEntries(dateFmt.formatToParts(new Date()).map(x=>[x.type,x.value]));
 return p.year+"-"+p.month+"-"+p.day;
}
async function push(cfg,sub,test,plantDay,update=null){
 if(!normalizeSub(sub))return "invalid";
 const url=app+"department-dashboard.html?dept=Cutting&shiftDate="+plantDay+"#cfmShiftReview";
 const text=update?JSON.stringify({title:"CFM · Saved ERP Update",body:update.kinds.slice(0,4).join(" · ")+(update.kinds.length>4?" · +"+(update.kinds.length-4)+" more":"")+" updated.",url,tag:"cfm-erp-update-"+update.claim,renotify:false,data:{kind:"cfm-shift-review",url}}):JSON.stringify({title:test?"CFM · Background Test":"CFM · 5 PM Shift Review",body:test?"Background alerts are linked to this device.":"Open Daily Work to review Cutting and Stitching.",url,tag:test?"cfm-shift-push-test":"cfm-shift-review-"+plantDay,renotify:false,data:{kind:"cfm-shift-review",url}});
 const details=webpush.generateRequestDetails(sub,text,{TTL:7200,urgency:"normal",contentEncoding:"aes128gcm",vapidDetails:{subject:app,publicKey:cfg.vapid_public,privateKey:cfg.vapid_private}});
 const headers=new Headers(details.headers);headers.delete("content-length");headers.delete("host");
 const r=await fetch(details.endpoint,{method:"POST",headers,body:new Uint8Array(details.body),redirect:"error",signal:AbortSignal.timeout(8000)});
 return r.ok?"accepted":[404,410].includes(r.status)?"expired":"not_accepted";
}
async function pushAll(cfg,devices,plantDay,update=null){
 if(!devices.length)return {result:"no_device",accepted:0};
 const each=await Promise.all(devices.map(async d=>{
  try{
   const result=await push(cfg,d.subscription,false,plantDay,update);
   if(result==="expired")await db("cfm_shift_push_devices?device_hash=eq."+d.device_hash,"DELETE");
   return result;
  }catch(_){return "retry";}
 }));
 const accepted=each.filter(v=>v==="accepted").length;
 return {result:accepted===devices.length?"accepted":accepted?"partial":each.some(v=>v==="retry"||v==="not_accepted")?"retry":"expired",accepted};
}
const devicesForPush=()=>db("cfm_shift_push_devices?select=device_hash,subscription&order=id.asc&limit=5");
Deno.serve(async req=>{
 const cors=req.headers.get("origin")===origin;
 const key=req.headers.get("x-cfm-cron");
 if(req.method==="OPTIONS"&&cors)return new Response(null,{status:204,headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type","vary":"Origin"}});
 if(req.method!=="POST"||(!cors&&!key))return response(403,{error:"Not authorized."},cors);
 if(Number(req.headers.get("content-length"))>4096)return response(413,{error:"Request too large."},cors);
 try{
  const raw=await req.text();if(raw.length>4096)return response(413,{error:"Request too large."},cors);
  let input;try{input=JSON.parse(raw);}catch(_){return response(400,{error:"Invalid request."},cors);}
  if(!input||Array.isArray(input)||typeof input!=="object")return response(400,{error:"Invalid request."},cors);
  if(!cors){
   const cfg=(await db("cfm_shift_push_config?id=eq.1&select=cron_secret,vapid_public,vapid_private"))?.[0];
   if(!cfg||!same(key,cfg.cron_secret))return response(403,{error:"Not authorized."});
   if(input.action==="health")return response(200,{ok:true});
   if(input.action==="updates"){
    const devices=await devicesForPush();
    if(!devices?.length)return response(200,{ok:true,result:"no_device"});
    const claim=crypto.randomUUID(),records=await db("rpc/cfm_shift_push_claim_updates","POST",{p_claim:claim});
    if(!records?.length)return response(200,{ok:true,result:"no_changes"});
    const allow=new Set(["Work Orders","Cutting","Stitching","Thread Cutting","Gun Finish","Packing","Labeling","Dispatch","Stock / SRL","Department Work","Delivery Plan","Packing Slips","PO Inbox","SOP","Bill / Challan"]);
    const kinds=[...new Set(records.flatMap(x=>Array.isArray(x.kinds)?x.kinds:[]).filter(k=>allow.has(k)))];
    const delivery=kinds.length?await pushAll(cfg,devices,day(),{claim,kinds}):{result:"invalid",accepted:0};
    const {result,accepted}=delivery;
    const state=accepted>0?"sent":result==="retry"?"pending":"discarded";
    await db("cfm_shift_push_outbox?claim=eq."+claim,"PATCH",{state,claim:null,lease_until:null});
    return response(200,{ok:true,result});
   }
   if(input.action!=="scheduled")return response(400,{error:"Unknown action."});
   const plantDay=day();
   const claim=await db("cfm_shift_push_runs?on_conflict=plant_day","POST",{plant_day:plantDay},{prefer:"resolution=ignore-duplicates,return=representation"});
   if(!claim?.length)return response(200,{ok:true,result:"already_checked"});
   let result="no_device";
   try{
    const devices=await devicesForPush();
    result=(await pushAll(cfg,devices??[],plantDay)).result;
   }catch(_){result="retry_setup";}
   await db("cfm_shift_push_runs?plant_day=eq."+plantDay,"PATCH",{result,updated_at:new Date().toISOString()});
   return response(200,{ok:true,result});
  }
  if(typeof input.device!=="string"||!safeToken.test(input.device)||input.device.length<30)return response(400,{error:"Device setup required."},true);
  const device=await hash(input.device);
  if(input.action==="enroll"){
   const pair=typeof input.pair==="string"?input.pair.trim().toUpperCase():"";
   const subscription=normalizeSub(input.subscription);
   if(!subscription||!/^CFM-[A-F0-9]{20}$/.test(pair))return response(400,{error:"Use the setup code and Google Chrome."},true);
   const ok=await db("rpc/cfm_shift_push_enroll","POST",{p_pair:await hash(pair),p_device:device,p_sub:subscription});
   return ok===true?response(200,{ok:true},true):response(403,{error:"Setup code is invalid, expired or already used."},true);
  }
  if(input.action==="remove"){
   await db("cfm_shift_push_devices?device_hash=eq."+device,"DELETE");return response(200,{ok:true},true);
  }
  if(input.action!=="test")return response(400,{error:"Unknown action."},true);
  const sub=await db("rpc/cfm_shift_push_take_test","POST",{p_device:device});
  if(!sub)return response(409,{error:"This device is not linked, or a test was just sent. Wait 45 seconds before trying again."},true);
  const cfg=(await db("cfm_shift_push_config?id=eq.1&select=vapid_public,vapid_private"))?.[0];
  const result=await push(cfg,sub,true,day());
  if(result==="expired"){await db("cfm_shift_push_devices?device_hash=eq."+device,"DELETE");return response(410,{error:"Device permission expired. Pair this device again."},true);}
  return result==="accepted"?response(200,{ok:true,accepted:true},true):response(503,{error:"The push service did not accept the test."},true);
 }catch(_){return response(503,{error:"Could not complete the alert request."},cors);}
});

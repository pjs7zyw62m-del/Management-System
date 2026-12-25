/* BLACKCELL private media gateway, Cloudflare Workers module.
 * Phase 1: Supabase remains control plane only (auth/catalog/RPC).
 * Bunny binary transfers and AES-GCM operations run in this Worker.
 * No keys, account data, or plaintext media are persisted in caches. */
// Never follow a redirect carrying credentials. Manual mode is supported by older Workers too.
async function privateFetch(url,init={},timeout=20000){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const r=await fetch(url,{...init,redirect:'manual',signal:controller.signal,headers:{...init.headers,'Cache-Control':'no-store'},cf:{cacheTtl:-1,cacheEverything:false}});
  if(r.status>=300&&r.status<400){await r.body?.cancel();throw Object.assign(new Error('Redirect refused'),{code:'redirect'});}
  return r;
 }finally{clearTimeout(timer)}
}
function safeNetworkReason(e){
 if(e?.code==='redirect')return 'unexpected redirect';
 if(e?.name==='AbortError'||e?.name==='TimeoutError')return 'request timed out';
 if(e?.name==='TypeError')return 'request runtime error';
 return 'network failure';
}

function createClient(base,apiKey,options={}){
 const bearer=options.global?.headers?.Authorization||(apiKey.startsWith('sb_secret_')?null:'Bearer '+apiKey);
 const root=base.replace(/\/+$/,'');
 const headers={apikey:apiKey,...(bearer?{Authorization:bearer}:{}),Accept:'application/json','Cache-Control':'no-store'};
 async function call(path,init={}){
  try{
   const rest=path.startsWith('/rest/v1/');const method=init.method||'GET';const profile=rest?((method==='GET'||method==='HEAD')?{'Accept-Profile':'public'}:{'Content-Profile':'public'}):{};
   const r=await privateFetch(root+path,{...init,headers:{...headers,...profile,...(init.body?{'Content-Type':'application/json'}:{}),...init.headers}},20000);
   const raw=await r.text();let data=null;try{data=raw?JSON.parse(raw):null}catch{return {data:null,error:{message:'Invalid database response'}}}
   if(!r.ok)return {data:null,error:{status:r.status,code:typeof data?.code==='string'&&/^[A-Z0-9]{3,12}$/.test(data.code)?data.code:undefined,message:String(data?.message||'Database request failed').slice(0,200)}};
   return {data,error:null}
  }catch(e){return {data:null,error:{status:0,message:safeNetworkReason(e)}}}
 }
 function from(table){
  if(!['corp_access_members','bc_os_private_objects'].includes(table))throw Error('Unsupported table');
  const q=new URLSearchParams();let method='GET',payload,extra={};
  const builder={
   select(fields){q.set('select',fields);return builder},
   eq(column,value){q.append(column,'eq.'+String(value));return builder},
   in(column,values){q.append(column,'in.('+values.join(',')+')');return builder},
   order(column){q.set('order',column+'.asc');return builder},
   range(first,last){q.set('offset',String(first));q.set('limit',String(last-first+1));return builder},
   update(value){method='PATCH';payload=value;extra.Prefer='return=minimal';return builder},
   delete(){method='DELETE';extra.Prefer='return=minimal';return builder},
   async maybeSingle(){q.set('limit','2');const result=await run();if(result.error)return result;if(!Array.isArray(result.data)||result.data.length>1)return {data:null,error:{message:'Unexpected row count'}};return {data:result.data[0]||null,error:null}},
   then(resolve,reject){return run().then(resolve,reject)}
  };
  function run(){return call('/rest/v1/'+table+'?'+q.toString(),{method,headers:extra,...(payload?{body:JSON.stringify(payload)}:{})})}
  return builder
 }
 return {
  auth:{async getUser(jwt){const r=await call('/auth/v1/user',{headers:{Authorization:'Bearer '+jwt}});return {data:{user:r.error?null:r.data},error:r.error}}},
  from,
  rpc(name,args={}){if(!/^(corp_(employee_)?code_status|bc_os_private_(usage|reserve|move|finish|mark_chunk)|bc_os_photo_permission)$/.test(name))throw Error('Unsupported RPC');return call('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(args)})}
 }
}

const ZONE="https://la.storage.bunnycdn.com/blackcell-media-vault/blackcell-os-private-v1/";
const CHUNK=4194304,MAX=268435456,UNIFORM_VIDEO_MAX=10*1024*1024*1024,TABLE="bc_os_private_objects";
const origins=new Set(["https://blackcellcorp.com","https://www.blackcellcorp.com","https://preview.blackcellcorp.com","https://pjs7zyw62m-del.github.io"]);
const uuid=(x)=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
function pathValid(x){return typeof x==="string"&&x.length<=4000&&x.split("/").length<=51&&x.split("/").every(s=>s.length>0&&s.length<=255&&s!=="."&&s!==".."&&s!==".blackcell-folder"&&!/[\x00-\x1f\x7f\\]/.test(s))}
const hex=(v)=>Array.from(v,x=>x.toString(16).padStart(2,"0")).join("");
function unhex(x){if(!/^[a-f0-9]{64}$/i.test(x))throw Error("Invalid media key");return Uint8Array.from(x.match(/.{2}/g).map(v=>parseInt(v,16)))}
const aad=(id,i)=>new TextEncoder().encode("blackcell-os-private-v1:"+id+":"+i);
async function bounded(req,n){
 const length=req.headers.get("content-length");if(length!==null&&Number(length)!==n)throw Error("Incorrect chunk length.");
 if(!req.body)throw Error("Missing chunk.");
 const out=new Uint8Array(n);const reader=req.body.getReader();let offset=0;try{while(true){const {value,done}=await reader.read();if(done)break;if(offset+value.length>n){await reader.cancel();throw Error("Chunk exceeds expected size.");}out.set(value,offset);offset+=value.length}}finally{reader.releaseLock()}if(offset!==n)throw Error("Incomplete chunk.");return out;
}
export default {async fetch(req,env){
 if(req.method==="GET"&&new URL(req.url).pathname==="/health")return new Response(JSON.stringify({ok:true,gateway:"blackcell-private-media",version:4,mode:"staging"}),{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 const origin=req.headers.get("origin")||"";
 const headers={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://blackcellcorp.com","Access-Control-Allow-Methods":"POST,OPTIONS","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-bc-id,x-bc-index","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Vary":"Origin"};
 const send=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json"}});
 const fail=(error,status=400)=>send({ok:false,error},status);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST"||(origin&&!origins.has(origin)))return fail("Request not allowed.",403);
 // Match the existing BLACKCELL frontend public API key. This is not a private credential.
 const url=env.SUPABASE_URL?.trim()||"",pub=env.SUPABASE_ANON_KEY?.trim()||"",service=env.SUPABASE_SERVICE_ROLE_KEY?.trim()||"",secret=env.BLACKCELL_BUNNY_STORAGE_ACCESS_KEY?.trim()||"";
 if(url!=="https://api.blackcellcorp.com"||!pub||!service||!secret)return fail("Cloud storage configuration unavailable.",503);
 const match=req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i);if(!match)return fail("Sign in required.",401);
 const jwt=match[1],opt={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 const client=createClient(url,pub,{...opt,global:{headers:{Authorization:"Bearer "+jwt}}}),db=createClient(url,service,opt);
 try{
  const who=await client.auth.getUser(jwt);const uid=who.data.user?.id;if(who.error||!uid){const s=who.error?.status;if(s===0)return fail("Authentication service connection failed: "+who.error.message+".",502);if(s===401||s===403)return fail("Supabase rejected the session (HTTP "+s+"). Sign out and sign in again.",401);return fail("Authentication verification failed (HTTP "+(s||"unknown")+").",502)}
  const {data:m,error:me}=await db.from("corp_access_members").select("role,active,clearance_level,password_activated_at,access_scope").eq("user_id",uid).eq("active",true).maybeSingle();
  if(me)return fail("Corporate membership lookup failed (HTTP "+(me.status??"unknown")+(me.code?", "+me.code:"")+").",502);if(!m)return fail("Corporate access denied.",403);
  const owner=m.role==="owner"&&Number(m.clearance_level)===7,employee=m.role==="employee"&&!!m.password_activated_at&&m.access_scope!=="ledger_only";
  if(!owner&&!employee)return fail("Corporate access denied.",403);
  if(origin==="https://preview.blackcellcorp.com"&&!owner)return fail("Owner preview only.",403);
  const ver=await client.rpc(owner?"corp_code_status":"corp_employee_code_status");if(ver.error)return fail("Corporate verification lookup failed (HTTP "+(ver.error.status??"unknown")+").",502);if(ver.data?.ok!==true||ver.data?.verified!==true)return fail("Verify corporate access.",403);
  const action=new URL(req.url).searchParams.get("action");
  const bunny=async(method,id,index,body)=>{
   const path=id+"/"+(index===undefined?"":String(index)+".bin");
   return privateFetch(ZONE+path,{method,headers:{AccessKey:secret,...(body?{"Content-Type":"application/octet-stream",Checksum:hex(new Uint8Array(await crypto.subtle.digest("SHA-256",body)))}:{})},...(body?{body}:{})},45000);
  };
  if(action==="list"){
   const rows=[];for(let offset=0;offset<5000;offset+=500){const {data,error}=await db.from(TABLE).select("id,path,size_bytes,updated_at,state").eq("user_id",uid).in("state",["ready","deleting"]).order("path").range(offset,offset+499);if(error)return fail("Unable to load private drive.",502);rows.push(...(data||[]));if((data||[]).length<500)break}
   return send({ok:true,rows});
  }
  if(action==="usage"||action==="status"){
   const {data:usage,error}=await db.rpc("bc_os_private_usage",{p_uid:uid});if(error||!usage)return fail("Unable to check storage usage.",502);
   if(action==="usage")return send({ok:true,...usage});
   let connected=false;try{
    const r=await privateFetch(ZONE,{headers:{AccessKey:secret,Accept:"application/json"}},12000);await r.body?.cancel();connected=r.ok;
    if(r.status===404){const root=await privateFetch("https://la.storage.bunnycdn.com/blackcell-media-vault/",{headers:{AccessKey:secret,Accept:"application/json"}},12000);connected=root.ok;await root.body?.cancel()}
   }catch{}
   return send({ok:true,configured:true,connected,...usage,uniformVideoMaxBytes:owner&&usage.uniformVideoMaxBytes===UNIFORM_VIDEO_MAX?UNIFORM_VIDEO_MAX:MAX,uniformVideoLimitVersion:1,chunkBytes:CHUNK});
  }
  const raw=action==="chunk"||action==="preview-write"?null:await req.text();if(raw&&raw.length>12000)return fail("Invalid request.");
  const body=raw?JSON.parse(raw):{};
  if(action==="photo-permission-info"||action==="photo-permission-approve"){
   if(!uuid(body.id)||!uuid(body.recipient))return fail("Invalid permission link.");
   const {data,error}=await db.rpc("bc_os_photo_permission",{p_action:action==="photo-permission-info"?"info":"approve",p_actor:uid,p_file:body.id,p_recipient:body.recipient,p_target:uid});
   if(error)return fail("This photo permission link is unavailable for your account.",403);
   return send({ok:true,...data});
  }
  if(action==="start"){
   const path=body.path,size=body.size;if(!pathValid(path))return fail("Invalid file path.");const max=owner&&path.startsWith("Global Force of Uniform/")&&/\.(mp4|m4v|mov|webm)$/i.test(path)?UNIFORM_VIDEO_MAX:MAX;if(!Number.isSafeInteger(size)||size<=0||size>max)return fail(max===UNIFORM_VIDEO_MAX?"Choose a video up to 10 GiB.":"Choose a file up to 256 MiB.");
   const key=hex(crypto.getRandomValues(new Uint8Array(32)));
   const {data,error}=await db.rpc("bc_os_private_reserve",{p_uid:uid,p_path:path,p_size:size,p_key:key});if(error||!uuid(data))return fail(error?.message?.includes("quota")?"Private drive quota reached.":error?.message?.includes("exists")?"A file or folder with that name already exists.":"Could not reserve private upload.",409);
   return send({ok:true,id:data,chunkBytes:CHUNK});
  }
  if(action==="lookup"){
   if(!pathValid(body.path))return fail("Invalid file path.");
   const {data,error}=await db.from(TABLE).select("id,path,size_bytes,updated_at,state").eq("user_id",uid).eq("path",body.path).in("state",["ready","deleting"]).maybeSingle();
   if(error)return fail("Private catalog unavailable.",502);return send({ok:true,row:data||null});
  }
  const id=action==="chunk"||action==="preview-write"?req.headers.get("x-bc-id"):body.id;
  if(!uuid(id))return fail("Invalid file identifier.");
  const {data:row,error:re}=await db.from(TABLE).select("id,user_id,path,size_bytes,state,received,key_hex,source_object_id").eq("id",id).eq("user_id",uid).maybeSingle();
  if(re||!row)return fail("Private file not found.",404);
  // An authorized library reference has its own catalog identity, but all
  // encrypted bytes and thumbnail AAD retain the source object's identity.
  let mediaId=id,mediaKey=row.key_hex;
  if(row.source_object_id){
   if(action==="delete"){
    if(row.state!=="ready")return fail("Reference unavailable.",409);
    const {error}=await db.from(TABLE).delete().eq("id",id).eq("user_id",uid).eq("source_object_id",row.source_object_id);
    if(error)return fail("Could not remove library reference.",502);
    return send({ok:true});
   }
   if(action==="preview-write")return send({ok:true});
   if(!["move","read","preview-read"].includes(action))return fail("Reference cannot be modified.",409);
   const {data:source,error}=await db.from(TABLE).select("id,size_bytes,key_hex,state,source_object_id").eq("id",row.source_object_id).maybeSingle();
   if(error||!source||source.state!=="ready"||source.source_object_id||source.size_bytes!==row.size_bytes)return fail("Original photo unavailable.",404);
   mediaId=source.id;mediaKey=source.key_hex;
  }
  if(action==="move"){
   if(row.state!=="ready"||!pathValid(body.path))return fail("Invalid destination.");
   const {data,error}=await db.rpc("bc_os_private_move",{p_uid:uid,p_id:id,p_path:body.path});if(error||data!==true)return fail("Destination already exists or the file could not be moved.",409);return send({ok:true});
  }
  if(action==="finish"){
   if(row.state==="ready")return send({ok:true});
   const {data,error}=await db.rpc("bc_os_private_finish",{p_uid:uid,p_id:id});if(error||data!==true)return fail("Upload is incomplete.",409);return send({ok:true});
  }
  if(action==="cancel"||action==="delete"){
   if(action==="cancel"&&row.state!=="uploading")return fail("Only incomplete uploads can be canceled.",409);
   if(action==="delete"&&!["ready","deleting"].includes(row.state))return fail("File unavailable.",409);
   const {error}=await db.from(TABLE).update({state:"deleting"}).eq("id",id).eq("user_id",uid).eq("state",row.state);if(error)return fail("Could not prepare removal.",502);
   const result=await bunny("DELETE",id);await result.body?.cancel();if(!result.ok&&result.status!==404)return fail("Bunny could not confirm deletion. Retry the removal.",502);
   const removed=await db.from(TABLE).delete().eq("id",id).eq("user_id",uid).eq("state","deleting");if(removed.error)return fail("Storage deleted; catalog cleanup needs a retry.",502);return send({ok:true});
  }
  // One bounded encrypted thumbnail per original, in the same Bunny directory.
  // The original's existing folder deletion removes derivatives as well.
  if(action==="preview-read"||action==="preview-write"){
   if(row.state!=="ready"||!/\.(jpe?g|png|webp|gif|heic|heif|mp4|m4v|mov|webm)$/i.test(row.path))return fail("Media preview unavailable.",404);
   const MAX_PREVIEW=524288,slot="thumb-v1";
   const key=await crypto.subtle.importKey("raw",unhex(mediaKey),{name:"AES-GCM"},false,["encrypt","decrypt"]);
   const previewAAD=new TextEncoder().encode("blackcell-os-private-v1:"+mediaId+":thumbnail-v1");
   if(action==="preview-read"){
    const r=await bunny("GET",mediaId,slot);
    if(r.status===404){await r.body?.cancel();return fail("Preview not generated.",404)}
    if(!r.ok){await r.body?.cancel();return fail("Preview unavailable.",502)}
    const length=Number(r.headers.get("content-length")||0);
    if(length>MAX_PREVIEW+28){await r.body?.cancel();return fail("Invalid preview.",502)}
    const packed=new Uint8Array(await r.arrayBuffer());
    if(packed.length<45||packed.length>MAX_PREVIEW+28)return fail("Invalid preview.",502);
    const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:packed.subarray(0,12),additionalData:previewAAD},key,packed.subarray(12));
    return new Response(clear,{headers:{...headers,"Content-Type":"application/octet-stream"}});
   }
   const n=Number(req.headers.get("x-bc-index"));
   if(!Number.isSafeInteger(n)||n<20||n>MAX_PREVIEW)return fail("Thumbnail exceeds supported size.");
   const bytes=await bounded(req,n),meta=new DataView(bytes.buffer,bytes.byteOffset,16);
   const ratio=meta.getFloat64(0),duration=meta.getFloat64(8);
   if(!Number.isFinite(ratio)||ratio<=0||ratio>100||ratio<.01||(!Number.isFinite(duration)&&!Number.isNaN(duration))||duration<0||bytes[16]!==255||bytes[17]!==216||bytes[18]!==255)return fail("Invalid JPEG thumbnail.");
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:previewAAD},key,bytes)),packed=new Uint8Array(iv.length+encrypted.length);
   packed.set(iv);packed.set(encrypted,iv.length);
   const result=await bunny("PUT",id,slot,packed);await result.body?.cancel();
   if(!result.ok)return fail("Cloud thumbnail could not be saved.",502);
   const check=await db.from(TABLE).select("id").eq("id",id).eq("user_id",uid).eq("state","ready").maybeSingle();
   if(check.error||!check.data){const cleanup=await bunny("DELETE",id,slot);await cleanup.body?.cancel();return fail("Original unavailable.",409)}
   return send({ok:true});
  }
  const i=action==="chunk"?Number(req.headers.get("x-bc-index")):body.index;
  if(!Number.isInteger(i)||i<0||i>=Math.ceil(Number(row.size_bytes)/CHUNK))return fail("Invalid chunk.");
  const n=Math.min(CHUNK,Number(row.size_bytes)-i*CHUNK);
  const key=await crypto.subtle.importKey("raw",unhex(mediaKey),{name:"AES-GCM"},false,["encrypt","decrypt"]);
  if(action==="chunk"){
   if(row.state!=="uploading")return fail("Upload is not open.",409);
   const bytes=await bounded(req,n);const iv=crypto.getRandomValues(new Uint8Array(12));
   const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(id,i)},key,bytes));const packed=new Uint8Array(iv.length+encrypted.length);packed.set(iv);packed.set(encrypted,iv.length);
   const r=await bunny("PUT",id,i,packed);await r.body?.cancel();if(!r.ok)return fail("Bunny rejected the upload chunk.",502);
   const marked=await db.rpc("bc_os_private_mark_chunk",{p_uid:uid,p_id:id,p_index:i});if(marked.error||marked.data!==true)return fail("Could not register uploaded chunk.",409);
   return send({ok:true,index:i});
  }
  if(action==="read"){
   if(row.state!=="ready")return fail("File unavailable.",409);
   const r=await bunny("GET",mediaId,i);if(!r.ok){await r.body?.cancel();return fail("Private media could not be retrieved.",502)}
   const packed=new Uint8Array(await r.arrayBuffer());if(packed.length!==n+28)return fail("Stored chunk length mismatch.",502);
   const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:packed.subarray(0,12),additionalData:aad(mediaId,i)},key,packed.subarray(12));
   return new Response(clear,{headers:{...headers,"Content-Type":"application/octet-stream"}});
  }
  return fail("Unknown action.");
 }catch(_){return fail("Private storage operation failed. Please retry.",502)}
}};

import {createClient} from "npm:@supabase/supabase-js@2.119.0";

// Independent authenticated five-star import endpoint. Existing PIN media functions remain untouched.
const origins=new Set(["https://blackcellcorp.com","https://www.blackcellcorp.com","https://pjs7zyw62m-del.github.io"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const max=12582912;
const root="https://la.storage.bunnycdn.com/blackcell-media-vault/blackcell-pin-private-v1/";
const encoder=new TextEncoder();
const hex=(v:Uint8Array)=>Array.from(v,b=>b.toString(16).padStart(2,"0")).join("");
function unhex(v:string){if(!/^[0-9a-f]{64}$/.test(v))throw Error("Invalid key");return Uint8Array.from(v.match(/../g)!,x=>parseInt(x,16))}
async function bounded(body:ReadableStream<Uint8Array>|null,limit:number){
 if(!body)throw Error("EMPTY");const reader=body.getReader(),parts:Uint8Array[]=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit){await reader.cancel();throw Error("LIMIT")}parts.push(value)}}finally{reader.releaseLock()}
 if(n===0)throw Error("EMPTY");const out=new Uint8Array(n);let off=0;for(const v of parts){out.set(v,off);off+=v.length}return out;
}
function magic(b:Uint8Array,m:string){
 const starts=(v:number[])=>v.every((x,i)=>b[i]===x);
 if(m==="image/jpeg")return starts([255,216,255]);
 if(m==="image/png")return starts([137,80,78,71,13,10,26,10]);
 if(m==="image/webp")return String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP";
 if(m==="image/heic"||m==="image/heif")return String.fromCharCode(...b.slice(4,8))==="ftyp"&&["heic","heix","hevc","hevx","mif1","msf1"].includes(String.fromCharCode(...b.slice(8,12)));
 return false;
}
const aad=(id:string)=>encoder.encode("blackcell-pin-private-v1:"+id);
const storage=(id:string,secret:string,method:"GET"|"PUT",body?:Uint8Array)=>{
 if(!uuid.test(id))throw Error("INVALID_ID");
 return fetch(root+id+".bin",{method,headers:{AccessKey:secret,"Content-Type":"application/octet-stream"},...(body?{body}:{}),redirect:"error",signal:AbortSignal.timeout(30000)});
};
Deno.serve(async req=>{
 const origin=req.headers.get("origin")||"";
 const headers={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://blackcellcorp.com",
 "Access-Control-Allow-Methods":"POST,OPTIONS","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-pin-board,x-pin-id,x-pin-name,x-pin-request",
 "Cache-Control":"private, no-store","Vary":"Origin","X-Content-Type-Options":"nosniff","Content-Type":"application/json"};
 const respond=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return respond(403,{ok:false,code:"ORIGIN_DENIED"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return respond(405,{ok:false,code:"POST_REQUIRED"});
 const host=Deno.env.get("SUPABASE_URL")||"", service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
 let pub=Deno.env.get("SUPABASE_ANON_KEY")||"";
 if(!pub)try{pub=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}").default||""}catch{}
 if(!host||!pub||!service)return respond(503,{ok:false,code:"PIN_NOT_CONFIGURED"});
 const auth=req.headers.get("authorization")||"";
 if(!/^Bearer\s+\S+$/i.test(auth))return respond(401,{ok:false,code:"SIGN_IN_REQUIRED"});
 try{
  const jwt=auth.replace(/^Bearer\s+/i,"");
  const db=createClient(host,pub,{...opts,global:{headers:{Authorization:"Bearer "+jwt}}});
  const identity=await db.auth.getUser(jwt), actor=identity.data.user?.id;
  if(identity.error||!actor||!uuid.test(actor))return respond(401,{ok:false,code:"SIGN_IN_REQUIRED"});
  const admin=createClient(host,service,opts);
  const member=await admin.from("corp_access_members").select("role,active,password_activated_at").eq("user_id",actor).maybeSingle();
  const m=member.data;
  if(member.error||!m?.active||!(m.role==="owner"||(m.role==="employee"&&m.password_activated_at)))
   return respond(403,{ok:false,code:"MEMBERSHIP_REQUIRED"});
  const pilot=await admin.rpc("bc_pin_pilot_enabled",{p_actor:actor});
  if(pilot.error||pilot.data!==true)return respond(403,{ok:false,code:"PIN_PILOT_DISABLED"});
  const verified=await db.rpc(m.role==="owner"?"corp_code_status":"corp_employee_code_status");
  if(verified.error||verified.data?.ok!==true||verified.data?.verified!==true)
   return respond(403,{ok:false,code:"SECURITY_VERIFICATION_REQUIRED"});
  const secret=Deno.env.get("BLACKCELL_BUNNY_STORAGE_ACCESS_KEY")?.trim()||"";
  if(!secret)return respond(503,{ok:false,code:"PIN_STORAGE_NOT_CONFIGURED"});
  if(m.role!=="owner")return respond(403,{ok:false,code:"RECEIVER_REQUIRED"});
  const raw=await bounded(req.body,1024);
  const input=JSON.parse(new TextDecoder().decode(raw));
  const entry=String(input?.entryId||"");
  if(!uuid.test(entry))return respond(400,{ok:false,code:"INVALID_ENTRY"});
  // Also check REDLINE's existing authenticated read access; SQL independently
  // verifies owner, sender, stored rating, removal status and board membership.
  const visible=await db.from("corp_private_photo_entries").select("id").eq("id",entry).maybeSingle();
  if(visible.error||visible.data?.id!==entry)return respond(403,{ok:false,code:"ENTRY_DENIED"});
  const rpc=async(action:string,extra:Record<string,unknown>={})=>{
   const r=await admin.rpc("bc_pin_rating_import",{p_actor:actor,p_entry:entry,p_action:action,...extra});
   if(r.error||!r.data)throw Error("IMPORT_DENIED");return r.data;
  };
  const result=await rpc("lookup");
  const safe=(value:Record<string,unknown>)=>respond(200,{ok:true,status:value.status,...(value.status==="saved"?{pinId:value.pinId,boardId:value.boardId,reused:value.reused}:{})});
  if(result.status!=="source")return safe(result);
  if(typeof result.path!=="string"||!/^redline\/v1\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|heic|heif)$/i.test(result.path))throw Error("INVALID_SOURCE");
  const source=await fetch("https://la.storage.bunnycdn.com/blackcell-media-vault/"+result.path,{headers:{AccessKey:secret},redirect:"error",signal:AbortSignal.timeout(30000)});
  if(!source.ok){await source.body?.cancel();return respond(502,{ok:false,code:"REDLINE_SOURCE_UNAVAILABLE"})}
  const bytes=await bounded(source.body,max);
  if(!magic(bytes,result.mime))return respond(415,{ok:false,code:"INVALID_SOURCE_PHOTO"});
  const lease=crypto.randomUUID();
  const s=await rpc("reserve",{p_bytes:bytes.length,p_key:hex(crypto.getRandomValues(new Uint8Array(32))),p_lease:lease});
  if(s.status!=="reserved")return safe(s);
  if(!uuid.test(s.id)||!uuid.test(s.boardId))throw Error("INVALID_RESERVATION");
  const key=await crypto.subtle.importKey("raw",unhex(s.key),{name:"AES-GCM"},false,["encrypt"]);
  const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(s.id)},key,bytes));
  const packed=new Uint8Array(12+cipher.length);packed.set(iv);packed.set(cipher,12);
  const write=await storage(s.id,secret,"PUT",packed);await write.body?.cancel();
  if(!write.ok)return respond(502,{ok:false,code:"PIN_STORAGE_WRITE_FAILED"});
  const read=await storage(s.id,secret,"GET");if(!read.ok){await read.body?.cancel();return respond(502,{ok:false,code:"PIN_STORAGE_VERIFY_FAILED"})}
  const stored=await bounded(read.body,packed.length);
  if(stored.length!==packed.length||!stored.every((v,i)=>v===packed[i]))return respond(502,{ok:false,code:"PIN_STORAGE_VERIFY_FAILED"});
  return safe(await rpc("finish",{p_lease:lease}));
 }catch{return respond(503,{ok:false,code:"PIN_IMPORT_NOT_COMPLETED"})}
});

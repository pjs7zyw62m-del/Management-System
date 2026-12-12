import {createClient} from "npm:@supabase/supabase-js@2.119.0";

// PIN original-media staging endpoint. Do not deploy before security and storage tests.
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
  const action=new URL(req.url).searchParams.get("action"),board=req.headers.get("x-pin-board")||"";
  if(!uuid.test(board))return respond(400,{ok:false,code:"INVALID_BOARD"});
  if(action==="send"){
   const pin=req.headers.get("x-pin-id")||"",requestId=req.headers.get("x-pin-request")||"";
   if(!uuid.test(pin)||!uuid.test(requestId))return respond(400,{ok:false,code:"INVALID_SEND_REQUEST"});
   const args={p_actor:actor,p_board:board,p_pin:pin,p_request:requestId};
   const reservation=await admin.rpc("bc_pin_begin_send",args),s=reservation.data;
   if(reservation.error||!s)return respond(403,{ok:false,code:"PIN_SEND_DENIED"});
   if(s.status!=="reserved"){
    if(!["sent","pending","room_required","paused","sender_required"].includes(s.status))
     return respond(503,{ok:false,code:"PIN_SEND_UNCONFIRMED"});
    return respond(200,{ok:true,status:s.status,...(s.status==="sent"?{entryId:s.entryId}:{})});
   }
   const ext:Record<string,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/heic":"heic","image/heif":"heif"};
   const size=Number(s.bytes);
   if(!uuid.test(s.roomId)||!uuid.test(s.entryId)||!uuid.test(s.objectId)||!ext[s.mime]||
    !Number.isSafeInteger(size)||size<1||size>max||s.path!=="redline/v1/"+s.roomId+"/"+actor+"/"+s.entryId+"."+ext[s.mime])
    throw Error("INVALID_DELIVERY_RESERVATION");
   const current=async()=>{
    const [room,boardAccess]=await Promise.all([
     db.from("corp_private_photo_rooms").select("id,member_id,active,photo_sending_paused").eq("id",s.roomId).maybeSingle(),
     admin.rpc("bc_pin_read_original",{p_actor:actor,p_board:board,p_pin:pin})
    ]);
    return !room.error&&room.data?.member_id===actor&&room.data?.active===true&&room.data?.photo_sending_paused===false&&
     !boardAccess.error&&boardAccess.data?.id===s.objectId;
   };
   if(!await current())return respond(409,{ok:false,code:"SEND_PERMISSION_CHANGED"});
   const original=await storage(s.objectId,secret,"GET");
   if(!original.ok){await original.body?.cancel();return respond(502,{ok:false,code:"PIN_ORIGINAL_UNAVAILABLE"})}
   const packed=await bounded(original.body,size+28);
   if(packed.length!==size+28)throw Error("INVALID_ORIGINAL_SIZE");
   const key=await crypto.subtle.importKey("raw",unhex(s.key),{name:"AES-GCM"},false,["decrypt"]);
   const clear=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:packed.subarray(0,12),additionalData:aad(s.objectId)},key,packed.subarray(12)));
   if(clear.length!==size||!magic(clear,s.mime))throw Error("INVALID_ORIGINAL");
   if(!await current())return respond(409,{ok:false,code:"SEND_PERMISSION_CHANGED"});
   const target="https://la.storage.bunnycdn.com/blackcell-media-vault/"+s.path;
   const saved=await fetch(target,{method:"PUT",headers:{AccessKey:secret,"Content-Type":s.mime},body:clear,redirect:"error",signal:AbortSignal.timeout(30000)});
   await saved.body?.cancel();
   if(saved.status!==201)return respond(502,{ok:false,code:"REDLINE_TRANSFER_UNCONFIRMED"});
   if(!await current())return respond(409,{ok:false,code:"SEND_PERMISSION_CHANGED"});
   // Use the authenticated sender client, not the service role, to preserve
   // the existing REDLINE insert RLS and pending-price workflow.
   const entry=await db.from("corp_private_photo_entries").insert({
    id:s.entryId,room_id:s.roomId,uploaded_by:actor,image_path:s.path,
    decision_status:"pending",file_name:String(s.name).slice(0,180),caption:""
   }).select("id").single();
   if(entry.error||entry.data?.id!==s.entryId)return respond(503,{ok:false,code:"REDLINE_ENTRY_UNCONFIRMED"});
   const confirm=await admin.rpc("bc_pin_confirm_send",args);
   if(confirm.error||confirm.data?.status!=="sent"||confirm.data?.entryId!==s.entryId)
    return respond(503,{ok:false,code:"REDLINE_RECEIPT_UNCONFIRMED"});
   return respond(200,{ok:true,status:"sent",entryId:s.entryId});
  }
  if(action==="upload"){
   // Check membership before accepting large bodies. Repeat in reservation and finish.
   const allowed=await admin.rpc("bc_pin_board_gateway",{p_actor:actor,p_action:"boards",p_board:null,p_peer:null,p_title:null,p_accept:null});
   if(allowed.error||!Array.isArray(allowed.data)||!allowed.data.some(b=>b.id===board&&b.status==="accepted"))
    return respond(403,{ok:false,code:"BOARD_DENIED"});
   const mime=req.headers.get("content-type")||"";
   if(!["image/jpeg","image/png","image/webp","image/heic","image/heif"].includes(mime))return respond(415,{ok:false,code:"UNSUPPORTED_PHOTO"});
   let name:string;try{name=decodeURIComponent(req.headers.get("x-pin-name")||"").trim()}catch{return respond(400,{ok:false,code:"INVALID_NAME"})}
   if(!name||name.length>180||/[\u0000-\u001f\u007f]/.test(name))return respond(400,{ok:false,code:"INVALID_NAME"});
   let bytes;try{bytes=await bounded(req.body,max)}catch{return respond(413,{ok:false,code:"INVALID_PHOTO_SIZE"})}
   if(!magic(bytes,mime))return respond(415,{ok:false,code:"INVALID_PHOTO"});
   const keyBytes=crypto.getRandomValues(new Uint8Array(32));
   const reserve=await admin.rpc("bc_pin_reserve_upload",{p_actor:actor,p_board:board,p_name:name,p_mime:mime,p_bytes:bytes.length,p_key:hex(keyBytes)});
   if(reserve.error||typeof reserve.data!=="string"||!uuid.test(reserve.data))return respond(403,{ok:false,code:"RESERVATION_DENIED"});
   const id=reserve.data,key=await crypto.subtle.importKey("raw",keyBytes,{name:"AES-GCM"},false,["encrypt"]);
   const iv=crypto.getRandomValues(new Uint8Array(12)), encrypted=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(id)},key,bytes));
   const packed=new Uint8Array(iv.length+encrypted.length);packed.set(iv);packed.set(encrypted,iv.length);
   const put=await storage(id,secret,"PUT",packed);await put.body?.cancel();
   if(!put.ok)return respond(502,{ok:false,code:"STORAGE_WRITE_UNCONFIRMED"});
   const read=await storage(id,secret,"GET");if(!read.ok){await read.body?.cancel();return respond(502,{ok:false,code:"STORAGE_VERIFY_FAILED"})}
   const stored=await bounded(read.body,packed.length);
   if(stored.length!==packed.length||!stored.every((v,i)=>v===packed[i]))return respond(502,{ok:false,code:"STORAGE_VERIFY_FAILED"});
   const finish=await admin.rpc("bc_pin_finish_upload",{p_actor:actor,p_board:board,p_upload:id});
   // Never delete on ambiguous outcome; a reconciliation job is required.
   if(finish.error||typeof finish.data!=="string"||!uuid.test(finish.data))return respond(503,{ok:false,code:"PIN_SAVE_UNCONFIRMED"});
   return respond(200,{ok:true,pinId:finish.data});
  }
  if(action==="thumbnail"||action==="write-thumbnail"){
   const pin=req.headers.get("x-pin-id")||"",write=action==="write-thumbnail";
   if(!uuid.test(pin))return respond(400,{ok:false,code:"INVALID_PIN"});
   const lookup=()=>admin.rpc("bc_pin_thumbnail_access",{p_actor:actor,p_board:board,p_pin:pin,p_write:write});
   const record=await lookup(),m=record.data;
   if(record.error||!m||!uuid.test(m.id)||typeof m.key!=="string")return respond(403,{ok:false,code:"PIN_DENIED"});
   const maxThumb=262144,thumbAad=encoder.encode("blackcell-pin-thumbnail-v1:"+m.id);
   const key=await crypto.subtle.importKey("raw",unhex(m.key),{name:"AES-GCM"},false,write?["encrypt"]:["decrypt"]);
   const request=(method:"GET"|"PUT",body?:Uint8Array)=>fetch(root+m.id+".thumb.bin",{
    method,headers:{AccessKey:secret,"Content-Type":"application/octet-stream"},
    ...(body?{body}:{}),redirect:"error",signal:AbortSignal.timeout(15000)});
   if(write){
    if(req.headers.get("content-type")!=="image/jpeg")return respond(415,{ok:false,code:"INVALID_THUMBNAIL"});
    let bytes;try{bytes=await bounded(req.body,maxThumb)}catch{return respond(413,{ok:false,code:"THUMBNAIL_TOO_LARGE"})}
    if(!magic(bytes,"image/jpeg"))return respond(415,{ok:false,code:"INVALID_THUMBNAIL"});
    // Accept only bounded JPEG dimensions, rejecting malformed segment lengths.
    let width=0,height=0,i=2;
    while(i+3<bytes.length){
     if(bytes[i++]!==255)break;
     while(bytes[i]===255)i++;
     const marker=bytes[i++];if(marker===0xda||marker===0xd9)break;
     if(i+1>=bytes.length)break;
     const n=(bytes[i]<<8)|bytes[i+1];if(n<2||i+n>bytes.length)break;
     if(marker===0xc0||marker===0xc1||marker===0xc2){
      if(n<8)break;height=(bytes[i+3]<<8)|bytes[i+4];width=(bytes[i+5]<<8)|bytes[i+6];break;
     }
     i+=n;
    }
    if(width<1||height<1||width>480||height>480)return respond(415,{ok:false,code:"INVALID_THUMBNAIL_DIMENSIONS"});
    const final=await lookup();if(final.error||final.data?.id!==m.id)return respond(403,{ok:false,code:"PIN_DENIED"});
    const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:thumbAad},key,bytes));
    const packed=new Uint8Array(12+cipher.length);packed.set(iv);packed.set(cipher,12);
    const put=await request("PUT",packed);await put.body?.cancel();
    if(!put.ok)return respond(502,{ok:false,code:"THUMBNAIL_WRITE_FAILED"});
    return respond(200,{ok:true});
   }
   const response=await request("GET");
   if(!response.ok){await response.body?.cancel();return respond(response.status===404?404:502,{ok:false,code:"THUMBNAIL_UNAVAILABLE"})}
   const packed=await bounded(response.body,maxThumb+28);if(packed.length<=28)throw Error("INVALID_THUMBNAIL");
   const clear=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:packed.subarray(0,12),additionalData:thumbAad},key,packed.subarray(12)));
   if(!magic(clear,"image/jpeg"))throw Error("INVALID_THUMBNAIL");
   const final=await lookup();if(final.error||final.data?.id!==m.id)return respond(403,{ok:false,code:"PIN_DENIED"});
   return new Response(clear,{headers:{...headers,"Content-Type":"image/jpeg","Content-Length":String(clear.length)}});
  }
  if(action==="read"){
   const pin=req.headers.get("x-pin-id")||"";if(!uuid.test(pin))return respond(400,{ok:false,code:"INVALID_PIN"});
   const lookup=()=>admin.rpc("bc_pin_read_original",{p_actor:actor,p_board:board,p_pin:pin});
   const record=await lookup(),m=record.data;
   if(record.error||!m||!uuid.test(m.id)||typeof m.key!=="string")return respond(403,{ok:false,code:"PIN_DENIED"});
   const size=Number(m.bytes);if(!Number.isSafeInteger(size)||size<1||size>max)throw Error("INVALID_SIZE");
   const res=await storage(m.id,secret,"GET");if(!res.ok){await res.body?.cancel();return respond(502,{ok:false,code:"PHOTO_UNAVAILABLE"})}
   const packed=await bounded(res.body,size+28);if(packed.length!==size+28)throw Error("INVALID_SIZE");
   const key=await crypto.subtle.importKey("raw",unhex(m.key),{name:"AES-GCM"},false,["decrypt"]);
   const clear=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:packed.subarray(0,12),additionalData:aad(m.id)},key,packed.subarray(12)));
   if(clear.length!==size||!magic(clear,m.mime))throw Error("INVALID_PHOTO");
   const final=await lookup();if(final.error||final.data?.id!==m.id)return respond(403,{ok:false,code:"PIN_DENIED"});
   return new Response(clear,{headers:{...headers,"Content-Type":m.mime,"Content-Length":String(size)}});
  }
  return respond(400,{ok:false,code:"ACTION_UNAVAILABLE"});
 }catch{return respond(503,{ok:false,code:"PIN_REQUEST_NOT_COMPLETED"})}
});

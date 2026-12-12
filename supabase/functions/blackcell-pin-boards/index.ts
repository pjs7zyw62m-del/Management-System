import {createClient} from "npm:@supabase/supabase-js@2.119.0";

// Board-only staging endpoint. Do not enable in production yet.
// No access to Bunny objects, keys, photo bytes or REDLINE entries.
const origins=new Set(["https://blackcellcorp.com","https://www.blackcellcorp.com","https://pjs7zyw62m-del.github.io"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
Deno.serve(async req=>{
 const origin=req.headers.get("origin")||"";
 const headers={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://blackcellcorp.com",
 "Access-Control-Allow-Methods":"POST,OPTIONS","Access-Control-Allow-Headers":"authorization,apikey,content-type",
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
  const reader=req.body?.getReader();if(!reader)return respond(400,{ok:false,code:"BODY_REQUIRED"});
  const decoder=new TextDecoder();let size=0,raw="";
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
   if(size>8192){await reader.cancel();return respond(413,{ok:false,code:"BODY_TOO_LARGE"});}
   raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock()}
  let body;try{body=JSON.parse(raw)}catch{return respond(400,{ok:false,code:"INVALID_JSON"})}
  if(!body||typeof body!=="object"||Array.isArray(body))return respond(400,{ok:false,code:"INVALID_JSON"});
  const {action,boardId,peerId,title,accept,pinId,value,filter,cursor,limit}=body;
  if(["peers","route","request","cancel"].includes(action)){
   if(action!=="peers"&&(typeof boardId!=="string"||!uuid.test(boardId)))return respond(400,{ok:false,code:"INVALID_BOARD"});
   const result=await admin.rpc("bc_pin_room_route",{p_actor:actor,p_action:action,p_board:action==="peers"?null:boardId});
   if(result.error)return respond(result.error.code==="42501"?403:503,{ok:false,code:"PIN_ROUTE_UNAVAILABLE"});
   return respond(200,{ok:true,data:result.data});
  }
  if(action==="pins"||action==="favorite"){
   if(typeof boardId!=="string"||!uuid.test(boardId))return respond(400,{ok:false,code:"INVALID_BOARD"});
   let result;
   if(action==="pins"){
    if(!["all","favorites","sent","unsent"].includes(filter)||!Number.isInteger(limit)||limit<1||limit>48||
      (cursor!=null&&(typeof cursor!=="object"||typeof cursor.time!=="string"||cursor.time.length>50||
      !Number.isFinite(Date.parse(cursor.time))||typeof cursor.id!=="string"||!uuid.test(cursor.id))))
      return respond(400,{ok:false,code:"INVALID_PAGE"});
    result=await admin.rpc("bc_pin_gallery",{p_actor:actor,p_board:boardId,p_filter:filter,p_before_time:cursor?.time??null,p_before_id:cursor?.id??null,p_limit:limit});
   }else{
    if(typeof pinId!=="string"||!uuid.test(pinId)||typeof value!=="boolean")return respond(400,{ok:false,code:"INVALID_FAVORITE"});
    result=await admin.rpc("bc_pin_set_favorite",{p_actor:actor,p_board:boardId,p_pin:pinId,p_value:value});
   }
   if(result.error)return respond(result.error.code==="42501"?403:503,{ok:false,code:"PIN_REQUEST_NOT_COMPLETED"});
   return respond(200,{ok:true,data:result.data});
  }
  if(!["boards","invite","respond","revoke"].includes(action))return respond(400,{ok:false,code:"ACTION_UNAVAILABLE"});
  if(action==="invite"&&(typeof peerId!=="string"||!uuid.test(peerId)||typeof title!=="string"||!title.trim()||title.trim().length>100))
   return respond(400,{ok:false,code:"INVALID_INVITATION"});
  if((action==="respond"||action==="revoke")&&(typeof boardId!=="string"||!uuid.test(boardId)))
   return respond(400,{ok:false,code:"INVALID_BOARD"});
  if(action==="respond"&&typeof accept!=="boolean")return respond(400,{ok:false,code:"INVALID_RESPONSE"});
  const r=await admin.rpc("bc_pin_board_gateway",{p_actor:actor,p_action:action,
   p_board:action==="respond"||action==="revoke"?boardId:null,p_peer:action==="invite"?peerId:null,
   p_title:action==="invite"?title.trim():null,p_accept:action==="respond"?accept:null});
  if(r.error)return respond(r.error.code==="42501"?403:r.error.code==="22023"?400:503,{ok:false,code:"PIN_REQUEST_NOT_COMPLETED"});
  return respond(200,{ok:true,data:r.data});
 }catch{return respond(503,{ok:false,code:"PIN_REQUEST_NOT_COMPLETED"})}
});

// BLACKCELL staging-only corporate identity diagnostics. No access grants.
async function corporateAuthFetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin");
 const allowed=["https://blackcellcorp.com","https://www.blackcellcorp.com"];
 const headers={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
 if(allowed.includes(origin)){headers["Access-Control-Allow-Origin"]=origin;headers["Access-Control-Allow-Headers"]="Authorization";headers["Access-Control-Allow-Methods"]="GET, OPTIONS";}
 const respond=(data,status=200)=>new Response(JSON.stringify({gateway:"blackcell-corporate-auth",version:7,mode:"staging",production_cutover:false,access_granted:false,...data},null,2),{status,headers});
 if(origin&&!allowed.includes(origin))return respond({ok:false},403);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(request.method!=="GET")return respond({ok:false},405);
 if(url.pathname==="/")return respond({ok:true,diagnostic:"ready"});
 if(url.pathname!=="/verify")return respond({ok:false},404);
 const token=request.headers.get("Authorization");
 if(!token?.startsWith("Bearer "))return respond({ok:false,error:"Authentication required"},401);
 let stage="configuration";
 const flags={};
 const fail=async(response)=>{let code;try{const payload=await response.json();if(typeof payload?.code==="string"&&/^[A-Z0-9_]{3,30}$/.test(payload.code))code=payload.code;}catch{}return respond({ok:false,stage,...flags,upstream_status:response.status,...(code?{upstream_code:code}:{})},stage==="supabase_identity_request"&&[401,403].includes(response.status)?401:503)};
 try{
 const base=String(env.SUPABASE_URL||"").trim().replace(/\/+$/,"");
 const key=String(env.SUPABASE_PUBLISHABLE_KEY||"").trim();
 if(base!=="https://eeddazzwqokqlzvzjlxz.supabase.co"||!key||!env.CORPORATE_DB)throw new Error("Configuration invalid");
 const upstream={apikey:key,Authorization:token,Accept:"application/json","Cache-Control":"no-store"};
 const get=(path,extra={})=>fetch(base+path,{headers:{...upstream,...extra},redirect:"manual",signal:AbortSignal.timeout(15000),cf:{cacheEverything:false,cacheTtl:-1}});
 stage="supabase_identity_request";
 const auth=await get("/auth/v1/user");
 if(!auth.ok)return await fail(auth);
 stage="identity_response";
 const user=await auth.json();
 if(typeof user?.id!=="string"||!/^[0-9a-f-]{36}$/i.test(user.id))return respond({ok:false,stage},401);
 flags.identity_verified=true;
 stage="cloudflare_membership";
 const member=await env.CORPORATE_DB.prepare("SELECT user_id, role, active, clearance_level, can_chat, access_scope FROM corp_access_members WHERE user_id = ?").bind(user.id).first();
 flags.d1_membership_found=Boolean(member);
 stage="supabase_membership_request";
 const query=new URLSearchParams({select:"user_id,role,active,clearance_level,can_chat,access_scope",user_id:"eq."+user.id,active:"eq.true",limit:"2"});
 const live=await get("/rest/v1/corp_access_members?"+query.toString(),{"Accept-Profile":"public"});
 if(!live.ok)return await fail(live);
 stage="membership_comparison";
 const rows=await live.json();
 if(!Array.isArray(rows)||rows.length>1)throw new Error("Unexpected membership response");
 const current=rows[0];
 flags.supabase_membership_found=Boolean(current);
 const matches=Boolean(member&&current&&Number(member.active)===1&&current.active===true&&member.user_id===current.user_id&&member.role===current.role&&Number(member.clearance_level)===current.clearance_level&&Boolean(Number(member.can_chat))===current.can_chat&&member.access_scope===current.access_scope);
 return respond({ok:matches,...flags,permissions_match:matches},matches?200:403);
 }catch(error){return respond({ok:false,stage,...flags,error_type:error.name,error:"Verification stage failed"},503);}
}
export default {fetch: corporateAuthFetch};

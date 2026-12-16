import {createClient} from "npm:@supabase/supabase-js@2.119.0";
const origins=new Set(["https://blackcellcorp.com","https://www.blackcellcorp.com","https://pjs7zyw62m-del.github.io","https://race.blackcellcorp.com"]);
const deadline=Date.parse("2027-01-02T00:00:00-08:00"),hex=(a:Uint8Array)=>Array.from(a,x=>x.toString(16).padStart(2,"0")).join("");
const hash=async(t:string)=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t))));
const uuid=(x:unknown)=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);

// BLACKCELL_RACE_BUNNY_V2
const raceOwner="b6e07766-e7c6-4a28-a140-84297df1d785";
const raceFiles: Record<string,string>={
 intro:"BLACKCELL-Rivalry-Final.mp4",
 combined:"BLACKCELL-Combined-Profile-Artwork.jpg",
 coryn:"BLACKCELL-Coryn-Portrait.jpg",
 levonne:"BLACKCELL-Levonne-Portrait.jpg"
};
const raceEndpoint="https://api.blackcellcorp.com/functions/v1/blackcell-work-challenge-guest";
const raceEncoder=new TextEncoder();

async function raceKey(){
 return crypto.subtle.importKey(
 "raw",raceEncoder.encode("blackcell-race-media-v2:"+Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")),
 {name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
}

async function raceLink(asset:string,invitation:string){
 const exp=Math.floor(Date.now()/1000)+900;
 const sig=hex(new Uint8Array(await crypto.subtle.sign(
 "HMAC",await raceKey(),
 raceEncoder.encode(`${invitation}:${asset}:${exp}`))));
 return raceEndpoint+"?"+new URLSearchParams({
 media:asset,exp:String(exp),sig
 });
}

async function raceRead(req:Request,headers:Record<string,string>){
 const q=new URL(req.url).searchParams;
 const asset=q.get("media")||"";
 const exp=q.get("exp")||"";
 const sig=q.get("sig")||"";
 const deny=()=>new Response(null,{status:403,headers});

 if(!Object.hasOwn(raceFiles,asset)||
 !/^[a-f0-9]{64}$/.test(sig)||
 !/^\d+$/.test(exp))return deny();

 const now=Math.floor(Date.now()/1000);
 if(Number(exp)<now||Number(exp)>now+900)return deny();

 const db=createClient(
 Deno.env.get("SUPABASE_URL")!,
 Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
 {auth:{persistSession:false}});

 const link=await db.from("blackcell_work_guest_links")
 .select("token_hash").eq("user_id",raceOwner).maybeSingle();

 if(link.error||!link.data?.token_hash)return deny();

 const valid=await crypto.subtle.verify(
 "HMAC",await raceKey(),
 Uint8Array.from(sig.match(/../g)!,x=>parseInt(x,16)),
 raceEncoder.encode(`${link.data.token_hash}:${asset}:${exp}`));

 if(!valid)return deny();

 const upstreamHeaders:Record<string,string>={
 AccessKey:Deno.env.get("BLACKCELL_BUNNY_STORAGE_ACCESS_KEY")!
 };

 const range=req.headers.get("range");
 if(range){
 if(!/^bytes=\d*-\d*$/.test(range))return deny();
 upstreamHeaders.Range=range;
 }

 const upstream=await fetch(
 "https://la.storage.bunnycdn.com/blackcell-media-vault/blackcell-race/"+raceFiles[asset],
 {headers:upstreamHeaders,redirect:"error"});

 if(!upstream.ok&&upstream.status!==416)
 return new Response(null,{status:502,headers});

 const out=new Headers(headers);
 out.set("Content-Type",asset==="intro"?"video/mp4":"image/jpeg");
 out.set("Cache-Control","private, no-store");
 out.set("Referrer-Policy","no-referrer");
 out.set("Access-Control-Expose-Headers","Content-Length,Content-Range,Accept-Ranges");

 for(const name of ["Content-Length","Content-Range","Accept-Ranges"]){
 const value=upstream.headers.get(name);
 if(value)out.set(name,value);
 }

 return new Response(upstream.body,{
 status:upstream.status,headers:out
 });
}

// Public spectator data is an explicit allowlist, never the raw competition payload.
type PublicRaceDriver={name:string;number:string;minutes:number;entryCount:number|null;averageMinutes:number|null;longestMinutes:number|null};
type PublicRaceSnapshot={ok:true;role:"spectator";serverNow:string;deadline:string;closed:boolean;drivers:PublicRaceDriver[]};
let publicRaceCache:{expires:number;data:PublicRaceSnapshot}|null=null;
let publicRacePending:Promise<PublicRaceSnapshot>|null=null;
async function publicRaceSnapshot(db:ReturnType<typeof createClient>):Promise<PublicRaceSnapshot>{
 if(publicRaceCache&&publicRaceCache.expires>Date.now())return publicRaceCache.data;
 if(publicRacePending)return publicRacePending;
 const task=(async()=>{
  const link=await db.from("blackcell_work_guest_links").select("token_hash").eq("user_id",raceOwner).maybeSingle();
  if(link.error||!link.data?.token_hash)throw Error("Public standings unavailable");
  const view=await db.rpc("blackcell_work_guest_access_v2",{p_hash:link.data.token_hash,p_action:"view",p_date:null,p_minutes:null,p_break:0,p_id:null,p_person:"friend"});
  if(view.error||!view.data)throw Error("Public standings unavailable");
  const summary=view.data;
  const safeNumber=(value:unknown):number|null=>{if(value===null||value===undefined||value==="")return null;const n=Number(value);return Number.isFinite(n)&&n>=0?n:null};
  const driver=(name:string,number:string,minutes:unknown,person:string):PublicRaceDriver=>{
   const total=safeNumber(minutes);if(total===null)throw Error("Public totals unavailable");
   const stats=summary.profiles?.[person]||{};
   return {name,number,minutes:total,entryCount:safeNumber(stats.entryCount),averageMinutes:safeNumber(stats.averageMinutes),longestMinutes:safeNumber(stats.longestMinutes)};
  };
  const data:PublicRaceSnapshot={ok:true,role:"spectator",serverNow:new Date().toISOString(),deadline:new Date(deadline).toISOString(),closed:summary.closed===true||Date.now()>=deadline,drivers:[driver("Levonne","01",summary.meMinutes,"me"),driver("Coryn","07",summary.friendMinutes,"friend")]};
  publicRaceCache={expires:Date.now()+20000,data};return data;
 })();publicRacePending=task;try{return await task}finally{if(publicRacePending===task)publicRacePending=null}
}

Deno.serve(async req=>{
 const origin=req.headers.get("origin")||"";
 const headers={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://blackcellcorp.com","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"authorization,apikey,content-type,range","Cache-Control":"no-store, private","Vary":"Origin","Content-Type":"application/json","X-Content-Type-Options":"nosniff"};
 const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers}),fail=(error:string,status=400)=>send({ok:false,error},status);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});

 if(req.method==="GET"){
 if(origin&&!origins.has(origin))return fail("Not allowed.",403);
 try{return await raceRead(req,headers)}
 catch{return fail("Media unavailable.",502)}
 }
 if(req.method!=="POST"||(origin&&!origins.has(origin)))return fail("Not allowed.",403);
 try{
 const raw=await req.text();if(raw.length>402000)return fail("Request too large.",413);
 const b=JSON.parse(raw);if(raw.length>4096&&b.action!=="replace_artwork")return fail("Request too large.",413);const url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,pub=Deno.env.get("SUPABASE_ANON_KEY")!;
 const opt={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}},db=createClient(url,key,opt);
 // No account or fan pass is required for the limited public spectator snapshot.
 if(b.action==="public_race_view"){
  if(Object.keys(b).some(k=>k!=="action"))return fail("Invalid spectator request.",400);
  try{return send(await publicRaceSnapshot(db))}catch{return fail("Live standings are temporarily unavailable.",503)}
 }
 // Individual racer accounts use existing Supabase Auth; no signup or corporate membership is granted here.
 if(["racer_login","racer_view","racer_add","racer_edit","racer_delete"].includes(b.action)){
  const userClient=createClient(url,pub,opt);
  let session:string|undefined,userId:string|undefined;
  if(b.action==="racer_login"){
   if(typeof b.email!=="string"||b.email.length>254||!b.email.includes("@")||typeof b.password!=="string"||b.password.length<1||b.password.length>1024)return fail("Invalid sign-in.",400);
   const login=await userClient.auth.signInWithPassword({email:b.email.trim(),password:b.password});
   if(login.error||!login.data.session||!login.data.user)return fail("Unable to sign in with those credentials.",401);
   userId=login.data.user.id;session=login.data.session.access_token;
  }else{
   if(typeof b.racerSession!=="string"||b.racerSession.length>3500)return fail("Sign in required.",401);
   const auth=await userClient.auth.getUser(b.racerSession);
   if(auth.error||!auth.data.user)return fail("Sign in required.",401);
   userId=auth.data.user.id;
  }
  const corynId=Deno.env.get("BLACKCELL_RACING_CORYN_USER_ID")||"";
  const person=userId===raceOwner?"me":uuid(corynId)&&corynId!==raceOwner&&userId===corynId?"friend":null;
  if(!person)return fail("This account is not registered as an official racer.",403);
  const link=await db.from("blackcell_work_guest_links").select("token_hash").eq("user_id",raceOwner).maybeSingle();
  if(link.error||!link.data?.token_hash)return fail("Race records are unavailable.",503);
  // Only authenticated, assigned racers may request the private homepage introduction.
  if(b.action==="racer_login"&&b.introOnly===true){
   return send({ok:true,role:"racer",introUrl:await raceLink("intro",link.data.token_hash)});
  }
  const isAdd=b.action==="racer_add";
  if(isAdd){
   if(Date.now()>=deadline)return fail("Competition is closed.",409);
   if(!uuid(b.id)||typeof b.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isInteger(b.minutes)||b.minutes<1||!Number.isInteger(b.breakMinutes)||b.breakMinutes<0||b.minutes+b.breakMinutes>1440)return fail("Enter valid work hours and date.");
   if(b.person!==undefined&&b.person!==person)return fail("You may only submit your own hours.",403);
   const saved=await db.rpc("blackcell_work_guest_access_v2",{p_hash:link.data.token_hash,p_action:"add",p_date:b.date,p_minutes:b.minutes,p_break:b.breakMinutes,p_id:b.id,p_person:person});
   if(saved.error)return fail("Unable to save the shift. Refresh your log before retrying.",400);
  }
  if(b.action==="racer_edit"||b.action==="racer_delete"){
   if(Date.now()>=deadline)return fail("Competition is closed.",409);
   if(!uuid(b.id)|| (b.person!==undefined&&b.person!==person))return fail("Invalid entry correction.",400);
   const edit=b.action==="racer_edit";
   if(edit&&(typeof b.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isInteger(b.minutes)||b.minutes<1||!Number.isInteger(b.breakMinutes)||b.breakMinutes<0||b.minutes+b.breakMinutes>1440))return fail("Enter valid work hours and date.");
   const corrected=await db.rpc("blackcell_racer_correct_entry",{p_hash:link.data.token_hash,p_action:edit?"edit":"delete",p_id:b.id,p_person:person,p_date:edit?b.date:null,p_minutes:edit?b.minutes:null,p_break:edit?b.breakMinutes:0});
   if(corrected.error)return fail("Unable to correct this entry. Only your editable shifts can be changed before the deadline. Refresh and retry.",400);
  }
  const view=await db.rpc("blackcell_work_guest_access_v2",{p_hash:link.data.token_hash,p_action:"view",p_date:null,p_minutes:null,p_break:0,p_id:null,p_person:person});
  if(view.error||!view.data)return fail("Race records are unavailable.",503);
  const summary=view.data;
  if(!Array.isArray(summary.entries)||typeof summary.today!=="string"||!Number.isFinite(Number(summary.meMinutes))||!Number.isFinite(Number(summary.friendMinutes)))return fail("Race records are unavailable.",503);
  const racerPortraits=await Promise.all(["levonne","coryn"].map(asset=>raceLink(asset,link.data.token_hash))).then(([levonne,coryn])=>({levonne,coryn})).catch(()=>null);
  return send({ok:true,role:"racer",person,name:person==="me"?"Levonne":"Coryn",number:person==="me"?"01":"07",portraits:racerPortraits,today:summary.today,closed:summary.closed===true||Date.now()>=deadline,drivers:[{name:"Levonne",number:"01",minutes:Number(summary.meMinutes)},{name:"Coryn",number:"07",minutes:Number(summary.friendMinutes)}],entries:summary.entries.filter((e:Record<string,unknown>)=>e.person===person).map((e:Record<string,unknown>)=>({id:uuid(e.id)?e.id:null,editable:e.editable===true&&uuid(e.id),date:e.date,minutes:e.minutes,breakMinutes:e.breakMinutes})),...(session?{session}:{})});
 }
 // Fan passes are separate, high-entropy credentials. They are never accepted by racer actions.
 if(b.action==="fan_view"){
  if(typeof b.fanCode!=="string"||!/^fan_[a-f0-9]{64}$/.test(b.fanCode))return fail("Invalid fan access code.",403);
  const allowed=(Deno.env.get("BLACKCELL_RACING_FAN_TOKEN_HASHES")||"").split(",").map(x=>x.trim()).filter(x=>/^[a-f0-9]{64}$/.test(x));
  if(!allowed.length)return fail("Fan access has not been activated.",503);
  const digest=await hash(b.fanCode);
  let matched=0;
  for(const candidate of allowed){let diff=0;for(let i=0;i<64;i++)diff|=candidate.charCodeAt(i)^digest.charCodeAt(i);matched|=Number(diff===0);}
  if(!matched)return fail("Invalid fan access code.",403);
  const link=await db.from("blackcell_work_guest_links").select("token_hash").eq("user_id",raceOwner).maybeSingle();
  if(link.error||!link.data?.token_hash)return fail("Live standings are unavailable.",503);
  const view=await db.rpc("blackcell_work_guest_access_v2",{p_hash:link.data.token_hash,p_action:"view",p_date:null,p_minutes:null,p_break:0,p_id:null,p_person:"friend"});
  if(view.error||!view.data)return fail("Live standings are unavailable.",503);
  const summary=view.data;
  const me=Number(summary.meMinutes),friend=Number(summary.friendMinutes);
  if(!Number.isFinite(me)||!Number.isFinite(friend)||me<0||friend<0)return fail("Live standings are unavailable.",503);
  return send({ok:true,role:"fan",serverNow:new Date().toISOString(),closed:summary.closed===true||Date.now()>=deadline,deadline:new Date(deadline).toISOString(),drivers:[{name:"Levonne",number:"01",minutes:me},{name:"Coryn",number:"07",minutes:friend}]});
 }
 if(["create_link","revoke_link","link_status","replace_artwork","intro_upload","portrait_upload"].includes(b.action)){
 const jwt=req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];if(!jwt)return fail("Sign in required.",401);
 const userClient=createClient(url,pub,opt),{data,error}=await userClient.auth.getUser(jwt);
 if(error||!data.user)return fail("Sign in required.",401);
 const uid=data.user.id;const member=await db.from("corp_access_members").select("active,access_scope").eq("user_id",uid).maybeSingle();
 if(member.error||!member.data?.active||member.data.access_scope==="ledger_only")return fail("Access denied.",403);
 if(b.action==="portrait_upload"){
 if(!["coryn","levonne","combined"].includes(b.driver)||!Number.isInteger(b.size)||b.size<1000||b.size>1048576)return fail("Choose a driver JPEG under 1 MB.");
 const bucket="blackcell-private-race-portraits";
 let check=await db.storage.getBucket(bucket);
 if(check.error){await db.storage.createBucket(bucket,{public:false,fileSizeLimit:1048576,allowedMimeTypes:["image/jpeg"]});check=await db.storage.getBucket(bucket);}
 if(check.error||!check.data||check.data.public)return fail("Private portrait storage is unavailable.",503);
 const path=uid+"/"+b.driver+".jpg";
 const signed=await db.storage.from(bucket).createSignedUploadUrl(path,{upsert:true});
 if(signed.error||!signed.data)return fail("Could not prepare private portrait upload.",503);
 return send({ok:true,bucket,path,uploadToken:signed.data.token});
 }
 if(b.action==="intro_upload"){
 if(!Number.isInteger(b.size)||b.size<1000||b.size>15728640)return fail("Choose an MP4 video under 15 MB.");
 const bucket="blackcell-private-race-intros";
 let check=await db.storage.getBucket(bucket);
 if(check.error){await db.storage.createBucket(bucket,{public:false,fileSizeLimit:15728640,allowedMimeTypes:["video/mp4"]});check=await db.storage.getBucket(bucket);}
 if(check.error||!check.data||check.data.public)return fail("Private video storage is unavailable.",503);
 const path=uid+"/intro.mp4";
 const signed=await db.storage.from(bucket).createSignedUploadUrl(path,{upsert:true});
 if(signed.error||!signed.data)return fail("Could not prepare private video upload.",503);
 return send({ok:true,bucket,path,uploadToken:signed.data.token});
 }
 if(b.action==="replace_artwork"){
 const pic=b.artwork;
 if(typeof pic!=="string"||pic.length<100||pic.length>400000||!/^[A-Za-z0-9+/]+={0,2}$/.test(pic))return fail("Choose the approved AVIF banner under 300 KB.");
 let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(pic),c=>c.charCodeAt(0))}catch{return fail("Invalid banner.")}
 const four=(at:number)=>String.fromCharCode(...bytes.slice(at,at+4));
 if(four(4)!=="ftyp"||!["avif","avis"].includes(four(8)))return fail("Only AVIF banner files are accepted.");
 let validDimensions=false;const dv=new DataView(bytes.buffer);
 for(let i=4;i<Math.min(bytes.length-16,4096);i++)if(four(i)==="ispe"&&dv.getUint32(i+8)===1254&&dv.getUint32(i+12)===430){validDimensions=true;break}
 if(!validDimensions)return fail("Use the prepared 1254 × 430 banner.");
 const result=await db.from("blackcell_work_race_artwork").update({hero_base64:pic,updated_at:new Date().toISOString()}).eq("user_id",uid).select("user_id").maybeSingle();
 if(result.error||!result.data)return fail("Could not replace existing race artwork.",503);
 return send({ok:true,bytes:bytes.length});
 }
 if(b.action==="link_status"){const x=await db.from("blackcell_work_guest_links").select("created_at").eq("user_id",uid).maybeSingle();if(x.error)return fail("Link unavailable.",503);return send({ok:true,active:!!x.data,closed:Date.now()>=deadline});}
 if(b.action==="revoke_link"){const x=await db.from("blackcell_work_guest_links").delete().eq("user_id",uid);if(x.error)return fail("Could not revoke link.",503);return send({ok:true});}
 const token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,""),x=await db.from("blackcell_work_guest_links").upsert({user_id:uid,token_hash:await hash(token),created_at:new Date().toISOString()},{onConflict:"user_id"});
 if(x.error)return fail("Could not create invitation.",503);
 return send({ok:true,link:"https://blackcellcorp.com/race/#"+token});
 }
 if(typeof b.token!=="string"||!/(?:^[a-f0-9]{64}$|^[A-Za-z0-9_-]{22}$)/.test(b.token)||!["view","add","edit","delete"].includes(b.action))return fail("Invalid invitation.",403);
 const a=b.action;if(a!=="view"&&Date.now()>=deadline)return fail("Competition is closed.",409);
 if(["add","edit","delete"].includes(a)&&!uuid(b.id))return fail("Invalid entry identifier.");
 if(a==="add"||a==="edit"){if(typeof b.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isInteger(b.minutes)||b.minutes<1||!Number.isInteger(b.breakMinutes)||b.breakMinutes<0||b.minutes+b.breakMinutes>1440)return fail("Enter a valid work date and hours.");}
 const tokenHash=await hash(b.token);
 const driverSelection=b.driverSelection===true;
 if(driverSelection&&["add","edit"].includes(a)&&!["me","friend"].includes(b.person))return fail("Select Levonne or Coryn.");
 const args={p_hash:tokenHash,p_action:a,p_date:["add","edit"].includes(a)?b.date:null,p_minutes:["add","edit"].includes(a)?b.minutes:null,p_break:["add","edit"].includes(a)?b.breakMinutes:0,p_id:a==="view"?null:b.id};
 const res=driverSelection?await db.rpc("blackcell_work_guest_access_v2",{...args,p_person:["add","edit"].includes(a)?b.person:"friend"}):await db.rpc("blackcell_work_guest_access",args);
 if(res.error){const msg=res.error.message||"";if(/Invalid or revoked invitation|Invalid invitation/.test(msg))return fail("Invitation invalid or revoked.",403);if(/closed/i.test(msg))return fail("Competition is closed.",409);if(/Daily hours|Invalid work|Entry not found|already submitted|changed|Record limit|Select a valid driver|Driver cannot be changed/i.test(msg))return fail(msg,400);return fail("Unable to load or save. Try refreshing.",503);}
 let artwork:string|null|undefined;
 if(a==="view"&&b.includeArtwork===true){
  artwork=null;
  const link=await db.from("blackcell_work_guest_links").select("user_id").eq("token_hash",tokenHash).maybeSingle();
  if(!link.error&&link.data){
   const pic=await db.from("blackcell_work_race_artwork").select("hero_base64").eq("user_id",link.data.user_id).maybeSingle();
   if(!pic.error&&pic.data)artwork=pic.data.hero_base64;
  }
 }
 let introUrl:string|null|undefined;
 if(a==="view"&&b.includeIntro===true){
  introUrl=null;
  const link=await db.from("blackcell_work_guest_links").select("user_id").eq("token_hash",tokenHash).maybeSingle();
  const ttl=300;
  if(!link.error&&link.data&&ttl>0){
   if(link.data.user_id===raceOwner){introUrl=await raceLink("intro",tokenHash);}else{const signed=await db.storage.from("blackcell-private-race-intros").createSignedUrl(link.data.user_id+"/intro.mp4",ttl);
   if(!signed.error&&signed.data)introUrl=signed.data.signedUrl;}
  }
 }
 let portraits:Record<string,string>|undefined;
 if(a==="view"&&b.includeArtwork===true){
  portraits={};
  const link=await db.from("blackcell_work_guest_links").select("user_id").eq("token_hash",tokenHash).maybeSingle();
  const ttl=300;
  if(!link.error&&link.data&&ttl>0)for(const driver of ["levonne","coryn"]){
   if(link.data.user_id===raceOwner){portraits[driver]=await raceLink(driver,tokenHash);}else{const signed=await db.storage.from("blackcell-private-race-portraits").createSignedUrl(link.data.user_id+"/"+driver+".jpg",ttl);
   if(!signed.error&&signed.data)portraits[driver]=signed.data.signedUrl;}
  }
 }
 let combinedPortraitUrl:string|null|undefined;
 if(a==="view"&&b.includeCombined===true){
  combinedPortraitUrl=null;
  const link=await db.from("blackcell_work_guest_links").select("user_id").eq("token_hash",tokenHash).maybeSingle();
  if(!link.error&&link.data){
   if(link.data.user_id===raceOwner){combinedPortraitUrl=await raceLink("combined",tokenHash);}else{const signed=await db.storage.from("blackcell-private-race-portraits").createSignedUrl(link.data.user_id+"/combined.jpg",300);
   if(!signed.error&&signed.data)combinedPortraitUrl=signed.data.signedUrl;}
  }
 }
 return send({ok:true,...res.data,viewUntil:null,driverSelection,...(combinedPortraitUrl===undefined?{}:{combinedPortraitUrl}),...(artwork===undefined?{}:{artwork}),...(introUrl===undefined?{}:{introUrl}),...(portraits===undefined?{}:{portraits})});
 }catch{return fail("Unable to process request.",400);}
});
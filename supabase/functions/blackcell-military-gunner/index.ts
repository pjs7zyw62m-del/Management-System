import {createClient} from "npm:@supabase/supabase-js@2.80.0";
const GUNNER_GATEWAY="https://api.blackcellcorp.com/gunner-local/v1";
const LOCAL_PROVIDER="Ollama / Mem0 local pilot";
const ALLOWED=new Set(["https://blackcellcorp.com","https://www.blackcellcorp.com","https://pjs7zyw62m-del.github.io"]);
const cut=(x,n=160)=>String(x??"").trim().slice(0,n);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function respond(v,status=200,origin=""){return new Response(JSON.stringify(v),{status,headers:{
 "Content-Type":"application/json","Cache-Control":"no-store",
 "Access-Control-Allow-Origin":ALLOWED.has(origin)?origin:"https://blackcellcorp.com",
 "Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type",
 "Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin"
}})}
async function gunnerRequest(token,payload){
 const res=await fetch(GUNNER_GATEWAY,{
  method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},
  body:JSON.stringify(payload),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000)
 });
 if(!res.ok)return {status:res.status,body:{error:"Local Gunner gateway rejected the request"}};
 const body=await res.json().catch(()=>null);
 if(body?.ok!==true||body.provider!==LOCAL_PROVIDER)
  return {status:502,body:{error:"Unverified local Gunner response"}};
 return {status:200,body};
}
function verifiedJob(job,id=null){
 if(!job||typeof job.id!=="string"||!UUID.test(job.id)||(id&&job.id!==id)||
  !["queued","running","completed","failed"].includes(job.state))throw Error("Invalid local job");
 return job;
}
// The local gateway accepts at most 1000 characters. Preserve the complete
// question, keep bounded owner-authorized context separate from instructions,
// and never include private image bytes.
function contextualQuestion(message,parts){
 const suffix="\nOwner question: "+message;
 const room=1000-suffix.length;
 if(!parts.length)return message;
 const share=Math.floor((room-parts.length+1)/parts.length);
 if(share<120)throw Error("Shorten the question to leave room for verified context");
 const context=parts.map(part=>part.slice(0,share)).join("\n");
 return context+suffix;
}
// Only verified, allowlisted numeric aggregates enter the executive briefing.
async function vostekBrief(token){
 const endpoint="https://api.blackcellcorp.com/uniform-ai/v1";
 async function read(action){
  const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({action}),redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw Error("VOSTEK unavailable");
  const data=await res.json();if(data?.ok!==true)throw Error("VOSTEK unavailable");return data;
 }
 const reports=await read("daily_report_list"),status=await read("status");
 const keys=["comparisons","reference_reviews","validations","inventory_jobs"];
 const integer=x=>Number.isSafeInteger(x)&&x>=0;
 function line(report){
  if(report?.version!=="daily-report-v1"||!/^\d{4}-\d{2}-\d{2}$/.test(report.day)||!Array.isArray(report.metrics))throw Error("Invalid VOSTEK report");
  const values=keys.map(key=>{const m=report.metrics.find(x=>x.key===key);if(!m||!integer(m.completed)||!integer(m.target))throw Error("Invalid VOSTEK metric");return m.completed+"/"+m.target});
  return report.day+" UTC: "+values.join(", ");
 }
 const rows=[line(reports.today),...(Array.isArray(reports.history)?reports.history.slice(0,3).map(line):[])];
 const model=status.model===null?"not trained":integer(status.model?.classes)?status.model.classes+" learned classes":"unavailable";
 return "VOSTEK private server snapshot "+new Date().toISOString()+". Completed/target in order: crop comparisons, reference submissions, validation runs, metadata inventory audits. "+rows.join("; ")+". Model: "+model+". Counts are operations, not unique photos, confirmed identifications or accuracy. Photo/video scan totals, host resources and accuracy are not measured here. No media or personal details included.";
}
Deno.serve(async req=>{
 const origin=req.headers.get("origin")||"";
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{
  "Access-Control-Allow-Origin":ALLOWED.has(origin)?origin:"https://blackcellcorp.com",
  "Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type",
  "Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return respond({error:"POST required"},405,origin);
 if(origin&&!ALLOWED.has(origin))return respond({error:"Origin not permitted"},403,origin);
 const bearer=req.headers.get("authorization")||"";
 if(!/^Bearer\s+\S+$/i.test(bearer))return respond({error:"Verified Blackcell session required"},401,origin);
 const token=bearer.replace(/^Bearer\s+/i,"").trim();
 const supaUrl=Deno.env.get("SUPABASE_URL");
 let pub=Deno.env.get("SUPABASE_ANON_KEY");
 if(!pub){try{pub=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}").default}catch(_){}}
 if(!supaUrl||!pub)return respond({error:"Blackcell backend credentials unavailable"},503,origin);
 const client=createClient(supaUrl,pub,{global:{headers:{"Authorization":"Bearer "+token}},
  auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await client.auth.getUser(token);
 if(authError||!user)return respond({error:"Sign in to your corporate account"},401,origin);
 const {data:member,error:memberError}=await client.from("corp_access_members")
  .select("role,active,clearance_level").eq("user_id",user.id).eq("active",true).maybeSingle();
 if(memberError||member?.role!=="owner"||member?.clearance_level!==7)
  return respond({error:"Local Gunner requires verified Level 7 owner access"},403,origin);
 const {data:verification,error:verificationError}=await client.rpc("corp_code_status");
 if(verificationError||verification?.ok!==true||verification?.verified!==true)
  return respond({error:"Verify your Blackcell access pass before chatting with Gunner"},403,origin);
 let input;try{input=await req.json()}catch(_){return respond({error:"Invalid JSON"},400,origin)}
 const action=String(input?.action||"");
 if(!["chat","start","status","list","vostek_briefing"].includes(action))return respond({error:"Unsupported chat action"},400,origin);
 if(action==="list"){
  try{
   const result=await gunnerRequest(token,{action:"list"});
   if(result.status!==200)return respond(result.body,result.status,origin);
   if(!Array.isArray(result.body.jobs))return respond({error:"Invalid local job list"},502,origin);
   const jobs=result.body.jobs.map(j=>verifiedJob(j))
    .filter(j=>j.state==="queued"||j.state==="running")
    .map(j=>({id:j.id,state:j.state}));
   return respond({ok:true,jobs,provider:LOCAL_PROVIDER},200,origin);
  }catch(_){return respond({error:"Local Gunner job list unavailable"},503,origin)}
 }
 const bridgeJobId=cut(input?.bridge_job_id,42);
 if(action==="status"){
  if(!UUID.test(bridgeJobId))return respond({error:"Invalid local chat job reference"},422,origin);
  let bridge;
  try{bridge=await gunnerRequest(token,{action:"status",id:bridgeJobId})}
  catch(e){console.error("Gunner bridge status error",e?.name);return respond({error:"Local Gunner is unreachable; the pending chat is preserved"},503,origin)}
  if(bridge.status!==200)return respond({error:cut(bridge.body?.error||"Local Gunner service unavailable",250)},bridge.status,origin);
  let data;
  try{data=verifiedJob(bridge.body.job,bridgeJobId)}catch(_){return respond({error:"Invalid local job status"},502,origin)}
  if(data.state==="failed")return respond({ok:true,status:"failed",bridge_job_id:bridgeJobId,
   error:cut(data.error||"Local inference failed",240),provider:LOCAL_PROVIDER},200,origin);
  if(data.state!=="completed")return respond({ok:true,status:"pending",bridge_job_id:bridgeJobId,
   job_state:data.state,progress:cut(data.progress,240),provider:LOCAL_PROVIDER},200,origin);
  const answer=typeof data.answer==="string"?data.answer.trim():"";
  if(!answer)return respond({error:"Local Gunner returned no readable text"},502,origin);
  const {data:previous,error:previousError}=await client.from("corp_social_gunner_messages")
   .select("id").eq("user_id",user.id).eq("bridge_job_id",bridgeJobId).eq("role","assistant").limit(1);
  let historyWarning=previousError?"Reply delivered, but archive access is unavailable.":"";
  if(!previousError&&!previous?.length){
   const {error:writeError}=await client.from("corp_social_gunner_messages")
    .insert({user_id:user.id,role:"assistant",bridge_job_id:bridgeJobId,content:answer.slice(0,2200)});
   if(writeError&&writeError.code!=="23505")historyWarning="Reply delivered, but couldn't save the assistant message.";
  }
  return respond({ok:true,status:"completed",answer,provider:LOCAL_PROVIDER,
   bridge_job_id:bridgeJobId,...(historyWarning?{notice:historyWarning}:{})},200,origin);
 }
 const executive=action==="vostek_briefing";
 if(executive&&member?.clearance_level!==7)return respond({error:"Level 7 owner required"},403,origin);
 if(executive&&input.photo_id)return respond({error:"Executive briefing accepts no media"},422,origin);
 const message=String(input.message||"").trim();
 if(!message||message.length>1000)return respond({error:"Enter a message of 1–1000 characters"},422,origin);
 const photoId=cut(input.photo_id,45);
 if(photoId&&!UUID.test(photoId))return respond({error:"Invalid photograph"},422,origin);
 let photoContext={};
 if(photoId){
  const {data:asset,error:assetError}=await client.from("corp_social_assets")
   .select("id,filename,caption,military_country_code,military_branch,military_category,military_tags")
   .eq("id",photoId).in("purpose",["post","library"]).maybeSingle();
  if(assetError||!asset)return respond({error:"Selected photo is not visible to this Blackcell account"},403,origin);
  photoContext={
   filename:cut(asset.filename,110),caption:cut(asset.caption,180),
   country:cut(asset.military_country_code,3),branch:cut(asset.military_branch,55),
   category:cut(asset.military_category,60),
   tags:(Array.isArray(asset.military_tags)?asset.military_tags:[]).slice(0,10).map(t=>cut(t,40))
  };
 }

 let collectionBrief="";
 let executiveBrief="";
 if(executive){
  if(message.length>500)return respond({error:"Briefing question must be under 501 characters"},422,origin);
  try{executiveBrief=await vostekBrief(token)}catch(_){return respond({error:"Live VOSTEK statistics unavailable. No local job was started."},503,origin)}
 }
 if(!executive&&input?.collection_mode===true){
  // Obtain aggregates independently from BLACKCELL server-side data. Never trust
  // model-provided or browser-provided counts, and never transmit media pixels.
  const {data:collection,error:collectionError}=await client.rpc("blackcell_gunner_collection_stats");
  if(collectionError||!collection?.media){
   return respond({error:"Gunner's collection statistics are temporarily unavailable. No local job was started."},503,origin);
  }
  const m=collection.media||{},r=collection.references||{},i=collection.interest||{},d=collection.duplicates||{};
  const n=x=>Math.max(0,Math.round(Number(x)||0));
  const countries=(Array.isArray(collection.countries)?collection.countries:[]).slice(0,7)
    .map(x=>cut(x.code,2)+":"+n(x.count)).join(",");
  const branches=(Array.isArray(collection.branches)?collection.branches:[]).slice(0,6)
    .map(x=>cut(x.branch,38)+":"+n(x.count)).join(",");
  // Read-only, owner-RLS filtered coverage statistics. This supplements
  // Gunner's collection awareness; it does not share image bytes or grant writes.
  // Report unavailable rather than invent a zero when a query fails.
  const [analyses,high,semantic,visual]=await Promise.allSettled([
   client.from("corp_social_ai_analysis").select("asset_id",{count:"exact",head:true}).eq("owner_id",user.id),
   client.from("corp_social_ai_analysis").select("asset_id",{count:"exact",head:true}).eq("owner_id",user.id).eq("confidence","high"),
   client.from("corp_uniform_semantic_vectors").select("asset_id",{count:"exact",head:true}).eq("owner_id",user.id),
   client.from("corp_uniform_visual_fingerprints").select("asset_id",{count:"exact",head:true}).eq("owner_id",user.id)
  ]);
  const covered=result=>result.status==="fulfilled"&&!result.value.error?
   String(n(result.value.count)):"unavailable";
  const visionBrief="AI_analysis_records="+covered(analyses)+
   ",high_confidence_model_labels="+covered(high)+
   ",semantic_text_vectors="+covered(semantic)+
   ",near_duplicate_visual_fingerprints="+covered(visual)+
   ". These coverage counters are not verified model accuracy or evidence of true military service.";
  collectionBrief=[
   "[BLACKCELL VERIFIED LIVE COLLECTION AGGREGATES. All counts are authorized database results, not estimates. Record counts may overlap across separate tables. Never call unverified country labels definitive.]",
   "Assets="+n(m.total)+",photos="+n(m.photos)+",videos="+n(m.videos)+
    ",tube_stream_records="+n(collection.stream?.total)+",pending="+n(m.pending)+
    ",unknown_country="+n(m.missing_country)+",unknown_branch="+n(m.missing_branch)+
    ",unknown_era="+n(m.missing_era)+".",
   "Verified_uniform_references="+n(r.verified)+",reference_countries="+n(r.countries)+
    ",drafts="+n(r.draft)+",verified_video_frames="+n(r.video_frames)+".",
   "Favorites="+n(i.favorites)+",rated="+n(i.rated)+",positive_ratings="+n(i.positive_ratings)+
    ",engaged_views="+n(i.engaged_views)+",exact_duplicate_extra_copies="+n(d.extra_copies)+".",
   "Country_record_counts:"+countries+"; Branch_record_counts:"+branches+".",
   visionBrief,
   "Recommend the next lawful, accurately sourced uniform uploads from real gaps; if insufficient evidence, say so. Your suggestions are private and need owner approval."
  ].join(" ");
 }
 // Fictional journal retrieval: Supabase RLS + owner verified access enforce
 // privacy. A bounded relevant excerpt goes only to the private local gateway.
 // No cloud inference, embedding call, or live media access is used.
 let journalBrief="";
 const journalCue=/\b(1999|journal|diary|memory|remember|recall|history|first met|we met|meet|meeting|veterans|marines?|corps|sheriff|corrections|uniforms?|ledger|quota|missed|catch.?up|collection)\b/i;
 if(!executive&&journalCue.test(message)){
  const isMeeting=/\b(meet|met|meeting|first time|first contact)\b/i.test(message);
  const isMissed=/\b(miss(?:ed|ing)?|catch.?up|quota|target)\b/i.test(message);
  const numbered=message.match(/\b(?:journal\s*)?(?:page|entry)\s*(\d{1,2})\b/i);
  const requested=numbered?Number(numbered[1]):null;
  const entryNo=requested&&requested>=1&&requested<=60?requested:
   isMeeting?1:isMissed?14:null;
  const terms=isMeeting?"The Man at the Display Case":
   isMissed?"The First Missed Target":message.slice(0,240);
  try{
   const {data:memories,error:recallError}=await client.rpc("blackcell_gunner_journal_recall",{
    p_question:terms,p_limit:entryNo?1:2,p_entry_no:entryNo
   });
   if(recallError)console.warn("Gunner journal recall unavailable",{code:recallError.code||"UNKNOWN"});
   else if(Array.isArray(memories)&&memories.length){
    const fragments=memories.slice(0,2).map(row=>{
     // Stored PDF page includes a masthead, dated heading and opening epigraph.
     // Favor story prose over repeated mastheads within the limited model context.
     const raw=String(row.excerpt||"");
     const afterEpigraph=raw.indexOf("”");
     const prose=(afterEpigraph>=0?raw.slice(afterEpigraph+1):raw)
      .replace(/\s+/g," ").trim().slice(0,450);
     return "Entry "+Number(row.entry_no)+" ("+cut(row.entry_date,12)+"), "+
      cut(row.title,110)+": "+prose;
    });
    journalBrief="[PRIVATE FICTIONAL JOURNAL EXCERPT: Proposed Gunner 1999 story canon, NOT a real historical record of the owner. Remain in Gunner's established voice. Modern upload counts and quotas must come from verified live BLACKCELL stats, not fictional 1999 ledger numbers.] "+
     fragments.join(" | ");
   }
  }catch(e){console.warn("Gunner journal retrieval issue",{kind:e?.name||"Error"})}
 }
 if(!executive&&/\b(?:1999 journal|fictional journal|journal entry|journal page)\b/i.test(message)&&!journalBrief)
  return respond({error:"No verified fictional journal excerpt is available for this question."},503,origin);
 // Executive mode independently fetches its measured snapshot in the local runtime.
 // Legacy chat history remains in the owner-RLS archive; no past remote job is
 // resumed or replayed as a new local job.
 let question;
 try{
  const parts=[];
  if(!executive){
   if(journalBrief)parts.push(journalBrief);
   if(collectionBrief)parts.push(collectionBrief);
   if(photoId)parts.push("[OWNER-AUTHORIZED PHOTO METADATA, not visual evidence] "+JSON.stringify(photoContext));
  }
  question=contextualQuestion(message,parts);
 }catch(_){return respond({error:"Shorten your question to include verified context."},422,origin)}
 const payload={action:"start",question,mode:executive?"briefing":"chat",remember:false};
 let bridge;
 try{bridge=await gunnerRequest(token,payload)}
 catch(e){console.error("Local Gunner gateway error",e?.name);
  return respond({error:"Local Gunner unavailable; no cloud fallback was used"},503,origin)}
 if(bridge.status!==200)return respond({error:cut(bridge.body?.error||"Local Gunner unavailable",240)},bridge.status,origin);
 let job;
 try{job=verifiedJob(bridge.body.job)}catch(_){return respond({error:"Local gateway did not return a valid job"},502,origin)}
 const id=job.id;
 const {error:saveError}=await client.from("corp_social_gunner_messages").insert({
  user_id:user.id,role:"user",content:executive?("[VOSTEK EXECUTIVE BRIEFING] "+executiveBrief+"\nOwner question: "+message).slice(0,1600):message,bridge_job_id:id,photo_id:photoId||null
 });
 if(saveError)console.error("Gunner history pending write issue",saveError.code);
 return respond({ok:true,status:"pending",bridge_job_id:id,
  job_state:job.state,provider:LOCAL_PROVIDER,
  ...(saveError?{notice:"Local Gunner accepted the job, but the archive write failed."}:{})},200,origin);
});
import {suggestUniform} from '../../blackcell-uniform-inbox-recognition.js';
// Initial staging service: server-to-server only. No browser token, no media URL,
// no AI inference and no paid operations. All routes fail closed without configuration.
const SERVICES=['Military','Law Enforcement','Fire & Rescue','EMS','Aviation','Corrections','Security','Other Uniforms'];
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const clean=(v,n=500)=>typeof v==='string'?v.trim().slice(0,n):'';
const now=()=>new Date().toISOString();
async function equal(a,b){const enc=new TextEncoder(),[x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))]);const u=new Uint8Array(x),v=new Uint8Array(y);let d=0;for(let i=0;i<u.length;i++)d|=u[i]^v[i];return d===0}
async function authorized(req,env){return typeof env.ADMIN_SERVICE_TOKEN==='string'&&env.ADMIN_SERVICE_TOKEN.length>=32&&await equal(req.headers.get('Authorization')||'','Bearer '+env.ADMIN_SERVICE_TOKEN)}
const owner=env=>clean(env.OWNER_SCOPE,100);
function ready(env){return !!(env.DB&&env.SCAN_QUEUE&&owner(env)&&env.ADMIN_SERVICE_TOKEN?.length>=32)}
async function body(req){if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw Error('Invalid content type');const reader=req.body?.getReader();if(!reader)throw Error('Missing body');let size=0,parts=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>16384){await reader.cancel();throw Error('Request too large')}parts.push(value)}}finally{reader.releaseLock()}const bytes=new Uint8Array(size);let at=0;for(const p of parts){bytes.set(p,at);at+=p.length}return JSON.parse(new TextDecoder().decode(bytes))}
export default {
 async fetch(req,env){
  if(!ready(env))return json({error:'Staging service not configured'},503);
  if(!await authorized(req,env))return json({error:'Unauthorized'},401);
  const scope=owner(env),path=new URL(req.url).pathname;
  try{
   if(req.method==='GET'&&path==='/status'){
    const countries=await env.DB.prepare('SELECT count(*) AS n FROM countries').first();
    const refs=await env.DB.prepare('SELECT count(*) AS n FROM training_references WHERE owner_scope=?').bind(scope).first();
    const states=await env.DB.prepare('SELECT state,count(*) AS n FROM scan_jobs WHERE owner_scope=? GROUP BY state').bind(scope).all();
    return json({stage:'registry-and-metadata-pilot',countries:countries.n,references:refs.n,jobs:states.results,aiEnabled:false,mediaEnabled:false})
   }
   if(req.method==='GET'&&path==='/coverage'){
    const rows=await env.DB.prepare('SELECT c.code,c.name,s.name AS service,COUNT(r.id) AS verified,SUM(CASE WHEN r.vector_id IS NOT NULL THEN 1 ELSE 0 END) AS indexed FROM countries c CROSS JOIN services s LEFT JOIN training_references r ON r.country=c.code AND r.service=s.name AND r.owner_scope=? GROUP BY c.code,s.name ORDER BY c.name,s.name').bind(scope).all();
    return json({coverage:rows.results})
   }
   if(req.method==='POST'&&path==='/references'){
    const x=await body(req),country=clean(x.country,2),service=clean(x.service,40),sha=clean(x.sha256,64),license=clean(x.license,500),source=clean(x.sourceUrl,1000);
    if(x.verified!==true||x.uniformOnly!==true||x.nonExplicit!==true||!SERVICES.includes(service)||!/^[A-Z]{2}$/.test(country)||!/^[a-f0-9]{64}$/.test(sha)||!license||!/^https:\/\/[^ ]+$/.test(source)||!['train','holdout'].includes(x.role))return json({error:'Verified non-explicit uniform reference, provenance and valid labels required'},400);
    if(!await env.DB.prepare('SELECT code FROM countries WHERE code=?').bind(country).first())return json({error:'Unknown country'},400);
    const id=crypto.randomUUID();
    const result=await env.DB.prepare('INSERT INTO training_references(id,owner_scope,sha256,country,service,branch,style,era,pattern,source_url,license,reference_role,verified_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner_scope,sha256) DO NOTHING').bind(id,scope,sha,country,service,clean(x.branch),clean(x.style),clean(x.era),clean(x.pattern),source,license,x.role,now()).run();
    return json({created:result.meta.changes===1,indexed:false},result.meta.changes===1?201:200)
   }
   if(req.method==='POST'&&path==='/jobs'){
    const x=await body(req),id=clean(x.id,36),filename=clean(x.filename),folder=clean(x.folder),description=clean(x.description,1200);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||!filename||x.approved!==true||x.nonExplicit!==true)return json({error:'Approved non-explicit metadata job and UUID required'},400);
    const prior=await env.DB.prepare('SELECT state FROM scan_jobs WHERE id=? AND owner_scope=?').bind(id,scope).first();
    if(prior)return json({id,state:prior.state});
    const count=await env.DB.prepare("SELECT count(*) AS n FROM scan_jobs WHERE owner_scope=? AND created_at>=?").bind(scope,now().slice(0,10)).first();
    if(count.n>=100)return json({error:'Pilot daily job cap reached'},429);
    await env.DB.prepare("INSERT INTO scan_jobs(id,owner_scope,filename,folder,description,state,created_at,updated_at) VALUES(?,?,?,?,?,'queued',?,?)").bind(id,scope,filename,folder,description,now(),now()).run();
    try{await env.SCAN_QUEUE.send({id})}catch{await env.DB.prepare("UPDATE scan_jobs SET state='failed',error='Queue unavailable',updated_at=? WHERE id=? AND owner_scope=?").bind(now(),id,scope).run();return json({id,state:'failed'},503)}
    return json({id,state:'queued'},202)
   }
   if(req.method==='GET'&&/^\/jobs\/[0-9a-f-]{36}$/i.test(path)){
    const row=await env.DB.prepare('SELECT id,state,result_json,error,updated_at FROM scan_jobs WHERE id=? AND owner_scope=?').bind(path.slice(6),scope).first();
    return row?json({...row,result_json:row.result_json?JSON.parse(row.result_json):null}):json({error:'Not found'},404)
   }
   return json({error:'Not found'},404)
  }catch{return json({error:'Request could not be processed'},400)}
 },
 async queue(batch,env){
  if(!ready(env)){batch.retryAll({delaySeconds:60});return}
  const scope=owner(env);
  for(const message of batch.messages){
   const id=message.body?.id;if(typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)){message.ack();continue}
   try{
    const row=await env.DB.prepare('SELECT filename,folder,description,state FROM scan_jobs WHERE id=? AND owner_scope=?').bind(id,scope).first();
    if(!row||!['queued','running'].includes(row.state)){message.ack();continue}
    const countries=await env.DB.prepare('SELECT code,name FROM countries').all();
    const suggestion=suggestUniform({filename:row.filename,folder:row.folder,metadata:[row.description],countries:countries.results.map(c=>[c.code,c.name])});
    await env.DB.prepare("UPDATE scan_jobs SET state='review',result_json=?,error=NULL,updated_at=? WHERE id=? AND owner_scope=? AND state IN ('queued','running')").bind(JSON.stringify({...suggestion,reviewOnly:true}),now(),id,scope).run();
    message.ack()
   }catch{message.retry({delaySeconds:60})}
  }
 }
};

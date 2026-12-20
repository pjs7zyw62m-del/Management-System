import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../supabase/functions/blackcell-military-gunner/index.ts',import.meta.url),'utf8');
const ui=readFileSync(new URL('../military-gunner.js',import.meta.url),'utf8');
const local='https://api.blackcellcorp.com/gunner-local/v1';
const provider='Ollama / Mem0 local pilot';
const id='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const owner='owner-fixture';
const token='fixture-token';
function fixture({role='owner',clearance=7,verified=true,jobs=[],journal=[],handle=()=>({ok:true,provider,job:{id,state:'queued'}})}={}){
 const calls=[],writes=[],queries=[];
 let serve;
 const client={
  auth:{getUser:async supplied=>{assert.equal(supplied,token);return {data:{user:{id:owner}}}}},
  async rpc(name,args){queries.push({name,args});return name==='corp_code_status'?{data:{ok:true,verified}}:{data:journal}},
  from(table){
   const builder={
    select(){return builder},eq(){return builder},in(){return builder},
    async maybeSingle(){return {data:{role,clearance_level:clearance}}},
    async limit(){return {data:[]}},
    async insert(row){writes.push({table,row});return {error:null}}
   };return builder;
  }
 };
 const Deno={env:{get:key=>key==='SUPABASE_URL'?'https://auth.example.test':key==='SUPABASE_ANON_KEY'?'fixture-public-key':null},serve:handler=>{serve=handler}};
 const fetch=async(url,options)=>{
  assert.equal(url,local,'Only the fixed local gateway may receive the request');
  assert.equal(options.headers.Authorization,'Bearer '+token);
  assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
  const body=JSON.parse(options.body);calls.push(body);
  const value=body.action==='list'?{ok:true,provider,jobs}:await handle(body);
  return new Response(JSON.stringify(value),{status:200});
 };
 new Function('createClient','Deno','fetch',source.replace(/^import .*;\n/,''))(()=>client,Deno,fetch);
 const request=async body=>{
  const response=await serve(new Request('https://auth.example.test/function',{method:'POST',headers:{origin:'https://blackcellcorp.com',authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)}));
  return {status:response.status,body:await response.json()};
 };
 return {calls,writes,queries,request};
}
test('ordinary chat uses the exact local API with owner authentication and no learning side effect',async()=>{
 const f=fixture();const result=await f.request({action:'start',message:'Explain a concept.'});
 assert.equal(result.status,200);assert.equal(result.body.provider,provider);assert.equal(result.body.bridge_job_id,id);
 assert.deepEqual(f.calls,[{action:'start',question:'Explain a concept.',mode:'chat',remember:false}]);
 assert.equal(f.writes[0].row.user_id,owner);assert.equal(f.writes[0].row.content,'Explain a concept.');
});
test('non-owner, lower clearance and unverified owner cannot reach inference',async()=>{
 for(const settings of [{role:'member'},{clearance:6},{verified:false}]){
  const f=fixture(settings);assert.equal((await f.request({action:'start',message:'hello'})).status,403);assert.equal(f.calls.length,0);
 }
});
test('rejects unverified provider rather than falling back',async()=>{
 const f=fixture({handle:()=>({ok:true,provider:'untrusted-provider',job:{id,state:'queued'}})});
 assert.equal((await f.request({action:'start',message:'hello'})).status,502);assert.equal(f.calls.length,1);assert.equal(f.writes.length,0);
});
test('status maps the same local ID, and completion saves an owner-scoped archive record',async()=>{
 const f=fixture({handle:()=>({ok:true,provider,job:{id,state:'completed',answer:'Verified reply'}})});
 const r=await f.request({action:'status',bridge_job_id:id});
 assert.deepEqual(f.calls,[{action:'status',id}]);assert.equal(r.body.answer,'Verified reply');assert.equal(r.body.status,'completed');
 assert.equal(f.writes[0].row.bridge_job_id,id);assert.equal(f.writes[0].row.user_id,owner);
});
test('mismatched job cannot be delivered or archived',async()=>{
 const f=fixture({handle:()=>({ok:true,provider,job:{id:other,state:'completed',answer:'Wrong reply'}})});
 assert.equal((await f.request({action:'status',bridge_job_id:id})).status,502);assert.equal(f.writes.length,0);
});
test('recovery lists only active jobs, and omits unrelated private payloads',async()=>{
 const f=fixture({jobs:[{id,state:'running',question:'private question'},{id:other,state:'completed',answer:'private answer'}]});
 const r=await f.request({action:'list'});
 assert.deepEqual(r.body.jobs,[{id,state:'running'}]);assert.deepEqual(f.calls,[{action:'list'}]);
 assert.doesNotMatch(JSON.stringify(r.body),/private question|private answer/);
});
test('fictional journal keeps relevant bounded excerpts and the complete owner question',async()=>{
 const f=fixture({journal:[{entry_no:1,entry_date:'1999-01-01',title:'Fixture title',excerpt:'Fixture excerpt '+ 'x'.repeat(700)}]});
 const message='Recall the fictional 1999 journal.';
 const r=await f.request({action:'start',message});assert.equal(r.status,200);
 const q=f.calls[0].question;assert.ok(q.length<=1000);assert.ok(q.endsWith(message));
 assert.match(q,/PRIVATE FICTIONAL JOURNAL EXCERPT/);assert.match(q,/NOT a real historical record/);assert.match(q,/Fixture excerpt/);
 assert.equal(f.queries.find(x=>x.name==='blackcell_gunner_journal_recall').args.p_limit,2);
});
test('missing requested fictional journal and oversize questions fail before inference',async()=>{
 const f=fixture();assert.equal((await f.request({action:'start',message:'Read my 1999 journal'})).status,503);
 assert.equal((await f.request({action:'start',message:'x'.repeat(1001)})).status,422);assert.equal(f.calls.length,0);
});
test('frontend verifies local provenance and recovers via the local queue only',()=>{
 assert.match(ui,/data\.provider!=='Ollama \/ Mem0 local pilot'/);
 assert.match(ui,/callGunner\(\{action:'list'\}\)/);
 assert.doesNotMatch(ui,/pollJob\(latest\.bridge_job_id|runpod|dolphin/i);
});

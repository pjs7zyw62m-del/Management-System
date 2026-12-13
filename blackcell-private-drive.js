/* Private OS drive adapter: encrypted Bunny files and read/write access to legacy Supabase files.
   Browser receives no storage-zone credentials or encryption keys. */
export const PRIVATE_FILE_LIMIT=256*1024*1024;
export const UNIFORM_VIDEO_FILE_LIMIT=10*1024*1024*1024;
/* Pilot is isolated to one browser tab. Never accept an arbitrary endpoint. */
const CLOUDFLARE_MEDIA_URL='https://media.blackcellcorp.com/';
function privateMediaPilot(defaultOn=false){try{const u=new URL(window.location.href);if(!['https://blackcellcorp.com','https://www.blackcellcorp.com'].includes(u.origin))return false;const choice=u.searchParams.get('mediaPilot');if(choice==='1'||choice==='0')sessionStorage.setItem('bc.private-media-pilot',choice);if(choice==='1'||choice==='0')return choice==='1';const saved=sessionStorage.getItem('bc.private-media-pilot');return saved==='1'||(saved!=='0'&&defaultOn)}catch{return false}}
const BUCKET='blackcell-os-files',MARK='.blackcell-folder',CLOUD_MARK='.__blackcell_files_folder__',CHUNK=4*1024*1024;
const ok=data=>({data,error:null}),err=e=>({data:null,error:{message:String(e?.message||e||'Private drive error').slice(0,220)}});
export function createPrivateDrive(client,uid,options={}){
 const legacy=client?.storage.from(BUCKET);
 if(!client||!uid)return legacy;
 let cloudflarePilot=typeof options.cloudflarePilot==='boolean'?options.cloudflarePilot:privateMediaPilot(options.productionCloudflare===true);
 let cached=null,cacheAt=0,flight=null,legacyBucketMissing=false,uniformVideoMax=PRIVATE_FILE_LIMIT;
 const uniformVideoPath=p=>p.startsWith('Global Force of Uniform/')&&/\.(mp4|m4v|mov|webm)$/i.test(p);
 async function connection(){const status=await request('status');uniformVideoMax=cloudflarePilot&&options.productionCloudflare===true&&status.uniformVideoLimitVersion===1&&status.uniformVideoMaxBytes===UNIFORM_VIDEO_FILE_LIMIT&&status.connected===true?UNIFORM_VIDEO_FILE_LIMIT:PRIVATE_FILE_LIMIT;return status}
 const invalid=()=>{cached=null;cacheAt=0;flight=null};
 // Supabase's previous blackcell-os-files bucket may have been deleted after
 // Photos moved to the private Bunny vault. A missing legacy bucket must NOT
 // hide the owner's valid, encrypted Bunny Photos catalog.
 const absentLegacyBucket=error=>{
  const message=String(error?.message||error||'').toLowerCase();
  const status=String(error?.statusCode||error?.status||error?.code||'');
  return /bucket.*not found|no such bucket|resource.*not found|storage bucket.*missing|not found.*bucket/.test(message)
   ||(status==='404'&&/not found|does not exist|missing|resource/.test(message));
 };
 function relative(full){if(full===uid)return '';if(typeof full!=='string'||!full.startsWith(uid+'/'))throw Error('Private path denied.');const p=full.slice(uid.length+1);if(!p||p.split('/').some(s=>!s||s==='.'||s==='..'||/[\x00-\x1f\x7f\\]/.test(s)))throw Error('Invalid private path.');return p}
 async function request(action,data={},binary=null,id=null,index=null,read=false,abortSignal=null){
  const cfg=window.BLACKCELL_CORP_CONFIG;
  if(!cfg?.url||!cfg?.publishableKey)throw Error('Corporate storage configuration unavailable.');
  let sessionResult;try{sessionResult=await client.auth.getSession()}catch(e){if(!options.uniformUploadTransport)throw e;throw Error('Session verification / '+action+': '+String(e?.message||e).slice(0,120))}const {data:session,error}=sessionResult;if(error||!session?.session?.access_token||session.session.user?.id!==uid)throw Error(options.uniformUploadTransport?'Session verification / '+action+': '+(error?String(error.message||'Verify corporate access.').slice(0,120):'Verify corporate access.'):'Verify corporate access.');
  const u=new URL(cloudflarePilot?CLOUDFLARE_MEDIA_URL:cfg.url+'/functions/v1/blackcell-os-private-drive');u.searchParams.set('action',action);
  const headers={Authorization:'Bearer '+session.session.access_token,apikey:cfg.publishableKey,'Content-Type':binary?'application/octet-stream':'application/json'};
  if(binary){headers['x-bc-id']=id;headers['x-bc-index']=String(index)}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),95000);
  const abort=()=>controller.abort();if(abortSignal?.aborted)abort();else abortSignal?.addEventListener('abort',abort,{once:true});
  let res;try{res=await fetch(u.href,{method:'POST',headers,body:binary||JSON.stringify(data),cache:'no-store',signal:controller.signal})}catch(e){if(!options.uniformUploadTransport)throw e;const route=cloudflarePilot?'media gateway':'VPS gateway';const reason=e?.name==='AbortError'?'request aborted or timed out':String(e?.message||'Network request failed');throw Error(route+' / '+action+(action==='chunk'?' '+(index+1):'')+': '+reason.slice(0,120));}finally{clearTimeout(timer);abortSignal?.removeEventListener('abort',abort)}
  if(read&&res.ok)return await res.blob();
  if(read&&action==='preview-read'&&res.status===404){await res.body?.cancel();return null}
  const result=await res.json().catch(()=>null);
  if(!res.ok||!result?.ok){const message=result?.error||'Private storage request failed ('+res.status+').';const e=Error(options.uniformUploadTransport?(cloudflarePilot?'media gateway':'VPS gateway')+' / '+action+(action==='chunk'?' '+(index+1):'')+' / HTTP '+res.status+': '+message:message);e.httpStatus=res.status;throw e}
  return result;
 }
 async function catalog(force=false){
  if(!force&&cached&&Date.now()-cacheAt<30000)return cached;if(flight)return flight;
  const current=(async()=>{
   let r;try{r=await request('list')}catch(e){
    // Only an unavailable old route may trigger the existing fixed gateway.
    // Never bypass an authorization or ownership denial.
    const production=options.recoverCloudflare===true&&['https://blackcellcorp.com','https://www.blackcellcorp.com'].includes(window.location.origin);
    if(!production||cloudflarePilot||![404,405,501,502,503,504].includes(e.httpStatus))throw e;
    cloudflarePilot=true;
    try{r=await request('list')}catch(next){cloudflarePilot=false;throw next}
   }
   if(!Array.isArray(r.rows))throw Error('Private catalog returned an invalid response.');
   cached=r.rows;cacheAt=Date.now();return cached;
  })();flight=current;try{return await current}finally{if(flight===current)flight=null}
 }
 function localRows(rows,prefix){
  const start=prefix?prefix+'/':'',map=new Map();
  for(const r of rows){if(!r.path.startsWith(start))continue;const rest=r.path.slice(start.length);if(!rest)continue;const slash=rest.indexOf('/'),name=slash<0?(rest===CLOUD_MARK?MARK:rest):rest.slice(0,slash);if(slash>=0){if(!map.has(name))map.set(name,{name,id:null,metadata:null});continue}
   map.set(name,{name,id:r.id,metadata:{size:Number(r.size_bytes)},updated_at:r.updated_at,created_at:r.updated_at,provider:'bunny',state:r.state});
  }return map
 }
 async function list(full,opts={}){
  try{const p=relative(full),rows=localRows(await catalog(),p);let offset=0;
   if(!legacyBucketMissing)for(;offset<5000;offset+=100){
    const r=await legacy.list(full,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
    if(r.error){
     if(absentLegacyBucket(r.error)){legacyBucketMissing=true;break}
     throw r.error;
    }
    for(const e of r.data||[])if(!rows.has(e.name))rows.set(e.name,e);
    if((r.data||[]).length<100)break;
   }
   let merged=[...rows.values()].sort((a,b)=>a.name.localeCompare(b.name));if(opts.search)merged=merged.filter(r=>r.name.includes(opts.search));if(opts.sortBy?.order==='desc')merged.reverse();
   return ok(merged.slice(opts.offset||0,(opts.offset||0)+(opts.limit||100)))
  }catch(e){return err(e)}
 }
 async function lookup(full){return (await request('lookup',{path:relative(full)})).row}
 async function upload(full,file,opts={}){
  let id=null;
  try{
   let path=relative(full);
   if(path.endsWith('/'+MARK)){const existing=await list(full.slice(0,-(MARK.length+1)),{limit:2});if(existing.error)throw existing.error;if(existing.data.some(r=>r.name!==MARK))throw Error('A folder already exists here.');if(existing.data.some(r=>r.name===MARK))throw Error('A folder already exists here.');path=path.slice(0,-MARK.length)+CLOUD_MARK}
   const max=uniformVideoPath(path)?uniformVideoMax:PRIVATE_FILE_LIMIT;
   if(!file.size||file.size>max)throw Error('Select a file from 1 byte through '+(max===UNIFORM_VIDEO_FILE_LIMIT?'10 GiB':'256 MiB')+'.');
   const r=await request('start',{path,size:file.size});id=r.id;const chunkSize=r.chunkBytes;if(chunkSize!==CHUNK)throw Error('Unsupported upload chunk size.');
   for(let index=0,offset=0;offset<file.size;index++,offset+=CHUNK){const part=file.slice(offset,Math.min(file.size,offset+CHUNK));let payload=part;if(options.uniformUploadTransport){try{payload=await part.arrayBuffer()}catch(e){throw Error('Reading local file chunk '+(index+1)+': '+String(e?.message||e).slice(0,120))}}let problem;
    for(let attempt=0;attempt<3;attempt++){try{await request('chunk',{},payload,id,index);problem=null;break}catch(e){problem=e;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)))}}
    if(problem)throw problem;opts.onProgress?.(Math.min(file.size,offset+part.size),file.size);
   }
   // Finish is idempotent; reconcile a lost response before reporting a failure.
   let finishError=null;
   for(let attempt=0;attempt<3;attempt++){
    try{await request('finish',{id});finishError=null;break}
    catch(e){finishError=e;try{const row=await lookup(full);if(row?.id===id&&row.state==='ready'){finishError=null;break}}catch(_){}if(attempt<2)await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)))}
   }
   if(finishError)throw finishError;
   const savedId=id;id=null;invalid();return ok({path:full,provider:'bunny',id:savedId})
  }catch(e){if(id){try{await request('cancel',{id})}catch(_){/* reservation remains until an explicit cleanup */}}invalid();return err(e)}
 }
 async function download(full){
  try{const row=await lookup(full);if(!row){return await legacy.download(full)}if(row.state!=='ready')throw Error('File unavailable; retry its removal.');
   if(Number(row.size_bytes)>PRIVATE_FILE_LIMIT)throw Error('Large original requires private streaming; full in-memory download disabled.');
   // Bounded parallel chunk reads reduce latency while preserving byte order.
   // Private Edge Function still re-verifies the same owner/employee for EACH
   // chunk and decrypts with its original AES-GCM index AAD.
   const total=Math.ceil(Number(row.size_bytes)/CHUNK);
   const parts=new Array(total),parallel=Math.min(3,total);
   let nextIndex=0;
   const worker=async()=>{
    while(nextIndex<total){
     const index=nextIndex++;
     let got=null;
     for(let attempt=0;attempt<3;attempt++){
      try{got=await request('read',{id:row.id,index},null,null,null,true);break}
      catch(e){if(attempt===2)throw e}
     }
     const expected=Math.min(CHUNK,Number(row.size_bytes)-index*CHUNK);
     if(!got||got.size!==expected)throw Error('Incomplete file download.');
     parts[index]=got;
    }
   };
   await Promise.all(Array.from({length:parallel},worker));
   return ok(new Blob(parts,{type:'application/octet-stream'}))
  }catch(e){return err(e)}
 }
 async function move(from,to){
  try{const src=relative(from),dest=relative(to);if(src===dest)return ok({});const cloudMarker=p=>p.endsWith('/'+MARK)?p.slice(0,-MARK.length)+CLOUD_MARK:p;const row=await lookup(uid+'/'+cloudMarker(src));if(row){await request('move',{id:row.id,path:cloudMarker(dest)});invalid();return ok({})}
   const sibling=await list(to.slice(0,to.lastIndexOf('/')),{search:to.split('/').at(-1),limit:100});if(sibling.error)throw sibling.error;if(sibling.data.some(r=>r.name===to.split('/').at(-1)))throw Error('Destination already exists.');
   const result=await legacy.move(from,to);invalid();return result;
  }catch(e){return err(e)}
 }
 async function remove(fulls){
  try{for(const full of fulls){const path=relative(full);if(path.endsWith('/'+MARK)){const parent=full.slice(0,-(MARK.length+1)),rows=await list(parent,{limit:2});if(rows.error)throw rows.error;if(rows.data.some(r=>r.name!==MARK))throw Error('Only an empty folder can be removed.');const marker=await lookup(parent+'/'+CLOUD_MARK);if(marker){await request('delete',{id:marker.id})}else if(!legacyBucketMissing){const r=await legacy.remove([full]);if(r.error)throw r.error}continue}
   const row=await lookup(full);if(row)await request('delete',{id:row.id});else{const r=await legacy.remove([full]);if(r.error)throw r.error}
  }invalid();return ok([])}catch(e){invalid();return err(e)}
 }
 async function readPreview(id){
  if(!/^[0-9a-f-]{36}$/i.test(String(id||'')))return null;
  return request('preview-read',{id},null,null,null,true);
 }
 async function writePreview(id,frame){
  if(!/^[0-9a-f-]{36}$/i.test(String(id||''))||!frame?.blob||frame.blob.size+16>524288||frame.blob.type!=='image/jpeg'||!Number.isFinite(frame.ratio)||frame.ratio<=0)return false;
  const meta=new ArrayBuffer(16),v=new DataView(meta);v.setFloat64(0,frame.ratio);v.setFloat64(8,Number.isFinite(frame.duration)?frame.duration:NaN);
  const payload=new Blob([meta,frame.blob],{type:'application/octet-stream'});
  await request('preview-write',{},payload,id,payload.size);return true;
 }
 async function readVideoChunk(id,index,signal){if(!/^[0-9a-f-]{36}$/i.test(String(id||''))||!Number.isInteger(index)||index<0||index>=UNIFORM_VIDEO_FILE_LIMIT/CHUNK)throw Error('Invalid private chunk');return request('read',{id,index},null,null,null,true,signal)}
 return {list,upload,download,move,remove,readPreview,writePreview,readVideoChunk,uploadTransportBuild:options.uniformUploadTransport?'UD-20261212-B2':null,get mediaGateway(){return cloudflarePilot?'cloudflare-pilot':'supabase'},connection,uniformVideoFileLimit:()=>uniformVideoMax,invalidate:invalid,listBunnyCatalog:async()=>{try{return ok(await catalog(true))}catch(e){return err(e)}}}
}

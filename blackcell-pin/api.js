// Staging adapter: uses the existing corporate session and same configured API host.
// Do not mount before the server-confirmed delivery adapter is runtime-tested.
export function createPinApi({client,userId,alive=()=>true,onProgress=()=>{}}){
 if(!client||!userId)throw Error('PIN delivery integration is not ready');
 const config=window.BLACKCELL_CORP_CONFIG||{};
 const host=client.supabaseUrl||config.url,key=client.supabaseKey||config.publishableKey;
 if(!host||!key||new URL(host).protocol!=='https:')throw Error('Private PIN API not configured');
 const check=()=>{if(!alive())throw Error('PIN session closed')};
 async function request(service,{action,board,pin,name,body,type,requestId,binary=false}={}){
  check();
  const {data,error}=await client.auth.getSession();
  const session=data?.session;
  if(error||!session?.access_token||session.user?.id!==userId)throw Error('Verify your corporate session again');
  check();
  const url=new URL('/functions/v1/blackcell-pin-'+service,host);
  if(action)url.searchParams.set('action',action);
  const headers={Authorization:'Bearer '+session.access_token,apikey:key,'Content-Type':type||'application/json'};
  if(board)headers['x-pin-board']=board;if(pin)headers['x-pin-id']=pin;if(name)headers['x-pin-name']=encodeURIComponent(name);if(requestId)headers['x-pin-request']=requestId;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),(service==='import'||service==='media'&&['upload','send'].includes(action))?120000:25000);
  try{
   const response=await fetch(url,{method:'POST',headers,body:body??'{}',signal:controller.signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
   check();
   if(!response.ok){let code='';try{code=(await response.json()).code}catch(_){}throw Error('PIN request failed: '+String(code||response.status).slice(0,80))}
   if(binary){
    const mime=response.headers.get('content-type')?.split(';')[0]||'',original=action==='read';
    if(original?!['image/jpeg','image/png','image/webp','image/heic','image/heif'].includes(mime):mime!=='image/jpeg')throw Error('Invalid PIN photo');
    const limit=original?12582912:262144;
    const reader=response.body?.getReader();if(!reader)throw Error('Thumbnail unavailable');
    let size=0;const chunks=[];
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('Photo too large')}chunks.push(value)}}finally{reader.releaseLock()}
    check();if(!size)throw Error('Thumbnail unavailable');return new Blob(chunks,{type:mime});
   }
   const payload=await response.json();check();
   if(payload?.ok!==true)throw Error('PIN request unconfirmed');
   return payload;
  }finally{clearTimeout(timeout)}
 }
 const rpc=async(action,args={})=>(await request('boards',{body:JSON.stringify({action,...args})})).data;
 async function thumb(file){
  // Generate once while the selected file is local; no original download.
  // Unsupported HEIC decoders leave a placeholder until a server generator exists.
  if(typeof createImageBitmap!=='function')return null;
  let image;try{
   image=await createImageBitmap(file,{resizeWidth:480,resizeQuality:'medium'});
   if(!image.width||!image.height)return null;
   const ratio=Math.min(1,480/Math.max(image.width,image.height));
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
   const ctx=canvas.getContext('2d');if(!ctx)return null;
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.72));
   return blob?.size&&blob.size<=262144?blob:null;
  }catch(_){return null}finally{image?.close()}
 }
 async function chooseAndAdd(boardId){
  check();
  const files=await new Promise(resolve=>{
   const input=document.createElement('input');input.type='file';input.multiple=true;input.accept='image/jpeg,image/png,image/webp,image/heic,image/heif';
   input.style.position='fixed';input.style.opacity='0';input.style.pointerEvents='none';document.body.append(input);
   let done=false;const finish=files=>{if(done)return;done=true;input.remove();window.removeEventListener('focus',focus);resolve(files)};
   const focus=()=>setTimeout(()=>{if(!input.files?.length)finish([])},1000);
   input.addEventListener('change',()=>finish(Array.from(input.files||[])),{once:true});
   input.addEventListener('cancel',()=>finish([]),{once:true});
   window.addEventListener('focus',focus,{once:true});
   input.click();
  });
  const summary={saved:0,failed:0,missingThumbnail:0};
  for(const file of files){
   check();
   try{
    if(!file.size||file.size>12582912||!['image/jpeg','image/png','image/webp','image/heic','image/heif'].includes(file.type))throw Error('Unsupported photo or exceeds 12 MiB');
    const preview=await thumb(file);
    const r=await request('media',{action:'upload',board:boardId,name:file.name.slice(0,180),type:file.type,body:file});
    if(!r.pinId)throw Error('PIN upload unconfirmed');
    summary.saved++;
    if(preview){try{await request('media',{action:'write-thumbnail',board:boardId,pin:r.pinId,type:'image/jpeg',body:preview})}catch(_){summary.missingThumbnail++}}
    else summary.missingThumbnail++;
   }catch(_){summary.failed++}
   onProgress({...summary,total:files.length});
  }
  return summary;
 }
 return {
  boards:()=>rpc('boards'),peers:()=>rpc('peers'),route:boardId=>rpc('route',{boardId}),requestRoom:boardId=>rpc('request',{boardId}),cancelRoom:boardId=>rpc('cancel',{boardId}),invite:({peerId,title})=>rpc('invite',{peerId,title}),
  respond:(boardId,accept)=>rpc('respond',{boardId,accept}),
  revoke:boardId=>rpc('revoke',{boardId}),
  pins:(boardId,{filter='all',cursor=null,limit=24}={})=>rpc('pins',{boardId,filter,cursor,limit}),
  favorite:(boardId,pinId,value)=>rpc('favorite',{boardId,pinId,value}),
  thumbnail:(boardId,pinId)=>request('media',{action:'thumbnail',board:boardId,pin:pinId,binary:true}),
  original:(boardId,pinId)=>request('media',{action:'read',board:boardId,pin:pinId,binary:true}),
  async importRated(entryId,previewBlob){
   const r=await request('import',{body:JSON.stringify({entryId})});
   if(r.status==='saved'&&!r.reused&&previewBlob instanceof Blob){
    const preview=await thumb(previewBlob);
    if(preview){try{await request('media',{action:'write-thumbnail',board:r.boardId,pin:r.pinId,type:'image/jpeg',body:preview});r.previewSaved=true}catch(_){r.previewSaved=false}}
   }
   return r;
  },
  chooseAndAdd,send:(boardId,pinId,{requestId})=>request('media',{action:'send',board:boardId,pin:pinId,requestId})
 };
}

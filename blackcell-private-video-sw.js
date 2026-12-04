/* Private range bridge. No tokens, keys, or media are persisted here. */
const CHUNK=4*1024*1024;
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
function parseRange(header,size){
 if(!header)return {start:0,end:size-1,partial:false};
 const m=/^bytes=(\d*)-(\d*)$/.exec(header.trim());if(!m||(!m[1]&&!m[2]))return null;
 const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<size&&end>=start?{start,end,partial:true}:null
}
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url),ticket=url.searchParams.get('bc_private_video');
 if(url.origin!==self.location.origin||url.pathname!==new URL(self.registration.scope).pathname||!ticket||!/^[0-9a-f-]{36}$/i.test(ticket)||!['GET','HEAD'].includes(event.request.method))return;
 event.respondWith(serve(event,ticket));
});
async function serve(event,ticket){
 const client=event.clientId&&await self.clients.get(event.clientId);if(!client)return new Response('Private player unavailable',{status:403});
 const channel=new MessageChannel(),port=channel.port1;let stopped=false,seq=0;const waiting=new Map();
 function stop(){if(stopped)return;stopped=true;try{port.postMessage({type:'close'})}catch{}port.close();for(const item of waiting.values()){clearTimeout(item.timer);item.reject(Error('Stream closed'))}waiting.clear()}
 port.onmessage=e=>{const m=e.data||{},p=waiting.get(m.seq);if(!p)return;waiting.delete(m.seq);clearTimeout(p.timer);if(m.error)p.reject(Error(m.error));else p.resolve(m)};
 function ask(type,extra={}){return new Promise((resolve,reject)=>{if(stopped){reject(Error('Stream closed'));return}const id=++seq,timer=setTimeout(()=>{waiting.delete(id);reject(Error('Private stream timed out'));stop()},105000);waiting.set(id,{resolve,reject,timer});try{port.postMessage({type,seq:id,...extra})}catch(e){clearTimeout(timer);waiting.delete(id);reject(e)}})}
 try{client.postMessage({type:'bc-private-video-request',ticket},[channel.port2]);const meta=await ask('metadata');const size=meta.size,type=meta.mime;
 if(!Number.isSafeInteger(size)||size<=0||size>10*1024*1024*1024||!/^video\/[a-z0-9.+-]+$/i.test(type)){stop();return new Response('Invalid private media',{status:403})}
 const range=parseRange(event.request.headers.get('range'),size),headers=new Headers({'Accept-Ranges':'bytes','Cache-Control':'private, no-store','Content-Type':type,'X-Content-Type-Options':'nosniff'});
 if(!range){headers.set('Content-Range','bytes */'+size);stop();return new Response(null,{status:416,headers})}
 const {start,end,partial}=range;headers.set('Content-Length',String(end-start+1));if(partial)headers.set('Content-Range','bytes '+start+'-'+end+'/'+size);
 if(event.request.method==='HEAD'){stop();return new Response(null,{status:partial?206:200,headers})}
 let position=start;const body=new ReadableStream({async pull(controller){if(stopped){controller.error(Error('Stream closed'));return}try{const index=Math.floor(position/CHUNK),message=await ask('chunk',{index});const buffer=message.buffer,expected=Math.min(CHUNK,size-index*CHUNK);if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==expected)throw Error('Invalid chunk length');const offset=position-index*CHUNK,length=Math.min(expected-offset,end-position+1);controller.enqueue(new Uint8Array(buffer,offset,length));position+=length;if(position>end){controller.close();stop()}}catch(e){stop();controller.error(e)}},cancel(){stop()}},{highWaterMark:0});
 event.request.signal?.addEventListener('abort',stop,{once:true});return new Response(body,{status:partial?206:200,headers})
 }catch{stop();return new Response('Private stream unavailable',{status:503})}
}
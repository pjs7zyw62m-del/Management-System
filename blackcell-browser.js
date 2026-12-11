/* BLACKCELL private remote browser. The server supplies the actual browser chrome.
 * Keep the OS titlebar, without a second toolbar or direct external-site frames.
 * Cloudflare Access remains authoritative; the corporate owner gate is additional. */
const REMOTE='https://browser.blackcellcorp.com/';
export function mountBrowser(host,record,external,activity,options={}){
 if(options.gatewayEnabled)return mountCorporateBrowser(host,record,external,activity,options);
 const root=document.createElement('section');
 root.className='bc-selfhosted-browser';
 root.style.cssText='position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;background:#08090b;color:#f1f2f4;overflow:hidden';
 host.append(root);
 external.hidden=true;
 let frame=null, reconnect=null,disposed=false;
 if(!options.allowed){
  const note=document.createElement('p');note.style.cssText='margin:auto;padding:24px;text-align:center;max-width:440px';
  note.textContent='Private browser pilot: only the verified corporate owner can connect.';
  root.append(note);
 }else{
  external.href=REMOTE;external.target='_blank';external.rel='noopener noreferrer';external.textContent='Sign in ↗';external.title='Authenticate with Cloudflare if the embedded browser cannot connect';external.hidden=false;
  const connect=()=>{
   if(disposed)return;
   frame?.remove();
   frame=document.createElement('iframe');
   frame.title='BLACKCELL private browser display';
   frame.referrerPolicy='no-referrer';
   frame.setAttribute('allow','fullscreen; autoplay');
   frame.setAttribute('allowfullscreen','');
   frame.style.cssText='display:block;flex:1;width:100%;height:100%;min-height:0;border:0;background:#08090b';
   frame.src=REMOTE;
   root.replaceChildren(frame);
   activity?.();
  };
  reconnect=document.createElement('button');reconnect.type='button';reconnect.textContent='↻';reconnect.title='Reconnect browser display';reconnect.setAttribute('aria-label','Reconnect browser display');
  reconnect.style.cssText='flex:none;background:transparent;border:1px solid #ffffff28;border-radius:6px;color:inherit;cursor:pointer';
  reconnect.addEventListener('click',connect);
  external.parentElement?.insertBefore(reconnect,external);
  connect();
 }
 const touch=()=>activity?.();root.addEventListener('pointerdown',touch,{passive:true});
 record.cleanup=()=>{disposed=true;root.removeEventListener('pointerdown',touch);frame?.remove();frame=null;reconnect?.remove();root.remove()};
}

/* Opt-in corporate gateway. Keep the original owner pilot untouched until cutover. */
const CORPORATE_REMOTE='https://browser-session.blackcellcorp.com';
function mountCorporateBrowser(host,record,external,activity,options){
 external.hidden=true;
 const root=document.createElement('section');
 root.style.cssText='display:flex;flex-direction:column;width:100%;height:100%;min-height:0;background:#08090b;color:#f1f2f4';
 host.append(root);
 const status=document.createElement('p');status.style.cssText='margin:auto;padding:24px;text-align:center';
 const show=message=>{status.textContent=message;root.replaceChildren(status)};
 let disposed=false,frame=null,busy=false,renew=null;
 const revoke=()=>fetch(CORPORATE_REMOTE+'/_bc/close',{method:'POST',credentials:'include',keepalive:true}).catch(()=>{});
 async function authorize(){
  if(disposed||busy)return;busy=true;
  try{
   if(!options.allowed)throw Error('Corporate browser access is restricted.');
   if(!frame)show('Connecting to your private BLACKCELL Browser…');
   const {data,error}=await options.client.auth.getSession();
   if(error||!data?.session?.access_token)throw Error('Your BLACKCELL session has ended.');
   if(disposed)return;
   const response=await fetch(CORPORATE_REMOTE+'/_bc/session',{method:'POST',credentials:'include',headers:{Authorization:'Bearer '+data.session.access_token}});
   const result=await response.json();
   if(disposed){await revoke();return}
   if(!response.ok||result.ok!==true)throw Error(result.error||'Browser access unavailable.');
   if(!frame){
    frame=document.createElement('iframe');frame.title='BLACKCELL private browser display';frame.referrerPolicy='no-referrer';
    frame.setAttribute('allow','fullscreen; autoplay');frame.setAttribute('allowfullscreen','');
    frame.style.cssText='flex:1;width:100%;min-height:0;border:0';frame.src=CORPORATE_REMOTE+'/';
    root.replaceChildren(frame);activity?.();
   }
  }catch(error){frame?.remove();frame=null;if(!disposed)show(error.message||'Browser unavailable.')}
  finally{busy=false}
 }
 record.cleanup=()=>{disposed=true;clearInterval(renew);frame?.remove();root.remove();void revoke()};
 void authorize();renew=setInterval(authorize,60000);
}

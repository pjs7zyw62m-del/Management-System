/* BLACKCELL Browser: corporate gateway only. Never fall back to the raw owner endpoint. */
const GATEWAY='https://browser-session.blackcellcorp.com';
export function mountBrowser(host,record,external,activity,options={}){
 const root=document.createElement('section');
 root.className='bc-selfhosted-browser';
 root.style.cssText='position:absolute;inset:0;display:flex;flex-direction:column;min-width:0;min-height:0;background:#08090b;color:#f1f2f4;overflow:hidden';
 host.append(root);
 external.hidden=true;external.removeAttribute('href');external.remove();
 const titlebar=record.el?.querySelector('.os-window-head');
 const note=document.createElement('p');
 note.style.cssText='margin:auto;padding:24px;text-align:center;max-width:440px';
 let frame=null,disposed=false,busy=false,opened=false,renew=null,controller=null;
 const diagnostic=type=>window.dispatchEvent(new CustomEvent('blackcell:browser:diagnostic',{detail:{type}}));
 // Remote display density is independent of Firefox's web-page zoom.
 // Reduce the iframe's logical viewport and scale it back to its full host area.
 // Selkies can then negotiate a smaller remote resolution without clipping the display.
 const tablet=document.documentElement.classList.contains('bc-os-tablet');
 const phone=document.documentElement.classList.contains('bc-os-phone');
 const levels=[100,125,150,175,200];
 const scaleKey=phone?'bc-browser-phone-display-percent-v1':'bc-browser-tablet-display-percent-v1';
 // Mobile displays need readable sizing even before the gateway supports
 // a dedicated mobile profile. Keep tablet and desktop preferences separate.
 let displayPercent=phone?200:tablet?175:100;
 if(phone||tablet){try{const saved=Number(localStorage.getItem(scaleKey));if(levels.includes(saved))displayPercent=saved}catch(_){}}
 root.dataset.browserDevice=phone?'phone':tablet?'tablet':'desktop';
 function applyDisplayScale(){
  const zoom=displayPercent/100;
  if(frame){
   const size=(100/zoom)+'%';
   Object.assign(frame.style,{inset:'0 auto auto 0',width:size,height:size,transform:'scale('+zoom+')',transformOrigin:'0 0',maxWidth:'none',maxHeight:'none'});
  }
  diagnostic('display-scale');
  scaleValue.textContent=displayPercent+'%';
  smaller.disabled=displayPercent===levels[0];
  larger.disabled=displayPercent===levels[levels.length-1];
 }
 function adjustDisplay(direction){
  const index=levels.indexOf(displayPercent);
  displayPercent=levels[Math.max(0,Math.min(levels.length-1,index+direction))];
  try{localStorage.setItem(scaleKey,String(displayPercent))}catch(_){}
  applyDisplayScale();activity?.();
 }
 const show=message=>{note.textContent=message;root.replaceChildren(note)};
 const revoke=()=>fetch(GATEWAY+'/_bc/close',{method:'POST',credentials:'include',keepalive:true}).catch(()=>{});
 function drop(){frame?.remove();frame=null;if(opened){opened=false;void revoke()}}
 async function connect(){
  if(disposed||busy||!options.allowed)return;
  busy=true;reconnect.disabled=true;diagnostic(opened?'session-renew':'session-connect');
  if(!frame)show('Connecting securely with your BLACKCELL account…');
  try{
   const client=options.client||(await import('./corp-auth.js?v=20261114-transport-classification')).corporateClient();
   const {data,error}=await client.auth.getSession();
   if(disposed)return;
   if(error||!data?.session?.access_token)throw Error('Your BLACKCELL session has ended. Sign in again.');
   controller=new AbortController();
   const timer=setTimeout(()=>controller?.abort(),15000);
   let response;
   try{response=await fetch(GATEWAY+'/_bc/session?device='+(phone?'phone':tablet?'tablet':'desktop'),{method:'POST',credentials:'include',headers:{Authorization:'Bearer '+data.session.access_token},signal:controller.signal,redirect:'error'})}
   finally{clearTimeout(timer)}
   if(disposed){if(response.ok)void revoke();return}
   if(response.status===503)throw Error('Your private browser is not provisioned or is temporarily unavailable.');
   if(response.status===401||response.status===403)throw Error('BLACKCELL browser authorization was denied. Verify your corporate session.');
   if(!response.ok)throw Error('Browser gateway unavailable (HTTP '+response.status+'). Tap reconnect to retry.');
   const result=await response.json();
   if(disposed){void revoke();return}
   if(result.ok!==true)throw Error('The BLACKCELL gateway did not authorize this connection.');
   opened=true;diagnostic('session-authorized');
   // The phone backend already uses native-width display negotiation.
   // Avoid doubling the scale and shrinking its logical viewport again.
   if(phone&&result.mode==='phone'){displayPercent=100;root.dataset.browserMode='phone';applyDisplayScale()}
   if(!frame){
    frame=document.createElement('iframe');frame.title='BLACKCELL private browser display';
    frame.referrerPolicy='no-referrer';
    frame.setAttribute('allow','fullscreen; autoplay');frame.setAttribute('allowfullscreen','');
    frame.style.cssText='position:absolute;inset:0;display:block;width:100%;height:100%;min-width:0;min-height:0;border:0;background:#08090b';
    frame.addEventListener('load',()=>diagnostic('stream-frame-loaded'));
    applyDisplayScale();frame.src=GATEWAY+'/';root.replaceChildren(frame);activity?.();
   }
   if(!renew)renew=setInterval(connect,60000);
  }catch(error){
   if(!disposed){diagnostic('session-error');clearInterval(renew);renew=null;drop();show(error instanceof TypeError||error.name==='AbortError'?'Cannot reach the BLACKCELL browser gateway. Tap reconnect to retry.':error.message||'Browser connection failed.')}
  }finally{busy=false;controller=null;reconnect.disabled=false}
 }
 const reconnect=document.createElement('button');reconnect.type='button';reconnect.textContent='↻';
 reconnect.title='Reconnect BLACKCELL Browser';reconnect.setAttribute('aria-label',reconnect.title);
 reconnect.style.cssText='flex:none;background:transparent;border:1px solid #ffffff28;border-radius:6px;color:inherit;cursor:pointer';
 reconnect.addEventListener('click',()=>{if(busy||disposed)return;diagnostic('manual-reconnect');frame?.remove();frame=null;void connect()});
 const fullscreen=document.createElement('button');fullscreen.type='button';fullscreen.textContent='⛶';fullscreen.title='Toggle browser fullscreen';fullscreen.setAttribute('aria-label',fullscreen.title);fullscreen.style.cssText='flex:none;background:transparent;border:1px solid #ffffff28;border-radius:6px;color:inherit;cursor:pointer';
 fullscreen.addEventListener('click',()=>{if(!disposed)options.toggleFullscreen?.()});
 const scaleGroup=document.createElement('div');scaleGroup.setAttribute('role','group');scaleGroup.setAttribute('aria-label','Remote browser display size');
 scaleGroup.style.cssText='display:flex;align-items:center;gap:2px;flex:none;font:600 12px system-ui;color:inherit';
 const smaller=document.createElement('button'),larger=document.createElement('button'),scaleValue=document.createElement('span');
 for(const [button,label,name,direction] of [[smaller,'−','Decrease browser display size',-1],[larger,'+','Increase browser display size',1]]){
  button.type='button';button.textContent=label;button.title=name;button.setAttribute('aria-label',name);
  button.style.cssText='width:36px;height:36px;flex:none;border:1px solid #ffffff28;border-radius:6px;background:transparent;color:inherit;font:600 20px system-ui;touch-action:manipulation;cursor:pointer';
  button.addEventListener('pointerdown',event=>event.stopPropagation());
  button.addEventListener('click',()=>adjustDisplay(direction));
 }
 scaleValue.style.cssText='min-width:42px;text-align:center;font-variant-numeric:tabular-nums';
 scaleValue.setAttribute('aria-live','polite');scaleGroup.append(smaller,scaleValue,larger);applyDisplayScale();
 for(const button of [reconnect,fullscreen]){button.style.minWidth='40px';button.style.minHeight='36px';button.style.touchAction='manipulation';button.addEventListener('pointerdown',event=>event.stopPropagation())}
 if(options.allowed){if(tablet)titlebar?.append(scaleGroup);if(phone){reconnect.title='Reconnect mobile browser';reconnect.setAttribute('aria-label',reconnect.title)}titlebar?.append(reconnect,fullscreen);void connect()}
 else show('BLACKCELL Browser requires an authorized corporate account.');
 const touch=()=>activity?.();root.addEventListener('pointerdown',touch,{passive:true});
 record.cleanup=()=>{diagnostic('browser-close');disposed=true;clearInterval(renew);controller?.abort();root.removeEventListener('pointerdown',touch);drop();scaleGroup.remove();reconnect.remove();fullscreen.remove();root.remove()};
}

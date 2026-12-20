/* BLACKCELL touch typing: prevent focus magnification before keyboard opens.
 * Same-origin app documents only; no credentials, input values or remote content read.
 */
(()=>{
 'use strict';
 const ua=navigator.userAgent||'',appleTouch=/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1);
 const touch=appleTouch||/Android|Mobile/i.test(ua)||window.matchMedia('(pointer: coarse)').matches;
 if(!touch)return;
 const installed=new WeakSet();
 const fields='textarea,input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]):not([type=image]):not([type=color]),[contenteditable]:not([contenteditable=false])';
 const rules='html body :is('+fields+'){font-size:17px!important;-webkit-text-size-adjust:100%;text-size-adjust:100%;}';
 function applyViewport(doc){
  if(!appleTouch)return;
  const meta=doc.querySelector('meta[name="viewport"]');
  if(!meta)return;
  const parts=meta.content.split(',').map(s=>s.trim()).filter(s=>s&&!/^maximum-scale\s*=/i.test(s)&&!/^user-scalable\s*=/i.test(s));
  parts.push('maximum-scale=1');
  const value=parts.join(', ');
  if(meta.content!==value)meta.content=value;
 }
 function install(doc){
  if(!doc?.documentElement||installed.has(doc)||doc.documentElement.dataset.bcTouchInputGuard==='1')return;
  installed.add(doc);doc.documentElement.dataset.bcTouchInputGuard='1';
  applyViewport(doc);
  let style=doc.getElementById('bc-global-touch-input-guard');
  if(!style){style=doc.createElement('style');style.id='bc-global-touch-input-guard';style.textContent=rules;(doc.head||doc.documentElement).append(style);}
  function prepare(event){
   const target=event.target?.closest?.(fields);
   if(!target||target.disabled||target.readOnly)return;
   if(parseFloat(doc.defaultView.getComputedStyle(target).fontSize)<17)target.style.setProperty('font-size','17px','important');
  }
  for(const event of ['pointerdown','touchstart','focusin'])doc.addEventListener(event,prepare,{capture:true,passive:true});
  const frames=new WeakSet();
  function attach(frame){
   if(frames.has(frame))return;frames.add(frame);
   const visit=()=>{try{const child=frame.contentDocument;if(child&&child.location.origin===location.origin)install(child)}catch(_){}};
   frame.addEventListener('load',visit);visit();
  }
  function scan(node){if(node.nodeType!==1&&node.nodeType!==9)return;if(node.matches?.('iframe'))attach(node);node.querySelectorAll?.('iframe').forEach(attach)}
  scan(doc);
  new MutationObserver(changes=>{for(const change of changes)for(const node of change.addedNodes)scan(node)}).observe(doc.documentElement,{childList:true,subtree:true});
 }
 install(document);
})();

/* Shared site-wide diagnostic hook: inert unless a user explicitly starts a test. */
(()=>{try{
 if(window.__bcSiteDeviceTestLoaded||window.__bcSiteDeviceTestRequested)return;
 const key='bc.device-test.session.v1';
 const load=()=>{try{const s=JSON.parse(localStorage.getItem(key));if(!s||s.until<=Date.now()||s.until-Date.now()>20*60*1000||window.__bcSiteDeviceTestRequested)return;window.__bcSiteDeviceTestRequested=true;const tag=document.createElement('script');tag.src=new URL('/blackcell-site-device-test.js?v=20261220-omega490',location.origin).href;tag.onerror=()=>{window.__bcSiteDeviceTestRequested=false};(document.head||document.documentElement).append(tag)}catch{}};
 window.addEventListener('storage',e=>{if(e.key===key)load()});load();
}catch{}})();

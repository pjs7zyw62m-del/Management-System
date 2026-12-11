/* BLACKCELL site-wide device test. Explicit opt-in, local reports, 20 minute expiry. */
(()=>{
'use strict';
if(window.__bcSiteDeviceTestLoaded)return;window.__bcSiteDeviceTestLoaded=true;
const KEY='bc.device-test.session.v1',PREFIX='bc.device-test.report.v1.',MAX=20*60*1000;
const core=new URL('blackcell-device-diagnostics.js?v=20261211-2',document.currentScript.src).href;
const root=new URL('device-diagnostics/index.html',core).href;
const read=()=>{try{const s=JSON.parse(localStorage.getItem(KEY));return s&&typeof s.id==='string'&&Number.isFinite(s.until)&&s.until>Date.now()&&s.until-Date.now()<=MAX?s:null}catch{return null}};
const diagPage=location.pathname.includes('/device-diagnostics/');
let liveModule=null,lastHeartbeat=0,active=null,record=null,reportKey=null,clock=null,panel=null,frameObs=null,frameResize=null,frameListeners=[],frames=new WeakSet(),frameStats=[],running=false,stopping=false;
const role=()=>{const p=location.pathname.toLowerCase();if(p.includes('photo-ledger'))return 'redline';if(p.includes('corporate-chat'))return 'imessage';if(p.includes('blackcell-os'))return 'os';if(p.includes('browser'))return 'browser';return 'other-blackcell-app'};
async function liveProgress(phase,error=null,id=active?.id){
 if(window!==window.top||!id)return;
 try{const status=JSON.parse(localStorage.getItem('bc.device-test.live-status.v1'));if(status?.id!==id||status.until<=Date.now())return;
 const m=await(liveModule??=import(new URL('device-diagnostics/live-status.js?v=1',core).href));
 const a=document.querySelector('iframe[title="BLACKCELL private browser display"]');const app=a&&a.getClientRects().length?'browser':role()==='other-blackcell-app'?'other':role();
 await m.send(phase,app,error,id);
 }catch{}
}
function loadCore(){if(window.BLACKCELL_DEVICE_DIAG)return Promise.resolve();return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=core;s.onload=resolve;s.onerror=reject;document.head.append(s)})}
function scan(){
 if(!active)return;
 for(const f of document.querySelectorAll('iframe')){
  if(frames.has(f))continue;frames.add(f);
  const visit=()=>{
   if(!active)return;
   try{const doc=f.contentDocument;if(doc?.head&&doc.location.origin===location.origin){if(!doc.defaultView.__bcSiteDeviceTestLoaded){const s=doc.createElement('script');s.src=new URL('blackcell-site-device-test.js?v=20261211-1',core).href;doc.head.append(s)}return}}catch{}
   // Cross-origin stream: observe only host frame geometry, not its document or URL.
   if(f.title==='BLACKCELL private browser display'){
    frameResize?.observe(f);measureFrame(f);
   }
  };
  f.addEventListener('load',visit);frameListeners.push(()=>f.removeEventListener('load',visit));visit();
 }
}
function measureFrame(f){if(!active)return;const r=f.getBoundingClientRect();const entry={kind:'browser-stream-frame',ms:Date.now()-active.started,width:Math.round(r.width),height:Math.round(r.height)};const last=frameStats.at(-1);if(last?.width===entry.width&&last?.height===entry.height)return;frameStats.push(entry);if(frameStats.length>60)frameStats.shift()}
async function checkpoint(){
 if(!record||!reportKey)return;
 try{const r=await record.report();r.application=role();r.browserFrameMeasurements=frameStats.slice();r.browserFrameFocus=document.activeElement?.title==='BLACKCELL private browser display';const key=reportKey;if(!key)return;r.events=r.events.slice(-300);const keys=Object.keys(localStorage).filter(k=>k.startsWith(PREFIX+active?.id+'.'));if(!keys.includes(key)&&keys.length>=16)return;localStorage.setItem(key,JSON.stringify(r))}catch{}
}
function control(){
 if(window!==window.top||panel||diagPage)return;
 panel=document.createElement('aside');panel.dataset.bcDiagControl='1';panel.style.cssText='position:fixed;z-index:2147483000;top:env(safe-area-inset-top,0px);right:4px;max-width:92vw;background:#17171c;color:#fff;border:1px solid #bda36b;border-radius:9px;padding:6px;font:12px system-ui;box-shadow:0 2px 10px #0008';
 const status=document.createElement('span');status.textContent='Device test active · ';
 const b=document.createElement('button');b.type='button';b.textContent='Finish / export';b.style.cssText='font:600 12px system-ui;padding:6px;background:#d6ba82;color:#15110a;border:0;border-radius:6px';
 b.onclick=async()=>{try{localStorage.removeItem(KEY)}catch{}void liveProgress('finished');await stop();location.href=root+'?report=1'};
 panel.append(status,b);document.body.append(panel);
}
async function start(s){
 if(running||stopping||diagPage||!document.body)return;
 running=true;active=s;lastHeartbeat=0;frames=new WeakSet();frameStats=[];
 try{await loadCore();if(!read()||read().id!==s.id){running=false;active=null;return}
 reportKey=PREFIX+s.id+'.'+crypto.randomUUID();record=BLACKCELL_DEVICE_DIAG.create(role());await record.begin();if(!running||!active)return;frameResize=typeof ResizeObserver==='function'?new ResizeObserver(entries=>entries.forEach(e=>measureFrame(e.target))):null;scan();
 frameObs=new MutationObserver(changes=>{if(changes.some(c=>[...c.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('iframe')||n.querySelector?.('iframe')))))scan()});
 frameObs.observe(document.body,{subtree:true,childList:true});control();void liveProgress('running');lastHeartbeat=Date.now();clock=setInterval(()=>{if(!read()||read().id!==s.id){if(Date.now()>=s.until)void liveProgress('finished',null,s.id);void stop();return}void checkpoint();if(Date.now()-lastHeartbeat>=30000){lastHeartbeat=Date.now();void liveProgress('running')}},5000);void checkpoint();
 }catch{void liveProgress('error','app_recorder_failed',s.id);await stop()}
}
async function stop(){if(stopping)return;stopping=true;clearInterval(clock);frameObs?.disconnect();frameResize?.disconnect();for(const off of frameListeners.splice(0))off();panel?.remove();panel=null;record?.stop();await checkpoint();record=null;active=null;reportKey=null;running=false;stopping=false}
function sync(){const s=read();if(s&&!running)void start(s);else if(!s&&running)void stop()}
window.addEventListener('storage',e=>{if(e.key===KEY)sync()});window.addEventListener('pagehide',()=>{record?.stop();void checkpoint();clearInterval(clock);frameObs?.disconnect();frameResize?.disconnect();for(const off of frameListeners.splice(0))off()});window.addEventListener('pageshow',e=>{if(e.persisted){void stop().then(sync)}});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',sync,{once:true});else sync();
})();
/* BLACKCELL Device Intelligence 1.0 — local, opt-in, content-free diagnostics. */
(() => {
'use strict';
const version='1.0.0', cap=1200, num=x=>Number.isFinite(x)?Math.round(x*100)/100:null;
const editable=e=>e instanceof HTMLElement&&e.matches('textarea,input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]):not([type=password]):not([type=range]):not([type=reset]),[contenteditable=true]')&&!e.closest('[data-bc-diag-control]');
const label=e=>!editable(e)?'none':e.matches('.redline-message-entry')?'redline-composer':e.id==='bcDiagTest'?'test-field':e.tagName.toLowerCase();
function viewport(){
 const v=window.visualViewport;
 return {screenWidth:screen.width,screenHeight:screen.height,availableWidth:screen.availWidth,availableHeight:screen.availHeight,innerWidth:innerWidth,innerHeight:innerHeight,layoutWidth:document.documentElement.clientWidth,layoutHeight:document.documentElement.clientHeight,visualWidth:num(v?.width),visualHeight:num(v?.height),visualOffsetTop:num(v?.offsetTop),visualOffsetLeft:num(v?.offsetLeft),visualScale:num(v?.scale),devicePixelRatio:devicePixelRatio,orientation:screen.orientation?.type|| (innerWidth>innerHeight?'landscape':'portrait')};
}
async function profile(){
 const ua=navigator.userAgent||'', hints=navigator.userAgentData;
 let high={};try{high=await hints?.getHighEntropyValues(['model','platformVersion','fullVersionList'])||{}}catch{}
 return {platform:hints?.platform||(/Android/i.test(ua)?'Android':/iPhone|iPad/i.test(ua)?'iOS':'unknown'),model:high.model||null,platformVersion:high.platformVersion||ua.match(/Android ([\d.]+)/)?.[1]||null,browser:high.fullVersionList?.filter(x=>/Chrome|Chromium|Edge/i.test(x.brand))||ua.match(/(?:Chrome|Firefox|Version)\/([\d.]+)/)?.[0]||null,logicalCores:navigator.hardwareConcurrency||null,approxMemoryGB:navigator.deviceMemory||null,touchPoints:navigator.maxTouchPoints,displayMode:matchMedia('(display-mode: standalone)').matches?'standalone':'browser',connection:navigator.connection?{effectiveType:navigator.connection.effectiveType,estimatedDownlinkMbps:navigator.connection.downlink,estimatedRttMs:navigator.connection.rtt,dataSaver:navigator.connection.saveData}:null,viewport:viewport()};
}
function create(kind,onChange){
 let start=0,active=false,events=[],dropped=0,clean=[],observer=null,raf=0,tracked=null,lastOutside=-Infinity,lastInput=-Infinity,lastLayout='',base={},keyboard=false,counts={},device=null,finish=null;
 const since=()=>Math.round(performance.now()-start);
 const emit=(type,data={})=>{if(!active)return;counts[type]=(counts[type]||0)+1;const event={ms:since(),type,...data};if(events.length>=cap){events.shift();dropped++}events.push(event);onChange?.({counts:{...counts},keyboard,elapsedMs:since()});};
 const on=(target,name,fn,opt)=>{if(!target)return;target.addEventListener(name,fn,opt);clean.push(()=>target.removeEventListener(name,fn,opt));};
 function measure(){
  raf=0;if(!active)return;
  const v=viewport(),key=v.orientation,focus=editable(document.activeElement),h=v.visualHeight??v.innerHeight;
  if(!focus&&!keyboard)base[key]=Math.max(base[key]||0,h);
  const delta=Math.max(0,(base[key]||h)-h),next=delta>=100&&Math.abs((v.visualScale||1)-1)<0.15;
  if(next!==keyboard){keyboard=next;emit(next?'keyboard-likely-open':'keyboard-likely-closed',{heightDelta:num(delta),field:label(document.activeElement),recentInput:performance.now()-lastInput<2000,recentOutsideTap:performance.now()-lastOutside<1500});}
  const signature=JSON.stringify(v);if(signature!==lastLayout){lastLayout=signature;emit('viewport',v)}
 }
 const queue=()=>{if(!raf&&active)raf=requestAnimationFrame(measure)};
 async function begin(){
  if(active)return;active=true;start=performance.now();events=[];dropped=0;counts={};base={};keyboard=false;lastLayout='';tracked=null;lastOutside=lastInput=-Infinity;finish=null;device=null;
  measure();emit('start');
  on(document,'pointerdown',e=>{if(tracked&&e.target!==tracked&&!tracked.contains(e.target))lastOutside=performance.now()},true);
  on(document,'focusin',e=>{if(editable(e.target)){tracked=e.target;emit('focus-in',{field:label(tracked)});queue()}},true);
  on(document,'focusout',e=>{if(editable(e.target)){emit('focus-out',{field:label(e.target),recentOutsideTap:performance.now()-lastOutside<1500,recentInput:performance.now()-lastInput<2000,connected:e.target.isConnected});queue()}},true);
  on(document,'input',e=>{if(editable(e.target)){lastInput=performance.now();counts.inputEvents=(counts.inputEvents||0)+1}},true);
  for(const n of ['compositionstart','compositionend'])on(document,n,e=>{if(editable(e.target))emit(n,{field:label(e.target)})},true);
  on(window,'resize',queue,{passive:true});on(window.visualViewport,'resize',queue,{passive:true});on(window.visualViewport,'scroll',queue,{passive:true});
  on(window,'orientationchange',()=>{keyboard=false;emit('orientation-change');queue()});
  on(document,'visibilitychange',()=>emit('visibility',{hidden:document.hidden}));
  on(window,'pagehide',()=>{emit('pagehide');stop()});
  observer=new MutationObserver(()=>{if(tracked&&!tracked.isConnected){emit('focused-field-removed',{field:label(tracked)});tracked=null;queue()}});
  observer.observe(document.body,{childList:true,subtree:true});
  if(kind==='redline')for(const n of ['blackcell:redline:state','blackcell:redline:sender-tab','blackcell:redline:receiver-ready'])on(window,n,()=>{counts[n]=(counts[n]||0)+1;queue()});
  on(window,'blackcell:browser:diagnostic',e=>{const type=e.detail?.type;if(['display-scale','session-renew','session-connect','session-authorized','stream-frame-loaded','session-error','manual-reconnect','browser-close'].includes(type))emit('browser-'+type)});
  const started=start;const p=await profile();if(start===started)device=p;
 }
 function stop(){if(!active)return;emit('stop');finish=since();active=false;for(const fn of clean.splice(0))fn();observer?.disconnect();observer=null;if(raf)cancelAnimationFrame(raf);raf=0;tracked=null;}
 async function report(){return {schema:'blackcell-device-diagnostics',version,mode:kind,device:device||await profile(),durationMs:finish??since(),finalViewport:viewport(),counts:{...counts},droppedEvents:dropped,events:[...events],limitations:['Keyboard visibility inferred from viewport changes; floating keyboards may not be detected.','Focus loss and nearby events do not prove causation.','Connection estimate is not an upload/download speed test.','No message text, key values, photos, account identifiers, URLs or credentials recorded.']}}
 return {begin,stop,report,isActive:()=>active,mark:(name)=>{if(['test-update','manual-keyboard-issue'].includes(name))emit(name)}};
}
function save(report){const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='blackcell-device-'+report.mode+'-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
window.BLACKCELL_DEVICE_DIAG={create,save,profile};
})();
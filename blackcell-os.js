import {animateGenie} from './blackcell-os-genie.js?v=1';
import {mountBlackcellConnect} from './blackcell-connect.js?v=turn1-history1';
import {createChatUnreadMonitor} from './blackcell-chat-unread.js?v=1';
import {mountPhoneNavigation} from './blackcell-os-phone-navigation.js?v=1';
import {mountWorldMonitor} from './blackcell-os-world-monitor.js?v=20261211-visible1';
import {createWorkspaceLock,verifyWorkspacePassword} from './blackcell-os-session.js?v=1';
import {mountStorageWidget} from './blackcell-os-storage-widget.js?v=20261211-visible1';
import {createWallpaperController} from './blackcell-os-wallpaper.js?v=1';
let stopStorageWidget=()=>{},securityNotifications=null,osNoticeHistory=[];
let browserModule,filesModule,personalPhotosModule;
const BASE_OS_PREFS={reduceMotion:false,dockLabels:true,dockAutoHide:true,dockPosition:'bottom',autoLockMinutes:5,wallpaper:'midnight',
 wallpaperSchemaVersion:2,wallpaperMode:'all',wallpaperFit:'cover',wallpaperPosition:'center',
 wallpaperDim:12,wallpaperBlur:0,wallpaperImages:{all:'',phone:'',tablet:'',desktop:''},wallpaperHistory:[],desktopClean:true,desktopSearchVisible:true,windowControlSize:'small',desktopClockFormat:'12h',desktopClockVisible:true,ambientClockSize:110,ambientDateSize:23,ambientOpacity:85,ambientWeight:'light',ambientColor:'auto',ambientTimeVisible:true,ambientDateVisible:true};
let settingsModule,desktopPrefs={...BASE_OS_PREFS},wallpaperManager=null;
function prefKey(){return 'bc.os.preferences.v1:'+String(storeProfile||'preview')}
let dockHideTimer=null,dockIdleTimer=null;
function desktopMaximizedDock(){const shell=$('desktop'),tablet=document.documentElement.classList.contains('bc-os-tablet');return !!shell&&!document.documentElement.classList.contains('bc-os-phone')&&(tablet||innerWidth>620)&&!!shell.querySelector(tablet?':scope > .os-window:not(.bc-os-window-compact):not([hidden])':':scope > .os-window.is-max:not([hidden])');}
function dockAutoHideActive(){return desktopPrefs.dockAutoHide||desktopMaximizedDock();}
function syncMaximizedDock(){const shell=$('desktop');if(!shell)return;const forced=desktopMaximizedDock(),changed=shell.classList.contains('bc-maximized-dock')!==forced;shell.classList.toggle('bc-maximized-dock',forced);shell.classList.toggle('os-dock-auto-hide',dockAutoHideActive());if(changed)dockReveal(false);}
function dockReveal(show){
 const shell=$('desktop');if(!shell)return;
 clearTimeout(dockHideTimer);clearTimeout(dockIdleTimer);
 const revealed=!!show&&dockAutoHideActive();
 shell.classList.toggle('os-dock-revealed',revealed);
 const edge=shell.querySelector('.os-dock-edge');
 edge?.setAttribute('aria-expanded',String(revealed));
 // Touch devices do not generate a reliable mouseleave after tapping the reveal handle.
 // Collapse after a short idle interval, unless a pointer or keyboard focus is within the dock.
 if(revealed)dockIdleTimer=setTimeout(()=>{
  const dock=shell.querySelector('.dockwrap .dock');
  if(dock?.matches(':hover')||dock?.contains(document.activeElement)){dockReveal(true);return}
  dockReveal(false);
 },4800);
}
function setupAutoHideDock(){
 const shell=$('desktop'),wrap=shell?.querySelector('.dockwrap'),dock=wrap?.querySelector('.dock');if(!dock||shell.querySelector('.os-dock-edge'))return;
 window.addEventListener('resize',syncMaximizedDock,{passive:true});
 const dockDeviceObserver=new MutationObserver(syncMaximizedDock);dockDeviceObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
 const edge=document.createElement('button');edge.type='button';edge.className='os-dock-edge';edge.setAttribute('aria-label','Show application dock');edge.setAttribute('aria-expanded','false');dock.id='osApplicationDock';edge.setAttribute('aria-controls',dock.id);wrap.before(edge);
 const hideSoon=()=>{clearTimeout(dockHideTimer);dockHideTimer=setTimeout(()=>{if(!edge.matches(':hover')&&!dock.matches(':hover')&&!dock.querySelector(':focus-visible')&&!edge.matches(':focus-visible'))dockReveal(false)},260)};
 edge.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'&&dockAutoHideActive())dockReveal(true)});
 edge.addEventListener('pointerleave',hideSoon);
 edge.addEventListener('click',()=>{if(dockAutoHideActive())dockReveal(true)});
 let dockSwipe=null;edge.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&document.documentElement.classList.contains('bc-os-tablet')){dockSwipe={id:e.pointerId};try{edge.setPointerCapture(e.pointerId)}catch(_){}}});edge.addEventListener('pointerup',e=>{if(dockSwipe?.id!==e.pointerId)return;dockSwipe=null;if(dockAutoHideActive())dockReveal(true)});edge.addEventListener('pointercancel',()=>{dockSwipe=null});
 edge.addEventListener('focus',()=>{if(edge.matches(':focus-visible'))dockReveal(true)});
 edge.addEventListener('focusout',hideSoon);
 dock.addEventListener('pointerenter',()=>{if(dockAutoHideActive())dockReveal(true)});
 dock.addEventListener('pointerleave',hideSoon);
 dock.addEventListener('focusin',()=>{if(dockAutoHideActive())dockReveal(true)});
 dock.addEventListener('focusout',hideSoon);
 dock.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!dockAutoHideActive())return;if(e.detail>0)b.blur();dockReveal(false)});
 document.addEventListener('pointerdown',e=>{if(dockAutoHideActive()&&!wrap.contains(e.target)&&e.target!==edge)dockReveal(false)},{capture:true,passive:true});
 window.addEventListener('blur',()=>{if(dockAutoHideActive())dockReveal(false)});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&shell.classList.contains('os-dock-revealed')){dockReveal(false);if(dock.contains(document.activeElement)||document.activeElement===edge)shell.querySelector('.menubar button')?.focus({preventScroll:true})}});
}
function computerDesktop(){return innerWidth>620&&!document.documentElement.matches('.bc-os-phone,.bc-os-tablet')}
function syncCleanDesktop(){const shell=$('desktop');if(!shell)return;const computer=computerDesktop()||document.documentElement.classList.contains('bc-os-tablet');shell.classList.toggle('bc-macos-desktop',computer||desktopPrefs.desktopClean!==false);if(computer)shell.classList.remove('bc-macos-apps-open','bc-macos-widgets-open')}
window.addEventListener('resize',syncCleanDesktop,{passive:true});
new MutationObserver(syncCleanDesktop).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
function applyDesktopPrefs(){
 const shell=$('desktop');if(!shell)return;setupAutoHideDock();
 shell.dataset.bcWallpaper=['midnight','obsidian','skyline','custom'].includes(desktopPrefs.wallpaper)?desktopPrefs.wallpaper:'midnight';
 shell.classList.toggle('os-reduce-motion',desktopPrefs.reduceMotion);
 shell.classList.toggle('os-hide-dock-labels',!desktopPrefs.dockLabels);
 syncMaximizedDock();shell.dataset.bcDockPosition=desktopPrefs.dockPosition||'bottom';
 syncCleanDesktop();
 shell.dataset.bcWindowControlSize=desktopPrefs.windowControlSize||'small';
 shell.dataset.bcDesktopSearch=desktopPrefs.desktopSearchVisible!==false?'visible':'hidden';
 shell.dataset.bcDesktopClock=desktopPrefs.desktopClockVisible!==false?'visible':'hidden';
 shell.dataset.bcAmbientTime=desktopPrefs.ambientTimeVisible!==false?'visible':'hidden';
 shell.dataset.bcAmbientDate=desktopPrefs.ambientDateVisible!==false?'visible':'hidden';
 shell.dataset.bcAmbientColor=desktopPrefs.ambientColor;
 shell.style.setProperty('--bc-ambient-clock-size',desktopPrefs.ambientClockSize+'px');
 shell.style.setProperty('--bc-ambient-date-size',desktopPrefs.ambientDateSize+'px');
 shell.style.setProperty('--bc-ambient-opacity',String(desktopPrefs.ambientOpacity/100));
 shell.style.setProperty('--bc-ambient-weight',String({thin:200,light:300,regular:400,medium:500}[desktopPrefs.ambientWeight]||300));
 clock();
 window.dispatchEvent(new Event('blackcell:clock-preference-updated'));
 window.dispatchEvent(new Event('blackcell:search-preference-updated'));
 dockReveal(false);void wallpaperManager?.sync();
}
const cloudDesktopCache=new Map();let cloudDesktopAccount=null;let cloudDesktopWrites=Promise.resolve();let cloudDesktopRevision=0;let cloudDesktopReading=false;
const cloudDesktopStore={getItem:key=>cloudDesktopCache.get(key)??null,setItem:(key,value)=>cloudDesktopCache.set(key,String(value)),removeItem:key=>cloudDesktopCache.delete(key)};
function preferenceStores(){const stores=cloudDesktopAccount===storeProfile&&storeProfile?[{name:'cloud',store:cloudDesktopStore}]:[];for(const name of ['localStorage','sessionStorage']){try{stores.push({name,store:window[name]})}catch(_){}}return stores}
function readDesktopPrefs(){
 const defaults={...BASE_OS_PREFS,wallpaperImages:{...BASE_OS_PREFS.wallpaperImages},wallpaperHistory:[]};
 const options=[];
 for(const {name,store} of preferenceStores()){try{const raw=JSON.parse(store.getItem(prefKey())||'null');if(raw&&typeof raw==='object')options.push({raw,name})}catch(_){}}
 options.sort((a,b)=>a.name==='cloud'?-1:b.name==='cloud'?1:(Number(b.raw.savedAt)||0)-(Number(a.raw.savedAt)||0));
 const p=options[0]?.raw;
 if(p){
  for(const key of Object.keys(defaults)){
   const v=p[key];
   if(key==='autoLockMinutes'){if([0,1,5,10,15,30,60].includes(v))defaults[key]=v}
   else if(key==='wallpaper'){if(['midnight','obsidian','skyline','custom'].includes(v))defaults[key]=v}
   else if(key==='wallpaperSchemaVersion'){defaults[key]=Number(v)===2?2:1}
   else if(key==='dockPosition'){if(['bottom','left','right'].includes(v))defaults[key]=v}
   else if(['ambientClockSize','ambientDateSize','ambientOpacity'].includes(key)){const bounds={ambientClockSize:[40,160],ambientDateSize:[12,34],ambientOpacity:[20,100]}[key];if(Number.isInteger(v)&&v>=bounds[0]&&v<=bounds[1])defaults[key]=v}
   else if(key==='ambientWeight'){if(['thin','light','regular','medium'].includes(v))defaults[key]=v}
   else if(key==='ambientColor'){if(['auto','white','dark'].includes(v))defaults[key]=v}
   else if(key==='desktopClockFormat'){if(['12h','24h'].includes(v))defaults[key]=v}
   else if(key==='windowControlSize'){if(['small','medium','large'].includes(v))defaults[key]=v}
   else if(key==='wallpaperMode'){if(['all','separate'].includes(v))defaults[key]=v}
   else if(key==='wallpaperFit'){if(['cover','contain','center'].includes(v))defaults[key]=v}
   else if(key==='wallpaperPosition'){if(['center','top','bottom'].includes(v))defaults[key]=v}
   else if(key==='wallpaperDim'){if(Number.isInteger(v)&&v>=0&&v<=75)defaults[key]=v}
   else if(key==='wallpaperBlur'){if(Number.isInteger(v)&&v>=0&&v<=14)defaults[key]=v}
   else if(key==='wallpaperImages'){if(v&&typeof v==='object'&&!Array.isArray(v))for(const t of ['all','phone','tablet','desktop'])if(typeof v[t]==='string'&&v[t].length<=220)defaults.wallpaperImages[t]=v[t]}
   else if(key==='wallpaperHistory'){if(Array.isArray(v))defaults.wallpaperHistory=v.filter(e=>e&&typeof e.path==='string'&&e.path.length<=220).slice(0,8)}
   else if(typeof v==='boolean')defaults[key]=v;
  }
  if(!p.wallpaperSchemaVersion&&defaults.wallpaper==='obsidian')defaults.wallpaper='midnight';
 }
 defaults.wallpaperSchemaVersion=2;
 return {prefs:defaults,savedAt:Number(p?.savedAt)||0,source:options[0]?.name||null};
}
let desktopPrefsSavedAt=0;
function initDesktopPrefs(){const saved=readDesktopPrefs();desktopPrefs=saved.prefs;desktopPrefsSavedAt=saved.savedAt;applyDesktopPrefs()}
function setDesktopPref(key,value){
 if(key==='desktopClean'&&(computerDesktop()||document.documentElement.classList.contains('bc-os-tablet')))return {ok:true,message:'The clean desktop is always enabled on computers.'};
 const choices={ambientWeight:['thin','light','regular','medium'],ambientColor:['auto','white','dark'],desktopClockFormat:['12h','24h'],windowControlSize:['small','medium','large'],dockPosition:['bottom','left','right'],autoLockMinutes:[0,1,5,10,15,30,60],wallpaper:['midnight','obsidian','skyline','custom'],wallpaperMode:['all','separate'],wallpaperFit:['cover','contain','center'],wallpaperPosition:['center','top','bottom']};
 const flags=['reduceMotion','dockLabels','dockAutoHide','desktopClean','desktopSearchVisible','desktopClockVisible','ambientTimeVisible','ambientDateVisible'],ranges={wallpaperDim:75,wallpaperBlur:14,ambientClockSize:160,ambientDateSize:34,ambientOpacity:100};
 if(![...Object.keys(choices),...flags,...Object.keys(ranges),'wallpaperImages','wallpaperHistory'].includes(key))return {ok:false,message:'Unknown preference.'};
 if(Object.hasOwn(choices,key)&&!choices[key].includes(value))return {ok:false,message:'Invalid selection.'};
 if(Object.hasOwn(ranges,key)&&(!Number.isInteger(value)||value<({ambientClockSize:40,ambientDateSize:12,ambientOpacity:20}[key]||0)||value>ranges[key]))return {ok:false,message:'Invalid intensity.'};
 if(key==='wallpaperImages'&&(!value||typeof value!=='object'||Array.isArray(value)||['all','phone','tablet','desktop'].some(t=>typeof value[t]!=='string'||value[t].length>220)))return {ok:false,message:'Invalid wallpaper file.'};
 if(key==='wallpaperHistory'&&(!Array.isArray(value)||value.length>8))return {ok:false,message:'Invalid wallpaper history.'};
 desktopPrefs[key]=flags.includes(key)?!!value:value;
 desktopPrefs.wallpaperSchemaVersion=2;applyDesktopPrefs();
 desktopPrefsSavedAt=Math.max(Date.now(),desktopPrefsSavedAt+1);
 const record=JSON.stringify({...desktopPrefs,savedAt:desktopPrefsSavedAt});void cloudWorkspaceSave('settings',record);
 const saved=[];
 for(const {name,store} of preferenceStores()){try{store.setItem(prefKey(),record);if(store.getItem(prefKey())===record)saved.push(name)}catch(_){}}
 if(saved.includes('localStorage'))return {ok:true,message:'Saved to this browser. Your setting will be restored after refresh.'};
 if(saved.includes('sessionStorage'))return {ok:true,message:'Saved for this tab. Survives refresh; browser storage is unavailable for future sessions.'};
 return {ok:false,message:'Browser storage is blocked. This change is active but cannot be saved after refresh.'};
}
function openStoreSection(category='discover'){showApp('store',{category});windows.get('store')?.selectCategory?.(category)}
window.addEventListener('blackcell:open-wallpaper-settings',()=>{if(active||preview)openAppOrStore('settings','appearance')});
function openAppOrStore(id,section=null){if(preview||installedApp(id)){showApp(id,section?{section}:null);if(section)windows.get(id)?.selectSettings?.(section)}else{openStoreSection('discover');if(!preview)osNotice('Reinstall this application from the App Store.')}}

let corporateClient,corporateAuthorize;
const $=id=>document.getElementById(id),preview=document.body.dataset.preview==='true';
wallpaperManager=createWallpaperController({getClient:()=>client,getAccount:()=>storeProfile,getPrefs:()=>desktopPrefs,setPreference:setDesktopPref,isPreview:()=>preview,getCloudReady:()=>workspaceCloudReady,awaitSync:()=>cloudDesktopWrites});
/* Responsive presentation only; authentication and application permissions are independent. */
function osDeviceMode({ua='',touches=0,screenWidth=0,screenHeight=0,width=0}){
 const short=Math.min(screenWidth||Infinity,screenHeight||Infinity),phone=/iPhone|iPod|Windows Phone|Android.*Mobile/i.test(ua)||(touches>0&&short<650),tablet=/iPad/i.test(ua)||(/Macintosh|MacIntel/i.test(ua)&&touches>1)||(/Android/i.test(ua)&&!phone);
 return phone||width<=620?'phone':tablet?'tablet':'desktop';
}
function syncOSDeviceLayout(){
 const root=document.documentElement,mode=osDeviceMode({ua:navigator.userAgent||'',touches:navigator.maxTouchPoints||0,screenWidth:screen.width,screenHeight:screen.height,width:innerWidth});
 root.classList.toggle('bc-os-phone',mode==='phone');root.classList.toggle('bc-os-tablet',mode==='tablet');
 const viewport=window.visualViewport,scaled=viewport&&Math.abs(viewport.scale-1)<.02;
 if(mode!=='desktop'&&scaled&&viewport.height>0){root.style.setProperty('--bc-touch-height',Math.round(viewport.height)+'px');root.classList.toggle('bc-os-keyboard',innerHeight-viewport.height>120)}
 else{root.style.removeProperty('--bc-touch-height');root.classList.remove('bc-os-keyboard')}
}
const liteDevice=()=>document.documentElement.classList.contains('bc-lite-device');
const touchOS=()=>document.documentElement.classList.contains('bc-os-phone')||document.documentElement.classList.contains('bc-os-tablet');
syncOSDeviceLayout();window.addEventListener('resize',syncOSDeviceLayout,{passive:true});window.addEventListener('resize',()=>void wallpaperManager?.sync(),{passive:true});window.addEventListener('orientationchange',syncOSDeviceLayout,{passive:true});window.visualViewport?.addEventListener('resize',syncOSDeviceLayout,{passive:true});
let client,embeddedAdmin=false,owner=false,active=false,leaving=false,last=Date.now(),touched=Date.now(),touching=false,checking=false;
const IDLE=60*60*1000;
let workspaceLock=null,bootComplete=false;
const BOOT_MIN_MS=1100,BOOT_COMPLETE_HOLD_MS=250;
const VERIFY_DEADLINE_MS=25000,CATALOG_DEADLINE_MS=10000;
let recoveryTimer=null,recoveryAttempts=0,recoveryAccount=null,recoveryLast=null,bootInProgress=false,runtimeWired=false;
function stopRecovery(){if(recoveryTimer!==null){clearTimeout(recoveryTimer);recoveryTimer=null}}
function scheduleRecovery(delay){stopRecovery();if(leaving||$('gate').dataset.state!=='paused')return;recoveryTimer=setTimeout(()=>{recoveryTimer=null;void retryVerification()},delay)}
function recoveryDelay(attempt){return Math.min(30000,2000*2**Math.min(Math.max(0,attempt-1),4))}
async function retryVerification(){if(leaving||$('gate').dataset.state!=='paused')return;if(bootInProgress||checking||touching){scheduleRecovery(1000);return}if(navigator.onLine===false){$('gateMessage').textContent='Connection interrupted. BLACKCELL will reconnect automatically when you are online. Your sign-in is retained.';scheduleRecovery(15000);return}stopRecovery();await bootOS()}

async function osDeadline(promise,label,ms=VERIFY_DEADLINE_MS){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error(label+' timed out'),{osStep:label})),ms)})])}finally{clearTimeout(timer)}}
function checkedIdentity(){return osDeadline(corporateAuthorize(client,{allowLedgerOnly:true,classifyTransport:true}),'Identity verification')}
function checkedSecurity(){return osDeadline(client.rpc(owner?'corp_code_status':'corp_employee_code_status'),'Security verification')}
let bootStarted=null,bootTarget=0,bootTimer=null;
function stopBootProgress(){if(bootTimer!==null){clearInterval(bootTimer);bootTimer=null}}
function drawBootProgress(){const gate=$('gate');if(!gate||gate.dataset.state!=='boot'||bootStarted===null){stopBootProgress();return}const elapsed=Math.max(0,performance.now()-bootStarted);const value=Math.min(bootTarget,100,elapsed/BOOT_MIN_MS*100);const progress=$('osBootProgress');if(progress)progress.style.width=value.toFixed(2)+'%';}
function bootStage(value,message){const gate=$('gate');if(!gate)return;gate.dataset.state='boot';if(bootStarted===null){bootStarted=performance.now();bootTimer=setInterval(drawBootProgress,liteDevice()?180:45)}bootTarget=Math.max(bootTarget,value);$('gateMessage').textContent=value===100?'Starting your desktop…':message;drawBootProgress();}
async function finishBoot(){
 // A fresh approval triggers the cinematic only after the real OS is ready.
 if(!preview&&active&&!leaving&&!workspaceLock?.isLocked()&&$('gate').dataset.state==='boot'&&window.bcVerifiedOsLaunch){
  let fresh=false;try{fresh=window.bcVerifiedOsLaunch.consume()}catch(_){}
  if(!liteDevice()&&(fresh||(!bootComplete&&recoveryAttempts===0&&window.bcVerifiedOsLaunch.isMobile()))){
   stopBootProgress();
   const ready=()=>active&&!leaving&&!workspaceLock?.isLocked()&&$('gate').dataset.state==='boot';
   const reveal=()=>{if(!ready())return false;bootComplete=true;$('gate').hidden=true;$('desktop').hidden=false;applyAppLayout();window.dispatchEvent(new Event('blackcell:desktop-ready'));return true};
   try{return await window.bcVerifiedOsLaunch.run({gate:$('gate'),desktop:$('desktop'),ready,reveal,reduceMotion:desktopPrefs.reduceMotion})}catch(_){if(bootComplete)return true;if(!ready())return false;return reveal()}
  }
 }
 if(!liteDevice()&&!preview&&recoveryAttempts===0&&!workspaceLock?.isLocked()&&!desktopPrefs.reduceMotion&&bootStarted!==null){
  const remaining=Math.max(0,BOOT_MIN_MS-(performance.now()-bootStarted));if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
  if(!active||leaving||$('gate').dataset.state!=='boot'){stopBootProgress();return false}
  drawBootProgress();$('gateMessage').textContent='Workspace ready';await new Promise(resolve=>setTimeout(resolve,BOOT_COMPLETE_HOLD_MS));
 }
 stopBootProgress();
 if(!preview&&(!active||leaving||$('gate').dataset.state!=='boot'))return false;
 bootComplete=true;$('gate').hidden=true;if(!workspaceLock?.isLocked())$('desktop').hidden=false;applyAppLayout();window.dispatchEvent(new Event('blackcell:desktop-ready'));return true;
}
function setupWorkspaceLock(){if(workspaceLock)return;workspaceLock=createWorkspaceLock({host:$('desktop'),preview,account:()=>({id:storeProfile,name:$('memberName').textContent,initials:$('initials').textContent}),usable:()=>!leaving&&(active||preview),verify:async secret=>{const verified=await verifyWorkspacePassword(client,storeProfile,secret);if(!verified.ok)return verified;const result=await corporateAuthorize(client,{allowLedgerOnly:true});if(!result.ok||result.user.id!==storeProfile||!memberAllowed(result.member)||(!owner&&result.member.access_scope==='ledger_only'))return {ok:false,message:'Corporate session has expired. Sign Out and authenticate again.'};const {data,error}=await client.rpc(owner?'corp_code_status':'corp_employee_code_status');if(error||data?.ok!==true||data?.verified!==true)return {ok:false,message:'Corporate security verification expired. Sign Out and authenticate again.'};return {ok:true}},onLock:()=>{finishGenieTransitions();phoneNavigation.dismiss();if(!preview)window.BLACKCELL_SYSTEM_SOUNDS?.play('lock');closeAppPasswordPrompt();hideProtectedWindows();const parked=$('osParkedChatRail');if(parked){parked.hidden=true;parked.replaceChildren();parked.dataset.phoneLane='false';window.dispatchEvent(new Event('blackcell:phone-chat-lane-change'));}securityNotifications?.pause();chatUnreadMonitor?.reset();connectController?.stop();closeRecycleBin();finishAppRearrange();cancelAppHold();closeAppContext();closeMenu();dockReveal(false);saveWorkspace();for(const r of windows.values()){if(r.frame)pauseFrameMedia(r.frame);for(const media of r.el.querySelectorAll('video,audio'))try{media.pause()}catch(_){}}},onUnlock:()=>{if(!preview)window.BLACKCELL_SYSTEM_SOUNDS?.play('unlock');syncParkedChatBubbles();last=Date.now();if(bootComplete)$('desktop').hidden=false;applyAppLayout();void activity();void recheck();void securityNotifications?.refresh();void chatUnreadMonitor?.refresh()},onSignOut:()=>void signOut()});}
function lockWorkspace(mode='lock'){if(!workspaceLock||workspaceLock.isLocked())return;workspaceLock.lock(mode);}

// Explicit user-confirmed restart is separate from the conservative automatic update policy.
let manualRestartInProgress=false,manualRestartSnapshotFrozen=false;
async function forceRestartWorkspace(d){
 if(manualRestartInProgress||(!active&&!preview)||leaving||workspaceLock?.isLocked())return;
 manualRestartInProgress=true;
 const confirmButton=d.querySelector('.bc-restart-confirm'),cancelButton=d.querySelector('.bc-restart-cancel'),description=d.querySelector('#bcRestartDesc');
 confirmButton.disabled=true;cancelButton.disabled=true;confirmButton.textContent='Restarting…';
 description.textContent='Saving workspace and closing applications…';
 const records=[...windows.values()];
 // Snapshot BEFORE disposal. Neither dispose(), pagehide nor visibilitychange
 // may overwrite it with the now-empty workspace.
 const saved=saveWorkspace()===true;
 manualRestartSnapshotFrozen=true;
 if(!saved)description.textContent='Workspace storage unavailable. Restarting anyway; some positions may not be restored.';
 // Only use established application save/close hooks. Never submit arbitrary
 // forms or copy passwords, message text or uploaded files to browser storage.
 const saves=records.map(async r=>{
  try{if(r.frame){const child=r.frame.contentWindow;const hook=child?.BLACKCELL_OS_BEFORE_CLOSE;if(typeof hook==='function')await hook.call(child)}}catch(_){}
 });
 let timeout;
 try{await Promise.race([Promise.allSettled(saves),new Promise(resolve=>{timeout=setTimeout(resolve,2500)})])}finally{clearTimeout(timeout)}
 // No busy flags or retained/suspended windows may veto this explicit restart.
 try{phoneNavigation.dismiss()}catch(_){}
 for(const r of [...windows.values()]){
  try{if(r.frame)pauseFrameMedia(r.frame);for(const m of r.el.querySelectorAll('video,audio'))m.pause()}catch(_){}
  try{dispose(r,true)}catch(_){
   // A throwing cleanup must not keep a frame or window alive.
   try{r.frame?.remove()}catch(_){}
   try{r.el?.remove()}catch(_){}
   try{r.release?.()}catch(_){}
   windows.delete(r.id);
  }
 }
 description.textContent=saved?'Restarting BLACKCELL OS…':'Restarting BLACKCELL OS · workspace restoration unavailable.';
 const url=new URL(location.href);url.searchParams.set('releaseCheck',String(Date.now()));
 // Preserve the authenticated session; reload only this OS, not the server.
 location.replace(url.href);
}
function restartWorkspace(){
 if((!active&&!preview)||leaving||workspaceLock?.isLocked()||manualRestartInProgress)return;
 let d=document.getElementById('bcRestartDialog');
 if(!d){
  d=document.createElement('dialog');d.id='bcRestartDialog';d.className='bc-restart-dialog';
  d.innerHTML='<div class="bc-restart-card"><div class="bc-restart-symbol" aria-hidden="true">↻</div><h2 id="bcRestartTitle">Restart BLACKCELL OS?</h2><p id="bcRestartDesc">BLACKCELL will save your workspace, close every app and restart. Unsaved drafts, active uploads and calls may be interrupted. Your corporate login is retained.</p><div class="bc-restart-actions"><button type="button" class="bc-restart-cancel">Cancel</button><button type="button" class="bc-restart-confirm">Restart</button></div></div>';
  d.setAttribute('aria-labelledby','bcRestartTitle');d.setAttribute('aria-describedby','bcRestartDesc');document.body.append(d);
  d.querySelector('.bc-restart-cancel').onclick=()=>d.close('cancel');
  d.querySelector('.bc-restart-confirm').onclick=()=>void forceRestartWorkspace(d);
  d.addEventListener('cancel',e=>{if(manualRestartInProgress)e.preventDefault()});
 }
 if(!d.open){d.showModal();d.querySelector('.bc-restart-cancel').focus()}
}
const dockDefaults=new Set([...document.querySelectorAll('.dock [data-open]')].map(b=>b.dataset.open));
// Uniform Intelligence retired from the OS catalog; existing media is retained.
let dockOverrides=new Map();
let storeModule,storeProfile=null,widgetState=null,storeInstalled=new Set(),storeRules=new Map(),storeAdmin=false,storeLevel=null,storeError='',storeSequence=0,storeMutating=false,catalogPending=null;
// Catalog metadata for recently released apps. Permissions always come from corp_app_store.
let pinGrantedUid=null,pinProbe=0;
async function refreshPinPilot(){
 const uid=storeProfile,probe=++pinProbe;if(!uid||!active||leaving||preview)return;
 let granted=false;try{const {createPinApi}=await import('./blackcell-pin/api.js?v=20261211-pin-nav1');await createPinApi({client,userId:uid,alive:()=>active&&!leaving&&storeProfile===uid}).boards();granted=true}catch(_){}
 if(probe!==pinProbe||!active||leaving||storeProfile!==uid)return;
 const next=granted?uid:null;if(next===pinGrantedUid)return;pinGrantedUid=next;ensureReleaseTiles();syncStore();
}
const releasedApps={
 pin:{title:'BLACKCELL PIN',sub:'Private shared photo boards',url:'blackcell-pin.html?osApp=pin',desc:'Permanent invitation-only collections and authorized REDLINE transfers.',artwork:'blackcell-pin-icon.svg',path:'M8 3h8v3l-2 3v4l4 4H6l4-4V9L8 6z M12 17v5'},
 community:{title:'Community',sub:'Community management & Concierge · Preview',url:'blackcell-community.html?v=8-resident-details',desc:'Optional administrator preview: Explore concierge authorizations, access control, demo guest logs and invitation scanning, plus announcements, maintenance requests and resident workspaces with fictional sample data. No live residents, payments, cloud saving or messaging. Changes reset when reloaded.',path:'M3 21V8l9-5 9 5v13H3z M8 21v-6h8v6 M8 9h2 M14 9h2 M8 12h2 M14 12h2'},
 notes:{"title":"Notes","sub":"Notes & notebooks · Beta","url":"blackcell-os-app-suite.html?app=notes","desc":"Optional beta: Notes, notebooks, search, text/JSON export. Still pending: Account storage, import. Export before restarting or uninstalling; no automatic cloud saving.","path":"M4 3h16v18H4z M8 3v18 M11 7h6 M11 11h6 M11 15h6"},
 calendar:{"title":"Calendar","artwork":"blackcell-calendar-icon.svg?v=1","sub":"Private calendar · Work schedules","url":"blackcell-os-app-suite.html?app=calendar&v=private10-combined-profiles&goldenCalendar=20261208-1","desc":"Private account calendar with recurring schedules, overnight shifts, event editing and JSON export. Saves to your BLACKCELL account; external integrations and background reminders are not enabled.","path":"M3 5h18v16H3z M3 10h18 M7 2v6 M17 2v6 M7 14h2 M15 14h2"},
 reminders:{"title":"Reminders","sub":"Tasks & due dates · Beta","url":"blackcell-os-app-suite.html?app=reminders","desc":"Optional beta: Task lists, deadlines, completion and overdue status. Still pending: Account storage, background reminders. Export before restarting or uninstalling; no automatic cloud saving.","path":"M8 5h13 M8 12h13 M8 19h13 M3 5h1 M3 12h1 M3 19h1"},
 contacts:{"title":"Contacts","sub":"Address book · Beta","url":"blackcell-os-app-suite.html?app=contacts","desc":"Optional beta: Create/edit/delete/search, CSV export. Still pending: Import and account storage. Export before restarting or uninstalling; no automatic cloud saving.","path":"M4 3h16v18H4z M12 7a3 3 0 1 0 0 6a3 3 0 1 0 0-6 M7 18c0-5 10-5 10 0"},
 mail:{"title":"BLACKCELL Mail","sub":"Private corporate email","url":"blackcell-mail.html?v=20261128-icon1","desc":"Send internal mail to authorized BLACKCELL members. Account-synced inbox, sent, drafts, starred, archive and trash. External email and attachments are not included.","path":"M2 5h20v14H2z M2 5l10 8L22 5","artwork":"blackcell-mail-icon.svg?v=20261128-1"},
 gunner:{"title":"Gunner AI","sub":"AI request workspace · Connection pending · Beta","url":"blackcell-os-app-suite.html?app=gunner","desc":"Optional beta: Conversation request editor and export. Still pending: Authorized AI integration and actual replies. Export before restarting or uninstalling; no automatic cloud saving.","path":"M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z"},
 music:{"title":"Music","sub":"Local music player · Beta","url":"blackcell-os-app-suite.html?app=music","desc":"Optional beta: Local audio file selection and playback, auto-next. Still pending: Account media library, playlists. Export before restarting or uninstalling; no automatic cloud saving.","path":"M9 18V5l12-2v13 M9 18c0 4-7 4-7 0s7-4 7 0 M21 16c0 4-7 4-7 0s7-4 7 0"},
 cinema:{"title":"Cinema","sub":"Personal video player · Beta","url":"blackcell-os-app-suite.html?app=cinema","desc":"Optional beta: Local video file selection and playback. Still pending: Account media library. Export before restarting or uninstalling; no automatic cloud saving.","path":"M3 5h18v14H3z M10 9l5 3-5 3z"},
 wallet:{"title":"Wallet","sub":"Manual finances & ledger · Beta","url":"blackcell-os-app-suite.html?app=wallet","desc":"Optional beta: Manual USD ledger, totals and CSV export. Still pending: Account storage, budget targets, optional banking. Export before restarting or uninstalling; no automatic cloud saving.","path":"M3 5h18v14H3z M15 9h7v6h-7z M17 12h1"},
 journal:{"title":"Journal","sub":"Daily writing · Beta","url":"blackcell-os-app-suite.html?app=journal","desc":"Optional beta: Dated writing, search and export. Still pending: Account storage and privacy tests. Export before restarting or uninstalling; no automatic cloud saving.","path":"M4 3h16v18H4z M7 3v18 M10 8h7 M10 12h7 M10 16h5"},
 vault:{"title":"Vault","sub":"Local file encryption · Beta","url":"blackcell-os-app-suite.html?app=vault","desc":"Optional beta: Local AES-GCM password-based file encryption/decryption. Still pending: Cryptographic round-trip and browser tests, cloud vault. Export before restarting or uninstalling; no automatic cloud saving.","path":"M4 9h16v12H4z M8 9V6a4 4 0 0 1 8 0v3 M12 14v3"},
 terminal:{"title":"Terminal","sub":"Restricted local utilities · Beta","url":"blackcell-os-app-suite.html?app=terminal","desc":"Optional beta: Allowlisted local utility commands. Still pending: Authorized administrative tools, if approved. Export before restarting or uninstalling; no automatic cloud saving.","path":"M3 3h18v18H3z M7 8l4 4-4 4 M13 16h4"},
 voicememos:{"title":"Voice Memos","sub":"Audio recording · Beta","url":"blackcell-os-app-suite.html?app=voicememos","desc":"Optional beta: Microphone recording, playback and download. Still pending: Browser microphone tests and account storage. Export before restarting or uninstalling; no automatic cloud saving.","path":"M9 3h6v10a3 3 0 0 1-6 0z M5 11v2a7 7 0 0 0 14 0v-2 M12 20v2 M8 22h8"},
 documents:{"title":"Documents","sub":"Text documents · Beta","url":"blackcell-os-app-suite.html?app=documents","desc":"Optional beta: Plain-text editor, word count, export. Still pending: Rich formatting, account storage, DOCX import/export. Export before restarting or uninstalling; no automatic cloud saving.","path":"M5 2h10l5 5v15H5z M15 2v5h5 M8 11h9 M8 15h9 M8 19h6"},
 spreadsheets:{"title":"Spreadsheets","sub":"Grid & formulas · Beta","url":"blackcell-os-app-suite.html?app=spreadsheets","desc":"Optional beta: 25x8 formula grid, CSV and JSON export. Still pending: Browser and larger formula tests, XLSX and account storage. Export before restarting or uninstalling; no automatic cloud saving.","path":"M3 3h18v18H3z M3 9h18 M3 15h18 M9 3v18 M15 3v18"},
 creativestudio:{"title":"Creative Studio","sub":"Local editor · AI connection pending · Beta","url":"blackcell-os-app-suite.html?app=creativestudio","desc":"Optional beta: Local image editing, export and AI brief. Still pending: Approved AI image/video providers, job billing. Export before restarting or uninstalling; no automatic cloud saving.","path":"M4 4h16v16H4z M4 17l5-6 4 4 3-3 4 5 M16 7h1"},
 presentations:{"title":"Presentations","sub":"Slides & themes · Beta","url":"blackcell-os-app-suite.html?app=presentations","desc":"Optional beta: Slide editor, themes, preview, JSON export. Still pending: Account storage, import, PPTX export. Export before restarting or uninstalling; no automatic cloud saving.","path":"M3 3h18v15H3z M7 22l5-4 5 4 M7 8h10 M7 12h6"},
 calculator:{title:'Calculator',sub:'Standard & scientific · Beta',url:'blackcell-os-utilities.html?app=calculator',desc:'Optional beta: keyboard and touch arithmetic, scientific functions, degrees and radians. No personal data or cloud service required.',path:'M5 2h14v20H5z M8 5h8v4H8z M8 13h1 M15 13h1 M8 17h1 M15 17h1'},
 worldclock:{title:'World Clock',sub:'Time zones & foreground alarms · Beta',url:'blackcell-os-utilities.html?app=worldclock',desc:'Optional beta: live time zones, add or remove cities and set one-time local alarms while this app is running. Preferences are session-only; background alarms are not supported.',path:'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20 M2 12h20 M12 2c-6 5-6 15 0 20 M12 2c6 5 6 15 0 20'},
 globaluniform:{title:'BLACKCELL Uniform Dominion',sub:'Private global media library',url:'blackcell-os.html',desc:'Centralized uniform photo and video collection with original-quality uploads and fast private thumbnails.',path:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M2 12h20 M12 2c5 5 5 15 0 20 M12 2c-5 5-5 15 0 20'},
 imagediscovery:{title:'Image Discovery',sub:'Owner · Desktop & tablet',url:'blackcell-os.html',desc:'Find public uniform photographs by original resolution and file size.',path:'M4 3H3v5 M20 3h1v5 M3 16v5h5 M21 16v5h-5 M11 6a5 5 0 1 0 0 10a5 5 0 0 0 0-10 M15 15l4 4'},
 militarytraining:{title:'Military MAN Training',sub:'Owner desktop · Uniform study',url:'blackcell-os.html',desc:'Local military media theater, uniform knowledge exercises and independent session records.',path:'M12 2l8 4v8l-8 8-8-8V6z M12 6l1.5 3 3.5.5-2.5 2.5.5 3.5-3-1.7-3 1.7.5-3.5L7 9.5 10.5 9z'},
 trainingground:{title:'Male Training Ground',sub:'Owner desktop · Local session preview',url:'blackcell-os.html',desc:'Local media and visual session tools. No media upload or cloud storage.',path:'M12 2l8 4v8l-8 8-8-8V6z M8 12l3 3 5-6'},
 developerpreview:{title:'Developer Preview',sub:'REDLINE · Owner-only test lab',url:'blackcell-developer-preview.html?v=20261127-sender-menu4',desc:'Isolated REDLINE receiver and sender testing with desktop, tablet and mobile modes. No live chat, pricing or payment writes.',path:'M3 4h18v13H3z M8 21h8 M12 17v4 M9 8l-3 3 3 3 M15 8l3 3-3 3'},
 photoledger:{title:'BLACKCELL REDLINE',sub:'Private photo accounts',url:'private-photo-ledger.html?osApp=photoledger&redlineBuild=receiver-photo-history-visible1-20261121&senderPreview=imessage-payday-v2&redlineRelease=20261123-photo-credit-counter-inline1&redlineGallery=20261124-fullscreen7&receiverRestore=20261124-v1&independentReview=20261124-mobile-parity7&desktopReceiver=20261125-parity1&roomDirectory=20261125-redline-review-separation1&senderRelease=20261127-sender-menu4&uploadMode=20261127-volatile-upload-rollback1&negotiate=20261127-chat-negotiate1&focus=20261127-receiver-stationary-focus1&stability=20261127-sender-stability1&sessionLock=20261127-manual-session-lock2&premiumReceiver=20261211-1&premiumTablet=20261211-1&adaptiveLite=20261211-1&quickBrowse=20261211-1',desc:'Open existing private photo rooms, submissions, balances and settlement records. Existing room permissions apply.',path:'M3 3h18v18H3z M8 3v18 M12 8h5 M12 12h5 M12 16h3'},
};
function releaseIcon(app){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.6');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('stroke-linecap','round');svg.setAttribute('aria-hidden','true');if(app.artwork?.startsWith('blackcell-calendar-icon.svg')){svg.setAttribute('viewBox','0 0 128 128');svg.setAttribute('class','bc-calendar-approved-art');svg.setAttribute('stroke','none');const image=document.createElementNS(ns,'image');image.setAttribute('href',app.artwork);image.setAttribute('width','128');image.setAttribute('height','128');svg.append(image);const now=new Date();for(const [value,y,size,fill,weight] of [[now.toLocaleDateString('en-US',{weekday:'short'}).toUpperCase(),37,14,'#fff','700'],[String(now.getDate()),90,48,'#23252b','600']]){const text=document.createElementNS(ns,'text');text.setAttribute('x','64');text.setAttribute('y',String(y));text.setAttribute('text-anchor','middle');text.setAttribute('font-family','-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif');text.setAttribute('font-size',String(size));text.setAttribute('font-weight',weight);text.setAttribute('fill',fill);text.textContent=value;svg.append(text)}}else if(app.artwork){const image=document.createElementNS(ns,'image');image.setAttribute('href',app.artwork);image.setAttribute('width','24');image.setAttribute('height','24');svg.setAttribute('class','bc-mail-approved-art');svg.style.setProperty('width','100%','important');svg.style.setProperty('height','100%','important');svg.style.setProperty('filter','none','important');svg.append(image)}else{path.setAttribute('d',app.path);svg.append(path)}return svg}
function ensureReleaseTiles(){
 const grid=document.querySelector('.apps'),dock=document.querySelector('.dock');
 for(const [id,app] of Object.entries(releasedApps)){
  // A catalog registration is not an authorization grant; the server controls both listing and installation.
  if(!supportedApp(id)||(id==='pin'?!authorizedApp(id):(!trainingApp(id)&&!storeRules.has(id))))continue;if(trainingApp(id)&&!trainingAccess(id))continue;
  if(grid&&!grid.querySelector('[data-app="'+id+'"]')){
   const tile=document.createElement('button');tile.type='button';tile.className='app';tile.hidden=true;Object.assign(tile.dataset,{app:id,title:app.title,sub:app.sub,url:app.url,desc:app.desc,optional:(id==='pin'||id==='developerpreview'||trainingApp(id))?'false':'true'});
   for(const [cls,label] of [['app-icon',null],['app-name',app.title],['app-sub',app.sub]]){const n=document.createElement('span');n.className=cls;if(label===null)n.append(releaseIcon(app));else n.textContent=label;tile.append(n)}
   tile.addEventListener('click',()=>showApp(id));bindAppContext(tile);grid.append(tile);
  }
  if(dock&&!dock.querySelector('[data-open="'+id+'"]')){
   const button=document.createElement('button');button.type='button';button.hidden=true;button.dataset.open=id;button.title=app.title;button.setAttribute('aria-label',app.title);const label=document.createElement('span');label.textContent=app.title;button.append(releaseIcon(app),label);button.addEventListener('click',()=>showApp(id));dock.append(button);
  }
 }
}
function applyStore(data){storeAdmin=data.owner===true;storeLevel=data.level;storeRules=new Map((data.apps||[]).filter(a=>supportedApp(a.id)).map(a=>[a.id,a]));storeInstalled=new Set((data.apps||[]).filter(a=>supportedApp(a.id)&&a.allowed&&a.installed).map(a=>a.id));storeError='';ensureReleaseTiles();syncStore();syncParkedChatBubbles();void refreshPinPilot()}
function clearStore(error){pinGrantedUid=null;pinProbe++;storeRules.clear();storeInstalled.clear();storeAdmin=false;storeLevel=null;storeError=error;syncStore()}
async function storeRequest(p_action,p_app=null,p_level=null,p_enabled=null){
 if(preview||!active||!storeProfile)return {ok:false,error:'Corporate access required.'};
 const mutation=p_action!=='catalog';
 if(storeMutating)return {ok:false,error:'An App Store change is already in progress.'};
 if(!mutation&&catalogPending)return catalogPending;
 if(mutation)storeMutating=true;
 const task=async()=>{
  if(mutation&&catalogPending)await catalogPending;
  if(!active||leaving)return {ok:false,error:'Your corporate session ended. Sign in again.'};
  const seq=++storeSequence;
  try{
   const request=client.rpc('corp_app_store',{p_action,p_app,p_level,p_enabled});
   const {data,error}=mutation?await request:await osDeadline(request,'Application catalog',CATALOG_DEADLINE_MS);
   if(seq!==storeSequence||!active)return {ok:false,error:'Your corporate session has changed. Refresh catalog.'};
   if(error||data?.ok!==true){
    const message=String(data?.error||error?.message||'App Store catalog unavailable.').slice(0,220);
    if(!mutation)clearStore(message);
    return {ok:false,error:message};
   }
   if(!Array.isArray(data.apps)){if(!mutation)clearStore('Invalid catalog response. Refresh to retry.');return {ok:false,error:'Invalid catalog response.'}}
   applyStore(data);
   if(p_action==='install'&&!storeInstalled.has(p_app))return {ok:false,error:'The server did not confirm installation. Refresh catalog to retry.'};
   return {ok:true};
  }catch(e){const message='App Store connection failed. '+String(e?.message||'Refresh to retry.').slice(0,160);if(seq===storeSequence&&!mutation)clearStore(message);return {ok:false,error:message}}
 };
 if(mutation){try{return await task()}finally{storeMutating=false}}
 const pending=task();catalogPending=pending;
 try{return await pending}finally{if(catalogPending===pending)catalogPending=null}
}
/* The six optional worlds are local BLACKCELL desktop installations, deliberately outside the App Store.
   They inherit the server-authorized Man's Armed Forces permission; saving a tile never grants media access. */
const worldApps=Object.freeze({uniform:'worlduniform',military:'worldmilitary',police:'worldpolice',fire:'worldfire',security:'worldsecurity',medical:'worldmedical',professional:'worldprofessional'});
const worldAppIds=new Set(Object.values(worldApps));
const worldLaunchPages=Object.freeze({worlduniform:'uniform-world.html',worldmilitary:'military-world.html',worldpolice:'law-enforcement-world.html',worldfire:'fire-rescue-world.html',worldsecurity:'corrections-world.html',worldmedical:'ems-world.html',worldprofessional:'aviation-world.html'});
function restoreWorldInstance(record){
 const page=record.id==='forces'?'uniform-world.html':worldLaunchPages[record.id];if(!page||!record.frame)return;
 try{const target=new URL(page,location.href),current=new URL(record.frame.contentWindow.location.href);const otherWorld=Object.values(worldLaunchPages).some(p=>new URL(p,location.href).pathname===current.pathname);const gateway=current.pathname===new URL('mans-armed-forces.html',location.href).pathname;const retired=/\/(usa-page|military-country|corporate-network)\.html$/.test(current.pathname);if(current.origin===target.origin&&(gateway||otherWorld||retired)&&current.pathname!==target.pathname){if(appBusy(record)){osNotice('Finish the active operation before returning to this world.');return}record.frameLoading?.begin();target.searchParams.set('v','20261115-world-cleanup');record.frame.contentWindow.location.replace(target.href)}}catch(_){}
}

let worldInstalled=new Set();

// Account-scoped workspace preferences; never grants application permissions.
let workspaceCloudReady=false;
async function cloudWorkspaceSave(kind,record){
 if(preview||!storeProfile||!workspaceCloudReady)return false;
 const uid=storeProfile;cloudDesktopRevision++;const keys={worlds:worldInstallKey(),dock:dockPreferenceKey(),layout:layoutKey(),settings:prefKey()};cloudDesktopCache.set(keys[kind],record);
 const write=cloudDesktopWrites.catch(()=>{}).then(async()=>{if(uid!==storeProfile)return false;try{const {error}=await client.from('corp_os_workspace_preferences').upsert({user_id:uid,kind,value:JSON.parse(record)},{onConflict:'user_id,kind'});if(error)throw error;return true}catch(_){osNotice('Cloud workspace sync unavailable. Local changes may not appear on other devices.');return false}});cloudDesktopWrites=write;return write;
}
async function cloudWorkspaceLoad(){
 workspaceCloudReady=false;if(preview||!storeProfile)return;
 const uid=storeProfile,keys={worlds:worldInstallKey(),dock:dockPreferenceKey(),layout:layoutKey(),settings:prefKey()};if(cloudDesktopAccount!==uid){cloudDesktopCache.clear();cloudDesktopAccount=uid}
 try{
  const {data,error}=await client.from('corp_os_workspace_preferences').select('kind,value').eq('user_id',uid);
  if(error||uid!==storeProfile)return;
  workspaceCloudReady=true;
  const seen=new Set();
  for(const row of data||[]){
   if(!Object.hasOwn(keys,row.kind))continue;
   seen.add(row.kind);
   if(row.kind==='layout'){
    // Offline edits must not be discarded by an older server snapshot.
    // Keep the newest member-scoped home layout and upload it on reconnect.
    let local=null,localTime=0;
    for(const {store} of preferenceStores())try{
     const value=store.getItem(keys.layout);if(!value)continue;
     const parsed=JSON.parse(value),time=Number(parsed?.unifiedHome?.changedAt)||0;
     if(time>localTime&&Number.isFinite(time)){local=value;localTime=time}
    }catch(_){}
    const serverTime=Number(row.value?.unifiedHome?.changedAt)||0;
    if(local&&localTime>serverTime){
     for(const {store} of preferenceStores())try{store.setItem(keys.layout,local)}catch(_){}
     await cloudWorkspaceSave('layout',local);
     continue;
    }
   }
   const value=JSON.stringify(row.value);
   cloudDesktopCache.set(keys[row.kind],value);
   for(const {store} of preferenceStores())try{store.setItem(keys[row.kind],value)}catch(_){}
  }
  for(const [kind,key] of Object.entries(keys))if(!seen.has(kind)){for(const {store} of preferenceStores()){try{const record=store.getItem(key);if(record){await cloudWorkspaceSave(kind,record);break}}catch(_){}}}
  readWorldInstalls();readDockPreferences();readAppLayout();initDesktopPrefs();
 }catch(_){}
}

const worldInstallKey=()=> 'bc.os.world-installs.v1:'+String(storeProfile||'');
function readWorldInstalls(){
 worldInstalled=new Set();if(preview||!storeProfile)return;
 try{const saved=JSON.parse(cloudDesktopCache.get(worldInstallKey())??localStorage.getItem(worldInstallKey())??'[]');if(Array.isArray(saved))worldInstalled=new Set(saved.filter(id=>worldAppIds.has(id)))}catch(_){}
}
function saveWorldInstalls(next){
 if(!storeProfile||preview||!active||leaving)return false;
 try{const serialized=JSON.stringify([...next].filter(id=>worldAppIds.has(id)));cloudDesktopCache.set(worldInstallKey(),serialized);try{localStorage.setItem(worldInstallKey(),serialized)}catch(_){}worldInstalled=new Set(JSON.parse(serialized));return true}catch(_){return false}
}
const trainingApp=id=>id==='trainingground'||id==='militarytraining'||id==='imagediscovery'||id==='globaluniform';
function trainingAllowed(){return !preview&&active&&owner&&!leaving&&computerDesktop()}
function militaryPhone(){return !document.documentElement.classList.contains('bc-os-tablet')&&(document.documentElement.classList.contains('bc-os-phone')||innerWidth<=620)}
function trainingAccess(id){return id==='globaluniform'&&!preview&&active&&owner&&!leaving}
// Retained OS applications. System functions and Armed Forces sub-world routes
// remain available internally; they are not standalone catalog applications.
const retainedAppIds=new Set(["settings","creativestudio","gunner","community","administration","personalphotos","files","photoledger","pin","browser","network","chat","forces","film","person","calendar","mail","globaluniform"]);
const internalAppIds=new Set(["store",...worldAppIds]);
const catalogApp=id=>retainedAppIds.has(id);
// Built-in App Store is launchable without appearing as an installable store listing.
// The owner uses the native Dominion dashboard, not the retired shared interface.
const ownerDominionAlias=id=>!preview&&active&&owner&&(id==='forces'||id==='worlduniform');
const homeApp=id=>!ownerDominionAlias(id)&&(id==='store'||catalogApp(id));
const supportedApp=id=>catalogApp(id)||internalAppIds.has(id);
const retiredAppIds=new Set(["usa","care","innovations","awards","omega","photos","shorts","uploadqueue","developerpreview","card","notes","reminders","contacts","music","cinema","wallet","journal","vault","terminal","voicememos","documents","spreadsheets","presentations","calculator","worldclock","imagediscovery","militarytraining","trainingground"]);
function authorizedApp(id){if(ownerDominionAlias(id)||!supportedApp(id))return false;if(id==='pin')return !preview&&active&&!leaving&&!!storeProfile&&pinGrantedUid===storeProfile;if(id==='settings')return preview||(active&&!leaving);if(trainingApp(id))return trainingAccess(id);if(id==='developerpreview')return !preview&&active&&owner&&!leaving;return id==='store'||(worldAppIds.has(id)?!!storeRules.get('forces')?.allowed:!!storeRules.get(id)?.allowed)}
function installedApp(id){if(!supportedApp(id))return false;if(trainingApp(id)||id==='settings'||id==='pin')return authorizedApp(id);return id==='store'||authorizedApp(id)&&(worldAppIds.has(id)?worldInstalled.has(id):storeInstalled.has(id))}
function worldStatus(){return Object.fromEntries(Object.entries(worldApps).map(([category,id])=>[category,installedApp(id)]))}
function worldGatewayFrame(record){
 if(!record?.frame||!(record.id==='forces'||worldAppIds.has(record.id))||!installedApp(record.id))return false;
 try{return record.frame.contentWindow.location.origin===location.origin&&record.frame.contentWindow.location.pathname===new URL('uniform-world.html',location.href).pathname}catch(_){return false}
}
function sendWorldStatus(record,extra={}){
 if(!worldGatewayFrame(record))return;
 try{record.frame.contentWindow.postMessage({type:'blackcell-world-os-state',installed:worldStatus(),...extra},location.origin)}catch(_){}
}
function broadcastWorldStatus(){for(const record of windows.values())sendWorldStatus(record)}
async function installWorldApp(id,install){
 if(!contextAllowed()||!worldAppIds.has(id)||!authorizedApp(id))return {ok:false,error:'Verified BLACKCELL OS access is required.'};
 const account=storeProfile;
 if(!install){
  const result=await closeForUninstall(id);if(!result.ok)return result;
  if(!contextAllowed()||storeProfile!==account||!authorizedApp(id))return {ok:false,error:'Corporate session changed; try again.'};
 }
 const next=new Set(worldInstalled);if(install)next.add(id);else next.delete(id);
 if(workspaceCloudReady&&!await cloudWorkspaceSave('worlds',JSON.stringify([...next])))return {ok:false,error:'Could not save application to your cloud workspace. Retry.'};
 if(!saveWorldInstalls(next))return {ok:false,error:'Desktop storage is unavailable. The world was not '+(install?'installed.':'uninstalled.')};
 if(install&&recycledApps.has(id)){recycledApps.delete(id);saveAppLayout()}
 syncStore();saveWorkspace();
 return {ok:true};
}
window.addEventListener('message',event=>{
 if(event.origin!==location.origin||!contextAllowed())return;
 const data=event.data;if(!data||typeof data!=='object'||!['blackcell-world-os-query','blackcell-world-os-install'].includes(data.type))return;
 const record=[...windows.values()].find(r=>r.frame?.contentWindow===event.source&&worldGatewayFrame(r));
 if(!record||record.el.hidden||record.suspended)return;
 if(data.type==='blackcell-world-os-query'){sendWorldStatus(record);return}
 const category=data.category;if(typeof category!=='string'||!Object.hasOwn(worldApps,category))return;
 const id=worldApps[category],request=typeof data.request==='string'?data.request.slice(0,80):'';
 if(!authorizedApp(id)){sendWorldStatus(record,{request,category,ok:false,error:'Your corporate access does not permit this world.'});return}
 if(installedApp(id)){showApp(id);sendWorldStatus(record,{request,category,ok:true,opened:true});return}
 void installWorldApp(id,true).then(result=>{
  if(!contextAllowed()||!worldGatewayFrame(record))return;
  if(result.ok)osNotice((document.querySelector('.app[data-app="'+id+'"]')?.dataset.title||'World')+' installed on BLACKCELL OS.');
  sendWorldStatus(record,{request,category,...result});
 });
});
window.addEventListener('storage',event=>{if(!contextAllowed()||event.key!==worldInstallKey())return;readWorldInstalls();syncStore()});
function dockPreferenceKey(){return 'bc.os.dock.v1:'+String(storeProfile)}
function readDockPreferences(){dockOverrides=new Map();if(!storeProfile)return;for(const {store} of preferenceStores()){try{const data=JSON.parse(store.getItem(dockPreferenceKey())||'null');if(!data||typeof data!=='object'||Array.isArray(data))continue;dockOverrides=new Map(Object.entries(data).filter(([id,value])=>/^[a-z][a-z0-9_-]{0,63}$/.test(id)&&typeof value==='boolean'));break}catch(_){}}}
function dockPinned(id){return homeApp(id)&&(dockOverrides.has(id)?dockOverrides.get(id):id==='pin'||dockDefaults.has(id))}
function ensureDockShortcut(tile){
 const id=tile.dataset.app,dock=document.querySelector('.dock');if(!dock)return null;
 let b=dock.querySelector('[data-open="'+id+'"]');if(b)return b;
 if(!installedApp(id)||tile.hidden||!dockPinned(id))return null;
 const icon=tile.querySelector('.app-icon svg');if(!icon)return null;
 b=document.createElement('button');b.type='button';b.dataset.open=id;b.title=tile.dataset.title;b.setAttribute('aria-label',tile.dataset.title);
 const label=document.createElement('span');label.textContent=tile.querySelector('.app-name')?.textContent||tile.dataset.title;
 b.append(icon.cloneNode(true),label);b.addEventListener('click',()=>showApp(id));dock.append(b);b.classList.toggle('is-running',windows.has(id)&&!windows.get(id)?.suspended);return b;
}
function syncDockTile(tile){
 const id=tile.dataset.app;if(!tile.hidden&&dockPinned(id))ensureDockShortcut(tile);
 for(const b of document.querySelectorAll('.dock [data-open="'+id+'"]'))b.hidden=tile.hidden||!dockPinned(id);
}
function setDockPin(id,pinned){
 if(!contextAllowed()||!installedApp(id))return;
 const tile=document.querySelector('.app[data-app="'+id+'"]');if(!tile||tile.hidden||tile.disabled)return;
 dockOverrides.set(id,!!pinned);
 let saved=false;const record=JSON.stringify(Object.fromEntries(dockOverrides));void cloudWorkspaceSave('dock',record);for(const {name,store} of preferenceStores()){try{store.setItem(dockPreferenceKey(),record);if(name==='localStorage'&&store.getItem(dockPreferenceKey())===record)saved=true}catch(_){}}
 syncDockTile(tile);osNotice((tile.dataset.title||'App')+(pinned?' added to Dock.':' removed from Dock.')+(saved?'':' Preference could not be saved permanently on this device.'));if(pinned&&desktopPrefs.dockAutoHide)dockReveal(true)
}
function initStore(uid){pinGrantedUid=null;pinProbe++;chatUnreadMonitor?.reset();connectController?.stop();wallpaperManager?.dispose();osNoticeHistory=[];storeProfile=uid;spaceLoad();readWorldInstalls();readAppLocks();readDockPreferences();readAppLayout();clearStore('Checking app permissions…');window.dispatchEvent(new Event('blackcell:widget-sync'))}
function syncStore(){
 if(preview)return;
 if(['trainingground','militarytraining','imagediscovery','globaluniform'].some(id=>trainingAccess(id)&&!document.querySelector('.app[data-app="'+id+'"]')))ensureReleaseTiles();
 for(const id of ['trainingground','militarytraining','imagediscovery','globaluniform'])if(!trainingAccess(id)&&windows.has(id))dispose(windows.get(id),true);
 for(const id of retiredAppIds){if(windows.has(id))dispose(windows.get(id),true);}
 void chatUnreadMonitor?.refresh();if(!installedApp('chat'))connectController?.stop();
 for(const tile of document.querySelectorAll('.app[data-app]')){
  const id=tile.dataset.app;tile.dataset.bcCatalogHidden=String(!homeApp(id));tile.hidden=!installedApp(id);
  syncDockTile(tile);
  if(tile.hidden&&windows.has(id)){const r=windows.get(id);if(!authorizedApp(id)&&!storeError)dispose(r,true);else if(!r.suspended)suspend(r)}
 }
 if(appDrag&&(appDrag.tile.hidden||appDrag.target?.hidden))cancelAppDrag();
 applyAppLayout();
 window.dispatchEvent(new Event('blackcell:desktop-layout-updated'));
 if(recyclePanel)renderRecycleBin();
 $('adminReturn').hidden=!installedApp('administration');
 renderFolderPins();refreshAppLockBadges();windows.get('settings')?.refreshSettings?.();broadcastWorldStatus();
}
function storeCatalog(){if(preview)return [];return [...document.querySelectorAll('.app[data-app]')].filter(t=>t.dataset.app!=='settings'&&catalogApp(t.dataset.app)&&!ownerDominionAlias(t.dataset.app)&&!t.disabled&&storeRules.has(t.dataset.app)).map(t=>{const r=storeRules.get(t.dataset.app),optional=t.dataset.optional==='true';return {id:t.dataset.app,title:t.dataset.title,sub:t.dataset.sub,desc:t.dataset.desc,url:t.dataset.url,icon:t.querySelector('svg'),optional,removable:true,installed:storeInstalled.has(t.dataset.app),allowed:r.allowed,minLevel:r.minLevel,enabled:r.enabled}})}
function storeInfo(){return {owner:storeAdmin,level:storeLevel,error:preview?'Design preview only. Sign in to see your approved app catalog.':storeError,missingLedger:owner&&!preview&&!storeRules.has('photoledger'),release:'2026.11.17 · Application maintenance',registered:storeRules.size,ledger:storeRules.has('photoledger')?(storeInstalled.has('photoledger')?'Installed':storeRules.get('photoledger').allowed?'Available':'Restricted'):'Not returned',sessionRequired:!preview&&/session|verify corporate access|sign in|clearance required/i.test(storeError)}}
function appBusy(r){if(!r)return false;if(r.closing||r.filesBusy||r.storeBusy)return true;try{return !!r.frame?.contentDocument?.querySelector('[aria-busy=true],.is-uploading,[data-busy=true],progress:not([value])')}catch{return true}}
async function closeForUninstall(id){const r=windows.get(id);if(!r)return {ok:true};if(appBusy(r))return {ok:false,error:r.title+' is busy. Finish your current operation before removing it.'};await requestClose(r);if(r.closing||windows.get(id)===r&&!r.suspended)return {ok:false,error:'The application is still saving. Try again when it finishes.'};return {ok:true}}
/* Timed installation experience. Completion depends on the authoritative catalog RPC. */
let appOperation=false;
async function timedAppOperation(label,install,operation){
 if(appOperation||storeMutating)return {ok:false,error:'Another App Store operation is in progress.'};
 if(!active||preview)return {ok:false,error:'Corporate access required.'};
 appOperation=true;const uid=storeProfile,duration=install?10000:5000;
 let release;try{release=window.top.BLACKCELL_LIVE_UPDATE?.hold('BLACKCELL App installation',window)}catch(_){}
 const create=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
 const overlay=create('div','os-install-overlay');overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',install?'Installing application':'Uninstalling application');overlay.tabIndex=-1;
 const panel=create('section','os-install-panel'),brand=create('div','os-install-brand','BLACKCELL OS / APP STORE'),icon=create('div','os-install-icon',install?'↓':'×'),heading=create('h2','',install?'Installing':'Uninstalling'),name=create('p','os-install-name',label),track=create('div','os-install-track'),fill=create('div','os-install-fill'),row=create('div','os-install-meta'),status=create('span','', 'Preparing…'),percent=create('span','','0%');
 track.setAttribute('role','progressbar');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow','0');track.append(fill);row.append(status,percent);panel.append(brand,icon,heading,name,track,row,create('small','','Your account data remains intact.'));overlay.append(panel);$('desktop').append(overlay);overlay.focus();
 const started=performance.now();let timer=null;
 const update=()=>{const elapsed=performance.now()-started;const value=Math.min(95,Math.floor(elapsed/duration*95));fill.style.width=value+'%';percent.textContent=value+'%';track.setAttribute('aria-valuenow',String(value));status.textContent=elapsed<duration*.2?'Preparing…':elapsed<duration*.8?(install?'Installing application…':'Removing application…'):'Finalizing…'};
 overlay.addEventListener('keydown',e=>{if(e.key==='Tab'||e.key==='Escape'){e.preventDefault();e.stopPropagation()}});
 try{
  update();timer=setInterval(update,80);
  await new Promise(resolve=>setTimeout(resolve,duration));
  clearInterval(timer);timer=null;fill.style.width='95%';percent.textContent='95%';track.setAttribute('aria-valuenow','95');status.textContent='Confirming with server…';
  if(!active||leaving||storeProfile!==uid)return {ok:false,error:'Corporate session ended.'};
  const result=await operation();
  if(result?.ok){fill.style.width='100%';percent.textContent='100%';track.setAttribute('aria-valuenow','100');heading.textContent=install?'Installed':'Uninstalled';status.textContent='Complete';panel.classList.add('complete');await new Promise(resolve=>setTimeout(resolve,260))}
  return result||{ok:false,error:'Operation not confirmed.'};
 }catch(_){return {ok:false,error:'App operation could not be completed.'}}
 finally{clearInterval(timer);overlay.remove();release?.();appOperation=false}
}

async function installApp(id,install){if(worldAppIds.has(id))return installWorldApp(id,install);if(!active||preview||id==='store'||id==='settings'||id==='pin'||id==='developerpreview'||trainingApp(id)||!authorizedApp(id))return {ok:false,error:id==='store'?'The App Store must remain installed.':'Your access level does not permit this application.'};if(!install&&appBusy(windows.get(id)))return {ok:false,error:'Finish the active operation before uninstalling.'};const title=document.querySelector('.app[data-app="'+id+'"]')?.dataset.title||'Application';return timedAppOperation(title,install,async()=>{if(!authorizedApp(id))return {ok:false,error:'Your access level no longer permits this application.'};if(!install){const result=await closeForUninstall(id);if(!result.ok)return result}return storeRequest(install?'install':'remove',id)})}
async function removeAllApps(){
 if(!active||preview)return {ok:false,error:'Corporate access required.'};
 const ids=[...storeInstalled].filter(id=>!['store','settings'].includes(id)&&authorizedApp(id));
 if(!ids.length)return {ok:true};
 const busy=ids.map(id=>windows.get(id)).find(appBusy);if(busy)return {ok:false,error:busy.title+' is busy. Finish your current operation first.'};
 return timedAppOperation('All installed apps',false,async()=>{const current=[...storeInstalled].filter(id=>!['store','settings'].includes(id)&&authorizedApp(id));for(const id of current){const result=await closeForUninstall(id);if(!result.ok)return result}return storeRequest('remove_all')})
}
async function setStoreRule(id,level,enabled){if(!storeAdmin||preview||!catalogApp(id))return {ok:false,error:'Application is not in the retained catalog or administrator access is required.'};return storeRequest('set_rule',id,level,enabled)}

function hostMessage(type){if(embeddedAdmin)window.parent.postMessage({type},location.origin)}
function returnAdmin(){if((owner||preview)&&!leaving&&!workspaceLock?.isLocked())showApp('administration')}
function formatDesktopClock(date,format){
 return format==='24h'?new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date):new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',hour12:true}).format(date);
}
function clock(){const now=new Date(),original=$('clock'),desktopClock=$('bcDesktopClock');if(original)original.textContent=now.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});if(desktopClock){desktopClock.textContent=formatDesktopClock(now,desktopPrefs.desktopClockFormat);desktopClock.dateTime=now.toISOString();}}
clock();setInterval(clock,1000);
function blocked(message){closeAppPasswordPrompt();stopRecovery();recoveryAttempts=0;recoveryAccount=null;recoveryLast=null;$('gateRetry').hidden=true;closeRecycleBin();finishAppRearrange();cancelAppHold();closeAppContext();stopBootProgress();workspaceLock?.dismiss();$('gate').dataset.state='blocked';stopStorageWidget();securityNotifications?.dispose();securityNotifications=null;chatUnreadMonitor?.reset();connectController?.stop();clearWorkspace();active=false;closeAll(true);$('desktop').hidden=true;$('gate').hidden=false;$('gateMessage').textContent=message;$('gateLink').hidden=false;hostMessage('blackcell-os-blocked');}
/* Fail closed on uncertain connectivity without revoking credentials or
   deleting the saved workspace. Explicit expiry still uses blocked/signOut. */
function pauseVerification(message){
 if(leaving)return;
 if($('gate').dataset.state==='paused'){if(recoveryTimer===null)scheduleRecovery(recoveryDelay(recoveryAttempts));return}
 if(active&&storeProfile){recoveryAccount=storeProfile;recoveryLast=last;saveWorkspace()}
 closeAppPasswordPrompt();active=false;bootComplete=false;workspaceReady=false;stopBootProgress();closeRecycleBin();finishAppRearrange();cancelAppHold();closeAppContext();closeMenu();dockReveal(false);workspaceLock?.dismiss();
 stopStorageWidget();securityNotifications?.dispose();securityNotifications=null;chatUnreadMonitor?.reset();connectController?.stop();closeAll(true);
 const delay=recoveryDelay(++recoveryAttempts);
 $('desktop').hidden=true;$('gate').dataset.state='paused';$('gate').hidden=false;$('gateMessage').textContent=message+' Reconnecting automatically. Your sign-in has not been ended.';$('gateRetry').hidden=false;$('gateRetry').disabled=false;$('gateRetry').textContent='RETRY NOW';$('gateLink').hidden=true;
 scheduleRecovery(delay);
}
const windows=new Map();let layer=25,selectedWindow=null;
const MAX_BC_SPACES=6;let bcSpaces=[{id:'1',name:'Desktop 1'}],bcSpace='1';
const spaceKey=()=> 'bc.os.spaces.v1:'+String(storeProfile||'preview');
const spaceValid=id=>bcSpaces.some(x=>x.id===String(id));
function spaceNotify(){window.dispatchEvent(new CustomEvent('blackcell:spaces-updated',{detail:{active:bcSpace}}))}
function spaceSave(){try{localStorage.setItem(spaceKey(),JSON.stringify({spaces:bcSpaces,active:bcSpace}))}catch(_){}spaceNotify()}
function spaceLoad(){
 bcSpaces=[{id:'1',name:'Desktop 1'}];bcSpace='1';
 try{
  const data=JSON.parse(localStorage.getItem(spaceKey())||'null');
  if(Array.isArray(data?.spaces)){
   const filtered=new Map();
   for(const item of data.spaces)if(item&&/^[1-6]$/.test(String(item.id))&&typeof item.name==='string'&&item.name.trim().length<=36)filtered.set(String(item.id),{id:String(item.id),name:item.name.trim()});
   filtered.set('1',{id:'1',name:filtered.get('1')?.name||'Desktop 1'});
   bcSpaces=[...filtered.values()].sort((a,b)=>Number(a.id)-Number(b.id)).slice(0,MAX_BC_SPACES);
  }
  if(spaceValid(data?.active))bcSpace=String(data.active);
 }catch(_){}
 spaceNotify();
}
function spaceVisibility(){
 for(const r of windows.values())if(!r.chatPopout){
  r.el.hidden=r.spaceId!==bcSpace||r.spaceShown===false||!!r.suspended||!!r.chatParked;
 }
 selectedWindow=[...windows.values()].filter(r=>!r.el.hidden&&!r.suspended).sort((a,b)=>(Number(b.el.style.zIndex)||0)-(Number(a.el.style.zIndex)||0))[0]||null;
 updateActiveAppMenu();syncStoreUpdateHold();syncChatVisibility();syncFullscreenShell();spaceNotify();
}
function spaceSwitch(id){
 id=String(id);if(!spaceValid(id)||id===bcSpace)return false;
 for(const r of windows.values())if(!r.chatPopout&&r.spaceId===bcSpace)r.spaceShown=!r.el.hidden&&!r.suspended;
 bcSpace=id;spaceVisibility();spaceSave();saveWorkspace();return true;
}
function spaceAdd(){
 if(bcSpaces.length>=MAX_BC_SPACES)return null;
 const id=String(Array.from({length:MAX_BC_SPACES},(_,i)=>i+1).find(n=>!spaceValid(n)));
 bcSpaces.push({id,name:'Desktop '+id});bcSpaces.sort((a,b)=>Number(a.id)-Number(b.id));spaceSave();return id;
}
function spaceRemove(id){
 id=String(id);if(id==='1'||!spaceValid(id))return false;
 for(const r of windows.values())if(r.spaceId===id){r.spaceId='1';r.spaceShown=true}
 bcSpaces=bcSpaces.filter(x=>x.id!==id);if(bcSpace===id)bcSpace='1';
 spaceVisibility();spaceSave();saveWorkspace();return true;
}
function spaceRename(id,name){
 if(!spaceValid(id)||typeof name!=='string'||!name.trim()||name.trim().length>36)return false;
 bcSpaces.find(x=>x.id===String(id)).name=name.trim();spaceSave();return true;
}
function spaceMove(id,dest){
 const r=windows.get(id);dest=String(dest);
 if(!r||r.chatPopout||!spaceValid(dest))return false;
 r.spaceId=dest;r.spaceShown=true;spaceVisibility();saveWorkspace();return true;
}
function syncFullscreenShell(){syncMaximizedDock();const activeFull=[...windows.values()].some(r=>r.el.classList.contains('bc-os-fullscreen')&&!r.el.hidden&&!r.suspended);$('desktop').classList.toggle('bc-os-fullscreen-active',activeFull);if(!activeFull)$('desktop').classList.remove('bc-os-menu-edge-open','bc-os-dock-edge-open')}
function fullscreenWindow(id){
 const r=windows.get(id);if(!r||touchOS())return false;
 const expand=!r.el.classList.contains('bc-os-fullscreen');
 for(const other of windows.values())if(other!==r&&other.el.classList.contains('bc-os-fullscreen')){other.el.classList.remove('bc-os-fullscreen','is-max')}
 r.el.classList.toggle('bc-os-fullscreen',expand);r.el.classList.toggle('is-max',expand);
 $('desktop').classList.remove('bc-os-menu-edge-open','bc-os-dock-edge-open');
 raise(r);syncFullscreenShell();saveWorkspace();return true;
}
window.BLACKCELL_MAC_BRIDGE=Object.freeze({
 ready:()=> (active||preview)&&!leaving&&!$('desktop').hidden&&!workspaceLock?.isLocked(),
 spaces:()=>({items:bcSpaces.map(x=>({...x})),active:bcSpace}),
 windows:()=>[...windows.values()].filter(r=>!r.chatPopout).map(r=>({id:r.id,title:r.title,spaceId:r.spaceId||'1',minimized:!!r.suspended||r.spaceShown===false,active:!r.el.hidden&&selectedWindow===r})),
 switchSpace:spaceSwitch,addSpace:spaceAdd,removeSpace:spaceRemove,renameSpace:spaceRename,moveWindow:spaceMove,
 focusWindow:id=>{if(!windows.has(id))return false;showApp(id);return true},
 fullscreen:fullscreenWindow,
 preferences:()=>({dockPosition:desktopPrefs.dockPosition||'bottom',dockAutoHide:desktopPrefs.dockAutoHide,desktopClean:computerDesktop()||document.documentElement.classList.contains('bc-os-tablet')||desktopPrefs.desktopClean,cleanDesktopFixed:computerDesktop()||document.documentElement.classList.contains('bc-os-tablet')}),
 setPreference:setDesktopPref,
 openSettings:section=>openAppOrStore('settings',section),
 lock:()=>lockWorkspace(),notifications:()=>osNoticeHistory.map(x=>({...x})),clearNotifications:()=>{osNoticeHistory=[];window.dispatchEvent(new Event('blackcell:notification'))},
 toggleWidgets:()=>$('bcWidgetsToggle')?.click(),isPhone:()=>document.documentElement.classList.contains('bc-os-phone'),
 listDesktopFiles:async()=>{
  if(!storeProfile||preview)return [];
  if(!window.BLACKCELL_MAC_BRIDGE.ready()||!installedApp('files')||!client?.storage)return [];
  const {data,error}=await client.storage.from('blackcell-os-files').list(storeProfile+'/Desktop',{limit:100});
  if(error)throw error;
  return (Array.isArray(data)?data:[]).filter(x=>x&&typeof x.name==='string'&&x.name!=='.blackcell-folder'&&x.name.length<=255)
   .map(x=>({name:x.name,folder:!x.id,size:x.metadata?.size||0})).slice(0,100);
 },
 openDesktopFiles:()=>showApp('files',{path:['Desktop'],layout:'grid'})
});
let workspaceReady=false,workspaceRestoring=false,pendingRestore=[];
/* Account-scoped device privacy preference; the corporate backend still enforces access. */
const protectedApps=new Set(),customAppLocks=new Map(),deferredParkedChats=new Map(),appPasswordPermit=Symbol('app-password-verified');
const APP_KDF_ROUNDS=600000;
let appPasswordPrompt=null,appPasswordFailures=0,appPasswordRetryAt=0;
const appBase=id=>String(id).startsWith('chatpop-')?'chat':id;
const appLockKey=()=> 'bc.os.app-locks.v1:'+String(storeProfile||'');
function readAppLocks(){
 protectedApps.clear();customAppLocks.clear();deferredParkedChats.clear();
 if(preview||!storeProfile)return;
 try{
  const saved=JSON.parse(localStorage.getItem(appLockKey())||'[]'),ids=Array.isArray(saved)?saved:saved?.apps;
  if(Array.isArray(ids))for(const id of ids)if(typeof id==='string'&&/^[a-z]{1,40}$/.test(id))protectedApps.add(id);
  if(!Array.isArray(saved)&&saved?.custom&&typeof saved.custom==='object')for(const id of protectedApps){
   const entry=saved.custom[id];if(entry?.mode==='custom'&&entry.rounds===APP_KDF_ROUNDS&&/^[a-f0-9]{32}$/.test(entry.salt)&&/^[a-f0-9]{64}$/.test(entry.hash))customAppLocks.set(id,entry);
  }
 }catch(_){}
}
function appProtected(id){return !preview&&protectedApps.has(appBase(id))}
function customAppLock(id){return customAppLocks.get(appBase(id))||null}
const appHex=bytes=>Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
async function appPasswordHash(secret,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),'PBKDF2',false,['deriveBits']);
 const bytes=Uint8Array.from(salt.match(/../g),v=>parseInt(v,16));
 return appHex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes,iterations:APP_KDF_ROUNDS},key,256)));
}
async function createCustomAppLock(secret){
 const salt=appHex(crypto.getRandomValues(new Uint8Array(16)));
 return {mode:'custom',rounds:APP_KDF_ROUNDS,salt,hash:await appPasswordHash(secret,salt)};
}
async function verifyCustomAppLock(secret,record){
 const hash=await appPasswordHash(secret,record.salt);let diff=0;
 for(let i=0;i<record.hash.length;i++)diff|=hash.charCodeAt(i)^record.hash.charCodeAt(i);
 return diff===0;
}
function saveAppProtection(id,title,mode,record=null){
 if(!contextAllowed()||!installedApp(id))return;
 const next=new Set(protectedApps),custom=new Map(customAppLocks);
 if(mode==='remove'){next.delete(id);custom.delete(id);}
 else{next.add(id);if(mode==='custom')custom.set(id,record);else custom.delete(id);}
 try{localStorage.setItem(appLockKey(),JSON.stringify({version:2,apps:[...next],custom:Object.fromEntries(custom)}));}
 catch(_){osNotice('App lock could not be saved on this device.');return}
 protectedApps.clear();customAppLocks.clear();for(const value of next)protectedApps.add(value);for(const [key,value] of custom)customAppLocks.set(key,value);
 if(mode!=='remove')hideProtectedWindows(id);
 refreshAppLockBadges();syncParkedChatBubbles();osNotice(mode==='remove'?title+' password lock removed.':title+' is password protected on this device.');
}
function chooseAppPassword(id,title){
 if(!contextAllowed()||appPasswordPrompt||!installedApp(id))return;
 const uid=storeProfile,dialog=document.createElement('dialog');dialog.className='bc-app-lock-dialog';dialog.setAttribute('aria-label','Protect '+title);
 const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt)e.textContent=txt;return e};
 const card=make('form','bc-app-lock-card'),heading=make('h2','','Protect '+title),desc=make('p','','Choose how you want to unlock this app.');
 const choices=make('div','bc-app-lock-choices'),corporate=make('button','bc-app-lock-choice','Use Corporate Password'),custom=make('button','bc-app-lock-choice','Create Custom Password');
 corporate.type=custom.type='button';choices.append(corporate,custom);
 const fields=make('div','bc-app-lock-custom-fields');fields.hidden=true;
 const input=make('input','bc-app-lock-input'),confirmInput=make('input','bc-app-lock-input');
 for(const [el,label] of [[input,'New app password'],[confirmInput,'Confirm app password']]){el.type='password';el.autocomplete='new-password';el.placeholder=label;el.setAttribute('aria-label',label);el.minLength=8;el.maxLength=128;el.disabled=true;}
 fields.append(input,confirmInput,make('p','','Use at least 8 characters. This password is specific to this app on this device.'));
 const note=make('p','bc-app-lock-status');note.setAttribute('role','status');
 const buttons=make('div','bc-app-lock-actions'),cancel=make('button','','Cancel'),submit=make('button','bc-app-lock-submit','Save Password');cancel.type='button';submit.type='submit';submit.disabled=true;buttons.append(cancel,submit);
 card.append(heading,desc,choices,fields,note,buttons);dialog.append(card);document.body.append(dialog);
 const prompt={dialog,input,extraInputs:[confirmInput]};appPasswordPrompt=prompt;
 cancel.onclick=closeAppPasswordPrompt;dialog.addEventListener('cancel',e=>{e.preventDefault();closeAppPasswordPrompt()});
 corporate.onclick=()=>{if(appPasswordPrompt!==prompt||storeProfile!==uid)return;closeAppPasswordPrompt();saveAppProtection(id,title,'corporate')};
 custom.onclick=()=>{fields.hidden=false;input.disabled=confirmInput.disabled=false;input.required=confirmInput.required=true;submit.disabled=false;custom.classList.add('selected');custom.setAttribute('aria-pressed','true');input.focus()};
 card.onsubmit=async e=>{e.preventDefault();if(appPasswordPrompt!==prompt||submit.disabled||fields.hidden)return;
  if(input.value.length<8||input.value.length>128){note.textContent='Use 8 to 128 characters.';return}
  if(input.value!==confirmInput.value){note.textContent='Passwords do not match.';return}
  const secret=input.value;input.value=confirmInput.value='';input.disabled=confirmInput.disabled=submit.disabled=corporate.disabled=custom.disabled=true;note.textContent='Protecting app…';
  try{const record=await createCustomAppLock(secret);if(appPasswordPrompt!==prompt||storeProfile!==uid||!contextAllowed())return;closeAppPasswordPrompt();saveAppProtection(id,title,'custom',record)}
  catch(_){if(appPasswordPrompt===prompt){note.textContent='Unable to create a secure password. Try again.';input.disabled=confirmInput.disabled=submit.disabled=corporate.disabled=custom.disabled=false;input.focus()}}
 };
 try{dialog.showModal();corporate.focus()}catch(_){closeAppPasswordPrompt();osNotice('Unable to open password settings.')}
}
function refreshAppLockBadges(){
 for(const tile of document.querySelectorAll('.app[data-app]'))tile.classList.toggle('bc-app-protected',appProtected(tile.dataset.app));
 for(const button of document.querySelectorAll('.dock button[data-open]'))button.classList.toggle('bc-app-protected',appProtected(button.dataset.open));
}
function hideProtectedWindows(id=null){
 for(const r of windows.values())if(appProtected(r.id)&&(!id||appBase(r.id)===id)){
  r.el.hidden=true;pauseFrameMedia(r.frame);if(selectedWindow===r)selectedWindow=null;
 }
 syncStoreUpdateHold();syncChatVisibility();saveWorkspace();
}
function closeAppPasswordPrompt(){
 if(!appPasswordPrompt)return;
 const p=appPasswordPrompt;appPasswordPrompt=null;p.input.value='';for(const el of p.extraInputs||[])el.value='';p.dialog.close();p.dialog.remove();
}
function askAppPassword(title,verb,verified,options={}){
 if(!active||preview||leaving||workspaceLock?.isLocked()||appPasswordPrompt)return;
 const uid=storeProfile,record=options.custom||null,dialog=document.createElement('dialog');dialog.className='bc-app-lock-dialog';dialog.setAttribute('aria-label',verb+' '+title);
 const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt)e.textContent=txt;return e};
 const card=make('form','bc-app-lock-card'),icon=make('div','bc-app-lock-symbol');
 icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
 const heading=make('h2','',verb+' '+title),description=make('p','',record?'Enter the custom password for this app.':'Verify your corporate password to continue.');
 const input=make('input','bc-app-lock-input');input.type='password';input.autocomplete=record?'off':'current-password';input.placeholder=record?'App password':'Corporate password';input.required=true;input.maxLength=record?128:1024;input.setAttribute('aria-label',input.placeholder);
 const note=make('p','bc-app-lock-status');note.setAttribute('role','status');
 const buttons=make('div','bc-app-lock-actions'),cancel=make('button','','Cancel'),submit=make('button','bc-app-lock-submit',verb);cancel.type='button';submit.type='submit';
 buttons.append(cancel,submit);card.append(icon,heading,description,input,note,buttons);
 if(record&&options.recover){const reset=make('button','bc-app-lock-recovery','Forgot app password?');reset.type='button';reset.onclick=()=>{closeAppPasswordPrompt();options.recover()};card.append(reset);}
 dialog.append(card);document.body.append(dialog);
 const prompt={dialog,input};appPasswordPrompt=prompt;
 cancel.onclick=closeAppPasswordPrompt;dialog.addEventListener('cancel',e=>{e.preventDefault();closeAppPasswordPrompt()});
 card.onsubmit=async e=>{
  e.preventDefault();if(appPasswordPrompt!==prompt||submit.disabled)return;
  if(Date.now()<appPasswordRetryAt){note.textContent='Try again in '+Math.ceil((appPasswordRetryAt-Date.now())/1000)+' seconds.';return}
  const secret=input.value;input.value='';input.disabled=true;submit.disabled=true;note.textContent='Verifying…';
  try{
   const result=record?{ok:await verifyCustomAppLock(secret,record),message:'App password was not accepted.'}:await verifyWorkspacePassword(client,uid,secret);
   if(appPasswordPrompt!==prompt||!active||leaving||storeProfile!==uid||workspaceLock?.isLocked())return;
   if(!result?.ok){appPasswordFailures++;appPasswordRetryAt=Date.now()+Math.min(30000,1000*2**Math.min(appPasswordFailures,5));note.textContent=result?.message||'Password not accepted.';return}
   const auth=await corporateAuthorize(client,{allowLedgerOnly:true});
   if(appPasswordPrompt!==prompt||!active||leaving||storeProfile!==uid||workspaceLock?.isLocked())return;
   if(!auth.ok||auth.user.id!==uid||!memberAllowed(auth.member)||(!owner&&auth.member.access_scope==='ledger_only')){note.textContent='Your corporate session needs verification. Sign in again.';return}
   const {data,error}=await client.rpc(owner?'corp_code_status':'corp_employee_code_status');
   if(appPasswordPrompt!==prompt||!active||leaving||storeProfile!==uid||workspaceLock?.isLocked())return;
   if(error||data?.ok!==true||data?.verified!==true){note.textContent='Corporate security verification expired.';return}
   appPasswordFailures=0;appPasswordRetryAt=0;closeAppPasswordPrompt();verified();
  }catch(_){if(appPasswordPrompt===prompt)note.textContent='Unable to verify. Try again.'}
  finally{if(appPasswordPrompt===prompt){input.disabled=false;submit.disabled=false;input.focus()}}
 };
 try{dialog.showModal();input.focus()}catch(_){closeAppPasswordPrompt();osNotice('Unable to open password verification.')}
}
function toggleAppProtection(id,title){
 if(!contextAllowed()||!installedApp(id))return;
 if(!appProtected(id)){chooseAppPassword(id,title);return}
 askAppPassword(title,'Remove lock from',()=>saveAppProtection(id,title,'remove'));
}
function changeAppPassword(id,title){
 if(!contextAllowed()||!installedApp(id)||!appProtected(id))return;
 askAppPassword(title,'Reset password for',()=>chooseAppPassword(id,title));
}
function workspaceKey(){return 'bc.os.workspace.v1:'+String(storeProfile||'preview')+':'+(embeddedAdmin?'executive':'desktop')}
function saveWorkspace(){
 if(manualRestartSnapshotFrozen||!workspaceReady||workspaceRestoring||(!active&&!preview)||leaving)return false;
 try{
  const records=[...windows.values()].filter(r=>!r.suspended&&!r.chatPopout).map(r=>({id:r.id,minimized:r.spaceShown===false||r.suspended===true,maximized:r.el.classList.contains('is-max'),spaceId:r.spaceId||'1',left:r.el.style.left,top:r.el.style.top,width:r.el.style.width,height:r.el.style.height,order:Number(r.el.style.zIndex)||0,...(r.id==='files'?{files:r.fileState||{path:[],layout:'grid'}}:r.id==='store'?{store:r.storeState||null}:r.id==='settings'?{settings:{section:r.settingsSection||'general'}}:{})}));
  for(const pending of pendingRestore)if(!records.some(r=>r.id===pending.id))records.push(pending);
  // Store only parked conversation shortcuts and window geometry, never message data or drafts.
  const parkedChats=[...windows.values()].filter(r=>r.chatPopout&&r.chatParked&&r.el.hidden).slice(0,8).map(r=>{
   const geometry=r.parkedGeometry||captureParkedGeometry(r);
   return {id:r.id,name:r.title,...geometry,keepOnTop:r.chatKeepOnTop===true};
  });
  for(const saved of deferredParkedChats.values())if(!parkedChats.some(r=>r.id===saved.id))parkedChats.push(saved);
  sessionStorage.setItem(workspaceKey(),JSON.stringify({version:1,at:Date.now(),windows:records.slice(0,24),parkedChats:parkedChats.slice(0,8)}));
 }catch(_){return false}
 window.dispatchEvent(new Event('blackcell:windows-updated'));
 return true;
}
/* Save real OS workspace state before a verified software-update reload.
   Window positions, open app IDs and existing account layout are retained.
   No password, message draft, uploaded file or media content is copied. */
window.BLACKCELL_OS_AUTOSAVE_WORKSPACE=async()=>{
 if(leaving||workspaceRestoring||(!active&&!preview)||!workspaceReady)return false;
 saveWorkspace();
 try{
  if(!sessionStorage.getItem(workspaceKey()))return false;
 }catch(_){return false}
 // Wait for an already-started preference write, without initiating new
 // storage mutations or silently dropping a pending cloud save.
 if(!preview&&workspaceCloudReady){
  let timeout;
  const settled=await Promise.race([
   cloudDesktopWrites.then(()=>true,()=>false),
   new Promise(resolve=>{timeout=setTimeout(()=>resolve(false),5000)})
  ]);
  clearTimeout(timeout);
  if(!settled)return false;
 }
 return true;
};
/* A user-approved update prepares cached and visible windows alike.
   Navigation itself closes their frames; the saved workspace is restored
   after reload. Never end a paid timer, submit a draft, or cancel an upload. */
window.BLACKCELL_OS_PREPARE_UPDATE=async()=>{
 if(!contextAllowed()||manualRestartInProgress)return {ok:false,error:'Verify your workspace session first.'};
 const records=[...windows.values()];
 for(const r of records){
  if(r.id==='settings')continue;
  if(r.filesBusy||r.storeBusy)return {ok:false,error:r.title+' is completing an active transfer or installation.'};
  if(r.closing)return {ok:false,error:r.title+' is finishing a save. Try Install Update again when it completes.'};
  if(!r.frame)continue;
  try{
   const child=r.frame.contentWindow,doc=r.frame.contentDocument;
   if(!doc)continue;
   if([...doc.querySelectorAll('input[type=file]')].some(n=>n.files?.length)||doc.querySelector('.is-uploading,[data-busy="true"],progress:not([value])'))return {ok:false,error:r.title+' has an active transfer or selected file.'};
   if([...doc.querySelectorAll('.redline-message-entry,#messageInput,#bcGroupInput')].some(n=>n.value?.trim()))return {ok:false,error:r.title+' has an unsent message. Your draft is retained.'};
   if(r.id==='photoledger'){
    const api=child.BLACKCELL_REDLINE_API,snapshot=api?.snapshot?.();
    if(snapshot?.roomActive&&snapshot.roomId&&typeof api.timerStatus==='function'){
     let result;
     try{result=await api.timerStatus(snapshot.roomId)}catch(_){return {ok:false,error:'Could not verify the paid REDLINE timer. Check your connection and retry.'}}
     if(result?.active?.running)return {ok:false,error:'A paid REDLINE timer is running. Stop the timer before installing.'};
    }
   }
   if(typeof child.BLACKCELL_OS_CAN_RELOAD==='function'&&child.BLACKCELL_OS_CAN_RELOAD()!==true)return {ok:false,error:r.title+' has unsaved work or an active operation.'};
   if(typeof child.BLACKCELL_OS_BEFORE_CLOSE==='function'){
    const result=await child.BLACKCELL_OS_BEFORE_CLOSE();
    if(result?.ok===false)return {ok:false,error:result.message||r.title+' could not save its changes.'};
    if(r.id==='chat'&&result?.retain)return {ok:false,error:'iMessage has an active call, upload or unsent draft.'};
   }
  }catch(_){return {ok:false,error:'Could not safely prepare '+r.title+'. Your work is retained.'}}
 }
 if(document.querySelector('.bc-connect-panel:not([hidden])'))return {ok:false,error:'An iMessage call is still active.'};
 if(!(await window.BLACKCELL_OS_AUTOSAVE_WORKSPACE()))return {ok:false,error:'Workspace could not be saved.'};
 for(const r of records)if(r.id!=='settings'&&r.frame)pauseFrameMedia(r.frame);
 syncStoreUpdateHold();
 return {ok:true};
};
function clearWorkspace(){pendingRestore=[];deferredParkedChats.clear();workspaceReady=false;try{sessionStorage.removeItem(workspaceKey());if(embeddedAdmin)sessionStorage.removeItem('bc.os.host.v1')}catch(_){}}
function safePixels(value,signed=false){return typeof value==='string'&&(signed?/^-?\d{1,5}(?:\.\d+)?px$/:/^\d{1,5}(?:\.\d+)?px$/).test(value)?Number.parseFloat(value):null}
function desktopWindowLeft(left,width,available){const grip=Math.min(width,Math.max(160,Math.min(260,width*.65)));return Math.max(grip-width,Math.min(Math.max(grip-width,available-grip),left))}
function captureParkedGeometry(r){
 const w=r.el,maximized=w.classList.contains('is-max');
 const useActual=!w.hidden&&!maximized&&innerWidth>620&&(!touchOS()||tabletWindows());
 const geometry={maximized,viewportWidth:innerWidth,viewportHeight:innerHeight};
 for(const [key,metric] of [['left','offsetLeft'],['top','offsetTop'],['width','offsetWidth'],['height','offsetHeight']]){
  const actual=w[metric];
  geometry[key]=useActual&&Number.isFinite(actual)&&(key==='left'||key==='top'||actual>0)?(key==='left'?actual:Math.max(0,actual))+'px':w.style[key];
 }
 return geometry;
}
function applyParkedGeometry(r,saved){
 if(!saved)return;
 const w=r.el;
 if(innerWidth>620&&!touchOS()){
  const sameViewport=saved.viewportWidth===innerWidth&&saved.viewportHeight===innerHeight;
  const width=safePixels(saved.width),height=safePixels(saved.height),left=safePixels(saved.left,true),top=safePixels(saved.top);
  if(width!==null)w.style.width=(sameViewport?width:Math.min(Math.max(300,width),Math.max(300,innerWidth-12)))+'px';
  if(height!==null)w.style.height=(sameViewport?height:Math.min(Math.max(260,height),Math.max(260,innerHeight-100)))+'px';
  if(left!==null)w.style.left=(sameViewport?left:desktopWindowLeft(left,safePixels(w.style.width)||300,$('desktop').clientWidth||innerWidth))+'px';
  if(top!==null)w.style.top=(sameViewport?top:Math.max(34,Math.min(top,innerHeight-100)))+'px';
 }
 w.classList.toggle('is-max',saved.maximized===true);
 if(tabletWindows()){if(saved.maximized===true)w.classList.remove('bc-tablet-floating','bc-os-window-compact');else floatTabletWindow(w,{width:safePixels(saved.width)??undefined,height:safePixels(saved.height)??undefined,left:safePixels(saved.left,true)??undefined,top:safePixels(saved.top)??undefined});}
}
function shouldSkipAndroidRestoredRedline(saved,parked=false){
 // Level 1+ Android employees should return to BLACKCELL OS home after a
 // reload, not have the previous REDLINE app silently opened over the OS.
 // This only affects automatic workspace restore; manual launch is unchanged.
 return !parked&&!preview&&!owner&&/Android/i.test(navigator.userAgent||'')
  &&saved?.id==='photoledger';
}
function restoreRecord(saved,parked=false){
 if(!saved||typeof saved.id!=='string'||windows.has(saved.id))return;
 if(shouldSkipAndroidRestoredRedline(saved,parked))return;
 if(parked){
  if(!/^chatpop-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(saved.id)||typeof saved.name!=='string'||(!preview&&!installedApp('chat')))return;
 }else if(!/^[a-z]+$/.test(saved.id)||saved.id.length>40)return;
 const tile=document.querySelector('.app[data-app="'+(parked?'chat':saved.id)+'"]');if(!tile||tile.hidden||tile.disabled)return;
 if(appProtected(saved.id)){if(parked)deferredParkedChats.set(saved.id,saved);return;}
 const previous=selectedWindow;
 showApp(saved.id,parked?{peerId:saved.id.slice(8),name:saved.name.slice(0,70)||'Conversation'}:saved.id==='store'?saved.store:saved.id==='settings'?saved.settings:saved.files);
 const r=windows.get(saved.id);if(!r)return;
 if(!parked){r.spaceId=spaceValid(saved.spaceId)?String(saved.spaceId):'1';r.spaceShown=saved.minimized!==true}
 if(parked){applyParkedGeometry(r,saved);r.chatKeepOnTop=saved.keepOnTop===true;}
 else if(innerWidth>620&&!touchOS()){
  const width=safePixels(saved.width),height=safePixels(saved.height),left=safePixels(saved.left,true),top=safePixels(saved.top);
  if(width!==null)r.el.style.width=Math.min(Math.max(280,width),Math.max(280,innerWidth-12))+'px';
  if(height!==null)r.el.style.height=Math.min(Math.max(220,height),Math.max(220,innerHeight-100))+'px';
  if(left!==null)r.el.style.left=desktopWindowLeft(left,r.el.offsetWidth,$('desktop').clientWidth||innerWidth)+'px';
  if(top!==null)r.el.style.top=Math.max(34,Math.min(top,($('desktop').clientHeight||innerHeight)-44))+'px';
 }
 r.el.classList.toggle('is-max',saved.maximized===true);
 if(tabletWindows()&&!parked){if(saved.maximized===true)r.el.classList.remove('bc-tablet-floating','bc-os-window-compact');else floatTabletWindow(r.el,{width:safePixels(saved.width)??undefined,height:safePixels(saved.height)??undefined,left:safePixels(saved.left,true)??undefined,top:safePixels(saved.top)??undefined});}
 if(parked){parkChat(r);if(previous&&!previous.el.hidden&&windows.get(previous.id)===previous)selectedWindow=previous;syncChatVisibility()}
 else if(saved.minimized===true){r.el.hidden=true;if(selectedWindow===r)selectedWindow=null;syncStoreUpdateHold()}
}
function restoreWorkspace(){
 let saved=null;try{saved=JSON.parse(sessionStorage.getItem(workspaceKey())||'null')}catch(_){}
 workspaceRestoring=true;pendingRestore=[];
 try{
  if(saved?.version===1&&Array.isArray(saved.windows)&&Date.now()-Number(saved.at)<IDLE&&Date.now()>=Number(saved.at)){
   for(const entry of saved.windows.slice(0,24).sort((a,b)=>(Number(a?.order)||0)-(Number(b?.order)||0))){
    if(typeof entry?.id!=='string'||!/^[a-z]+$/.test(entry.id))continue;
    const tile=document.querySelector('.app[data-app="'+entry.id+'"]');if(!tile)continue;
    if(tile.dataset.optional==='true')pendingRestore.push(entry);else restoreRecord(entry)
   }
   if(Array.isArray(saved.parkedChats))for(const entry of saved.parkedChats.slice(0,8))restoreRecord(entry,true);
  }
 }finally{workspaceRestoring=false;workspaceReady=true;spaceVisibility();syncParkedChatBubbles();saveWorkspace()}
}
function restoreOptionalWorkspace(){
 if(!active||!pendingRestore.length)return;
 const records=pendingRestore;pendingRestore=[];workspaceRestoring=true;
 try{for(const item of records)if(installedApp(item.id))restoreRecord(item)}
 finally{workspaceRestoring=false;saveWorkspace()}
}
window.addEventListener('pagehide',saveWorkspace);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveWorkspace()});

const menus=$('osMenu'),menuButtons=[...document.querySelectorAll('[data-menu]')];
let lastMenuTrigger=null;
const desktopMenuParent=menus.parentElement;
let mobileSystemTrigger=null,redlineMenuBackdrop=null;
function currentMenuWindow(){
 if(selectedWindow&&windows.get(selectedWindow.id)===selectedWindow&&!selectedWindow.el.hidden&&!selectedWindow.suspended)return selectedWindow;
 return [...windows.values()].filter(r=>!r.el.hidden&&!r.suspended&&!r.chatParked).sort((a,b)=>(Number(b.el.style.zIndex)||0)-(Number(a.el.style.zIndex)||0))[0]||null;
}
function updateActiveAppMenu(){
 const button=$('activeAppMenu');if(!button)return;
 const r=currentMenuWindow();button.textContent=r?(r.title||'Application'):'Desktop';
 button.title=r?'Active application: '+(r.title||'Application'):'BLACKCELL desktop';
 const go=document.querySelector('.menubar [data-menu="go"]');if(go){go.textContent=r?.id==='personalphotos'?'Library':'Go';go.setAttribute('aria-label',go.textContent+' menu')}
}
function closeMenu(){menus.hidden=true;for(const btn of menuButtons)btn.setAttribute('aria-expanded','false');mobileSystemTrigger?.setAttribute('aria-expanded','false');if(menus.parentElement!==desktopMenuParent)desktopMenuParent.append(menus);menus.classList.remove('bc-phone-system-menu','bc-redline-title-menu','bc-system-menu','bc-context-menu');menus.style.removeProperty('top');redlineMenuBackdrop?.remove();redlineMenuBackdrop=null;mobileSystemTrigger=null;}
function menuAction(label,fn,{disabled=false}={}){
 const button=document.createElement('button');button.type='button';button.textContent=label;button.setAttribute('role','menuitem');button.disabled=!!disabled;
 button.onclick=()=>{closeMenu();try{const result=fn();if(result&&typeof result.catch==='function')void result.catch(()=>osNotice('This action is unavailable. Please try within the application.'))}catch(_){osNotice('This action is unavailable. Please try within the application.')}};
 menus.append(button);return button;
}
// The system menu uses the existing authorized command handlers, not a second
// set of settings, session, or window-management implementations.
const systemMenuIcons={
 info:'M12 11v5 M12 7h.01 M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20',
 admin:'M12 3l8 4v5c0 5-4 8-8 10-4-2-8-5-8-10V7l8-4z M9 12l2 2 4-4',
 settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
 update:'M20 8a8 8 0 1 0 0 8 M20 3v5h-5 M12 8v5l3 2',
 store:'M4 8h16l1 13H3L4 8z M8 8V6a4 4 0 0 1 8 0v2',
 desktop:'M3 4h18v13H3z M8 21h8 M12 17v4',
 windows:'M3 3h11v8H3z M10 13h11v8H10z M16 3h5v8h-5 M3 13h5v8H3',
 profile:'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a8 8 0 0 1 16 0v2',
 lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
 restart:'M20 8a8 8 0 1 0 0 8 M20 3v5h-5',
 logout:'M10 4H4v16h6 M9 12h12 M17 8l4 4-4 4'
};
function systemMenuGroup(label){
 const el=document.createElement('div');el.className='bc-system-group-label';el.textContent=label;el.setAttribute('role','presentation');menus.append(el);
}
function systemMenuAction(label,icon,fn,{destructive=false}={}){
 const button=menuAction(label,fn);
 button.classList.add('bc-system-command');if(destructive)button.classList.add('bc-system-destructive');
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.65');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');path.setAttribute('d',systemMenuIcons[icon]);svg.append(path);
 const text=document.createElement('span');text.textContent=label;button.replaceChildren(svg,text);
 return button;
}
function buildSystemMenu(compact=false){
 menus.classList.add('bc-system-menu');
 const header=document.createElement('div');header.className='bc-system-menu-header';header.setAttribute('role','presentation');
 const title=document.createElement('strong');title.textContent='BLACKCELL OS';const caption=document.createElement('span');caption.textContent='System';header.append(title,caption);menus.append(header);
 systemMenuGroup('SYSTEM');
 if(preview||installedApp('settings')){
  systemMenuAction('About BLACKCELL OS','info',()=>showApp('settings',{section:'about'}));
  systemMenuAction('System Settings…','settings',()=>showApp('settings'));
  systemMenuAction('Software Update…','update',()=>showApp('settings',{section:'updates'}));
 }
 if(owner&&installedApp('administration'))systemMenuAction('Administration','admin',returnAdmin);
 systemMenuAction('App Store','store',()=>showApp('store'));
 // Phone SpringBoard has no separate Go / Window menu; retain one shortcut
 // per function there. Desktop users already have those dedicated menus.
 if(compact){menuDivider();systemMenuGroup('WORKSPACE');
  if(preview||installedApp('person'))systemMenuAction('My Profile','profile',()=>showApp('person'));
  systemMenuAction('Show Desktop','desktop',showDesktop);
  systemMenuAction('Mission Control…','windows',()=>window.dispatchEvent(new Event('blackcell:mission-open')));
 }
 menuDivider();systemMenuGroup('SESSION');
 systemMenuAction('Lock Screen','lock',()=>lockWorkspace());
 systemMenuAction('Restart…','restart',restartWorkspace);
 systemMenuAction(preview?'Exit Preview':'Sign Out…','logout',()=>void signOut(),{destructive:true});
}
function menuDivider(){const el=document.createElement('div');el.className='bc-os-menu-divider';el.setAttribute('role','separator');menus.append(el)}
async function refreshOSFromMenu(){
 if((!active&&!preview)||leaving||workspaceLock?.isLocked())return;
 if([...windows.values()].some(appBusy)){osNotice('Finish active operations before refreshing.');return}
 if(!confirm('Refresh BLACKCELL OS? Save unfinished work in your applications first. Your corporate login is preserved.'))return;
 if([...windows.values()].some(appBusy)){osNotice('Finish active operations before refreshing.');return}
 if(!preview&&typeof window.BLACKCELL_OS_AUTOSAVE_WORKSPACE==='function'){const saved=await window.BLACKCELL_OS_AUTOSAVE_WORKSPACE();if(saved!==true){osNotice('Workspace could not be saved. Refresh cancelled.');return}}
 if([...windows.values()].some(appBusy)){osNotice('Finish active operations before refreshing.');return}
 saveWorkspace();const url=new URL(location.href);url.searchParams.set('releaseCheck',String(Date.now()));location.replace(url.href);
}
function menuOpenApp(id,section=null){openAppOrStore(id,section)}
let menuTextTarget=null,menuTextWindow=null;
function editDocument(){try{const doc=currentMenuWindow()?.frame?.contentDocument;if(doc)return doc}catch(_){}return document}
function editableNode(node){return !!node&&(node.matches?.('textarea,input:not([type]),input[type=text],input[type=search],input[type=email],input[type=url],input[type=tel],input[type=number]')||node.isContentEditable)&&!node.disabled&&!node.readOnly}
function editTarget(doc){const node=menuTextWindow===currentMenuWindow()&&menuTextTarget?.ownerDocument===doc&&menuTextTarget.isConnected?menuTextTarget:doc.activeElement;const r=currentMenuWindow();if(doc===document&&r&&!r.el.contains(node))return null;return editableNode(node)?node:null}
function captureMenuText(){const doc=editDocument(),node=doc.activeElement;if(editableNode(node)){menuTextTarget=node;menuTextWindow=currentMenuWindow();}else if(!menus.contains(document.activeElement)&&!document.activeElement?.closest('.menubar'))menuTextTarget=null}
function menuWindowUsable(r){return !!r&&windows.get(r.id)===r&&!r.el.hidden&&!r.suspended&&(active||preview)&&!leaving&&!workspaceLock?.isLocked()}
function addAppCommands(r,group){
 if(!menuWindowUsable(r)||typeof r.menuCommands!=='function')return false;
 const commands=r.menuCommands(group);if(!Array.isArray(commands)||!commands.length)return false;
 for(const c of commands){if(c===null){menuDivider();continue}menuAction(c.label,()=>{if(menuWindowUsable(r)&&currentMenuWindow()===r)return c.run()},{disabled:c.disabled===true})}
 return true;
}
function menuTextEdit(command){
 const d=editDocument(),el=editTarget(d);if(!el)return;
 el.focus({preventScroll:true});
 // Existing browser edit history is used; no synthetic file or media mutations.
 if(typeof d.execCommand!=='function'||!d.execCommand(command,false,null))osNotice('Use the application keyboard shortcut for this edit.');
}
function desktopTileBounds(){
 const shell=$('desktop'),rect=shell.getBoundingClientRect(),bar=shell.querySelector('.topbar')?.getBoundingClientRect();
 const left=10,top=Math.ceil(Math.max(0,(bar?.bottom||rect.top+34)-rect.top))+8;
 const width=Math.floor(rect.width)-20,height=Math.floor(rect.height)-top-72;
 return {left,top,width,height};
}
function canTile(r){const b=desktopTileBounds();return menuWindowUsable(r)&&!touchOS()&&!tabletWindows()&&b.width>=900&&b.height>=360}
function tileMenuWindows(r,side,other=null){
 if(!canTile(r)||other&&(!canTile(other)||other.spaceId!==r.spaceId))return;
 const b=desktopTileBounds(),gap=8,half=Math.floor((b.width-gap)/2);
 const place=(record,right)=>{const w=record.el;w.classList.remove('is-max','bc-os-fullscreen','bc-os-window-compact','bc-tablet-floating');Object.assign(w.style,{left:(b.left+(right?half+gap:0))+'px',top:b.top+'px',width:(right?b.width-half-gap:half)+'px',height:b.height+'px'});raise(record)};
 if(other)place(other,side!=='right');place(r,side==='right');syncFullscreenShell();saveWorkspace();
}
function bringWorkspaceWindowsFront(){
 const records=[...windows.values()].filter(r=>r.spaceId===bcSpace&&!r.el.hidden&&!r.suspended&&!r.chatParked).sort((a,b)=>(Number(a.el.style.zIndex)||0)-(Number(b.el.style.zIndex)||0));for(const r of records)raise(r)
}
function browserFullscreen(){if(!document.fullscreenElement){if(!document.documentElement.requestFullscreen){osNotice('Full-screen mode is unavailable on this device.');return}return document.documentElement.requestFullscreen().catch(()=>osNotice('Full-screen mode was blocked by the browser.'))}if(document.exitFullscreen)return document.exitFullscreen()}
function openCloudFolder(parts){if(preview||installedApp('files'))showApp('files',{path:parts});else menuOpenApp('files')}
function openFolderPrompt(){const value=prompt('Folder path in My Cloud Drive (for example Documents/Reports):','');if(value===null)return;const parts=value.split('/').map(p=>p.trim()).filter(Boolean);if(parts.length>50||parts.some(p=>p==='.'||p==='..'||p.length>255||p.includes('\\'))||parts[0]==='Photos'){osNotice('Invalid or reserved folder path.');return}openCloudFolder(parts)}

function editTextSelection(){
 const d=editDocument(),el=editTarget(d);
 if(el&&typeof el.selectionStart==='number'&&typeof el.value==='string')return el.value.slice(el.selectionStart,el.selectionEnd);
 try{return d.getSelection()?.toString()||''}catch(_){return ''}
}
async function copyMenuSelection(){
 const text=editTextSelection();if(!text){osNotice('Select text in an application first.');return}
 if(!navigator.clipboard?.writeText){osNotice('Clipboard access is unavailable. Use Ctrl/Command + C inside the app.');return}
 try{await navigator.clipboard.writeText(text);osNotice('Selected text copied.')}catch(_){osNotice('Use Ctrl/Command + C inside the app to copy text.')}
}
async function pasteMenuClipboard(){
 const d=editDocument(),el=editTarget(d);
 if(!el){osNotice('Select an editable field inside the application before pasting.');return}
 if(!navigator.clipboard?.readText){osNotice('Use Ctrl/Command + V inside the app to paste.');return}
 try{
  const text=await navigator.clipboard.readText();
  el.focus();
  if(typeof el.setRangeText==='function'&&typeof el.selectionStart==='number'){
   const start=el.selectionStart,end=el.selectionEnd;el.setRangeText(text,start,end,'end');
   el.dispatchEvent(new Event('input',{bubbles:true}));
  }else if(el.isContentEditable){
   if(!d.execCommand?.('insertText',false,text))osNotice('Use Ctrl/Command + V inside the application.');
  }
 }catch(_){osNotice('Browser permissions require using Ctrl/Command + V inside the app.')}
}
function selectAllMenuText(){
 const d=editDocument(),el=editTarget(d);
 if(!el){osNotice('Select a text field in the application first.');return}
 el.focus();
 if(typeof el.select==='function')el.select();
 else{const sel=d.getSelection(),range=d.createRange();range.selectNodeContents(el);sel.removeAllRanges();sel.addRange(range)}
}
function openShortcutsGuide(appName=''){
 let d=$('bcOSMenuHelpDialog');
 if(d)d.remove();
 d=document.createElement('dialog');d.id='bcOSMenuHelpDialog';d.className='bc-os-help-dialog';
 const content=document.createElement('div');content.className='bc-os-help-content';
 const title=document.createElement('h2');title.textContent=appName?appName+' · Help':'BLACKCELL OS · User Guide';
 const description=document.createElement('p');description.textContent='Search the available desktop commands and application controls.';
 const search=document.createElement('input');search.type='search';search.placeholder='Search BLACKCELL Help';search.setAttribute('aria-label','Search BLACKCELL Help');
 const list=document.createElement('div');list.className='bc-os-help-topics';list.setAttribute('aria-live','polite');
 const topics=[
 ['Desktop','Use Desktop Settings to change appearance and wallpaper. Use Window → Show Desktop to hide windows without closing them.'],
 ['Files','Open the private cloud drive. Create folders, import files, select one file to rename or get information. Use Go to Folder to navigate within the drive.'],
 ['Files keyboard shortcuts','Ctrl/Command + N with Shift creates a folder inside Files; Ctrl/Command + F searches; Ctrl/Command + I opens information; Ctrl/Command + C and V use the private file clipboard.'],
 ['Photos','Import photos, create albums, browse the Library and Favorites, change thumbnail sizes, and select photos. File and View adapt when Photos is active.'],
 ['Photos keyboard shortcuts','Ctrl/Command + F searches; Ctrl/Command + A selects visible photos; Ctrl/Command + I shows selected photo information.'],
 ['Window management','Use Window to minimize, maximize, close, tile left or right, switch desktops or open Mission Control. Side-by-side tiling needs two visible windows and sufficient desktop width.'],
 ['System','System Settings, Software Update, Lock Screen, Restart and Sign Out are available from BLACKCELL OS.'],
 ['Menus','Use the arrow keys to move through open menus, Enter to choose a command, or Escape to close the menu. Disabled commands are not currently available.']
 ];
 function render(){const q=search.value.trim().toLowerCase();list.replaceChildren();const matching=topics.filter(t=>(t.join(' ')).toLowerCase().includes(q));for(const [label,detail] of matching){const section=document.createElement('section'),h=document.createElement('strong'),p=document.createElement('p');h.textContent=label;p.textContent=detail;section.append(h,p);list.append(section)}if(!matching.length){const p=document.createElement('p');p.textContent='No matching help topics.';list.append(p)}}
 if(/photos/i.test(appName))search.value='Photos';else if(/files/i.test(appName))search.value='Files';
 search.addEventListener('input',render);render();const done=document.createElement('button');done.type='button';done.textContent='Done';done.onclick=()=>d.close();
 content.append(title,description,search,list,done);d.append(content);d.setAttribute('aria-label',title.textContent);d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();search.focus();
}
function menu(name,trigger){
 const was=trigger.getAttribute('aria-expanded')==='true';closeMenu();if(was)return;
 menus.replaceChildren();trigger.setAttribute('aria-expanded','true');lastMenuTrigger=trigger;
 const activeWindow=currentMenuWindow();
 if(!['system','redline-title'].includes(name)){menus.classList.add('bc-context-menu');}
 if(name==='redline-title'){
  const r=windows.get('photoledger');if(!r||r.el.hidden||!r.el.contains(trigger)){closeMenu();return}
  const bar=trigger.closest('.os-window-head');
  menuAction('Refresh Page',()=>bar.querySelector('.os-network-refresh:not(.bc-app-switch)')?.click());
  if(preview||installedApp('chat'))menuAction('Open iMessage',()=>bar.querySelector('.bc-app-switch')?.click());
  menuAction('Open Full Page',()=>bar.querySelector('a.bc-redline-utility')?.click());
  if(owner||preview)menuAction('Return to Administration',returnAdmin);
  let photoBreak,rooms;try{const doc=r.frame?.contentDocument;photoBreak=doc?.querySelector('.rd-break-toolbar:not([hidden]) [data-break-action="request"]:not([hidden])');rooms=doc?.querySelector('.rd-home-shortcut:not([hidden])')}catch(_){}
  if(photoBreak&&!photoBreak.disabled)menuAction('Photo Break',()=>photoBreak.click());
  if(rooms&&!rooms.disabled)menuAction('All Rooms',()=>rooms.click());
  menuDivider();menuAction('Close Menu',()=>trigger.focus());
 }else if(name==='system'){
  buildSystemMenu(trigger.matches('.bc-sb-status-brand'));
 }else if(name==='application'){
  if(activeWindow){
   menuAction((activeWindow.title||'Application')+' Help…',()=>openShortcutsGuide(activeWindow.title));menuDivider();
   menuAction('Close '+(activeWindow.title||'Window'),()=>void requestClose(activeWindow));
  }else{
   menuAction('Desktop Settings…',()=>menuOpenApp('settings','appearance'));
   menuAction('Change Wallpaper…',()=>{menuOpenApp('settings','appearance');const r=windows.get('settings');if(!r)return;const reveal=()=>{if(windows.get('settings')!==r)return true;const anchor=r.el.querySelector('.bc-settings-wallpaper-anchor');if(!anchor)return false;anchor.scrollIntoView({block:'start'});return true};if(!reveal()){let attempts=0;const timer=setInterval(()=>{if(reveal()||++attempts>=20)clearInterval(timer)},150)}});
  }
 }else if(name==='file'){
  if(!addAppCommands(activeWindow,'file')){
   menuAction('Open BLACKCELL Files',()=>menuOpenApp('files'),{disabled:!preview&&!installedApp('files')});
   menuAction('Manage Storage…',()=>menuOpenApp('settings','storage'));
  }
  if(activeWindow){menuDivider();menuAction('Close Window',()=>void requestClose(activeWindow))}
 }else if(name==='edit'){
  const hasField=!!editTarget(editDocument());
  if(hasField||!addAppCommands(activeWindow,'edit')){
   menuAction('Undo',()=>menuTextEdit('undo'),{disabled:!hasField});
   menuAction('Redo',()=>menuTextEdit('redo'),{disabled:!hasField});menuDivider();
   menuAction('Cut',()=>menuTextEdit('cut'),{disabled:!hasField||!editTextSelection()});
   menuAction('Copy',copyMenuSelection,{disabled:!editTextSelection()});
   menuAction('Paste',pasteMenuClipboard,{disabled:!hasField});
   menuAction('Select All',selectAllMenuText,{disabled:!hasField});
  }
 }else if(name==='view'){
  if(!addAppCommands(activeWindow,'view')){
   if(!activeWindow){menuAction($('desktop').classList.contains('bc-widgets-hidden')?'Show Widgets':'Hide Widgets',()=>$('bcWidgetsToggle')?.click(),{disabled:!$('bcWidgetsToggle')});menuAction('Desktop Appearance…',()=>menuOpenApp('settings','appearance'))}

  }
  menuDivider();menuAction(document.fullscreenElement?'Exit Full Screen':'Enter Full Screen',browserFullscreen);
 }else if(name==='go'||name==='apps'){
  if(addAppCommands(activeWindow,'go'))menuDivider();
  menuAction('Desktop',showDesktop);
  menuAction('Applications / Launchpad…',()=>window.dispatchEvent(new Event('blackcell:launchpad-open')));
  if(activeWindow?.id!=='files'){
   menuDivider();
   for(const [label,parts] of [['My Cloud Drive',[]],['Desktop Files',['Desktop']],['Documents',['Documents']],['Downloads',['Downloads']]])menuAction(label,()=>openCloudFolder(parts),{disabled:!preview&&!installedApp('files')});
   menuAction('Go to Folder…',openFolderPrompt,{disabled:!preview&&!installedApp('files')});
  }
  menuDivider();
  if(activeWindow?.id!=='personalphotos'&&(preview||installedApp('personalphotos')))menuAction('Photos',()=>menuOpenApp('personalphotos'));
  if(preview||installedApp('person'))menuAction('My Profile',()=>menuOpenApp('person'));
 }else if(name==='window'){
  if(activeWindow){
   menuAction('Minimize Window',()=>minimizeWindow(activeWindow));
   menuAction(activeWindow.el.classList.contains('is-max')?'Restore Window':'Maximize Window',()=>toggleOSWindowSize(activeWindow));
   menuAction('Close Window',()=>void requestClose(activeWindow));menuDivider();
   if(canTile(activeWindow)){
    menuAction('Tile Left',()=>tileMenuWindows(activeWindow,'left'));
    menuAction('Tile Right',()=>tileMenuWindows(activeWindow,'right'));
    const other=[...windows.values()].filter(r=>r!==activeWindow&&r.spaceId===activeWindow.spaceId&&canTile(r)).sort((a,b)=>(Number(b.el.style.zIndex)||0)-(Number(a.el.style.zIndex)||0))[0];
    menuAction('Tile Two Windows Side by Side',()=>tileMenuWindows(activeWindow,'left',other),{disabled:!other});
    menuDivider();
   }
  }
  menuAction('Bring Visible Windows to Front',bringWorkspaceWindowsFront,{disabled:!activeWindow});
  menuAction('Show Desktop',showDesktop);
  menuAction('Mission Control…',()=>window.dispatchEvent(new Event('blackcell:mission-open')));menuDivider();
  menuAction('New Desktop',()=>{const id=spaceAdd();if(id)spaceSwitch(id)});
  menuAction('Next Desktop',()=>{const n=bcSpaces.findIndex(x=>x.id===bcSpace);spaceSwitch(bcSpaces[(n+1)%bcSpaces.length].id)},{disabled:bcSpaces.length<2});
  for(const sp of bcSpaces)menuAction((sp.id===bcSpace?'✓  ':'')+sp.name,()=>spaceSwitch(sp.id));
  const open=[...windows.values()].filter(r=>!r.chatPopout&&(preview||installedApp(r.id))||r.chatPopout&&(preview||installedApp('chat')));
  if(open.length){menuDivider();for(const record of open)menuAction((record===activeWindow?'✓  ':'')+(record.title||'Window')+(record.suspended?' · Resume':''),()=>showApp(record.id))}
 }else if(name==='help'){
  menuAction('BLACKCELL OS User Guide…',()=>openShortcutsGuide());
  if(['files','personalphotos'].includes(activeWindow?.id))menuAction((activeWindow.title||'Application')+' Help…',()=>openShortcutsGuide(activeWindow.title));
  menuAction('System Information…',()=>menuOpenApp('settings','about'));
 }else if(name==='more'){
  menuAction('File · Open Files',()=>menuOpenApp('files'));
  menuAction('Edit · Desktop Preferences',()=>menuOpenApp('settings','appearance'));
  menuAction('View · Show/Hide Widgets',()=>$('bcWidgetsToggle')?.click());
  menuAction('Go · Applications',()=>window.dispatchEvent(new Event('blackcell:launchpad-open')));
  menuAction('Window · Show Desktop',showDesktop);
  menuAction('Help · Desktop Guide',openShortcutsGuide);
 }
 if(name==='redline-title'){
  mobileSystemTrigger=trigger;const host=$('desktop');
  redlineMenuBackdrop=document.createElement('div');redlineMenuBackdrop.className='bc-redline-menu-backdrop';redlineMenuBackdrop.setAttribute('aria-hidden','true');
  redlineMenuBackdrop.addEventListener('pointerdown',event=>{event.preventDefault();closeMenu();trigger.focus()});
  host.append(redlineMenuBackdrop,menus);menus.classList.add('bc-redline-title-menu');menus.hidden=false;
  const rect=trigger.getBoundingClientRect(),vp=window.visualViewport;
  menus.style.top=Math.min(rect.bottom+6,Math.max(0,(vp?.height||innerHeight)-menus.offsetHeight-8))+'px';
  menus.style.left=Math.max(8,Math.min(rect.left+(rect.width-menus.offsetWidth)/2,innerWidth-menus.offsetWidth-8))+'px';
  menus.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
 }else if(trigger.matches('.bc-sb-status-brand')){
  mobileSystemTrigger=trigger;trigger.closest('.bc-sb').append(menus);menus.classList.add('bc-phone-system-menu');menus.style.top=(trigger.getBoundingClientRect().bottom+8)+'px';menus.style.left='';menus.hidden=false;
 }else{
  menus.style.left=trigger.offsetLeft+'px';menus.hidden=false;
  menus.style.left=Math.max(0,Math.min(trigger.offsetLeft,Math.max(0,innerWidth-menus.getBoundingClientRect().width-document.querySelector('.menubar').getBoundingClientRect().left-10)))+'px';
  menus.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
 }
}
for(const btn of menuButtons){btn.addEventListener('pointerdown',captureMenuText);btn.addEventListener('click',()=>menu(btn.dataset.menu,btn))}
document.addEventListener('blackcell:mobile-system-menu',e=>{const trigger=e.target;if(!active&&!preview||leaving||workspaceLock?.isLocked()||!document.documentElement.classList.contains('bc-os-phone')||!trigger.matches?.('.bc-sb-status-brand')||!trigger.closest('#desktop .bc-sb'))return;menu('system',trigger)});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.menubar,.bc-sb-status-brand,.bc-redline-title-trigger,#osMenu,.bc-redline-menu-backdrop'))closeMenu()});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!menus.hidden){e.preventDefault();closeMenu();lastMenuTrigger?.focus();return}
 if(menus.hidden||!menus.contains(document.activeElement))return;
 const options=[...menus.querySelectorAll('button:not(:disabled)')];const idx=options.indexOf(document.activeElement);
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();options[(idx+(e.key==='ArrowDown'?1:-1)+options.length)%options.length]?.focus()}
});
function markDock(id,on){document.querySelector('[data-open="'+id+'"]')?.classList.toggle('is-running',on)}
function chatFrameMessage(r,type,data={}){if(!r?.frame)return;try{r.frame.contentWindow.postMessage({type,...data},location.origin)}catch(_){}}
function resizeChatForMedia(r,open){
 if(!r||(r.id!=='chat'&&!r.chatPopout))return;
 const w=r.el;
 if(r.chatPopout)w.classList.toggle('is-chat-media-open',open===true);
 // The parked window has no measurable layout. Never let a hidden media event move it.
 if(r.chatPopout&&r.chatParked){if(!open)r.mediaOriginalGeometry=null;return;}
 if(!open){const saved=r.mediaOriginalGeometry;if(saved){Object.assign(w.style,saved);r.mediaOriginalGeometry=null}return;}
 if(r.mediaOriginalGeometry||w.classList.contains('is-max')||touchOS()||innerWidth<680)return;
 const rect=w.getBoundingClientRect(),available=Math.max(0,innerWidth-24),target=Math.min(available,Math.max(rect.width,r.chatPopout?840:1060));
 if(target<=rect.width+2)return;
 r.mediaOriginalGeometry={left:w.style.left,top:w.style.top,width:w.style.width,height:w.style.height};
 w.style.width=target+'px';
 w.style.left=Math.max(12,Math.min(rect.right-target,innerWidth-target-12))+'px';
}
function syncChatVisibility(){for(const r of windows.values()){if(r.id==='chat'||r.chatPopout)chatFrameMessage(r,'blackcell-chat-visibility',{visible:active&&!workspaceLock?.isLocked()&&!r.el.hidden&&selectedWindow===r});if(r.id==='photoledger')chatFrameMessage(r,'blackcell-redline-visibility',{visible:active&&!workspaceLock?.isLocked()&&!r.el.hidden})}}
window.addEventListener('message',event=>{if(event.origin!==location.origin||!active||leaving||workspaceLock?.isLocked())return;const data=event.data;if(!data||typeof data!=='object')return;const source=[...windows.values()].find(r=>(r.id==='chat'||r.chatPopout)&&r.frame?.contentWindow===event.source);if(!source)return;if(data.type==='blackcell-chat-open-redline'){if(!source.el.hidden&&!source.suspended&&(selectedWindow===source||document.activeElement===source.frame)&&installedApp('photoledger'))showApp('photoledger');else osNotice('REDLINE is not available in this workspace. Check your application access.');return}if(data.type==='blackcell-connect-request'){if(contextAllowed()&&installedApp('chat')&&!source.el.hidden&&!source.suspended&&(selectedWindow===source||document.activeElement===source.frame)&&(!source.chatPopout||source.id==='chatpop-'+data.peerId)){if(selectedWindow!==source)raise(source);ensureConnect();connectController?.request(data.peerId,data.mode,data.name)}else chatFrameMessage(source,'blackcell-connect-unavailable');return}if(data.type==='blackcell-chat-read'){void chatUnreadMonitor?.refresh();return}if(data.type==='blackcell-chat-popout-park'&&source.chatPopout&&document.documentElement.classList.contains('bc-os-phone')){parkChat(source);return}if(data.type==='blackcell-chat-popout-close'&&source.chatPopout){void requestClose(source);return}if(data.type==='blackcell-chat-popout'&&source.id==='chat'&&installedApp('chat')&&typeof data.peerId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.peerId)){const popId='chatpop-'+data.peerId;showApp(popId,{peerId:data.peerId,name:typeof data.name==='string'?data.name:'Conversation'});if(document.documentElement.classList.contains('bc-os-phone')&&windows.has(popId)&&!windows.get(popId).el.hidden){source.spaceShown=false;source.el.hidden=true;syncChatVisibility();saveWorkspace()}return}if(data.type==='blackcell-chat-popout-media'&&typeof data.open==='boolean'){resizeChatForMedia(source,data.open);return}if(data.type==='blackcell-chat-activity'&&!source.el.hidden){for(const r of windows.values())if(r!==source&&(r.id==='chat'||r.chatPopout))chatFrameMessage(r,'blackcell-chat-shared-activity');void activity()}});
window.addEventListener('message',event=>{
 if(event.origin!==location.origin||!contextAllowed()||event.data?.type!=='blackcell-pin-return-redline')return;
 const pin=windows.get('pin');if(!pin||pin.frame?.contentWindow!==event.source||pin.el.hidden||!authorizedApp('pin'))return;
 if(installedApp('photoledger'))showApp('photoledger');else osNotice('REDLINE is not available in this workspace.');
});
function syncStoreUpdateHold(){const r=windows.get('store');if(!r)return;const needed=!!r.storeBusy;if(needed&&!r.updateHold&&!preview){try{r.updateHold=window.top.BLACKCELL_LIVE_UPDATE?.hold('App Store workspace',window)}catch(_){}}else if(!needed&&r.updateHold){r.updateHold();r.updateHold=null}}
/* Parked bubbles sit at desktop level unless explicitly kept above windows. */
function bubbleKeepsOnTop(id){return windows.get(id)?.chatKeepOnTop===true||deferredParkedChats.get(id)?.keepOnTop===true}
function setBubbleKeepOnTop(id,enabled){
 const r=windows.get(id),saved=deferredParkedChats.get(id);
 if(r?.chatPopout&&r.chatParked)r.chatKeepOnTop=enabled===true;
 else if(saved)saved.keepOnTop=enabled===true;
 else return;
 syncParkedChatBubbles();saveWorkspace();
}
function openBubbleContext(id,bubble,x,y){
 if(!contextAllowed()||!installedApp('chat')||(!windows.get(id)?.chatParked&&!deferredParkedChats.has(id)))return false;
 closeMenu();closeAppContext();
 const onTop=bubbleKeepsOnTop(id),panel=document.createElement('div');panel.className='os-app-context';panel.setAttribute('role','group');panel.setAttribute('aria-label','Chat bubble options');contextTrigger=bubble;
 const label=document.createElement('strong');label.textContent='Chat bubble';
 const toggle=document.createElement('button');toggle.type='button';toggle.textContent=onTop?'Keep on Top ✓':'Keep on Top';toggle.setAttribute('aria-pressed',String(onTop));toggle.onclick=()=>{closeAppContext();if(contextAllowed())setBubbleKeepOnTop(id,!onTop)};
 const reopen=document.createElement('button');reopen.type='button';reopen.textContent='Open Conversation';reopen.onclick=()=>{closeAppContext();if(contextAllowed())showApp(id)};
 panel.append(label,toggle,reopen);$('desktop').append(panel);appContext=panel;
 const rect=panel.getBoundingClientRect(),top=$('desktop').querySelector('.topbar').getBoundingClientRect().bottom,limit=window.visualViewport?.height||innerHeight;
 panel.style.left=Math.max(8,Math.min(x,innerWidth-rect.width-8))+'px';panel.style.top=Math.max(top+4,Math.min(y,limit-rect.height-8))+'px';
 toggle.focus({preventScroll:true});return true;
}
function bindBubbleContext(bubble,id){
 let hold=null,startX=0,startY=0,suppressUntil=0;
 const cancel=()=>{if(hold!==null)clearTimeout(hold);hold=null};
 const open=(x,y)=>openBubbleContext(id,bubble,x,y);
 bubble.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();cancel();if(open(e.clientX,e.clientY))suppressUntil=Date.now()+800});
 bubble.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();const rect=bubble.getBoundingClientRect();open(rect.left,rect.bottom)}});
 bubble.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;cancel();startX=e.clientX;startY=e.clientY;hold=setTimeout(()=>{hold=null;if(open(startX,startY))suppressUntil=Date.now()+1500},550)});
 bubble.addEventListener('pointermove',e=>{if(hold!==null&&Math.hypot(e.clientX-startX,e.clientY-startY)>10)cancel()});
 for(const type of ['pointerup','pointercancel','pointerleave'])bubble.addEventListener(type,cancel);
 bubble.addEventListener('click',e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation()}},true);
}
/* Park a live conversation without closing its iframe or losing its draft. */
function syncParkedChatBubbles(){
 let rail=$('osParkedChatRail');
 const records=[...windows.values()].filter(r=>r.chatPopout&&r.chatParked&&r.el.hidden);
 for(const saved of deferredParkedChats.values())if(!records.some(r=>r.id===saved.id))records.push({id:saved.id,title:saved.name||'Conversation'});
 const permitted=(active||preview)&&!leaving&&!workspaceLock?.isLocked()&&(preview||installedApp('chat'));
 if(!rail&&!records.length)return;
 if(!rail){rail=document.createElement('aside');rail.id='osParkedChatRail';rail.className='os-parked-chat-rail';rail.setAttribute('aria-label','Parked conversations');$('desktop').append(rail)}
 rail.hidden=!permitted||!records.length;
 if(!permitted){rail.replaceChildren();rail.dataset.phoneLane='false';window.dispatchEvent(new Event('blackcell:phone-chat-lane-change'));return}
 const phone=document.documentElement.classList.contains('bc-os-phone');
 const pageCount=phone?Math.max(1,Math.ceil(records.length/4)):1;
 const page=Math.min(Math.max(0,Number(rail.dataset.chatPage)||0),pageCount-1);rail.dataset.chatPage=String(page);
 const visibleRecords=phone?records.slice(page*4,page*4+4):records;
 const wanted=new Set(visibleRecords.map(r=>r.id));
 for(const child of [...rail.children])if(!wanted.has(child.dataset.chatId))child.remove();
 for(const r of visibleRecords){
  const existing=[...rail.children].find(child=>child.dataset.chatId===r.id);
  if(existing){existing.classList.toggle('is-kept-on-top',bubbleKeepsOnTop(r.id));continue;}
  const bubble=document.createElement('button');bubble.type='button';bubble.className='os-parked-chat-bubble';bubble.dataset.chatId=r.id;bubble.classList.toggle('is-kept-on-top',bubbleKeepsOnTop(r.id));
  bubble.title='Reopen '+r.title;bubble.setAttribute('aria-label','Reopen conversation with '+r.title);
  const avatar=document.createElement('span');avatar.className='os-parked-chat-avatar';avatar.textContent=Array.from(r.title.trim())[0]?.toUpperCase()||'•';
  const glyph=document.createElement('span');glyph.className='os-parked-chat-glyph';glyph.setAttribute('aria-hidden','true');
  glyph.innerHTML='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3C6.5 3 2 6.6 2 11c0 2.6 1.5 4.9 3.9 6.4L5 21l4-2.1c1 .2 2 .3 3 .3 5.5 0 10-3.6 10-8.1S17.5 3 12 3Z"/></svg>';
  const label=document.createElement('span');label.className='os-parked-chat-label';label.textContent=r.title;
  bubble.append(avatar,glyph,label);
  bindBubbleContext(bubble,r.id);
  bubble.addEventListener('click',()=>{if(windows.has(r.id)||deferredParkedChats.has(r.id))showApp(r.id)});
  rail.append(bubble);
 }
 if(phone&&pageCount>1){const more=document.createElement('button');more.type='button';more.className='os-parked-chat-bubble bc-phone-chat-more';more.textContent=page===0?'+'+(records.length-4):'‹';more.setAttribute('aria-label',page===0?'Show more parked conversations':'Return to first four parked conversations');more.addEventListener('click',()=>{rail.dataset.chatPage=String((page+1)%pageCount);syncParkedChatBubbles()});rail.append(more)}
 const hasLane=phone&&!rail.hidden&&records.length>0;
 const changed=rail.dataset.phoneLane!==String(hasLane);rail.dataset.phoneLane=String(hasLane);if(changed)window.dispatchEvent(new Event('blackcell:phone-chat-lane-change'));
}
function parkChat(r){
 if(!r?.chatPopout||windows.get(r.id)!==r||(!active&&!preview)||workspaceLock?.isLocked())return;
 if(!r.chatParked)r.parkedGeometry=captureParkedGeometry(r);
 const phone=document.documentElement.classList.contains('bc-os-phone');if(phone)r.chatKeepOnTop=true;
 r.chatParked=true;r.el.hidden=true;if(selectedWindow===r)selectedWindow=phone?currentMenuWindow():null;
 pauseFrameMedia(r.frame);syncParkedChatBubbles();updateActiveAppMenu();syncChatVisibility();saveWorkspace();
}
// Desktop-only minimize animation, independent of the app's save/close lifecycle.
function cancelGenie(r){const a=r?.genieAnimation;if(!a)return;r.genieAnimation=null;r.genieDirection=null;a.onfinish=null;a.oncancel=null;a.cancel();r.el.classList.remove('bc-genie-moving')}
function clearMinimizedDock(r){r?.minimizedDock?.remove();if(r)r.minimizedDock=null}
function finishGenieTransitions(){for(const r of windows.values()){if(r.genieDirection==='minimize')suspend(r);else cancelGenie(r)}}
function genieEnabled(r){return !touchOS()&&innerWidth>620&&!desktopPrefs.reduceMotion&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.hidden&&!workspaceLock?.isLocked()&&!r.el.classList.contains('bc-os-fullscreen')}
function minimizedDockTarget(r){
 const dock=$('desktop').querySelector('.dock');if(!dock)return null;
 if(!r.minimizedDock){
  const b=document.createElement('button');b.type='button';b.className='bc-minimized-window';
  const label=appProtected(r.id)?'Protected application':r.title;
  b.title='Restore '+label;b.setAttribute('aria-label',b.title);
  const icon=document.querySelector('.app[data-app="'+(r.chatPopout?'chat':r.id)+'"] .app-icon svg');
  const miniature=document.createElement('i');miniature.className='bc-minimized-art';miniature.setAttribute('aria-hidden','true');
  if(icon)miniature.append(icon.cloneNode(true));else miniature.textContent='▣';
  const tip=document.createElement('span');tip.textContent=label;b.append(miniature,tip);
  b.addEventListener('click',()=>showApp(r.id,r.chatPopout?{peerId:r.id.slice(8),name:r.title}:null));
  dock.append(b);r.minimizedDock=b;
 }
 return r.minimizedDock;
}
function startGenie(r,target,reverse,onDone){
 if(!genieEnabled(r)||!target)return false;
 cancelGenie(r);
 const a=animateGenie(r.el,target,reverse);if(!a)return false;
 r.genieAnimation=a;r.genieDirection=reverse?'restore':'minimize';r.el.classList.add('bc-genie-moving');
 a.onfinish=()=>{if(r.genieAnimation!==a)return;r.genieAnimation=null;r.genieDirection=null;r.el.classList.remove('bc-genie-moving');if(windows.get(r.id)===r)onDone?.()};
 return true;
}
function minimizeWindow(r){
 if(!r||windows.get(r.id)!==r||r.el.hidden||r.genieDirection==='minimize')return;
 if(touchOS()||innerWidth<=620){if(r.chatPopout&&document.documentElement.classList.contains('bc-os-phone'))parkChat(r);else suspend(r);return}
 const chip=minimizedDockTarget(r),shell=$('desktop');
 shell.classList.add('bc-genie-dock-target');dockReveal(true);
 const target=chip?.getBoundingClientRect();shell.classList.remove('bc-genie-dock-target');
 if(!startGenie(r,target,false,()=>suspend(r)))suspend(r);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishGenieTransitions()});
window.addEventListener('resize',finishGenieTransitions,{passive:true});
function raise(r){if(document.documentElement.classList.contains('bc-os-phone'))for(const other of windows.values())if(other!==r&&other.chatPopout&&!other.el.hidden)parkChat(other);const restoreTarget=r.suspended?r.minimizedDock?.getBoundingClientRect():null;cancelGenie(r);clearMinimizedDock(r);if(!r.chatPopout&&r.spaceId&&r.spaceId!==bcSpace)spaceSwitch(r.spaceId);r.spaceShown=true;if(r.chatParked){applyParkedGeometry(r,r.parkedGeometry);r.parkedGeometry=null;}r.chatParked=false;syncParkedChatBubbles();if(r.closing)r.reopened=true;r.suspended=false;r.el.hidden=false;r.el.style.zIndex=String(++layer);r.el.style.setProperty('--bc-phone-window-layer',r.el.style.zIndex);selectedWindow=r;markDock(r.id,true);updateActiveAppMenu();syncFullscreenShell();syncStoreUpdateHold();syncChatVisibility();saveWorkspace();if(restoreTarget&&restoreTarget.bottom>0&&restoreTarget.top<innerHeight&&restoreTarget.right>0&&restoreTarget.left<innerWidth)startGenie(r,restoreTarget,true)}
function showDesktop(){closeMenu();finishGenieTransitions();closeRecycleBin();for(const r of windows.values()){if(document.documentElement.classList.contains('bc-os-phone')&&r.chatPopout&&!r.el.hidden)parkChat(r);if(r.spaceId===bcSpace)r.spaceShown=false;r.el.hidden=true}selectedWindow=null;updateActiveAppMenu();syncFullscreenShell();syncStoreUpdateHold();syncChatVisibility();saveWorkspace()}
function dispose(r,force=false){if(r?.el?.contains(mobileSystemTrigger))closeMenu();cancelGenie(r);if(force)clearMinimizedDock(r);if(r?.el?.classList?.contains('bc-os-fullscreen'))$('desktop').classList.remove('bc-os-fullscreen-active','bc-os-menu-edge-open');if(!force){void requestClose(r);return;}r.updateHold?.();r.updateHold=null;r.cleanup?.();r.frame?.remove();r.el.remove();r.release?.();windows.delete(r.id);syncParkedChatBubbles();markDock(r.id,false);if(selectedWindow===r)selectedWindow=null;updateActiveAppMenu();syncFullscreenShell();syncChatVisibility();saveWorkspace()}
// Server unread counts are independent of open, minimized, or parked chat windows.
let connectController=null;
let chatUnreadMonitor=null,chatUnreadSnapshot={total:0,byPeer:new Map()};
function paintChatUnread(){
 const total=contextAllowed()&&installedApp('chat')?chatUnreadSnapshot.total:0;
 for(const node of document.querySelectorAll('.app[data-app="chat"],.dock [data-open="chat"],.bc-home-desktop-app[data-id="chat"],.bc-sb-icon[data-id="chat"],.os-parked-chat-bubble')){
  const n=node.dataset.chatId?total?(chatUnreadSnapshot.byPeer.get(node.dataset.chatId.slice(8))||0):0:total;
  if(n)node.dataset.bcUnread=n>99?'99+':String(n);else delete node.dataset.bcUnread;
 }
}
function ensureConnect(){if(preview||connectController)return;connectController=mountBlackcellConnect({client:()=>client,account:()=>storeProfile,allowed:()=>contextAllowed()&&installedApp('chat'),host:$('desktop'),notify:message=>osNotice(message,message.startsWith('Incoming ')?null:'notice'),ring:()=>window.BLACKCELL_SYSTEM_SOUNDS?.play('callring'),ringback:()=>window.BLACKCELL_SYSTEM_SOUNDS?.play('ringback')});void connectController.poll()}
function ensureChatUnreadMonitor(){
 if(preview||chatUnreadMonitor)return;
 chatUnreadMonitor=createChatUnreadMonitor({client:()=>client,account:()=>storeProfile,allowed:()=>contextAllowed()&&installedApp('chat'),onChange:snapshot=>{chatUnreadSnapshot=snapshot;paintChatUnread()},onNew:(count,initial)=>{
  if(contextAllowed()&&installedApp('chat'))osNotice('iMessage · '+count+(initial?' unread':' new')+' message'+(count===1?'':'s'),'message');
 }});
 let badgeFrame=0;const observer=new MutationObserver(changes=>{
  const selector='.app,.dock,.bc-sb,.bc-home-desktop-app,.os-parked-chat-bubble';
  if(!changes.some(c=>[...c.addedNodes,...c.removedNodes].some(n=>n.nodeType===1&&(n.matches(selector)||n.querySelector(selector)))))return;
  if(!badgeFrame)badgeFrame=requestAnimationFrame(()=>{badgeFrame=0;paintChatUnread()});
 });observer.observe($('desktop'),{childList:true,subtree:true});
 window.addEventListener('pagehide',()=>{observer.disconnect();chatUnreadMonitor?.dispose();chatUnreadMonitor=null},{once:true});
}
window.addEventListener('blackcell:desktop-ready',()=>{if(trainingAccess('militarytraining')||trainingAccess('imagediscovery')||trainingAccess('globaluniform')){ensureReleaseTiles();syncStore()}ensureChatUnreadMonitor();ensureConnect();void chatUnreadMonitor?.refresh()});
function osNotice(message,sound='notice'){
 if(!preview&&!workspaceRestoring&&!workspaceLock?.isLocked())window.BLACKCELL_SYSTEM_SOUNDS?.play(sound);
 osNoticeHistory=[{message:String(message||'').slice(0,250),at:Date.now()},...osNoticeHistory].slice(0,35);
 window.dispatchEvent(new Event('blackcell:notification'));
 let n=$('osCloseNotice');if(!n){n=document.createElement('div');n.id='osCloseNotice';n.className='os-close-notice';n.setAttribute('role','status');$('desktop').append(n)}n.textContent=message;n.hidden=false;clearTimeout(osNotice.timer);osNotice.timer=setTimeout(()=>{n.hidden=true},6000)}
function suspend(r){if(r?.el?.contains(mobileSystemTrigger))closeMenu();cancelGenie(r);r.el.hidden=true;r.spaceShown=false;r.suspended=true;markDock(r.id,false);if(selectedWindow===r)selectedWindow=null;updateActiveAppMenu();syncFullscreenShell();syncStoreUpdateHold();syncChatVisibility();saveWorkspace()}
window.addEventListener('message',event=>{if(event.origin!==location.origin)return;const r=windows.get('administration');if(!r?.frame||event.source!==r.frame.contentWindow)return;if(event.data?.type==='blackcell-admin-app-settings'){if(!preview&&owner&&contextAllowed())showApp('settings',{section:'administrator'});}else if(event.data?.type==='blackcell-admin-app-return'){void requestClose(r)}else if(event.data?.type==='blackcell-admin-app-activity'){void activity()}else if(event.data?.type==='blackcell-admin-app-signed-out'){blocked('Your corporate session has ended.');window.top.location.replace('login.html')}});
function pauseFrameMedia(frame){try{frame.contentWindow?.BLACKCELL_OS_PAUSE_MEDIA?.();for(const m of frame.contentDocument?.querySelectorAll('video,audio')||[])if(!m.paused)m.pause()}catch(_){}}
async function requestClose(r){
 if(!r||windows.get(r.id)!==r)return;
 if(r.chatPopout&&appBusy(r)){suspend(r);return;}
 if(r.closing){suspend(r);return}
 if((['files','personalphotos','globaluniform'].includes(r.id)&&r.filesBusy)||(r.id==='store'&&r.storeBusy)){suspend(r);return}
 if(!r.frame||preview){dispose(r,true);return}
 // Hide immediately. Keep the original iframe alive until explicit app save completes;
 // unknown applications are retained in memory rather than risking unsaved data.
 suspend(r);r.closing=true;pauseFrameMedia(r.frame);
 try{
  let save;try{save=r.frame.contentWindow.BLACKCELL_OS_BEFORE_CLOSE}catch(_){}
  if(typeof save==='function'){
   const result=await save();
   if(windows.get(r.id)!==r)return;
   if(result?.ok===true&&!r.reopened){let cleanNetwork=false;try{const child=r.frame.contentWindow;cleanNetwork=child.location.pathname.endsWith('/corporate-network.html')&&child.BLACKCELL_OS_CAN_RELOAD?.()===true}catch(_){}if(!result?.retain||cleanNetwork){dispose(r,true);return}}
   if(result?.ok===false)osNotice(result.message||'Changes could not be saved. Reopen the app to retry; your work is retained.');
   else if(result?.retain)osNotice(result.message||'Your work is retained. Reopen the app to continue.');
  }
  // Apps without a verified save hook stay suspended, preserving forms, drafts
  // and transfers without submitting any action on the user's behalf.
 }catch(_){if(windows.get(r.id)===r)osNotice('Save could not be confirmed. Reopen the app to continue.')}
 finally{r.closing=false;r.reopened=false}
}

const phoneNavigation=mountPhoneNavigation({
 host:$('desktop'),
 allowed:()=>document.documentElement.classList.contains('bc-os-phone')&&(active||preview)&&!leaving&&!$('desktop').hidden&&!workspaceLock?.isLocked(),
 apps:()=>[...windows.values()].sort((a,b)=>(Number(b.el.style.zIndex)||0)-(Number(a.el.style.zIndex)||0)).map(r=>({id:r.id,title:appProtected(r.id)?'Protected application':r.title,retained:!!r.suspended})),
 activeId:()=>currentMenuWindow()?.id,
 home:()=>{closeMenu();showDesktop()},
 open:id=>showApp(id),
 close:id=>requestClose(windows.get(id))
});
function closeAll(force){if(force)phoneNavigation.dismiss();for(const r of [...windows.values()])dispose(r,force)}
/* Desktop folder aliases — never move the underlying private files. */
let folderPins=[],folderDrag=null,pinDrop=null;
const pinKey=()=> 'bc.os.folder-pins.v1:'+String(storeProfile||'preview');
const validPin=p=>Array.isArray(p)&&p.length>0&&p.length<=50&&p.every(x=>typeof x==='string'&&x.length>0&&x.length<=255&&x!=='.'&&x!=='..'&&!x.includes('/')&&!x.includes('\\')&&!x.includes('\u0000'));
const pinAllowed=()=> (active||preview)&&!!storeProfile;
function initFolderPins(){folderPins=[];try{const raw=JSON.parse(localStorage.getItem(pinKey())||'[]');if(Array.isArray(raw))folderPins=raw.filter(validPin).slice(0,40)}catch(_){}renderFolderPins()}
function saveFolderPins(next){try{localStorage.setItem(pinKey(),JSON.stringify(next));folderPins=next;renderFolderPins();return true}catch(_){osNotice('Browser storage is unavailable. Shortcut not saved.');return false}}
function pinFolder(p){if(!pinAllowed()||!validPin(p))return;if(folderPins.some(x=>JSON.stringify(x)===JSON.stringify(p))){osNotice('That folder is already on your desktop.');return}if(folderPins.length>=40){osNotice('Remove an existing shortcut first.');return}if(saveFolderPins([...folderPins,[...p]]))osNotice(p.at(-1)+' added to your desktop.')}
function openPinnedFolder(p){if(!pinAllowed()||!validPin(p))return;if(!preview&&!installedApp('files')){osNotice('Reinstall BLACKCELL Files from the App Store to open this folder.');showApp('store');return}const r=windows.get('files');if(r?.filesBusy){osNotice('Files is still processing an operation.');return}showApp('files',{path:[...p],layout:r?.fileState?.layout||'grid'})}
function renderFolderPins(){const grid=$('desktopFolders'),section=$('desktopFolderSection');if(!grid||!section)return;grid.replaceChildren();section.hidden=!folderPins.length||(!preview&&!installedApp('files'));for(const p of folderPins){const card=document.createElement('div');card.className='os-folder-alias';const btn=document.createElement('button');btn.type='button';btn.className='os-folder-open';btn.title=p.join(' / ');btn.setAttribute('aria-label','Open '+p.at(-1));const glyph=document.createElement('span');glyph.className='os-folder-glyph';const arrow=document.createElement('span');arrow.className='os-folder-arrow';arrow.textContent='↗';glyph.append(arrow);const label=document.createElement('span');label.className='os-folder-name';label.textContent=p.at(-1);btn.append(glyph,label);btn.onclick=()=>openPinnedFolder(p);const rm=document.createElement('button');rm.type='button';rm.className='os-folder-remove';rm.textContent='×';rm.title='Remove shortcut (keep original folder)';rm.setAttribute('aria-label','Remove shortcut for '+p.at(-1));rm.onclick=()=>{if(pinAllowed()&&saveFolderPins(folderPins.filter(x=>JSON.stringify(x)!==JSON.stringify(p))))osNotice('Shortcut removed. Original folder kept.')};card.append(btn,rm);grid.append(card)}}
function endFolderDrag(){folderDrag=null;if(pinDrop)pinDrop.hidden=true;document.querySelector('.workspace')?.classList.remove('os-folder-dragging')}
function beginFolderDrag(p,e){if(!pinAllowed()||!validPin(p)||!e.dataTransfer){e.preventDefault();return}folderDrag=[...p];e.dataTransfer.effectAllowed='link';e.dataTransfer.setData('application/x-blackcell-folder-alias','folder');if(!pinDrop){pinDrop=document.createElement('div');pinDrop.className='os-folder-dropzone';pinDrop.hidden=true;pinDrop.textContent='＋ Drop folder on desktop';$('desktop').append(pinDrop)}pinDrop.hidden=false;document.querySelector('.workspace')?.classList.add('os-folder-dragging')}
function isDesktopDrop(e){return !!folderDrag&&pinAllowed()&&(e.target.closest('.os-folder-dropzone')||!e.target.closest('.os-window,.topbar,.dockwrap'))}
$('desktop').addEventListener('dragover',e=>{if(isDesktopDrop(e)){e.preventDefault();e.dataTransfer.dropEffect='link'}});
$('desktop').addEventListener('drop',e=>{if(isDesktopDrop(e)){e.preventDefault();e.stopPropagation();const p=folderDrag;endFolderDrag();pinFolder(p)}});
window.addEventListener('dragend',endFolderDrag);

/* Keep embedded documents out of view until their first non-blank load. */
function appFrameLoading(frame,content,title,url,alive){
 const pane=document.createElement('div');pane.className='bc-app-loading';pane.setAttribute('role','status');
 const spinner=document.createElement('span');spinner.className='bc-app-loading-spinner';spinner.setAttribute('aria-hidden','true');
 const label=document.createElement('strong');label.textContent='BLACKCELL OS';
 const message=document.createElement('span');message.className='bc-app-loading-message';message.textContent='Opening '+title+'…';
 const retry=document.createElement('button');retry.type='button';retry.textContent='Retry loading';retry.hidden=true;
 pane.append(spinner,label,message,retry);frame.classList.add('bc-app-frame-pending');content.append(pane);
 let timer=null,done=false,attempt=0;
 const stop=()=>{if(timer!==null){clearTimeout(timer);timer=null}};
 function wait(){stop();timer=setTimeout(()=>{if(done||!alive())return;message.textContent=title+' is taking longer than expected.';retry.hidden=false},18000)}
 function begin(){done=false;attempt++;pane.hidden=false;retry.hidden=true;message.textContent='Opening '+title+'…';frame.classList.add('bc-app-frame-pending');wait()}
 function finish(){if(done||!alive())return;const current=attempt;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(done||current!==attempt||!alive())return;done=true;stop();frame.classList.remove('bc-app-frame-pending');pane.hidden=true}))}
 function error(){if(done||!alive())return;stop();message.textContent='Could not load '+title+'.';retry.hidden=false}
 retry.onclick=()=>{if(!alive())return;begin();frame.src=url.href};
 frame.addEventListener('error',error);
 begin();
 return {begin,finish,dispose:()=>{done=true;stop();frame.removeEventListener('error',error);pane.remove()}};
}
function warmAppComponents(){
 if(navigator.connection?.saveData||/^(slow-2g|2g)$/.test(navigator.connection?.effectiveType||''))return;
 const run=()=>{if(!active||leaving||document.hidden||workspaceLock?.isLocked()||document.documentElement.classList.contains('bc-os-phone'))return;for(const href of ['./blackcell-app-store.js?v=20261211-consolidated-catalog2','./blackcell-os-settings.js?v=20261212-ambient-clock1','./blackcell-private-media.js?v=20261212-context-menus1','./blackcell-files.js?v=20261212-context-menus1']){const link=document.createElement('link');link.rel='modulepreload';link.href=href;document.head.append(link)}};
 if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:5000});else setTimeout(run,2500);
}

// RED / YELLOW / GREEN must work as actual OS window controls.
// REDLINE opens maximized. Touch devices need a visibly compact restore mode.
// Tablet windows use actual touch geometry rather than the fixed phone layout.
const tabletWindows=()=>document.documentElement.classList.contains('bc-os-tablet');
function tabletBounds(){
 const shell=$('desktop'),rect=shell.getBoundingClientRect();
 const width=shell.clientWidth||innerWidth,height=shell.clientHeight||innerHeight;
 const bar=shell.querySelector('.topbar');
 const top=Math.min(Math.max(0,height-100),Math.max(34,Math.ceil(bar?.getBoundingClientRect().height||46)));
 return {rect,width,height,top,bottom:Math.max(top+1,height-12)};
}
function tabletGeometry(w,geometry={}){
 const b=tabletBounds(),maxW=Math.max(1,b.width-16),maxH=Math.max(1,b.bottom-b.top);
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(Math.max(lo,hi),v));
 const width=clamp(geometry.width??safePixels(w.style.width)??Math.round(b.width*.82),Math.min(320,maxW),maxW);
 const height=clamp(geometry.height??safePixels(w.style.height)??Math.round(maxH*.82),Math.min(260,maxH),maxH);
 const left=clamp(geometry.left??safePixels(w.style.left,true)??Math.round((b.width-width)/2),8,b.width-width-8);
 const top=clamp(geometry.top??safePixels(w.style.top)??Math.round(b.top+(maxH-height)/2),b.top,b.bottom-height);
 for(const [key,value] of Object.entries({left,top,width,height})){
  w.style[key]=Math.round(value)+'px';w.style.setProperty('--bc-tablet-'+key,w.style[key]);
 }
}
function floatTabletWindow(w,geometry={}){
 w.classList.remove('is-max','bc-os-fullscreen');
 w.classList.add('bc-os-window-compact','bc-tablet-floating');
 tabletGeometry(w,geometry);
}
function bindTabletResize(r){
 const w=r.el,handle=document.createElement('button');
 handle.type='button';handle.className='bc-tablet-resize';handle.setAttribute('aria-label','Resize '+r.title+' window');handle.title='Drag to resize · Arrow keys to adjust';
 w.append(handle);let gesture=null;
 const allowed=()=>tabletWindows()&&w.classList.contains('bc-tablet-floating')&&!w.classList.contains('is-max')&&!w.hidden&&!workspaceLock?.isLocked();
 function finish(e){if(!gesture||(e?.pointerId!==undefined&&e.pointerId!==gesture.id))return;const id=gesture.id;gesture=null;w.classList.remove('bc-window-dragging');window.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',finish,true);window.removeEventListener('pointercancel',finish,true);window.removeEventListener('blur',finish);try{if(handle.hasPointerCapture(id))handle.releasePointerCapture(id)}catch(_){}if(w.isConnected)saveWorkspace();}
 function move(e){if(!gesture||e.pointerId!==gesture.id)return;if(!allowed()||!w.isConnected||(e.pointerType==='mouse'&&e.buttons===0)){finish();return;}const b=tabletBounds(),g=gesture;tabletGeometry(w,{left:g.left,top:g.top,width:Math.min(b.width-g.left-8,g.width+e.clientX-g.x),height:Math.min(b.bottom-g.top,g.height+e.clientY-g.y)});e.preventDefault();}
 handle.addEventListener('pointerdown',e=>{if(!allowed()||e.button!==0||gesture)return;e.preventDefault();e.stopPropagation();if(selectedWindow!==r)raise(r);const b=tabletBounds(),rect=w.getBoundingClientRect();gesture={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left-b.rect.left,top:rect.top-b.rect.top,width:rect.width,height:rect.height};w.classList.add('bc-window-dragging');try{handle.setPointerCapture(e.pointerId)}catch(_){}window.addEventListener('pointermove',move,true);window.addEventListener('pointerup',finish,true);window.addEventListener('pointercancel',finish,true);window.addEventListener('blur',finish);});
 handle.addEventListener('lostpointercapture',finish);
 handle.addEventListener('keydown',e=>{if(!allowed()||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const b=tabletBounds(),rect=w.getBoundingClientRect(),left=rect.left-b.rect.left,top=rect.top-b.rect.top;tabletGeometry(w,{left,top,width:Math.min(b.width-left-8,rect.width+(e.key==='ArrowRight'?20:e.key==='ArrowLeft'?-20:0)),height:Math.min(b.bottom-top,rect.height+(e.key==='ArrowDown'?20:e.key==='ArrowUp'?-20:0))});saveWorkspace();});
}
window.addEventListener('resize',()=>{if(!tabletWindows()||document.documentElement.classList.contains('bc-os-keyboard'))return;for(const r of windows.values())if(r.el.classList.contains('bc-tablet-floating'))tabletGeometry(r.el);saveWorkspace();},{passive:true});

function toggleOSWindowSize(r){
 if(!r||windows.get(r.id)!==r||r.el.hidden)return false;
 const w=r.el;
 if(tabletWindows()){
  if(w.classList.contains('is-max')||!w.classList.contains('bc-tablet-floating'))floatTabletWindow(w);
  else{w.classList.remove('bc-os-window-compact','bc-tablet-floating','bc-os-fullscreen');w.classList.add('is-max');}
 }else if(touchOS()||innerWidth<=620){
  const compact=!w.classList.contains('bc-os-window-compact');
  w.classList.toggle('bc-os-window-compact',compact);
  w.classList.toggle('is-max',!compact);
  w.classList.remove('bc-os-fullscreen');
 }else{
  w.classList.remove('bc-os-window-compact','bc-os-fullscreen');
  w.classList.toggle('is-max');
 }
 $('desktop').classList.remove('bc-os-menu-edge-open','bc-os-dock-edge-open');
 raise(r);syncFullscreenShell();saveWorkspace();
 return true;
}

function showApp(id,initialState=null,passwordVerified=null){
 if(manualRestartInProgress)return;
 if(ownerDominionAlias(id))id='globaluniform';
 if(!/^chatpop-/.test(id)&&!supportedApp(id))return;
 closeRecycleBin();finishAppRearrange();closeAppContext();if((!active&&!preview)||workspaceLock?.isLocked())return;if(id==='administration'&&!owner&&!preview)return;if(trainingApp(id)&&!trainingAccess(id))return;
 const chatPopout=/^chatpop-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),baseId=chatPopout?'chat':id;
 if(!preview&&!installedApp(baseId))return;
 const tile=document.querySelector('.app[data-app="'+baseId+'"]');if(!tile||(baseId!=='settings'&&(tile.hidden||tile.disabled)))return;
 const deferred=chatPopout?deferredParkedChats.get(id):null;
 if(deferred)initialState={peerId:id.slice(8),name:deferred.name};
 if(appProtected(baseId)&&passwordVerified!==appPasswordPermit&&(!windows.has(id)||windows.get(id).el.hidden)){askAppPassword(tile.dataset.title||'App','Unlock',()=>showApp(id,initialState,appPasswordPermit),{custom:customAppLock(baseId),recover:()=>changeAppPassword(baseId,tile.dataset.title||'App')});return;}
 if(chatPopout&&!windows.has(id)&&(!initialState||initialState.peerId!==id.slice(8)||[...windows.values()].filter(r=>r.chatPopout).length>=8)){osNotice('Close a chat pop-out before opening another.');return;}
 if(windows.has(id)){const existing=windows.get(id);if(id==='chat'&&existing.el.hidden&&!touchOS()&&!preview&&!workspaceRestoring)chatFrameMessage(existing,'blackcell-chat-open-inbox');if(existing.el.hidden&&!preview&&!workspaceRestoring)window.BLACKCELL_SYSTEM_SOUNDS?.play('open');restoreWorldInstance(existing);raise(existing);if(id==='files'&&initialState?.path){if(existing.openFolder)existing.openFolder(initialState.path);else{existing.fileState={path:[...initialState.path],layout:initialState.layout||'grid'};saveWorkspace()}}if(id==='settings'&&initialState?.section)existing.selectSettings?.(initialState.section);if(id==='store'){if(initialState?.category)existing.selectCategory?.(initialState.category);if(!preview&&!storeMutating)void storeRequest('catalog').then(()=>existing.refreshStore?.())}return}
 const url=new URL(worldLaunchPages[id]||tile.dataset.url,location.href);if(worldLaunchPages[id]||id==='forces')url.searchParams.set('v','20261215-dominion-replacement1');if(url.origin!==location.origin)return;
 if(!preview&&!workspaceRestoring)window.BLACKCELL_SYSTEM_SOUNDS?.play('open');
 const networkWindow=url.pathname.endsWith('/corporate-network.html');
 if(networkWindow||id==='administration'||id==='photoledger'||id==='pin'||id==='developerpreview'||baseId==='chat')url.searchParams.set('_bc_release',String(Date.now()));
 const windowTitle=chatPopout?String(initialState.name||'Conversation').slice(0,70):tile.dataset.title;
 if(chatPopout){url.searchParams.set('popout','1');url.searchParams.set('peer',initialState.peerId);url.searchParams.set('osApp','chat');url.searchParams.set('embed','1');url.searchParams.set('v','20261210-chat-bubble4');if(document.documentElement.classList.contains('bc-os-phone'))url.searchParams.set('phoneBubble','1')}
 const w=document.createElement('section');w.className='os-window'+(chatPopout?' os-chat-popout':'');w.dataset.osApp=id;w.setAttribute('aria-label',windowTitle+' window');
  // Desktop store geometry is provided by the computer-only scale stylesheet.
 if(chatPopout&&!touchOS()&&innerWidth>620){const n=[...windows.values()].filter(r=>r.chatPopout).length,height=Math.min(760,innerHeight-100),width=Math.min(390,innerWidth-24,Math.max(320,Math.round(height*.54)));w.style.width=width+'px';w.style.height=height+'px';w.style.left=Math.max(12,innerWidth-width-28-(n%4)*30)+'px';w.style.top=Math.max(40,Math.min(70+(n%4)*28,innerHeight-height-50))+'px';}
 const bar=document.createElement('div');bar.className='os-window-head';const controls=document.createElement('div');controls.className='traffic';
 const title=document.createElement('span');title.textContent=windowTitle;
 const external=document.createElement('a');external.href=url.href;external.target='_blank';external.rel='noopener';external.textContent='Open full page ↗';bar.append(controls,title);if(!chatPopout&&!['chat','calendar','browser'].includes(id))bar.append(external);if(id==='browser'){external.removeAttribute('href');external.hidden=true;}if(id==='chat')bar.classList.add('bc-native-messages-titlebar');
 if((networkWindow||id==='administration'||id==='photoledger')&&!chatPopout&&id!=='chat'){const refresh=document.createElement('button');refresh.type='button';refresh.className='os-network-refresh';refresh.textContent='↻ Refresh app';refresh.title='Load the current deployed application release';refresh.style.cssText='background:transparent;border:0;color:inherit;font:inherit;font-size:11px;cursor:pointer;padding:4px 8px';refresh.addEventListener('click',()=>{
  const record=windows.get(id);if(!record?.frame)return;
  if(appBusy(record)){osNotice('Finish the current operation before refreshing.');return}
  if(id==='chat'&&document.querySelector('.bc-connect-panel:not([hidden])')){osNotice('End the active call before refreshing iMessage.');return}
  try{const child=record.frame.contentWindow;const doc=record.frame.contentDocument;const safe=child.BLACKCELL_OS_CAN_RELOAD;
   if(id==='chat'&&(child.BLACKCELL_OS_BEFORE_CLOSE?.()?.retain||doc?.querySelector('.bc-connect-panel:not([hidden]),#bcGroupInput:focus,dialog[open]')||doc?.querySelector('#messageInput')?.value?.trim()||doc?.querySelector('#bcGroupInput')?.value?.trim())){osNotice('Finish the active call or save your chat draft before refreshing.');return}
   if(typeof safe==='function'&&!safe()){osNotice('Finish or save your draft, profile edits or active chat before refreshing.');return}
   if(typeof safe!=='function'&&(doc?.querySelector('#postBody')?.value?.trim()||Array.from(doc?.querySelectorAll('input[type=file]')||[]).some(x=>x.files?.length)||doc?.querySelector('#editOverlay:not([hidden])')||id==='photoledger'&&(doc?.querySelector('.redline-message-entry')?.value?.trim()||doc?.querySelector('#redlinePriceNegotiation[open] input.redline-consent-amount')?.value?.trim()||doc?.querySelector('#redlinePriceNegotiation[open] .redline-negotiation-custom input')?.value?.trim()))){osNotice('Save or clear your current draft before refreshing.');return}
   if(!confirm('Refresh this app from the website? Finish and save any work first. Your sign-in and stored account data are not changed.'))return;
   const next=new URL(child.location.href);if(next.origin!==location.origin||!(networkWindow&&next.pathname.endsWith('/corporate-network.html')||id==='administration'&&/\/(?:blackcell-administration-app|blackcell-media-oversight|blackcell-user-presence|corporate-media-admin|corporate-(?:backups|diagnostics|security-checks|activity-logs|costs-revenue|content-intelligence|systems))\.html$/.test(next.pathname)||id==='photoledger'&&next.pathname.endsWith('/private-photo-ledger.html')||id==='chat'&&next.pathname.endsWith('/corporate-chat.html'))){osNotice('Return to the application before refreshing.');return}next.searchParams.set('_bc_release',String(Date.now()));record.frameLoading?.begin();record.frame.src=next.href;external.href=next.href;
  }catch(e){osNotice('Refresh unavailable. Open the full page to check the release.');}
 });bar.insertBefore(refresh,external);}
 if(!chatPopout&&id==='photoledger'){const target=id==='chat'?'photoledger':'chat';const switchApp=document.createElement('button');switchApp.type='button';switchApp.className='os-network-refresh bc-app-switch';switchApp.textContent=id==='chat'?'REDLINE ↗':'iMessage ↗';switchApp.title='Switch applications without signing out';switchApp.setAttribute('aria-label','Open '+(id==='chat'?'BLACKCELL REDLINE':'BLACKCELL iMessage'));switchApp.style.cssText='flex:none;background:transparent;border:1px solid #ffffff30;border-radius:6px;color:inherit;font:inherit;font-size:11px;cursor:pointer;padding:4px 7px;white-space:nowrap';switchApp.addEventListener('click',()=>{if(installedApp(target)||preview)showApp(target);else osNotice('This application is not available with your current access.');});bar.insertBefore(switchApp,external);}
 if(id==='photoledger'&&!chatPopout){
  bar.classList.add('bc-redline-titlebar');
  for(const utility of bar.querySelectorAll('.os-network-refresh,a')){utility.classList.add('bc-redline-utility');utility.hidden=true;}
  const trigger=document.createElement('button');trigger.type='button';trigger.className='bc-redline-title-trigger';
  trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls','osMenu');
  trigger.append(document.createTextNode('BLACKCELL REDLINE'));const chevron=document.createElement('span');chevron.className='bc-redline-title-chevron';chevron.setAttribute('aria-hidden','true');chevron.textContent='⌄';trigger.append(chevron);
  title.replaceChildren(trigger);trigger.addEventListener('click',()=>menu('redline-title',trigger));
 }
 const content=document.createElement('div');content.className='os-window-body';w.append(bar,content);
 const r={id,title:windowTitle,chatPopout,el:w,frame:null,release:null,fileState:id==='files'?initialState:null,storeState:id==='store'?initialState:null,storeBusy:false,settingsSection:initialState?.section||'home',spaceId:bcSpace,spaceShown:true};windows.set(id,r);
 // Same lifecycle as the OS Window menu; native buttons support Enter/Space.
 // Prevent pointerdown titlebar capture from swallowing touch and mouse clicks.
 const commands=[
  ['Close','×',()=>void requestClose(r)],
  ['Minimize','−',()=>minimizeWindow(r)],
  ['Maximize or restore','+',()=>toggleOSWindowSize(r)]
 ];
 for(const [index,[label,symbol,fn]] of commands.entries()){
  const btn=document.createElement('button');
  btn.type='button';
  btn.className='os-traffic-control os-traffic-'+['close','minimize','maximize'][index];
  btn.setAttribute('aria-label',label+' '+r.title);
  btn.title=label+' '+r.title;
  btn.textContent=symbol;
  btn.addEventListener('pointerdown',event=>event.stopPropagation());
  btn.addEventListener('click',event=>{
   event.stopPropagation();
   if(windows.get(r.id)!==r||w.hidden)return;
   if(!preview)window.BLACKCELL_SYSTEM_SOUNDS?.play(['close','minimize','expand'][index]);
   fn();
  });
  controls.append(btn);
 }
 if(chatPopout){const blue=document.createElement('button');blue.type='button';blue.className='os-chat-park-button';blue.title='Park as chat bubble';blue.setAttribute('aria-label','Collapse '+r.title+' to chat bubble');blue.textContent='•';blue.addEventListener('click',()=>parkChat(r));controls.append(blue);if(document.documentElement.classList.contains('bc-os-phone')){blue.textContent='⌄';blue.title='Collapse to bubble';const end=document.createElement('button');end.type='button';end.className='bc-phone-chat-end';end.textContent='×';end.title='Close conversation';end.setAttribute('aria-label','Close conversation window');end.onclick=()=>void requestClose(r);bar.append(end)}}
 if(id==='globaluniform'){external.hidden=true;w.classList.add('is-max');const msg=document.createElement('p');msg.textContent='Opening BLACKCELL Uniform Dominion…';content.append(msg);const uid=storeProfile;let closed=false,app=null;const alive=()=>!closed&&trainingAccess(id)&&!workspaceLock?.isLocked()&&uid===storeProfile&&windows.get(id)===r;import('./blackcell-global-uniform-dashboard.js?v=20261214-dominion73-evaluationhandoff').then(mod=>{if(!alive())return;content.replaceChildren();app=mod.mountGlobalUniform(content,{client,userId:uid,alive,canOpenTraining:()=>alive()&&trainingAccess('militarytraining'),openTraining:()=>{if(alive()&&trainingAccess('militarytraining'))menuOpenApp('militarytraining')},onBusy:busy=>{r.filesBusy=busy;if(busy&&!r.release){try{r.release=window.top.BLACKCELL_LIVE_UPDATE?.hold('Uniform library upload',window)}catch(_){}}else if(!busy){r.release?.();r.release=null}}})}).catch(error=>{if(!alive())return;msg.textContent='Uniform Dominion startup error: '+String(error?.name||'Error')+': '+String(error?.message||'Unknown error').replace(/https?:\/\/[^\s]+/g,'[module URL]').slice(0,300);content.replaceChildren(msg);});r.cleanup=()=>{closed=true;app?.dispose()};}
 else if(id==='imagediscovery'){external.hidden=true;w.classList.add('is-max');const msg=document.createElement('p');msg.textContent='Opening Image Discovery…';content.append(msg);const uid=storeProfile;let closed=false,app=null;const alive=()=>!closed&&trainingAccess(id)&&!workspaceLock?.isLocked()&&uid===storeProfile&&windows.get(id)===r;import('./blackcell-image-discovery.js?v=1').then(mod=>{if(!alive())return;content.replaceChildren();app=mod.mountImageDiscovery(content,{client,userId:uid,alive,onBusy:busy=>{r.filesBusy=busy;if(busy&&!r.release){try{r.release=window.top.BLACKCELL_LIVE_UPDATE?.hold('Image Discovery import',window)}catch(_){}}else if(!busy){r.release?.();r.release=null}}})}).catch(()=>{if(alive())msg.textContent='Image Discovery unavailable. Reopen to retry.'});r.cleanup=()=>{closed=true;app?.dispose()};}
 else if(id==='militarytraining'&&militaryPhone()){external.hidden=true;w.classList.add('is-max');const msg=document.createElement('p');msg.textContent='Opening private upload companion…';content.append(msg);const uid=storeProfile;let closed=false,app=null;const alive=()=>!closed&&trainingAccess(id)&&militaryPhone()&&!workspaceLock?.isLocked()&&uid===storeProfile&&windows.get(id)===r;import('./blackcell-military-inbox.js?v=2').then(mod=>{if(!alive())return;content.replaceChildren();app=mod.mountMilitaryUploader(content,{client,userId:uid,alive,onBusy:busy=>{r.filesBusy=busy;if(busy&&!r.release){try{r.release=window.top.BLACKCELL_LIVE_UPDATE?.hold('Military media upload',window)}catch(_){}}else if(!busy){r.release?.();r.release=null}}})}).catch(()=>{if(alive())msg.textContent='Upload companion unavailable. Reopen to retry.'});r.cleanup=()=>{closed=true;app?.dispose()};}
 else if(id==='militarytraining'){external.hidden=true;w.classList.add('is-max');const frame=document.createElement('iframe');frame.title='Military MAN Training';frame.setAttribute('sandbox','allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox');frame.setAttribute('allow','fullscreen');frame.setAttribute('allowfullscreen','');frame.style.cssText='display:block;width:100%;height:100%;border:0';if(trainingAllowed()&&!workspaceLock?.isLocked()){content.append(frame);frame.srcdoc="<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src blob:; img-src blob:; connect-src https:; base-uri 'none'; form-action 'none'\"><title>Military MAN Training</title><style>\n*{box-sizing:border-box}body{margin:0;background:#080a08;color:#e6e9e0;font:14px system-ui,sans-serif}main{max-width:1700px;margin:auto;padding:24px}header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #30392a;padding-bottom:18px;margin-bottom:20px}small,.muted{color:#a1ad95}h1{font-size:28px;letter-spacing:.09em;margin:5px 0}h2{font-size:14px;text-transform:uppercase;letter-spacing:.14em;color:#b9cc95}button,select{font:inherit;background:#212a1d;color:#e8eddf;border:1px solid #4d6240;border-radius:7px;padding:10px 14px;cursor:pointer}button:disabled{opacity:.4;cursor:default}button:focus-visible{outline:2px solid #bdd598}.layout{display:grid;grid-template-columns:minmax(0,2.5fr) minmax(270px,1fr);gap:16px}.panel{background:#111610;border:1px solid #303b2c;border-radius:12px;padding:16px}.screen{aspect-ratio:16/9;background:#030403;display:grid;place-items:center;position:relative;overflow:hidden;border:1px solid #283025;border-radius:8px}.screen img,.screen video{width:100%;height:100%;object-fit:contain;position:absolute;inset:0}.screen [hidden]{display:none!important}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}.clock{font:48px ui-monospace,monospace;color:#c2d8a3;letter-spacing:-2px}.status{font-size:12px;color:#b1bda8;overflow-wrap:anywhere}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px}.metric{padding:12px;background:#171d15;border:1px solid #303b2c;border-radius:8px}.metric b{display:block;font-size:23px;margin-top:5px}.records{margin-top:16px}.records ol{max-height:180px;overflow:auto;padding-left:24px}#answers button{display:block;width:100%;text-align:left;margin-top:8px}.file{position:absolute;opacity:0;width:1px;height:1px}label.pick{display:inline-block;background:#303e27;border:1px solid #526943;border-radius:7px;padding:10px 14px;cursor:pointer}.pick:focus-within{outline:2px solid #bdd598}@media(max-width:800px){.layout{grid-template-columns:1fr}main{padding:12px}}\n.collection-clock{font:clamp(22px,2.6vw,38px) ui-monospace,monospace;color:#d6e5bc;overflow-wrap:anywhere;margin:8px 0}.ledger{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ledger .metric b{font-size:16px}.storage{margin-top:16px;border-top:1px solid #303b2c;padding-top:10px}.progress{width:100%;accent-color:#a7c781}.rules{font-size:12px;color:#a1ad95;line-height:1.6}.collection-panel{margin-top:16px}.collection-panel ul{max-height:220px;overflow:auto;padding-left:20px}.collection-panel li{padding:5px 0;overflow-wrap:anywhere}label.pick[aria-disabled=true]{opacity:.45;pointer-events:none}.import-zone{border:1px dashed #596b49;border-radius:9px;text-align:center;padding:20px 12px;margin-top:12px;background:#121a10;color:#b9cc95}.import-zone.over{background:#283a20;border-color:#d6e5bc}.url-row{display:flex;gap:8px;align-items:center;margin-top:10px}.url-row input{min-width:0;flex:1;background:#080c08;color:#e6e9e0;border:1px solid #4d6240;border-radius:7px;padding:11px;font:inherit}.url-row button{flex-shrink:0}.import-zone small{display:block;margin-top:5px}.layout{grid-template-columns:minmax(0,3fr) minmax(220px,1fr);margin:0;align-items:start;gap:14px}.layout>section{padding:10px}.screen{min-height:0;aspect-ratio:16/9}.clock{font-size:clamp(30px,4vw,62px);letter-spacing:-.06em;text-align:center;white-space:nowrap;margin:18px 0;color:#d6e5bc}.timer-panel{text-align:center;position:sticky;top:12px}.timer-panel .row{justify-content:center}.timer-panel h2{margin:0}.timer-panel progress{width:100%;accent-color:#a7c781;height:7px}.tool-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:9px 0}.tools{margin-top:10px}.tools summary,.extra summary{cursor:pointer;padding:9px 0;color:#b9cc95;font-size:13px;font-weight:600}.extra{margin-top:12px}.extra:not([open])>*:not(summary){display:none}.compact-header{padding-bottom:8px;margin-bottom:10px}.compact-header h1{font-size:19px;margin:0}.compact-header small{font-size:10px}.hidden-metrics{display:none!important}main{padding:14px;max-width:1800px}button,select,label.pick{padding:8px 11px}.timer-panel .row button{flex:1;min-width:68px}.clock-status{font-size:12px;color:#a1ad95;min-height:20px}.screen.over{outline:2px dashed #b9cc95;outline-offset:-5px}@media(max-width:800px){.layout{grid-template-columns:1fr}.timer-panel{position:static}.clock{font-size:48px}}.screen #photo{cursor:zoom-in}.focus-photo{position:fixed;inset:0;z-index:1000;background:#030503;display:grid;grid-template-rows:auto minmax(0,1fr) auto;padding:12px;gap:10px}.focus-photo[hidden]{display:none!important}.focus-photo img{width:100%;height:100%;min-height:0;object-fit:contain;cursor:zoom-out}.focus-bar{display:flex;align-items:center;justify-content:space-between;gap:10px}.focus-clock{font:28px ui-monospace,monospace;color:#d6e5bc}.focus-photo p{text-align:center;color:#a1ad95;margin:0}.focus-photo{grid-template-rows:auto minmax(0,1fr) auto auto}.focus-viewport{min-width:0;min-height:0;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none;background:#020302}.focus-viewport img{display:block;flex:none;max-width:none;max-height:none;width:100%;height:100%;object-fit:contain;transform-origin:center;cursor:zoom-in;pointer-events:none;user-select:none}.focus-viewport.zoomed{cursor:grab}.focus-viewport.dragging{cursor:grabbing}.zoom-controls{display:flex;justify-content:center;align-items:center;gap:10px;flex-wrap:wrap}.zoom-controls input{width:min(180px,30vw);accent-color:#b9cc95}.zoom-controls output{min-width:55px;text-align:center;font-variant-numeric:tabular-nums;color:#d6e5bc}.zoom-controls button{min-width:38px}.focus-viewport:focus-visible{outline:2px solid #b9cc95;outline-offset:-2px}.smoke-log{margin-top:16px;border-top:1px solid #30392a;padding-top:12px}.smoke-log summary{color:#aeb8a4;cursor:pointer;font-size:13px}.smoke-log label{display:flex;align-items:center;gap:8px;margin:12px 0}.smoke-log input{accent-color:#b9cc95}.smoke-log p,.smoke-log li{font-size:12px;color:#a1ad95;line-height:1.5}.smoke-log ul{max-height:180px;overflow:auto;padding-left:18px}.smoke-log button{font-size:12px;padding:8px 10px}.smoke-log [hidden]{display:none!important}.photo-menu{position:fixed;z-index:1100;width:min(290px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;padding:6px;background:rgba(32,32,32,.98);color:#f2f2f2;border:1px solid #565656;border-radius:12px;box-shadow:0 12px 40px #000b;font:13px system-ui}.photo-menu[hidden],.photo-menu [hidden]{display:none!important}.photo-menu button,.photo-menu a{display:block;width:100%;box-sizing:border-box;text-align:left;padding:8px 10px;min-height:30px;border:0;border-radius:6px;background:transparent;color:inherit;text-decoration:none;font:inherit;cursor:pointer}.photo-menu button:hover,.photo-menu a:hover,.photo-menu button:focus-visible,.photo-menu a:focus-visible{background:#285baf;outline:none}.photo-menu hr{border:0;border-top:1px solid #494949;margin:4px}.photo-menu small{display:block;padding:6px 10px;color:#c3c3c3;line-height:1.4}.photo-menu .submenu{margin:4px 0;padding-left:8px;border-left:1px solid #555}.photo-menu p{margin:4px 10px;overflow-wrap:anywhere;color:#ddd;font-size:12px}.photo-menu button:disabled{opacity:.45;cursor:default}.media-notes{margin-top:16px;border-top:1px solid #30392a;padding-top:12px}.media-notes summary{color:#c5d9a9;cursor:pointer;font-size:13px}.media-notes label{display:flex;align-items:center;gap:7px;margin:8px 0;font-size:12px}.media-notes input{accent-color:#b9cc95}.media-notes textarea{display:block;box-sizing:border-box;width:100%;min-height:75px;resize:vertical;background:#10150e;border:1px solid #3b4934;border-radius:7px;color:#e6e9e0;padding:8px;font:inherit}.media-notes p,.media-notes li{font-size:12px;color:#a1ad95;line-height:1.5;overflow-wrap:anywhere}.media-notes ul{padding-left:17px}.media-notes button{font-size:12px;padding:8px 10px}.media-notes [hidden]{display:none!important}.session-notice{position:fixed;inset:0;z-index:1200;display:grid;place-items:center;background:rgba(0,0,0,.78);padding:20px;backdrop-filter:blur(6px)}.session-notice[hidden]{display:none!important}.session-notice-card{width:min(440px,100%);border:1px solid #526345;background:#090d08;border-radius:16px;box-shadow:0 18px 80px #000c;text-align:center;padding:28px;box-sizing:border-box}.session-notice-card small{display:block;color:#a6b59a;letter-spacing:.12em;font-size:11px}.session-notice-card h2{font-size:clamp(20px,5vw,30px);letter-spacing:.08em;color:#c7dda9;margin:24px 0 10px}.session-notice-card output{display:block;color:#d5e4cc;font:26px ui-monospace,monospace;margin:12px 0 20px}.session-notice-card button{width:100%;margin-top:8px;min-height:40px}.session-notice-card p{color:#a6b59a;font-size:12px;margin:14px 0 0}</style></head><body><main><header class=\"compact-header\"><h1>MILITARY MAN TRAINING</h1><small>● OWNER / DESKTOP</small></header><div class=\"layout\"><section class=\"panel\"><h2>01 / Training Theater</h2><div id=\"stage\" class=\"screen\"><div id=\"empty\" class=\"muted\">Select local photographs or videos</div><img id=\"photo\" alt=\"Selected study media. Click to enlarge.\" role=\"button\" tabindex=\"0\" hidden><video id=\"video\" controls playsinline hidden></video></div><div class=\"tool-row\"><button id=\"prev\" disabled hidden>Previous</button><button id=\"next\" disabled>Next</button><button id=\"photoMenuButton\" type=\"button\" aria-haspopup=\"true\" aria-expanded=\"false\" hidden>Photo actions ⋯</button><button id=\"replayVideo\" type=\"button\" hidden disabled>↻ Replay + time</button><small id=\"queueStatus\" role=\"status\">Restoring viewing queue…</small><button id=\"full\">Full screen</button><button id=\"clear\">Clear media</button></div><details class=\"tools\"><summary>＋ Add media</summary><div class=\"row\"><label class=\"pick\">Add photos / videos<input class=\"file\" id=\"files\" type=\"file\" accept=\"image/*,video/*\" multiple></label><label class=\"pick\">Add folder<input class=\"file\" id=\"folder\" type=\"file\" webkitdirectory multiple></label><button id=\"library\" type=\"button\">BLACKCELL Photos</button><button id=\"inbox\" type=\"button\">Load phone uploads</button></div><div id=\"dropZone\" class=\"import-zone\"><strong>＋ Drag &amp; drop photos or videos here</strong><small>Or choose an entire folder using the button above.</small></div><form id=\"urlForm\" class=\"url-row\"><input id=\"mediaUrl\" type=\"url\" required placeholder=\"https://… direct photo or video URL\" aria-label=\"Direct HTTPS media URL\"><button id=\"urlAdd\" type=\"submit\">Add URL</button></form><p class=\"status\">Direct media links only. Websites must permit browser downloads; no login, cookies or server proxy is used.</p></details><progress class=\"progress\" id=\"importProgress\" max=\"1\" value=\"0\" hidden></progress><p id=\"importStatus\" class=\"status\" role=\"status\" aria-live=\"polite\">Ready to import from device, URL or your private library. No new cloud upload.</p><div class=\"tool-row\"><small id=\"syncStatus\" role=\"status\">Phone sync: connecting…</small><button id=\"syncNow\" type=\"button\">Sync now</button></div><p class=\"status\" id=\"mediaStatus\">No files selected. Originals stay on your device.</p><div class=\"cards hidden-metrics\" aria-hidden=\"true\"><div class=\"metric\"><small>MEDIA LOADED</small><b id=\"total\">0</b></div><div class=\"metric\"><small>ITEMS VIEWED</small><b id=\"viewed\">0</b></div><div class=\"metric\"><small>QUIZ CORRECT</small><b id=\"score\">0 / 0</b></div></div></section><aside class=\"panel timer-panel\"><h2>Session Control</h2><div class=\"clock\" id=\"clock\">00:30:00</div><progress id=\"clockProgress\" max=\"1800\" value=\"1800\" aria-label=\"Remaining session time\"></progress><p class=\"clock-status\" id=\"clockStatus\" role=\"status\">Restoring session…</p><p class=\"status\" id=\"clockCredit\" role=\"status\" hidden></p><div class=\"row\"><button id=\"start\" disabled>Start</button><button id=\"pause\" disabled>Pause</button><button id=\"finish\" disabled>Reset</button></div><div class=\"hidden-metrics\" aria-hidden=\"true\"><div id=\"collectionTime\" class=\"collection-clock\">0d 00:00:00</div><div class=\"ledger\"><div class=\"metric\"><small>PHOTO SIZE SCORE</small><b id=\"photoTime\">0d 00:00:00</b></div><div class=\"metric\"><small>VIDEO RUNTIME</small><b id=\"videoTime\">0d 00:00:00</b></div><div class=\"metric\"><small>COLLECTION SIZE</small><b id=\"collectionSize\">0 B</b></div><div class=\"metric\"><small>DUPLICATES SKIPPED</small><b id=\"dupes\">0</b></div></div></div><details class=\"media-notes\" id=\"preferencePanel\"><summary>Media Intelligence</summary><p>Record the visual details you find interesting. Only your explicit feedback is used; no automatic personal or sensitive trait inference.</p><p id=\"preferenceItem\" role=\"status\">Select a photo or video.</p><fieldset id=\"preferenceFields\" disabled style=\"border:0;padding:0;margin:0\"><legend style=\"font-size:12px\">What stands out?</legend><label><input id=\"prefTag0\" type=\"checkbox\"> Uniform style</label><label><input id=\"prefTag1\" type=\"checkbox\"> Rank and insignia</label><label><input id=\"prefTag2\" type=\"checkbox\"> Facial expression</label><label><input id=\"prefTag3\" type=\"checkbox\"> Pose and posture</label><label><input id=\"prefTag4\" type=\"checkbox\"> Clothing details</label><label><input id=\"prefTag5\" type=\"checkbox\"> Image quality</label><label><input id=\"prefTag6\" type=\"checkbox\"> Lighting and composition</label><label><input id=\"prefTag7\" type=\"checkbox\"> Historical context</label><label for=\"preferenceNote\">Your observations</label><textarea id=\"preferenceNote\" maxlength=\"500\" placeholder=\"Optional notes about the uniform, scene or composition\"></textarea><div class=\"row\"><button id=\"preferenceSave\" type=\"button\">Save feedback</button><button id=\"preferenceRemove\" type=\"button\">Remove feedback</button></div></fieldset><p id=\"preferenceStatus\" role=\"status\"></p><h2>Preference report</h2><p id=\"preferenceCount\">0 annotated items</p><ul id=\"preferenceReport\"></ul><div class=\"row\"><button id=\"preferenceExport\" type=\"button\" disabled>Export report</button><button id=\"preferenceClear\" type=\"button\" disabled>Clear profile</button></div></details><details class=\"smoke-log\"><summary>Smoking tracker (optional)</summary><label><input type=\"checkbox\" id=\"smokeEnabled\" disabled> Enable private consumption log</label><div id=\"smokeBody\" hidden><p>Record cigarettes already smoked. No smoking targets, reminders or countdown changes.</p><div class=\"row\"><button id=\"smokeStart\" disabled>Log start</button><button id=\"smokeEnd\" disabled>Log finish</button><button id=\"smokeCancel\" disabled>Cancel entry</button></div><p id=\"smokeStatus\" role=\"status\">Loading history…</p><p id=\"smokeTotals\"></p><ul id=\"smokeHistory\"></ul><div class=\"row\"><button id=\"smokeUndo\" disabled>Remove last entry</button><button id=\"smokeClear\" disabled>Clear log</button></div></div><p id=\"smokeSaveStatus\" role=\"status\"></p></details></aside></div><details class=\"panel extra\"><summary>Uniform Knowledge</summary><h2>04 / Uniform Knowledge</h2><p id=\"question\"></p><div id=\"answers\"></div><p id=\"feedback\" role=\"status\"></p><button id=\"nextQuestion\">Next question</button></details><details class=\"panel extra\"><summary>Imported media and storage</summary><div class=\"storage\"><h2>Storage status</h2><strong>LOCAL FILES ONLY</strong><p class=\"status\">Device originals stay on your computer; BLACKCELL Photos originals stay in your existing private library. URL imports are temporary copies. Phone uploads are saved in your encrypted Bunny private drive under Military MAN Training. Use Load phone uploads to import them into this local session.</p></div><p class=\"status\">Viewed items return to the queue after one hour. Cloud uploads can be restored after refresh; local or URL files must be imported again.</p><ul id=\"mediaLedger\"><li>No imported media.</li></ul></details><details class=\"panel extra records\"><summary>Session Records</summary><p class=\"status\">Temporary session history. Nothing is uploaded or saved after closing the app.</p><ol id=\"history\"><li>No completed sessions.</li></ol><div class=\"row\"><button id=\"export\">Export session records</button><button id=\"reset\">Clear records</button></div></details></main><div id=\"sessionNotice\" class=\"session-notice\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"sessionNoticeTitle\" hidden><section class=\"session-notice-card\"><small>BLACKCELL // MILITARY MAN TRAINING</small><h2 id=\"sessionNoticeTitle\">SESSION INITIATED</h2><output id=\"sessionNoticeTime\">00:30:00</output><button type=\"button\" id=\"sessionNoticeContinue\">Continue</button><p>Session controls remain available after dismissal.</p></section></div><div id=\"photoFocus\" class=\"focus-photo\" role=\"dialog\" aria-modal=\"true\" aria-label=\"Enlarged photograph\" hidden><div class=\"focus-bar\"><strong>PHOTO VIEW</strong><span id=\"focusClock\" class=\"focus-clock\">00:30:00</span><button id=\"focusMenuButton\" type=\"button\" aria-haspopup=\"true\" aria-expanded=\"false\">Photo actions ⋯</button><button id=\"closeFocus\">Close ×</button></div><div id=\"focusViewport\" class=\"focus-viewport\" tabindex=\"0\" aria-label=\"Photo zoom area\"><img id=\"focusImage\" alt=\"Enlarged photograph\" draggable=\"false\"></div><div class=\"zoom-controls\"><button id=\"zoomOut\" aria-label=\"Zoom out\">−</button><input id=\"zoomRange\" type=\"range\" min=\"1\" max=\"8\" step=\"0.1\" value=\"1\" aria-label=\"Photo zoom level\"><button id=\"zoomIn\" aria-label=\"Zoom in\">+</button><output id=\"zoomValue\">100%</output><button id=\"zoomReset\">Fit</button></div><p id=\"focusStatus\">Enlarged photo viewer. Close to return.</p></div><div id=\"photoMenu\" class=\"photo-menu\" role=\"group\" aria-label=\"Photo actions\" hidden><button id=\"menuEnlarge\" type=\"button\">Enlarge photo</button><button id=\"menuZoom\" type=\"button\">Zoom in</button><hr><button id=\"menuSearch\" type=\"button\" aria-expanded=\"false\">Reverse image search ›</button><div id=\"menuProviders\" class=\"submenu\" hidden><small>Save the reference below, then upload it yourself on the search site. Nothing is sent automatically.</small><button id=\"menuSaveReference\" type=\"button\">↓ Save reference photo</button><a href=\"https://lens.google.com/\" target=\"_blank\" rel=\"noopener noreferrer\">Google Lens ↗</a><a href=\"https://www.bing.com/visualsearch\" target=\"_blank\" rel=\"noopener noreferrer\">Bing Visual Search ↗</a><a href=\"https://tineye.com/\" target=\"_blank\" rel=\"noopener noreferrer\">TinEye ↗</a></div><button id=\"menuOriginal\" type=\"button\">View original (fit)</button><button id=\"menuSave\" type=\"button\">Save photo</button><hr><button id=\"menuInfo\" type=\"button\" aria-expanded=\"false\">Photo information</button><p id=\"menuDetails\" hidden></p><button id=\"menuClose\" type=\"button\">Close menu</button></div><script>\n(()=>{const $=id=>document.getElementById(id);let files=[],index=-1,url='',seen=new Set(),elapsed=0,started=null,records=[],correct=0,attempts=0,q=0,answered=false;let entries=[],fingerprints=new Set(),duplicates=0,importing=false,urlBusy=false,libraryBusy=false,syncPending=false;let queueReady=false,lastHash=null,firstHash=null,cooldowns=new Map(),waitingRestore=false;const cooldownMs=3600000;\nconst format=ms=>{const s=Math.floor(ms/1000);return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':')};\nfunction release(){hidePhotoMenu();if(!$('photoFocus').hidden)closeFocus();$('video').pause();$('video').removeAttribute('src');$('video').load();$('photo').removeAttribute('src');if(url)URL.revokeObjectURL(url);url=''}\nfunction saveQueue(){if(!queueReady)return;const now=Date.now();for(const [k,t] of cooldowns)if(t<=now)cooldowns.delete(k);parent.postMessage({type:'bc-military-queue-save',state:{lastHash,firstHash,cooldowns:[...cooldowns].sort((a,b)=>b[1]-a[1]).slice(0,10000)}},'*')}\nfunction eligible(now=Date.now()){return entries.map((e,i)=>({e,i})).filter(({e,i})=>i!==index&&(cooldowns.get(e.hash)||0)<=now).map(({i})=>i)}\nfunction updateQueue(){const now=Date.now(),available=eligible(now);$('prev').disabled=true;$('next').disabled=!queueReady||(!waitingRestore&&index<0&&!available.length);$('next').textContent=waitingRestore?'Skip to next':'Next';const pending=entries.filter((e,i)=>i!==index&&(cooldowns.get(e.hash)||0)>now);$('queueStatus').textContent=!queueReady?'Restoring viewing queue…':waitingRestore?'Restoring last photo from storage…':available.length+' ready'+(pending.length?' · '+pending.length+' in 1-hour queue':'');if(index<0&&queueReady&&!waitingRestore){$('empty').textContent=available.length?'Press Next to view available media.':pending.length?'All viewed media are in the one-hour queue.':'Select local photographs or videos'}}\nfunction show(){release();const f=files[index];$('photoMenuButton').hidden=!f||!f.type.startsWith('image/');$('replayVideo').hidden=!f?.type.startsWith('video/');$('replayVideo').disabled=!f?.type.startsWith('video/');$('photo').hidden=true;$('video').hidden=true;$('empty').hidden=!!f;$('total').textContent=files.length;if(f){url=URL.createObjectURL(f);const node=$(f.type.startsWith('video/')?'video':'photo');node.hidden=false;node.src=url;seen.add(index);$('mediaStatus').textContent=(index+1)+' / '+files.length+' · '+f.name}else $('mediaStatus').textContent='No media currently displayed.';$('viewed').textContent=seen.size;updateQueue();preferenceRender()}\nfunction display(i,credit=false){index=i;lastHash=entries[i]?.hash||null;if(!firstHash&&lastHash)firstHash=lastHash;waitingRestore=false;show();saveQueue();if(credit&&i>=0)creditNext(entries[i])}\nfunction tryRestore(){if(!queueReady)return;if(waitingRestore){const i=entries.findIndex(e=>e.hash===lastHash);if(i>=0){display(i);return}updateQueue();return}if(index<0&&lastHash===null&&entries.length&&cooldowns.size===0){const i=eligible()[0];if(i!==undefined){display(i);return}}updateQueue()}\nfunction restoreQueue(state){if(queueReady)return;const now=Date.now();if(state&&typeof state==='object'){lastHash=typeof state.lastHash==='string'?state.lastHash:null;firstHash=typeof state.firstHash==='string'?state.firstHash:lastHash;cooldowns=new Map(Array.isArray(state.cooldowns)?state.cooldowns.filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&Number.isFinite(x[1])&&x[1]>now&&x[1]<=now+cooldownMs+5000):[])}waitingRestore=!!lastHash;queueReady=true;tryRestore()}\nfunction advanceQueue(){if(!queueReady)return;if(index>=0&&entries[index])cooldowns.set(entries[index].hash,Date.now()+cooldownMs);index=-1;waitingRestore=false;lastHash=null;const i=eligible()[0];display(i===undefined?-1:i,true)}\nfunction shuffleMedia(previousFirst,previousCurrent,rng=Math.random){for(let i=entries.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[entries[i],entries[j]]=[entries[j],entries[i]];[files[i],files[j]]=[files[j],files[i]]}if(entries.length>1&&(entries[0].hash===previousFirst||entries[0].hash===previousCurrent)){let candidates=entries.map((e,i)=>({e,i})).filter(({e})=>e.hash!==previousFirst&&e.hash!==previousCurrent);if(!candidates.length)candidates=entries.map((e,i)=>({e,i})).filter(({e})=>e.hash!==(previousFirst||previousCurrent));if(candidates.length){const j=candidates[Math.floor(rng()*candidates.length)].i;[entries[0],entries[j]]=[entries[j],entries[0]];[files[0],files[j]]=[files[j],files[0]]}}}\nfunction resetViewingQueue(){const previousFirst=firstHash,previousCurrent=lastHash;cooldowns.clear();seen.clear();waitingRestore=false;lastHash=null;firstHash=null;shuffleMedia(previousFirst,previousCurrent);display(entries.length?0:-1,false)}\nsetInterval(updateQueue,1000);\nconst timeScore=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/86400)+'d '+[Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':')};\nfunction photoValue(n){for(const [min,seconds] of [[100e6,300],[50e6,240],[25e6,180],[10e6,120],[5e6,90],[1e6,60],[500e3,20],[100e3,15],[0,10]])if(n>=min)return seconds;return 0}\nfunction sizeLabel(n){for(const [unit,label] of [[1e12,'TB'],[1e9,'GB'],[1e6,'MB'],[1e3,'KB']])if(n>=unit)return (n/unit).toFixed(2)+' '+label;return n+' B'}\nasync function fingerprint(file){if(!globalThis.crypto?.subtle)throw Error('Secure duplicate detection unavailable');const hashes=[];const chunk=4*1024*1024;for(let off=0;off<file.size;off+=chunk){const digest=await crypto.subtle.digest('SHA-256',await file.slice(off,off+chunk).arrayBuffer());hashes.push(new Uint8Array(digest))}const combined=new Uint8Array(hashes.length*32);hashes.forEach((v,i)=>combined.set(v,i*32));const digest=await crypto.subtle.digest('SHA-256',combined);return file.size+':'+Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')}\nfunction runtime(file){return new Promise(resolve=>{const v=document.createElement('video'),u=URL.createObjectURL(file);let done=false;const finish=n=>{if(done)return;done=true;clearTimeout(timeout);v.onloadedmetadata=null;v.onerror=null;v.removeAttribute('src');v.load();URL.revokeObjectURL(u);resolve(Number.isFinite(n)&&n>0?n:null)};const timeout=setTimeout(()=>finish(null),12000);v.preload='metadata';v.onloadedmetadata=()=>finish(v.duration);v.onerror=()=>finish(null);v.src=u})}\nfunction renderCollection(){let p=0,v=0,bytes=0;for(const e of entries){bytes+=e.size;if(e.video)v+=e.seconds||0;else p+=e.seconds}$('collectionTime').textContent=timeScore(p+v);$('photoTime').textContent=timeScore(p);$('videoTime').textContent=timeScore(v);$('collectionSize').textContent=sizeLabel(bytes);$('dupes').textContent=duplicates;$('mediaLedger').replaceChildren(...(entries.length?entries.slice(-200).map(e=>e.name+' · '+sizeLabel(e.size)+' · '+(e.seconds===null?'Duration unavailable':timeScore(e.seconds))):['No imported media.']).map(t=>{const el=document.createElement('li');el.textContent=t;return el}));}\nasync function addFiles(list){if(importing)return;const picked=Array.from(list).filter(f=>/^(image|video)\\//.test(f.type)&&f.size>0);if(!picked.length){$('importStatus').textContent='No supported, nonempty image or video files selected.';return}importing=true;let added=0,failed=0,unknown=0;const had=files.length;for(const id of ['files','folder','clear','library','inbox','urlAdd'])$(id).disabled=true;for(const label of document.querySelectorAll('label.pick'))label.setAttribute('aria-disabled','true');const progress=$('importProgress');progress.hidden=false;progress.max=picked.length;progress.value=0;try{for(const f of picked){$('importStatus').textContent='Checking '+(progress.value+1)+' / '+picked.length+' · '+f.name;try{const hash=await fingerprint(f);if(fingerprints.has(hash)){duplicates++;continue}const video=f.type.startsWith('video/'),seconds=video?await runtime(f):photoValue(f.size);if(seconds===null)unknown++;fingerprints.add(hash);files.push(f);entries.push({name:f.name,size:f.size,video,seconds,hash});added++;}catch(e){failed++;}finally{progress.value++;renderCollection()}}$('total').textContent=files.length;tryRestore();$('importStatus').textContent=added+' added · '+duplicates+' total duplicates skipped · '+failed+' could not be checked · '+unknown+' video durations unavailable in this batch.'}finally{importing=false;for(const id of ['files','folder','clear','library','inbox','urlAdd'])$(id).disabled=false;for(const label of document.querySelectorAll('label.pick'))label.removeAttribute('aria-disabled');progress.hidden=true}}\nfor(const drop of [$('dropZone'),$('stage')])for(const event of ['dragenter','dragover','dragleave','drop'])drop.addEventListener(event,e=>{e.preventDefault();e.stopPropagation();drop.classList.toggle('over',event==='dragenter'||event==='dragover');if(event==='drop'&&!importing&&!urlBusy&&!libraryBusy&&!syncPending)void addFiles(e.dataTransfer.files)});\ndocument.addEventListener('dragover',e=>e.preventDefault());document.addEventListener('drop',e=>e.preventDefault());\n$('urlForm').onsubmit=async e=>{e.preventDefault();if(importing||urlBusy||libraryBusy||syncPending)return;let u;try{u=new URL($('mediaUrl').value.trim());if(u.protocol!=='https:'||u.username||u.password)throw Error('Use a direct HTTPS media link without credentials.')}catch(err){$('importStatus').textContent=err.message;return}urlBusy=true;$('urlAdd').disabled=true;const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),120000);try{$('importStatus').textContent='Reading media URL…';const response=await fetch(u.href,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,redirect:'error'});if(!response.ok)throw Error('URL returned HTTP '+response.status);const type=(response.headers.get('Content-Type')||'').split(';')[0].toLowerCase();if(!/^(image|video)\\//.test(type)||type==='image/svg+xml')throw Error('URL must point directly to a supported photo or video, not a webpage.');const limit=100*1024*1024;if(Number(response.headers.get('Content-Length'))>limit)throw Error('URL imports are limited to 100 MiB per file.');if(!response.body)throw Error('Media stream unavailable.');const reader=response.body.getReader(),parts=[];let count=0;try{for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){await reader.cancel();throw Error('URL imports are limited to 100 MiB per file.')}parts.push(value)}}finally{reader.releaseLock()}const name=u.pathname.split('/').pop()||'imported-media';await addFiles([new File(parts,name,{type})]);$('mediaUrl').value=''}catch(err){$('importStatus').textContent='URL import failed: '+(err.name==='TypeError'?'The host may block cross-origin downloads. Download the file yourself and drag it here.':err.message)}finally{clearTimeout(timeout);urlBusy=false;$('urlAdd').disabled=false}};\n$('inbox').onclick=()=>{if(importing||urlBusy||libraryBusy||syncPending)return;libraryBusy=true;$('inbox').disabled=true;$('importStatus').textContent='Opening your saved Military MAN Training uploads…';parent.postMessage({type:'bc-military-inbox-open'},'*')};\n$('library').onclick=()=>{if(importing||urlBusy||libraryBusy||syncPending)return;libraryBusy=true;$('library').disabled=true;$('importStatus').textContent='Opening your private BLACKCELL Photos library…';parent.postMessage({type:'bc-military-library-open'},'*')};\nfunction syncNow(){if(importing||urlBusy||libraryBusy||syncPending||document.hidden)return;syncPending=true;$('syncNow').disabled=true;$('syncStatus').textContent='Phone sync: checking…';parent.postMessage({type:'bc-military-sync'},'*')};$('syncNow').onclick=syncNow;setInterval(syncNow,15000);setTimeout(syncNow,1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncNow()});\nwindow.addEventListener('message',async e=>{if(e.source!==parent||e.origin!==location.ancestorOrigins?.[0]&&e.origin!== 'https://blackcellcorp.com'&&e.origin!=='https://www.blackcellcorp.com'&&e.origin!=='https://pjs7zyw62m-del.github.io')return;if(e.data?.type==='bc-military-clock-state'){restoreClock(e.data.state,e.data.available);restoreQueue(e.data.queue);smokeRestore(e.data.smoke,e.data.smokeAvailable!==false);preferenceRestore(e.data.preferences,e.data.preferenceAvailable!==false);return}if(e.data?.type==='bc-military-preference-save-result'){if(!e.data.available)$('preferenceStatus').textContent='Unable to save profile in browser storage.';return}if(e.data?.type==='bc-military-smoke-save-result'){$('smokeSaveStatus').textContent=e.data.available?'Stored in this browser only.':'Could not save this log in browser storage.';return}if(e.data?.type==='bc-military-clock-save-result'){storageAvailable=e.data.available!==false;tick();return}if(e.data?.type==='bc-military-sync-result'&&syncPending){const accepted=[];try{if(e.data.error){$('syncStatus').textContent='Phone sync: '+e.data.error;return}const items=Array.isArray(e.data.items)?e.data.items:[];for(const item of items){if(!(item.file instanceof File))continue;try{const key=await fingerprint(item.file);if(!fingerprints.has(key))await addFiles([item.file]);if(fingerprints.has(key))accepted.push(item.key)}catch{}}$('syncStatus').textContent=e.data.failed?'Phone sync: download failed; retrying automatically':items.length?'Phone sync: '+accepted.length+' received'+(e.data.remaining?' · '+e.data.remaining+' waiting':''):'Phone sync: up to date'}finally{parent.postMessage({type:'bc-military-sync-ack',keys:accepted},'*');syncPending=false;$('syncNow').disabled=false}return}if(e.data?.type==='bc-military-library-files'&&libraryBusy){libraryBusy=false;$('library').disabled=false;$('inbox').disabled=false;await addFiles(Array.isArray(e.data.files)?e.data.files.filter(f=>f instanceof File):[]);if(e.data.failed)$('importStatus').textContent+=' · '+e.data.failed+' cloud downloads failed.'}else if(e.data?.type==='bc-military-library-close'&&libraryBusy){libraryBusy=false;$('library').disabled=false;$('inbox').disabled=false;$('importStatus').textContent=e.data.error||'Library closed.'}});\nfor(const id of ['files','folder'])$(id).onchange=e=>{const chosen=Array.from(e.target.files||[]);e.target.value='';if(syncPending){$('importStatus').textContent='Phone sync is in progress. Please select files again when it finishes.';return}void addFiles(chosen)};$('prev').onclick=null;$('next').onclick=advanceQueue;$('clear').onclick=()=>{if(importing||syncPending)return;files=[];entries=[];fingerprints.clear();duplicates=0;index=-1;lastHash=null;firstHash=null;waitingRestore=false;seen.clear();show();saveQueue();renderCollection();$('importStatus').textContent='Local collection cleared. Original files are untouched.'};$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('stage').requestFullscreen()}catch{$('mediaStatus').textContent='Full screen not available.'}};\nconst sessionLength=1800000,maxRemaining=86400000;let remaining=sessionLength,budget=sessionLength,completed=false,deadline=null,clockReady=false,storageAvailable=true,credited=new Set(),creditNotice=0,focusResume=false,focusLast=null,focusCarry=0;\nfunction recordSession(ms){records.push({finished:new Date().toISOString(),duration:format(ms),itemsViewed:seen.size,correct,attempts});renderHistory()}\nfunction saveClock(){if(!clockReady)return;parent.postMessage({type:'bc-military-clock-save',state:{remaining,deadline:focusResume&&remaining>0&&!completed?Date.now()+remaining:deadline,completed,budget,credited:[...credited]}},'*')}\nfunction restoreClock(state,available){if(clockReady)return;storageAvailable=available!==false;if(state&&Number.isFinite(state.remaining)&&state.remaining>=0&&state.remaining<=maxRemaining){remaining=state.remaining;budget=Number.isFinite(state.budget)&&state.budget>=remaining?state.budget:sessionLength;budget=Math.max(budget,remaining);credited=new Set(Array.isArray(state.credited)?state.credited.filter(k=>typeof k==='string'&&/^\\d+:[a-f0-9]{64}$/.test(k)).slice(0,10000):[]);deadline=Number.isFinite(state.deadline)&&state.deadline>0?state.deadline:null;completed=state.completed===true;if(deadline!==null){remaining=Math.max(0,Math.min(remaining,deadline-Date.now()));if(remaining===0){deadline=null;completed=true}}else if(remaining===0)completed=true}clockReady=true;tick();saveClock()}\nfunction tick(){if(!clockReady)return remaining;if(focusResume&&focusLast!==null){const now=performance.now(),delta=Math.max(0,now-focusLast);focusLast=now;if(!document.hidden){focusCarry+=delta;const whole=Math.floor(focusCarry/1000)*1000;if(whole>0){focusCarry-=whole;const added=Math.min(whole,maxRemaining-remaining);if(added>0){remaining+=added;budget+=added;saveClock()}}}}if(deadline!==null){remaining=Math.max(0,Math.min(remaining,deadline-Date.now()));if(remaining===0){deadline=null;if(!completed){completed=true;recordSession(budget);saveClock()}}}$('clock').textContent=format(Math.ceil(remaining/1000)*1000);$('focusClock').textContent=$('clock').textContent;$('clockProgress').max=Math.max(sessionLength,budget)/1000;$('clockProgress').value=remaining/1000;$('start').disabled=deadline!==null||remaining===0;$('start').textContent=budget-remaining>0?'Resume':'Start';$('pause').disabled=deadline===null;$('finish').disabled=false;$('clockStatus').textContent=(remaining===0?'Session complete':focusResume?'Photo focus · adding time':deadline!==null?'Running':budget===remaining?'Ready':'Paused')+(storageAvailable?'':' · Not saved');return remaining}\nfunction notice(t){$('clockCredit').hidden=false;$('clockCredit').textContent=t;clearTimeout(creditNotice);creditNotice=setTimeout(()=>{$('clockCredit').hidden=true},5000)}\nfunction creditNext(entry){if(!clockReady||!entry||!entry.hash||!Number.isFinite(entry.seconds)||entry.seconds<=0||credited.has(entry.hash))return;tick();if(completed||remaining===0){notice('Session complete. Reset to begin another.');return}if(credited.size>=10000){notice('Session media credit limit reached.');return}const amount=Math.min(Math.round(entry.seconds*1000),maxRemaining-remaining);if(amount<=0){notice('24-hour remaining-time limit reached.');return}remaining+=amount;budget+=amount;credited.add(entry.hash);if(deadline!==null)deadline=Date.now()+remaining;tick();saveClock();notice('+'+format(Math.ceil(amount/1000)*1000)+(amount<Math.round(entry.seconds*1000)?' · capped at 24 hours':''))}\nfunction creditReplay(entry){if(!clockReady||!entry?.video||!Number.isFinite(entry.seconds)||entry.seconds<=0)return 0;tick();if(completed||remaining===0){notice('Session complete. Reset to begin another.');return 0}const amount=Math.min(Math.round(entry.seconds*1000),maxRemaining-remaining,Math.max(0,86400000*10001-budget));if(amount<=0){notice('Session time limit reached.');return 0}remaining+=amount;budget+=amount;if(deadline!==null)deadline=Date.now()+remaining;tick();saveClock();notice('Replay +' +format(Math.ceil(amount/1000)*1000)+(amount<Math.round(entry.seconds*1000)?' · capped':''));return amount}\nlet replayBusy=false;\n$('replayVideo').onclick=async()=>{const entry=entries[index],video=$('video'),source=video.src;if(replayBusy||!entry?.video||video.hidden)return;replayBusy=true;$('replayVideo').disabled=true;try{video.currentTime=0;await video.play();if(entries[index]===entry&&video.src===source&&!video.hidden){creditReplay(entry)}}catch{if(entries[index]===entry)notice('Video replay could not start. No time added.')}finally{replayBusy=false;$('replayVideo').disabled=!entries[index]?.video}};\nfunction dismissSessionNotice(){if($('sessionNotice').hidden)return;$('sessionNotice').hidden=true;$('pause').focus({preventScroll:true})}\nfunction showSessionNotice(){$('sessionNoticeTime').textContent=$('clock').textContent;$('sessionNotice').hidden=false;$('sessionNoticeContinue').focus({preventScroll:true})}\n$('sessionNoticeContinue').onclick=dismissSessionNotice;$('sessionNotice').addEventListener('click',e=>{if(e.target===$('sessionNotice'))dismissSessionNotice()});document.addEventListener('keydown',e=>{if($('sessionNotice').hidden)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismissSessionNotice()}else if(e.key==='Tab'){e.preventDefault();$('sessionNoticeContinue').focus()}},true);\n$('start').onclick=()=>{if(clockReady&&deadline===null&&remaining>0){deadline=Date.now()+remaining;tick();saveClock();showSessionNotice()}};$('pause').onclick=()=>{if(!clockReady)return;tick();deadline=null;tick();saveClock()};$('finish').onclick=()=>{if(!clockReady)return;tick();if(budget>remaining&&!completed)recordSession(budget-remaining);deadline=null;remaining=sessionLength;budget=sessionLength;credited.clear();completed=false;$('clockCredit').hidden=true;resetViewingQueue();tick();saveClock()};setInterval(tick,200);\nlet zoom=1,panX=0,panY=0,drag=null;\nfunction applyZoom(){const vp=$('focusViewport'),img=$('focusImage'),w=vp.clientWidth,h=vp.clientHeight;const ratio=img.naturalWidth&&img.naturalHeight?Math.min(w/img.naturalWidth,h/img.naturalHeight):0;const iw=ratio?img.naturalWidth*ratio:w,ih=ratio?img.naturalHeight*ratio:h;const mx=Math.max(0,(iw*zoom-w)/2),my=Math.max(0,(ih*zoom-h)/2);panX=Math.max(-mx,Math.min(mx,panX));panY=Math.max(-my,Math.min(my,panY));img.style.transform='translate('+panX+'px,'+panY+'px) scale('+zoom+')';vp.classList.toggle('zoomed',zoom>1);$('zoomValue').textContent=Math.round(zoom*100)+'%';$('zoomRange').value=String(zoom);$('zoomOut').disabled=zoom<=1;$('zoomIn').disabled=zoom>=8;}\nfunction setZoom(value,x=null,y=null){const next=Math.max(1,Math.min(8,value));const vp=$('focusViewport'),r=vp.getBoundingClientRect();if(x!==null&&y!==null){const cx=x-r.left-r.width/2,cy=y-r.top-r.height/2;panX=cx-(cx-panX)*next/zoom;panY=cy-(cy-panY)*next/zoom}zoom=next;if(zoom===1){panX=0;panY=0}applyZoom()}\nfunction resetZoom(){zoom=1;panX=0;panY=0;drag=null;$('focusViewport').classList.remove('dragging');applyZoom()}\nfunction openFocus(){if(!clockReady||!url||$('photo').hidden||!$('photoFocus').hidden)return;tick();focusResume=deadline!==null;if(focusResume){deadline=null;focusLast=performance.now();focusCarry=0;saveClock()}$('focusImage').src=url;$('photoFocus').hidden=false;resetZoom();$('focusStatus').textContent=focusResume?'+1 second per second while enlarged. Close to resume countdown.':'Countdown is not running. Close to return.';tick();$('closeFocus').focus()}\nfunction closeFocus(){hidePhotoMenu();if($('photoFocus').hidden)return;tick();$('photoFocus').hidden=true;resetZoom();$('focusImage').removeAttribute('src');const resume=focusResume;focusResume=false;focusLast=null;focusCarry=0;if(resume&&remaining>0&&!completed){deadline=Date.now()+remaining;saveClock()}tick();$('photo').focus()}\n$('photo').onclick=openFocus;$('photo').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openFocus()}};$('closeFocus').onclick=closeFocus;$('zoomOut').onclick=()=>setZoom(zoom-0.25);$('zoomIn').onclick=()=>setZoom(zoom+0.25);$('zoomRange').oninput=e=>setZoom(Number(e.target.value));$('zoomReset').onclick=resetZoom;$('focusImage').onload=applyZoom;const viewport=$('focusViewport');viewport.addEventListener('wheel',e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*0.002),e.clientX,e.clientY)},{passive:false});viewport.addEventListener('dblclick',e=>setZoom(zoom>1?1:2,e.clientX,e.clientY));viewport.addEventListener('pointerdown',e=>{if(zoom<=1||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,px:panX,py:panY};viewport.setPointerCapture(e.pointerId);viewport.classList.add('dragging');e.preventDefault()});viewport.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;panX=drag.px+e.clientX-drag.x;panY=drag.py+e.clientY-drag.y;applyZoom()});function endDrag(e){if(drag&&drag.id===e.pointerId){drag=null;viewport.classList.remove('dragging')}}viewport.addEventListener('pointerup',endDrag);viewport.addEventListener('pointercancel',endDrag);viewport.addEventListener('lostpointercapture',endDrag);viewport.addEventListener('keydown',e=>{if(e.key==='+'||e.key==='='){e.preventDefault();setZoom(zoom+0.25)}else if(e.key==='-'){e.preventDefault();setZoom(zoom-0.25)}else if(e.key==='0'){e.preventDefault();resetZoom()}else if(zoom>1&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();panX+=e.key==='ArrowLeft'?40:e.key==='ArrowRight'?-40:0;panY+=e.key==='ArrowUp'?40:e.key==='ArrowDown'?-40:0;applyZoom()}});window.addEventListener('resize',()=>{if(!$('photoFocus').hidden)applyZoom()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('photoMenu').hidden){e.preventDefault();hidePhotoMenu(true)}else if(e.key==='Escape'&&!$('photoFocus').hidden){e.preventDefault();closeFocus()}});\nlet menuAnchor=null;\nfunction currentPhoto(){const f=files[index];return f&&f.type.startsWith('image/')?f:null}\nfunction hidePhotoMenu(restore=false){const menu=$('photoMenu');if(!menu||menu.hidden)return;menu.hidden=true;$('photoMenuButton').setAttribute('aria-expanded','false');$('focusMenuButton').setAttribute('aria-expanded','false');if(restore&&menuAnchor?.isConnected)menuAnchor.focus();menuAnchor=null}\nfunction menuPosition(x,y,w,h,vw,vh){return {left:Math.max(8,Math.min(x,vw-w-8)),top:Math.max(8,Math.min(y,vh-h-8))}}\nfunction placePhotoMenu(x,y){const menu=$('photoMenu'),p=menuPosition(x,y,menu.offsetWidth,menu.offsetHeight,innerWidth,innerHeight);menu.style.left=p.left+'px';menu.style.top=p.top+'px'}\nfunction openPhotoMenu(x,y,anchor){if(!currentPhoto())return;const menu=$('photoMenu');const container=document.fullscreenElement||document.body;if(menu.parentNode!==container)container.append(menu);menuAnchor=anchor;$('menuProviders').hidden=true;$('menuDetails').hidden=true;$('menuSearch').setAttribute('aria-expanded','false');$('menuInfo').setAttribute('aria-expanded','false');$('menuEnlarge').textContent=$('photoFocus').hidden?'Enlarge photo':'Close enlarged photo';menu.hidden=false;placePhotoMenu(x,y);$('photoMenuButton').setAttribute('aria-expanded','true');$('focusMenuButton').setAttribute('aria-expanded','true');$('menuEnlarge').focus({preventScroll:true})}\nfunction saveReferencePhoto(){const f=currentPhoto();if(!f||!url)return;const a=document.createElement('a');a.href=url;a.download=f.name||'reference-photo';document.body.append(a);a.click();a.remove()}\nfor(const node of [$('photo'),$('focusViewport')]){node.addEventListener('contextmenu',e=>{if(!currentPhoto())return;e.preventDefault();e.stopPropagation();openPhotoMenu(e.clientX,e.clientY,node)});node.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();const r=node.getBoundingClientRect();openPhotoMenu(r.left+r.width/2,r.top+r.height/2,node)}})}\nfor(const id of ['photoMenuButton','focusMenuButton'])$(id).onclick=()=>{const n=$(id),r=n.getBoundingClientRect();if(!$('photoMenu').hidden){hidePhotoMenu(true);return}openPhotoMenu(r.left,r.bottom+4,n)};\n$('menuEnlarge').onclick=()=>{hidePhotoMenu();if($('photoFocus').hidden)openFocus();else closeFocus()};\n$('menuZoom').onclick=()=>{hidePhotoMenu();if($('photoFocus').hidden)openFocus();if(!$('photoFocus').hidden)setZoom(zoom+0.5)};\n$('menuOriginal').onclick=()=>{hidePhotoMenu();if($('photoFocus').hidden)openFocus();if(!$('photoFocus').hidden)resetZoom()};\n$('menuSearch').onclick=()=>{const n=$('menuProviders');n.hidden=!n.hidden;$('menuSearch').setAttribute('aria-expanded',String(!n.hidden));const r=$('photoMenu').getBoundingClientRect();placePhotoMenu(r.left,r.top)};\n$('menuSaveReference').onclick=saveReferencePhoto;$('menuSave').onclick=()=>{saveReferencePhoto();hidePhotoMenu(true)};\n$('menuInfo').onclick=()=>{const f=currentPhoto();if(!f)return;const n=$('menuDetails');n.hidden=!n.hidden;$('menuInfo').setAttribute('aria-expanded',String(!n.hidden));n.textContent=f.name+' · '+sizeLabel(f.size)+' · '+($('photo').naturalWidth||0)+' × '+($('photo').naturalHeight||0)+' px';const r=$('photoMenu').getBoundingClientRect();placePhotoMenu(r.left,r.top)};\n$('menuClose').onclick=()=>hidePhotoMenu(true);document.addEventListener('pointerdown',e=>{if(!$('photoMenu').hidden&&!$('photoMenu').contains(e.target)&&e.target!==$('photoMenuButton')&&e.target!==$('focusMenuButton'))hidePhotoMenu()});document.addEventListener('fullscreenchange',()=>hidePhotoMenu());window.addEventListener('resize',()=>hidePhotoMenu());\nconst preferenceTags=[\"Uniform style\",\"Rank and insignia\",\"Facial expression\",\"Pose and posture\",\"Clothing details\",\"Image quality\",\"Lighting and composition\",\"Historical context\"];let preferenceReady=false,preferenceRecords=new Map(),preferenceHash=null;\nfunction preferenceSummary(records){const counts=preferenceTags.map((tag,i)=>({tag,count:0,i}));for(const r of records)for(const t of new Set(r.tags||[])){if(Number.isInteger(t)&&counts[t])counts[t].count++}return counts.filter(r=>r.count>0).sort((a,b)=>b.count-a.count||a.i-b.i)}\nfunction preferenceRender(){if(!preferenceReady)return;const e=entries[index],hash=e?.hash||null;$('preferenceFields').disabled=!hash;if(hash!==preferenceHash){preferenceHash=hash;const r=preferenceRecords.get(hash);for(let i=0;i<preferenceTags.length;i++)$('prefTag'+i).checked=!!r?.tags.includes(i);$('preferenceNote').value=r?.note||'';$('preferenceStatus').textContent=''}$('preferenceItem').textContent=e?(e.video?'Video: ':'Photo: ')+e.name:'Select a photo or video.';$('preferenceRemove').disabled=!hash||!preferenceRecords.has(hash);$('preferenceCount').textContent=preferenceRecords.size+' annotated media items';$('preferenceReport').replaceChildren(...preferenceSummary(preferenceRecords.values()).map(r=>{const li=document.createElement('li');li.textContent=r.tag+' · '+r.count+' item'+(r.count===1?'':'s');return li}));$('preferenceExport').disabled=!preferenceRecords.size;$('preferenceClear').disabled=!preferenceRecords.size}\nfunction preferencePersist(){if(preferenceReady)parent.postMessage({type:'bc-military-preference-save',records:[...preferenceRecords.values()]},'*')}\nfunction preferenceRestore(records,available){if(preferenceReady)return;preferenceRecords=new Map((Array.isArray(records)?records:[]).filter(r=>r&&typeof r.hash==='string'&&Array.isArray(r.tags)&&typeof r.note==='string').slice(0,2000).map(r=>[r.hash,r]));preferenceReady=true;preferenceRender();$('preferenceStatus').textContent=available?'Feedback is stored in this browser.':'Browser storage unavailable.'}\n$('preferenceSave').onclick=()=>{if(!preferenceReady||!preferenceHash)return;const tags=preferenceTags.map((_,i)=>i).filter(i=>$('prefTag'+i).checked),note=$('preferenceNote').value.trim().slice(0,500);if(!tags.length&&!note){$('preferenceStatus').textContent='Select a detail or write an observation first.';return}if(preferenceRecords.size>=2000&&!preferenceRecords.has(preferenceHash)){$('preferenceStatus').textContent='Profile limit reached. Export or remove entries.';return}preferenceRecords.set(preferenceHash,{hash:preferenceHash,tags,note,video:!!entries[index]?.video});preferencePersist();preferenceRender();$('preferenceStatus').textContent='Feedback saved locally.'};\n$('preferenceRemove').onclick=()=>{if(!preferenceReady||!preferenceHash)return;preferenceRecords.delete(preferenceHash);preferenceHash=null;preferencePersist();preferenceRender()};\n$('preferenceClear').onclick=()=>{if(!preferenceReady||!confirm('Clear your saved media preference profile?'))return;preferenceRecords.clear();preferenceHash=null;preferencePersist();preferenceRender();$('preferenceStatus').textContent='Profile cleared.'};\n$('preferenceExport').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({summary:preferenceSummary(preferenceRecords.values()),records:[...preferenceRecords.values()]},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='military-media-preferences.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};\nlet smokeReady=false,smokeState={enabled:false,active:null,records:[]};\nfunction smokeStats(records,now=Date.now()){const today=new Date(now);today.setHours(0,0,0,0);const week=new Date(today);week.setDate(week.getDate()-6);return {today:records.filter(r=>r.end>=today.getTime()&&r.end<=now).length,week:records.filter(r=>r.end>=week.getTime()&&r.end<=now).length}}\nfunction smokeRender(){const s=smokeState,now=Date.now(),stats=smokeStats(s.records,now);$('smokeEnabled').disabled=!smokeReady;$('smokeEnabled').checked=s.enabled;$('smokeBody').hidden=!s.enabled;$('smokeStart').disabled=!smokeReady||!s.enabled||s.active!==null;$('smokeEnd').disabled=!smokeReady||!s.enabled||s.active===null;$('smokeCancel').disabled=$('smokeEnd').disabled;$('smokeUndo').disabled=!smokeReady||!s.records.length;$('smokeClear').disabled=!smokeReady||(!s.records.length&&s.active===null);$('smokeTotals').textContent='Today: '+stats.today+' · Last 7 calendar days: '+stats.week;$('smokeStatus').textContent=s.active!==null?'Unfinished log entry · '+new Date(s.active).toLocaleString():s.records.length?'Last logged finish: '+new Date(s.records[s.records.length-1].end).toLocaleString():'No entries logged.';$('smokeHistory').replaceChildren(...s.records.slice(-30).reverse().map(r=>{const li=document.createElement('li');li.textContent=new Date(r.start).toLocaleString()+' – '+new Date(r.end).toLocaleTimeString();return li}))}\nfunction smokeSave(){if(smokeReady)parent.postMessage({type:'bc-military-smoke-save',state:smokeState},'*');smokeRender()}\nfunction smokeRestore(s,available){if(smokeReady)return;if(s&&typeof s.enabled==='boolean'&&Array.isArray(s.records)){smokeState={enabled:s.enabled,active:Number.isFinite(s.active)?s.active:null,records:s.records.slice(-10000)}}smokeReady=true;$('smokeSaveStatus').textContent=available?'Stored in this browser only.':'Local storage unavailable; history may not be retained.';smokeRender()}\n$('smokeEnabled').onchange=()=>{if(!smokeReady)return;smokeState.enabled=$('smokeEnabled').checked;smokeSave()};\n$('smokeStart').onclick=()=>{if(!smokeReady||!smokeState.enabled||smokeState.active!==null)return;smokeState.active=Date.now();smokeSave()};\n$('smokeEnd').onclick=()=>{if(!smokeReady||!smokeState.enabled||smokeState.active===null)return;const end=Date.now();smokeState.records.push({start:Math.min(smokeState.active,end),end});smokeState.records=smokeState.records.slice(-10000);smokeState.active=null;smokeSave()};\n$('smokeCancel').onclick=()=>{if(!smokeReady)return;smokeState.active=null;smokeSave()};\n$('smokeUndo').onclick=()=>{if(!smokeReady)return;smokeState.records.pop();smokeSave()};\n$('smokeClear').onclick=()=>{if(!smokeReady||!confirm('Clear the smoking log from this browser?'))return;smokeState.records=[];smokeState.active=null;smokeSave()};\nsetInterval(()=>{if(smokeReady&&smokeState.enabled)smokeRender()},60000);\nparent.postMessage({type:'bc-military-clock-load'},'*');setTimeout(()=>{if(!clockReady)$('clockStatus').textContent='Unable to restore timer. Reopen the app to retry.'},5000);\nconst questions=[['Which U.S. service uses the rank title Sergeant Major of the Marine Corps?',['Marine Corps','Navy','Air Force'],0],['What is an insignia?',['A vehicle designation','A badge or marking indicating identity or rank','A boot material'],1],['Which U.S. service operates primarily in the maritime domain?',['Army','Space Force','Navy'],2],['Which term describes a pattern designed to reduce visual detection?',['Camouflage','Epaulette','Chevron'],0],['What is the best way to verify an unfamiliar uniform?',['Guess from color','Check insignia and reliable references','Assume the country from the wearer'],1]];\nfunction quiz(){answered=false;const a=questions[q];$('question').textContent=a[0];$('feedback').textContent='';$('answers').replaceChildren(...a[1].map((t,i)=>{const b=document.createElement('button');b.textContent=t;b.onclick=()=>{if(answered)return;answered=true;attempts++;if(i===a[2])correct++;$('score').textContent=correct+' / '+attempts;$('feedback').textContent=i===a[2]?'Correct.':'Correct answer: '+a[1][a[2]];for(const n of $('answers').children)n.disabled=true};return b}))}$('nextQuestion').onclick=()=>{q=(q+1)%questions.length;quiz()};\nfunction renderHistory(){$('history').replaceChildren(...(records.length?records.map(r=>r.duration+' · '+r.itemsViewed+' media items · '+r.correct+'/'+r.attempts+' correct · '+new Date(r.finished).toLocaleString()):['No completed sessions.']).map(t=>{const li=document.createElement('li');li.textContent=t;return li}))}$('reset').onclick=()=>{records=[];renderHistory()};$('export').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(records,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='military-training-records.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};document.addEventListener('visibilitychange',()=>{if(focusResume){focusLast=performance.now();focusCarry=0;}if(clockReady)saveClock()});window.addEventListener('pagehide',()=>{saveQueue();if(clockReady){tick();if(focusResume&&remaining>0&&!completed)deadline=Date.now()+remaining;focusResume=false;focusLast=null;focusCarry=0;saveClock()}release()});quiz();tick();show();renderCollection()})();\n</script></body></html>";}const libraryAbort=new AbortController();let pickerOpen=false,syncBusy=false,syncer=null;const libraryAlive=()=>!libraryAbort.signal.aborted&&trainingAllowed()&&!workspaceLock?.isLocked()&&windows.get(id)===r&&frame.isConnected&&!r.el.hidden;const reply=(data)=>{if(libraryAlive())frame.contentWindow?.postMessage(data,'*')};const clockUid=storeProfile,clockKey='bc.military.session.v1.'+clockUid,queueKey='bc.military.queue.v1.'+clockUid,smokeKey='bc.military.smoke.v1.'+clockUid,preferenceKey='bc.military.preferences.v1.'+clockUid;const libraryMessage=async e=>{if(e.source!==frame.contentWindow||e.origin!=='null')return;const clockAllowed=!!clockUid&&clockUid===storeProfile&&!libraryAbort.signal.aborted&&trainingAllowed()&&!workspaceLock?.isLocked()&&windows.get(id)===r&&frame.isConnected;if(e.data?.type==='bc-military-clock-load'&&clockAllowed){let state=null,queue=null,available=true;try{state=JSON.parse(localStorage.getItem(clockKey)||'null');queue=JSON.parse(localStorage.getItem(queueKey)||'null')}catch{available=false}let smoke=null,smokeAvailable=true;try{smoke=JSON.parse(localStorage.getItem(smokeKey)||'null')}catch{smokeAvailable=false}let preferences=null,preferenceAvailable=true;try{preferences=JSON.parse(localStorage.getItem(preferenceKey)||'null')}catch{preferenceAvailable=false}frame.contentWindow?.postMessage({type:'bc-military-clock-state',state,queue,available,smoke,smokeAvailable,preferences,preferenceAvailable},'*');return}if(e.data?.type==='bc-military-preference-save'&&clockAllowed){const rs=e.data.records;let available=true;if(Array.isArray(rs)&&rs.length<=2000&&rs.every(r=>r&&typeof r.hash==='string'&&/^\d+:[a-f0-9]{64}$/.test(r.hash)&&Array.isArray(r.tags)&&r.tags.length<=8&&r.tags.every(t=>Number.isInteger(t)&&t>=0&&t<8)&&typeof r.note==='string'&&r.note.length<=500&&typeof r.video==='boolean')){try{localStorage.setItem(preferenceKey,JSON.stringify(rs.map(r=>({hash:r.hash,tags:[...new Set(r.tags)],note:r.note,video:r.video}))))}catch{available=false}}else available=false;frame.contentWindow?.postMessage({type:'bc-military-preference-save-result',available},'*');return}if(e.data?.type==='bc-military-smoke-save'&&clockAllowed){const s=e.data.state,now=Date.now(),valid=t=>Number.isFinite(t)&&t>0&&t<=now+5000;let available=true;if(s&&typeof s.enabled==='boolean'&&(s.active===null||valid(s.active))&&Array.isArray(s.records)&&s.records.length<=10000&&s.records.every(x=>x&&valid(x.start)&&valid(x.end)&&x.start<=x.end)){try{localStorage.setItem(smokeKey,JSON.stringify({enabled:s.enabled,active:s.active,records:s.records.map(x=>({start:x.start,end:x.end}))}))}catch{available=false}}else available=false;frame.contentWindow?.postMessage({type:'bc-military-smoke-save-result',available},'*');return}if(e.data?.type==='bc-military-queue-save'&&clockAllowed){const s=e.data.state,now=Date.now(),valid=k=>typeof k==='string'&&/^\d+:[a-f0-9]{64}$/.test(k);if(s&&(s.lastHash===null||valid(s.lastHash))&&(s.firstHash==null||valid(s.firstHash))&&Array.isArray(s.cooldowns)&&s.cooldowns.length<=10000&&s.cooldowns.every(x=>Array.isArray(x)&&valid(x[0])&&Number.isFinite(x[1])&&x[1]<=now+3605000)){try{localStorage.setItem(queueKey,JSON.stringify({lastHash:s.lastHash,firstHash:s.firstHash||null,cooldowns:s.cooldowns.filter(x=>x[1]>now)}))}catch{}}return}if(e.data?.type==='bc-military-clock-save'&&clockAllowed){const s=e.data.state;let available=true;if(s&&Number.isFinite(s.remaining)&&s.remaining>=0&&s.remaining<=86400000&&(s.deadline===null||Number.isFinite(s.deadline)&&s.deadline<=Date.now()+86400000+5000)&&typeof s.completed==='boolean'&&Number.isFinite(s.budget)&&s.budget>=s.remaining&&s.budget<=86400000*10001&&Array.isArray(s.credited)&&s.credited.length<=10000&&s.credited.every(k=>typeof k==='string'&&/^\d+:[a-f0-9]{64}$/.test(k))){try{localStorage.setItem(clockKey,JSON.stringify({remaining:s.remaining,deadline:s.deadline,completed:s.completed,budget:s.budget,credited:s.credited}))}catch{available=false}}else available=false;frame.contentWindow?.postMessage({type:'bc-military-clock-save-result',available},'*');return}if(!libraryAlive())return;if(e.data?.type==='bc-military-sync-ack'){syncer?.ack(e.data.keys);return}if(e.data?.type==='bc-military-sync'){if(syncBusy||pickerOpen){reply({type:'bc-military-sync-result',items:[],error:'busy; retrying'});return}syncBusy=true;try{const mod=await import('./blackcell-military-inbox.js?v=2');if(!libraryAlive())return;syncer ||= mod.createMilitarySync({client,userId:storeProfile,alive:libraryAlive});reply({type:'bc-military-sync-result',...await syncer.next()})}catch{reply({type:'bc-military-sync-result',items:[],error:'private storage unavailable; retrying'})}finally{syncBusy=false}return}if(!['bc-military-library-open','bc-military-inbox-open'].includes(e.data?.type)||pickerOpen||syncBusy)return;if(document.querySelector('.bc-pm-picker')){reply({type:'bc-military-library-close',error:'Close the existing Photos picker first.'});return}pickerOpen=true;try{if(e.data.type==='bc-military-inbox-open'){const mod=await import('./blackcell-military-inbox.js?v=2');if(!libraryAlive()){pickerOpen=false;return}await mod.chooseMilitaryUploads({client,userId:storeProfile,alive:libraryAlive,signal:libraryAbort.signal,onSelect:(files,failed)=>{reply({type:'bc-military-library-files',files,failed})}});pickerOpen=false;reply({type:'bc-military-library-close'});return}const mod=await import('./blackcell-private-media.js?v=20261130-military-picker1');if(!libraryAlive()){pickerOpen=false;return}await mod.choosePrivateMedia({client,userId:storeProfile,max:20,actionLabel:'Add to Military MAN Training',signal:libraryAbort.signal,onClose:()=>{pickerOpen=false;reply({type:'bc-military-library-close'})},onSelect:files=>{pickerOpen=false;reply({type:'bc-military-library-files',files})}})}catch{pickerOpen=false;reply({type:'bc-military-library-close',error:'Private library could not be opened.'})}};window.addEventListener('message',libraryMessage);r.cleanup=()=>{libraryAbort.abort();window.removeEventListener('message',libraryMessage);frame.srcdoc='';frame.remove()};}
 else if(id==='trainingground'){external.hidden=true;w.classList.add('is-max');const frame=document.createElement('iframe');frame.title='Male Training Ground';frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('allow','fullscreen');frame.setAttribute('allowfullscreen','');frame.style.cssText='display:block;width:100%;height:100%;border:0';const page="<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src blob:; img-src blob: data:; connect-src 'none'; form-action 'none'; base-uri 'none'\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><meta name=\"robots\" content=\"noindex,nofollow\"><meta name=\"theme-color\" content=\"#080809\"><title>BLACKCELL | Male Training Ground</title>\n<style>\n:root{color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,\"Segoe UI\",sans-serif;background:#080809;color:#f5f5f7;--muted:#a4a4ac;--edge:#ffffff1a;--red:#e94d60}*{box-sizing:border-box}body{margin:0;min-height:100dvh;background:radial-gradient(ellipse at 90% 0,#3a101923,transparent 60%),#080809}button,input,select{font:inherit;color:inherit}button,select{background:#202024;border:1px solid #ffffff26;border-radius:10px;padding:11px 15px;min-height:44px}button{cursor:pointer;font-weight:600}button:disabled{opacity:.4;cursor:default}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #ff8190;outline-offset:3px}.primary{background:#98293b;border-color:#ce4d61}.danger{color:#ff9baa}header{display:flex;align-items:center;gap:14px;justify-content:space-between;padding:18px clamp(16px,4vw,48px);border-bottom:1px solid var(--edge);background:#101012c9}.brand{display:flex;align-items:center;gap:12px}.mark{display:grid;place-items:center;width:40px;height:40px;border:1px solid #a34553;border-radius:11px;font-weight:800;color:#ff6577}.label{font-size:10px;letter-spacing:.17em;color:var(--muted);font-weight:650}.brand b{font-size:12px;letter-spacing:.15em}.tag{font-size:10px;letter-spacing:.12em;color:#e6a1ab}main{max-width:1440px;margin:auto;padding:clamp(16px,3vw,40px)}h1{font-size:clamp(30px,4vw,52px);letter-spacing:-.055em;margin:10px 0 5px}h2{font-size:19px;margin:0 0 12px}p{line-height:1.5;color:var(--muted);font-size:14px}section{min-width:0}.layout{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(280px,1fr);gap:16px;margin-top:22px}.panel{background:linear-gradient(150deg,#18181b,#101012);border:1px solid var(--edge);border-radius:18px;padding:20px;box-shadow:0 12px 45px #0005}.video{position:relative;background:#030304;border:1px solid var(--edge);border-radius:12px;overflow:hidden;aspect-ratio:16/9;display:grid;place-items:center}.video video{width:100%;height:100%;position:absolute;inset:0;object-fit:contain}.empty{text-align:center;max-width:280px;padding:18px}.empty strong{font-size:30px;color:#a3a3ae}.row{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin-top:12px}.timer{font-size:clamp(44px,6vw,76px);font-variant-numeric:tabular-nums;letter-spacing:-.05em;font-weight:650;color:#ff6376;margin:14px 0}.track{height:5px;background:#35353a;border-radius:20px;overflow:hidden}.track i{display:block;width:0;height:100%;background:var(--red)}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}.metric{padding:14px;background:#111114;border:1px solid var(--edge);border-radius:13px}.metric b{display:block;font-variant-numeric:tabular-nums;font-size:clamp(18px,3vw,28px);margin-top:7px}.settings{display:grid;gap:12px;margin-top:16px}.settings label{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13px}.settings select{max-width:50%}.notice{font-size:12px;color:#b7b7c0;line-height:1.6;border-top:1px solid var(--edge);margin-top:18px;padding-top:13px}.status{min-height:24px;font-size:13px;color:#f3b3be}.history{margin-top:16px}.history ul{list-style:none;padding:0;margin:0}.history li{padding:10px 0;border-bottom:1px solid var(--edge);font-size:13px;color:#ccc}.gate{max-width:520px;margin:8vh auto}.gate label{display:flex;align-items:flex-start;gap:10px;font-size:14px;line-height:1.5;margin:22px 0}.gate input{width:20px;height:20px;flex:none}.filelabel{display:inline-flex;align-items:center;min-height:44px;padding:11px 15px;background:#202024;border:1px solid #ffffff26;border-radius:10px;cursor:pointer}.filelabel:focus-within{outline:2px solid #ff8190}.filelabel input{position:absolute;opacity:0;width:1px;height:1px} [hidden]{display:none!important}@media(max-width:780px){.layout{grid-template-columns:1fr}.stats{grid-template-columns:repeat(2,1fr)}.panel{padding:15px}.timer{font-size:56px}}@media(max-width:400px){.stats{grid-template-columns:1fr 1fr}.tag{font-size:9px}.brand b{font-size:10px}}\n\n/* Theater view: video first, controls and settings below. */\nmain{max-width:none;width:100%;padding:12px clamp(10px,2vw,28px) 28px}header{padding:10px clamp(12px,2vw,28px)}#app>nav{display:none}#app>h1{font-size:clamp(24px,3vw,36px);margin:4px 0}#app>p{margin:4px 0 12px}#app>.label{font-size:9px}.gate{max-width:520px}.panel{min-width:0}\n.layout{grid-template-columns:minmax(0,1fr);gap:14px;margin-top:12px}.layout>section:first-child{padding:0 0 12px;background:transparent;border:0;box-shadow:none}.layout>section:first-child>.label,.layout>section:first-child>h2{display:none}.video{width:100%;height:clamp(260px,66vh,900px);aspect-ratio:auto;border-radius:8px;background:#000}.video video{object-fit:contain}.layout>section:nth-child(2){display:block}.stats{margin:10px 0 0}@media(max-height:480px){.video{height:65vh;min-height:150px}}\n\n#visualOverlay{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:center;padding:0 5% 9%;z-index:2;pointer-events:none;text-align:center}#visualOverlay[data-position=\"center\"]{align-items:center;padding:5%}#visualCaption{font-size:clamp(19px,4vw,52px);font-weight:650;text-shadow:0 2px 5px #000,0 0 12px #000;line-height:1.2;max-width:95%}.video:fullscreen{height:100%;width:100%;border:0;border-radius:0;max-height:none}.captionSettings{margin-top:16px}.captionSettings details{margin-top:18px}.captionSettings summary{cursor:pointer;color:#ddd;font-size:14px}.cue{display:grid;grid-template-columns:1fr 1fr 2fr auto;gap:8px;align-items:end;padding:10px 0;border-bottom:1px solid var(--edge)}.cue label{display:grid;gap:5px;font-size:12px}.cue input,.cue select{width:100%;min-width:0}.cue input{font:inherit;color:inherit;background:#202024;border:1px solid var(--edge);border-radius:10px;padding:10px;min-height:44px}@media(max-width:650px){.cue{grid-template-columns:1fr 1fr}}\n\n/* Screenshot-matched watch layout: 71% player and 29% session column. */\nbody:has(#app:not([hidden]))>header{display:none}\nbody:has(#app:not([hidden])) main{padding:2px 14px 24px 2px}\n#app .layout{display:grid;grid-template-columns:minmax(0, 2.53fr) minmax(0,1fr);gap:16px;align-items:start;margin:0}\n#app .training-main{padding:0;background:none;border:0;box-shadow:none;min-width:0}\n#app .training-sidebar{min-width:0;align-self:start;padding:clamp(12px,1.2vw,22px)}\n#app .video{width:100%;height:auto;min-height:0;max-height:none;aspect-ratio:16 / 9;border-radius:10px;background:#000}\n#app .video video{object-fit:contain}\n#app .video:fullscreen{width:100%;height:100%;aspect-ratio:auto;border-radius:0}\n#app .training-sidebar .timer{font-size:clamp(32px,3.2vw,64px)}\n#app .training-sidebar .settings label{display:grid;gap:6px}\n#app .training-sidebar select{width:100%;max-width:100%}\n#app .captionSettings,#app .history{max-width:100%}\n@media(max-width:760px){#app .layout{grid-template-columns:minmax(0,1fr);gap:12px}body:has(#app:not([hidden])) main{padding:2px 8px 18px}}\n</style></head><body>\n<header><div class=\"brand\"><div class=\"mark\" aria-hidden=\"true\">B</div><div><b>BLACKCELL CORPORATION</b><div class=\"label\">INDEPENDENT APPLICATION</div></div></div><span class=\"tag\">LOCAL PREVIEW · 18+</span></header>\n<main><section class=\"panel gate\" id=\"gate\"><div class=\"label\">PRIVATE SESSION</div><h1>Male Training Ground</h1><p>Local media and session timer. No files are uploaded. This preview is not an authenticated BLACKCELL service.</p><label><input type=\"checkbox\" id=\"adult\">I am at least 18 years old and will only use media that I am authorized to view.</label><button id=\"enter\" class=\"primary\" disabled>Open preview</button></section>\n<div id=\"app\" hidden>\n<div class=\"layout\"><section class=\"panel training-main\"><div class=\"label\">01 / LOCAL MEDIA</div><h2>Media player</h2><div class=\"video\" id=\"stage\"><div id=\"empty\" class=\"empty\"><strong aria-hidden=\"true\">▷</strong><p>Select a local video to begin. Nothing leaves this device.</p></div><video id=\"video\" controls playsinline preload=\"metadata\" hidden></video><div id=\"visualOverlay\" data-position=\"bottom\" hidden><span id=\"visualCaption\"></span></div></div><div class=\"row\"><label class=\"filelabel\">Choose video<input id=\"file\" type=\"file\" accept=\"video/*\"></label><button id=\"unload\" disabled>Remove video</button><button id=\"captionsToggle\" aria-pressed=\"true\">Visual captions: On</button><button id=\"demoCaptions\">Preview captions</button><button id=\"theaterFull\">Full screen</button></div><p id=\"fileStatus\" class=\"status\" role=\"status\"></p><div class=\"stats\"><div class=\"metric\"><span class=\"label\">WATCH TIME</span><b id=\"watched\">00:00</b></div><div class=\"metric\"><span class=\"label\">SESSION MEDIA</span><b id=\"count\">0</b></div><div class=\"metric\"><span class=\"label\">TIME LIMIT</span><b id=\"limit\">15 min</b></div></div></section>\n<section class=\"panel training-sidebar\"><div class=\"label\">02 / SESSION CLOCK</div><h2>Edge Timer</h2><div class=\"timer\" id=\"clock\" aria-label=\"Timer\">00:00:00</div><div class=\"track\" aria-hidden=\"true\"><i id=\"bar\"></i></div><p id=\"timerNote\">Available time increases with actual playback, up to your chosen timer limit.</p><div class=\"row\"><button id=\"start\" class=\"primary\">Start</button><button id=\"pause\" disabled>Pause</button><button id=\"stop\" class=\"danger\">Stop / reset</button></div><div class=\"settings\"><label>Maximum timer duration<select id=\"duration\"><option value=\"60\">1 minute</option><option value=\"180\">3 minutes</option><option value=\"300\" selected>5 minutes</option><option value=\"600\">10 minutes</option><option value=\"900\">15 minutes</option></select></label><label>Viewing reminder<select id=\"cap\"><option value=\"300\">5 minutes</option><option value=\"600\">10 minutes</option><option value=\"900\" selected>15 minutes</option><option value=\"1800\">30 minutes</option></select></label></div><p class=\"notice\">Each five seconds of active playback adds one second of available timer time, up to your chosen maximum. Start the countdown only when you choose. Playback pauses when the viewing limit is reached.</p><p class=\"status\" id=\"status\" role=\"status\"></p></section></div>\n<section class=\"panel captionSettings\"><h2>Visual captions</h2><p>Optional neutral session cues synchronized with the same video.</p><div class=\"settings\"><label>Position<select id=\"captionPosition\"><option value=\"bottom\">Bottom</option><option value=\"center\">Center</option></select></label><label>Size<select id=\"captionSize\"><option value=\".75\">Small</option><option value=\"1\" selected>Standard</option><option value=\"1.25\">Large</option></select></label><label>Color<select id=\"captionColor\"><option value=\"#ffffff\">White</option><option value=\"#ff6275\">BLACKCELL red</option></select></label></div><details><summary>Edit visual cue timeline</summary><div id=\"cues\"></div><div class=\"row\"><button id=\"addCue\">Add cue</button><button id=\"resetCues\">Restore sample cues</button></div><p id=\"cueStatus\" class=\"status\" role=\"status\"></p></details></section><section class=\"panel history\"><div class=\"row\" style=\"justify-content:space-between;margin-top:0\"><h2 style=\"margin:0\">Session summary</h2><button id=\"clear\">Clear session</button></div><p>Temporary records only; nothing is saved after closing or refreshing this page.</p><ul id=\"history\"><li>No completed sessions yet.</li></ul></section><div class=\"row\"><button id=\"exit\">Exit preview</button></div></div></main>\n<script>\n(()=>{\"use strict\";const $=id=>document.getElementById(id),v=$(\"video\");let url=null,watched=0,count=0,remaining=0,earned=0,active=false,last=performance.now(),lastMedia=0,entries=[],limited=false;\nconst fmt=(s,h=false)=>{s=Math.max(0,Math.floor(s));const m=Math.floor(s/60),p=n=>String(n).padStart(2,\"0\");return h?p(Math.floor(m/60))+\":\"+p(m%60)+\":\"+p(s%60):p(m)+\":\"+p(s%60)};\nfunction record(message){entries.unshift(message);entries=entries.slice(0,20);$(\"history\").replaceChildren(...entries.map(x=>{const li=document.createElement(\"li\");li.textContent=x;return li}));}\nfunction render(){const cap=Number($(\"cap\").value),duration=Number($(\"duration\").value);$(\"watched\").textContent=fmt(watched);$(\"count\").textContent=count;$(\"limit\").textContent=cap/60+\" min\";const available=remaining>0?remaining:Math.min(earned,duration);$(\"clock\").textContent=fmt(Math.floor(available),true);$(\"bar\").style.width=Math.min(100,available/duration*100)+\"%\";$(\"start\").disabled=active||available<1;$(\"pause\").disabled=!active;$(\"duration\").disabled=active||remaining>0;}\nfunction tick(){const now=performance.now(),dt=Math.min(2,Math.max(0,(now-last)/1000));last=now;if(active){remaining=Math.max(0,remaining-dt);if(!remaining){active=false;record(\"Timer completed\");$(\"status\").textContent=\"Timer complete. You may end the session.\";}}if(url&&!document.hidden&&!v.paused&&!v.seeking&&!v.ended&&v.readyState>=2){const delta=v.currentTime-lastMedia;if(delta>0&&delta<Math.max(2.5,dt*2.5)){const elapsed=Math.min(dt,delta/Math.max(.25,v.playbackRate));watched+=elapsed;if(!active&&remaining===0)earned=Math.min(Number($(\"duration\").value),earned+elapsed/5);}}lastMedia=v.currentTime||0;if(watched>=Number($(\"cap\").value)&&!limited){limited=true;v.pause();$(\"fileStatus\").textContent=\"Viewing limit reached. Take a break or end the session.\"; }render();}\nsetInterval(tick,250);\n$(\"adult\").onchange=()=>{$(\"enter\").disabled=!$(\"adult\").checked};$(\"enter\").onclick=()=>{if(!$(\"adult\").checked)return;$(\"gate\").hidden=true;$(\"app\").hidden=false;render();};\nfunction remove(){v.pause();v.removeAttribute(\"src\");v.load();if(url)URL.revokeObjectURL(url);url=null;v.hidden=true;$(\"empty\").hidden=false;$(\"unload\").disabled=true;$(\"file\").value=\"\";lastMedia=0;}\n$(\"file\").onchange=()=>{const f=$(\"file\").files[0];if(!f)return;remove();if(!f.type.startsWith(\"video/\")){$(\"fileStatus\").textContent=\"Select a supported video file.\";return;}url=URL.createObjectURL(f);v.src=url;v.hidden=false;$(\"empty\").hidden=true;$(\"unload\").disabled=false;count++;$(\"fileStatus\").textContent=\"Local video ready.\";render();};\nv.addEventListener(\"play\",()=>{lastMedia=v.currentTime;if(limited||watched>=Number($(\"cap\").value)){v.pause();$(\"fileStatus\").textContent=\"Viewing limit reached.\";}});v.addEventListener(\"seeking\",()=>{lastMedia=v.currentTime});v.addEventListener(\"error\",()=>{if(url)$(\"fileStatus\").textContent=\"This video format cannot be played by your browser.\";});$(\"unload\").onclick=()=>{remove();$(\"fileStatus\").textContent=\"Video removed.\";};\n$(\"start\").onclick=()=>{if(!remaining){remaining=Math.floor(Math.min(earned,Number($(\"duration\").value)));if(!remaining)return;earned=0;}active=true;last=performance.now();$(\"status\").textContent=\"Timer running.\";render();};$(\"pause\").onclick=()=>{active=false;$(\"status\").textContent=\"Timer paused.\";render();};$(\"stop\").onclick=()=>{if(remaining||active)record(\"Timer stopped by user\");active=false;remaining=0;earned=0;$(\"status\").textContent=\"Timer reset.\";render();};\n$(\"duration\").onchange=()=>{earned=Math.min(earned,Number($(\"duration\").value));render();};$(\"cap\").onchange=()=>{limited=watched>=Number($(\"cap\").value);if(limited)v.pause();render();};document.addEventListener(\"visibilitychange\",()=>{lastMedia=v.currentTime;if(document.hidden){v.pause();active=false;$(\"status\").textContent=\"Session paused while away.\";render();}});\nfunction clear(){remove();watched=0;count=0;remaining=0;earned=0;active=false;limited=false;entries=[];$(\"history\").replaceChildren(Object.assign(document.createElement(\"li\"),{textContent:\"No completed sessions yet.\"}));$(\"status\").textContent=\"Session cleared.\";$(\"fileStatus\").textContent=\"\";render();}\n$(\"clear\").onclick=clear;$(\"exit\").onclick=()=>{clear();$(\"adult\").checked=false;$(\"enter\").disabled=true;$(\"app\").hidden=true;$(\"gate\").hidden=false;};window.addEventListener(\"pagehide\",()=>{if(url)URL.revokeObjectURL(url);});render();})();\n</script><script>\n(()=>{\"use strict\";const $=id=>document.getElementById(id),v=$(\"video\"),stage=$(\"stage\"),choices=[\"SESSION INITIALIZED\",\"STAND BY\",\"MEDIA PLAYING\",\"REST PERIOD\",\"SESSION COMPLETE\"];const sample=()=>[{start:0,end:3,text:choices[0]},{start:3,end:6,text:choices[1]},{start:6,end:12,text:choices[2]},{start:12,end:15,text:choices[3]},{start:15,end:18,text:choices[4]}];let cues=sample(),enabled=true,demo=false,frame=0,start=0;\nfunction render(t=v.currentTime||0){const cue=cues.filter(c=>t>=c.start&&t<c.end).sort((a,b)=>b.start-a.start)[0];$(\"visualCaption\").textContent=cue?.text||\"\";$(\"visualOverlay\").hidden=!(enabled&&cue&&(demo||(!v.hidden&&v.hasAttribute(\"src\"))));}\nfunction endDemo(){demo=false;cancelAnimationFrame(frame);frame=0;$(\"demoCaptions\").textContent=\"Preview captions\";render();}\nfunction demoTick(now){if(!demo)return;const t=(now-start)/1000;if(t>=Math.max(0,...cues.map(c=>c.end))){endDemo();return;}render(t);frame=requestAnimationFrame(demoTick);}\nfunction draw(){const holder=$(\"cues\");holder.replaceChildren();cues.forEach((c,i)=>{const row=document.createElement(\"div\");row.className=\"cue\";function num(key,label){const l=document.createElement(\"label\"),n=document.createElement(\"input\");l.textContent=label;n.type=\"number\";n.min=\"0\";n.max=\"86400\";n.step=\".1\";n.value=c[key];n.onchange=()=>{const x=Number(n.value);if(!n.value.trim()||!Number.isFinite(x)||x<0||x>86400||(key===\"start\"&&x>=c.end)||(key===\"end\"&&x<=c.start)){n.value=c[key];$(\"cueStatus\").textContent=\"End time must be greater than start time.\";return;}c[key]=x;$(\"cueStatus\").textContent=\"Timeline updated.\";render();};l.append(n);return l;}const label=document.createElement(\"label\"),sel=document.createElement(\"select\");label.textContent=\"Caption\";for(const t of choices){const opt=document.createElement(\"option\");opt.value=t;opt.textContent=t;sel.append(opt);}sel.value=c.text;sel.onchange=()=>{c.text=sel.value;render();};label.append(sel);const del=document.createElement(\"button\");del.textContent=\"Remove\";del.onclick=()=>{cues.splice(i,1);draw();render()};row.append(num(\"start\",\"Start (seconds)\"),num(\"end\",\"End (seconds)\"),label,del);holder.append(row);});}\n$(\"captionsToggle\").onclick=()=>{enabled=!enabled;$(\"captionsToggle\").setAttribute(\"aria-pressed\",String(enabled));$(\"captionsToggle\").textContent=\"Visual captions: \"+(enabled?\"On\":\"Off\");render();};\n$(\"demoCaptions\").onclick=()=>{if(demo){endDemo();return;}if(!cues.length)return;v.pause();demo=true;start=performance.now();$(\"demoCaptions\").textContent=\"End caption preview\";render(0);frame=requestAnimationFrame(demoTick);};\n$(\"captionPosition\").onchange=()=>{$(\"visualOverlay\").dataset.position=$(\"captionPosition\").value};$(\"captionSize\").onchange=()=>{const n=Number($(\"captionSize\").value);$(\"visualCaption\").style.fontSize=\"clamp(\"+19*n+\"px,\"+4*n+\"vw,\"+52*n+\"px)\"};$(\"captionColor\").onchange=()=>{$(\"visualCaption\").style.color=$(\"captionColor\").value};$(\"addCue\").onclick=()=>{if(cues.length>=100)return;const s=Math.max(0,...cues.map(c=>c.end));if(s>=86400)return;cues.push({start:s,end:Math.min(86400,s+3),text:choices[1]});draw();render()};$(\"resetCues\").onclick=()=>{cues=sample();draw();render()};$(\"theaterFull\").onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(stage.requestFullscreen)await stage.requestFullscreen();else $(\"cueStatus\").textContent=\"Full-screen overlays are not available in this browser.\";}catch{$(\"cueStatus\").textContent=\"Full screen unavailable.\";}};for(const event of [\"timeupdate\",\"loadedmetadata\",\"seeked\",\"emptied\",\"ended\"])v.addEventListener(event,()=>{if(!demo)render()});v.addEventListener(\"play\",endDemo);for(const id of [\"file\",\"unload\",\"clear\",\"exit\"])$(id).addEventListener(id===\"file\"?\"change\":\"click\",endDemo);document.addEventListener(\"visibilitychange\",()=>{if(document.hidden)endDemo()});draw();render();})();\n</script></body></html>";if(trainingAllowed()&&!workspaceLock?.isLocked()){content.append(frame);frame.srcdoc=page;}r.cleanup=()=>{frame.srcdoc='';frame.remove()};}
 else if(id==='personalphotos'){external.hidden=true;const msg=document.createElement('p');msg.textContent='Loading private Photos…';content.append(msg);(personalPhotosModule??=import('./blackcell-private-media.js?v=20261212-context-menus1')).then(module=>{if(windows.get(id)!==r)return;content.replaceChildren();const app=module.mountPrivatePhotos(content,{client,userId:storeProfile,preview,alive:()=>windows.get(id)===r&&(active||preview),onBusy:busy=>{r.filesBusy=busy;if(busy&&!r.release){try{r.release=window.top.BLACKCELL_LIVE_UPDATE?.hold('Private Photos operation',window)}catch(_){}}else if(!busy){r.release?.();r.release=null}}});r.menuCommands=app.menuCommands;r.cleanup=()=>app.dispose();}).catch(()=>{personalPhotosModule=null;if(windows.get(id)===r){content.replaceChildren(msg);msg.textContent='Photos could not load. Reopen to try again.'}});}
 else if(id==='files'){external.hidden=true;const msg=document.createElement('p');msg.textContent='Opening private drive…';msg.style.padding='20px';content.append(msg);(filesModule??=import('./blackcell-files.js?v=20261212-context-menus1')).then(module=>{if(windows.get(id)!==r)return;content.replaceChildren();const app=module.mountFiles(content,{client,userId:storeProfile,preview,initialState:r.fileState,onState:state=>{r.fileState=state;saveWorkspace()},onPin:pinFolder,onFolderRename:(from,to)=>{if(!pinAllowed())return;const mapped=folderPins.map(p=>from.every((part,i)=>p[i]===part)?[...to,...p.slice(from.length)]:p);if(JSON.stringify(mapped)!==JSON.stringify(folderPins))saveFolderPins(mapped.filter((p,i,all)=>all.findIndex(q=>JSON.stringify(q)===JSON.stringify(p))===i));},onFolderDrag:beginFolderDrag,onFolderDragEnd:endFolderDrag,onOpenPhotos:()=>showApp('personalphotos'),alive:()=>windows.get(id)===r&&(active||preview),onBusy:busy=>{r.filesBusy=busy;if(busy&&!r.release){try{r.release=window.top.BLACKCELL_LIVE_UPDATE?.hold('BLACKCELL Files transfer',window)}catch(_){}}else if(!busy){r.release?.();r.release=null}}});r.openFolder=app.openFolder;r.menuCommands=app.menuCommands;r.cleanup=()=>app.dispose();}).catch(()=>{filesModule=null;if(windows.get(id)===r){content.replaceChildren(msg);msg.textContent='Files could not load. Reopen to try again.'}});}
 else if(id==='settings'){external.hidden=true;const msg=document.createElement('p');msg.textContent='Opening Settings…';msg.style.padding='20px';content.append(msg);(settingsModule??=import('./blackcell-os-settings.js?v=20261212-ambient-clock1')).then(module=>{if(windows.get(id)!==r)return;content.replaceChildren();const app=module.mountSettings(content,{client,preview,isOwner:()=>!preview&&owner&&contextAllowed(),openAdmin:()=>{if(!preview&&owner&&contextAllowed())showApp('administration')},alive:()=>windows.get(id)===r&&(active||preview),initialSection:r.settingsSection,onSection:section=>{r.settingsSection=section;saveWorkspace()},account:()=>({name:$('memberName').textContent,username:$('memberUser').textContent,access:$('accessLabel').textContent,clearance:$('clearance').textContent}),catalog:()=>preview?[...document.querySelectorAll('.app[data-app]')].filter(t=>!['store','settings'].includes(t.dataset.app)&&!t.hidden).map(t=>({id:t.dataset.app,title:t.dataset.title,installed:true})):storeCatalog(),preferences:()=>({...desktopPrefs}),setPreference:setDesktopPref,clockWidgetVisible:()=>unifiedHome.widgets.some(w=>w.id==='clock'),setClockWidgetVisible,ambientPosition,setAmbientPosition,wallpaper:wallpaperManager,lock:()=>lockWorkspace(),logOff:()=>lockWorkspace('logoff'),restart:restartWorkspace,openOrStore:openAppOrStore,openStore:openStoreSection,signOut:()=>void signOut()});r.selectSettings=app.select;r.refreshSettings=app.refresh;r.cleanup=app.dispose;}).catch(()=>{settingsModule=null;if(windows.get(id)===r){content.replaceChildren(msg);msg.textContent='Settings could not load. Reopen to retry.'}});}
 else if(id==='store'){external.hidden=true;const message=document.createElement('p');message.textContent='Opening App Store…';message.style.padding='20px';content.append(message);(storeModule??=import('./blackcell-app-store.js?v=20261211-consolidated-catalog2')).then(module=>{if(windows.get(id)!==r)return;content.replaceChildren();const store=module.mountStore(content,{catalog:storeCatalog,worldCatalog:()=>[],reauthorize:()=>{window.open(new URL('login.html',location.href).href,'_blank','noopener')},refreshCatalog:async()=>{if(preview)return {ok:false,error:'Sign in to refresh approved applications.'};const result=await storeRequest('catalog');return result},checkRelease:()=>{if(!r.storeBusy)showApp('settings',{section:'updates'})},install:installApp,removeAll:removeAllApps,open:showApp,info:storeInfo,setRule:setStoreRule,initialState:r.storeState,onState:state=>{r.storeState=state;saveWorkspace()},onBusy:busy=>{r.storeBusy=busy;syncStoreUpdateHold();if(!busy&&r.suspended)dispose(r,true)}});r.refreshStore=store.render;r.selectCategory=store.selectCategory;r.cleanup=store.dispose;if(!preview)void storeRequest('catalog').then(()=>{if(windows.get(id)===r)store.render()});}).catch(()=>{storeModule=null;if(windows.get(id)===r){content.replaceChildren(message);message.textContent='App Store could not start. Close this window and try again.'}});}
 else if(id==='browser'){if(!preview)r.release=window.BLACKCELL_LIVE_UPDATE?.hold('BLACKCELL Browser window');const message=document.createElement('p');message.className='os-window-status';message.textContent='Opening BLACKCELL Browser…';message.style.padding='20px';content.append(message);(browserModule??=import('./blackcell-browser.js?v=20261211-device-diagnostics1')).then(module=>{if(windows.get(id)!==r)return;content.replaceChildren();module.mountBrowser(content,r,external,activity,{client,toggleFullscreen:()=>fullscreenWindow(id),allowed:!preview&&active&&!leaving&&Number(storeLevel)>=1&&Number(storeLevel)<=7})}).catch(()=>{browserModule=null;if(windows.get(id)===r)message.textContent='Browser could not load. Close this window and try again.'});}
 else if(preview){const demo=document.createElement('div');demo.className='os-demo';const box=document.createElement('div');box.append(tile.querySelector('.app-icon').cloneNode(true));const h=document.createElement('h2');h.textContent=r.title;const p=document.createElement('p');p.textContent=tile.dataset.desc;const status=document.createElement('p');status.textContent='DESIGN PREVIEW · No private account data loaded.';status.className='os-window-status';box.append(h,p,status);demo.append(box);content.append(demo)}
 else{r.release=window.BLACKCELL_LIVE_UPDATE?.hold('BLACKCELL OS application window');const frame=document.createElement('iframe');frame.title=r.title;if(id==='pin'&&touchOS())w.classList.add('is-max');if(id==='photoledger'){if(touchOS())w.classList.add('is-max');frame.id='bcOsPhotoLedgerFrame'}if(id==='administration'){frame.id='bcOsAdministrationFrame';external.hidden=true;external.href='blackcell-administration-app.html';if(touchOS())w.classList.add('is-max');const home=document.createElement('button');home.type='button';home.className='os-admin-home';home.textContent='‹ Administration';home.hidden=true;home.onclick=()=>{r.frameLoading?.begin();frame.src=url.href};r.adminHome=home;bar.insertBefore(home,title)}frame.allow=(baseId==='chat'||id==='photoledger')?'fullscreen; microphone; camera':id==='voicememos'?'fullscreen; microphone':id==='community'?'fullscreen; camera':'fullscreen';frame.setAttribute('allowfullscreen','');r.frame=frame;const loader=appFrameLoading(frame,content,r.title,url,()=>windows.get(id)===r);r.frameLoading=loader;r.cleanup=loader.dispose;
 frame.addEventListener('load',()=>{try{const child=frame.contentDocument;if(!child)return;const childURL=new URL(frame.contentWindow.location.href);if(childURL.protocol==='about:')return;if(childURL.origin!==location.origin){loader.finish();return;}if(liteDevice()){child.documentElement.classList.add('bc-lite-device');if(!child.getElementById('bc-adaptive-lite-style-20261211')){const source=document.getElementById('bc-adaptive-lite-style-20261211');if(source)child.head.append(child.importNode(source,true))}}if(id==='photoledger'&&/\/(?:dashboard|blackcell-administration-app)\.html$/.test(childURL.pathname)){
 // A legacy internal link must never replace the REDLINE application.
 // Recover the last valid REDLINE location, then route the owner to their
 // separate Administration window. Authentication and app locks still apply.
 loader.begin();frame.contentWindow.location.replace(r.redlineLastURL||url.href);
 if(windows.get(id)===r&&!r.el.hidden&&owner&&contextAllowed())returnAdmin();
 return;
}if(id==='photoledger'&&childURL.pathname.endsWith('/private-photo-ledger.html')){
 r.redlineLastURL=childURL.href;
 child.addEventListener('click',event=>{
  const link=event.target?.closest?.('a#backLink,a#ledgerBrand');if(!link||link.hidden||windows.get(id)!==r)return;
  const target=new URL(link.href,childURL.href);
  if(target.origin!==location.origin)return;
  const admin=/\/(?:dashboard|blackcell-administration-app)\.html$/.test(target.pathname),home=/\/blackcell-os\.html$/.test(target.pathname);
  if(!admin&&!home)return;
  event.preventDefault();event.stopImmediatePropagation();
  if(!contextAllowed()||r.el.hidden)return;
  // Leave the live REDLINE room, drafts and current scroll position intact.
  if(admin){if(owner)returnAdmin();else osNotice('Administration requires owner access.')}
  else showDesktop();
 },true);
 child.documentElement.classList.add('bc-admin-workspace-embedded');if(!child.querySelector('link[data-os-ledger-style]')){const sheet=child.createElement('link');sheet.rel='stylesheet';sheet.href='blackcell-admin-workspace-embedded.css?v=3-redline-mobile-parity';sheet.dataset.osLedgerStyle='true';child.head.append(sheet)}}if(id==='administration'){if(childURL.pathname.endsWith('/dashboard.html')){loader.begin();frame.contentWindow.location.replace(url.href);return}if(r.adminHome)r.adminHome.hidden=childURL.pathname.endsWith('/blackcell-administration-app.html')}if(childURL.pathname.endsWith('/blackcell-os.html')||childURL.pathname.endsWith('/blackcell-os-preview.html')){dispose(r,true);return}if(id==='administration'&&childURL.pathname.endsWith('/login.html')){if(active)void recheck();loader.finish();return}for(const event of ['pointerdown','keydown','touchstart','wheel'])child.addEventListener(event,()=>void activity(),{passive:true});loader.finish();}catch(_){loader.finish();}});if(chatPopout||id==='chat'||id==='photoledger')frame.addEventListener('load',()=>{syncChatVisibility();if(chatPopout)chatFrameMessage(r,'blackcell-select-peer',{peerId:r.id.slice(8)})});frame.src=url.href;content.prepend(frame);
 }
 $('desktop').append(w);bindTabletResize(r);if(tabletWindows()&&!w.classList.contains('is-max'))floatTabletWindow(w);if(deferred){applyParkedGeometry(r,deferred);r.chatKeepOnTop=deferred.keepOnTop===true;deferredParkedChats.delete(id);}raise(r);w.addEventListener('pointerdown',event=>{
  if(event.target.closest('.traffic button'))return;
  // Do not rewrite window state and rebuild shell surfaces on every tap.
  // Focus another window once, then leave its controls and gesture intact.
  if(selectedWindow!==r||r.suspended||r.el.hidden)raise(r);
 },true);bar.addEventListener('dblclick',e=>{
  if(!document.documentElement.classList.contains('bc-os-phone')&&!e.target.closest('button,a'))toggleOSWindowSize(r);
 });
 // Desktop titlebar drag: shell-local geometry, no reserved side column.
 // Preserve a reachable titlebar even when most of the window is offscreen.
 let drag=null;
 bar.title='Drag to move · Double-click to maximize or restore';
 const bounded=(value,min,max)=>Math.max(min,Math.min(Math.max(min,max),value));
 const shell=$('desktop');
 function moveDesktopWindow(x,y){
  const rect=shell.getBoundingClientRect(),width=w.offsetWidth,height=w.offsetHeight;
  const menu=shell.querySelector('.topbar'),menuHeight=menu?.getBoundingClientRect().height||34;
  const top=Math.max(0,Math.min(menuHeight,rect.height-44));
  if(tabletWindows()){tabletGeometry(w,{left:x-rect.left-drag.x,top:y-rect.top-drag.y,width,height});return;}
  w.style.left=desktopWindowLeft(x-rect.left-drag.x,width,rect.width)+'px';
  w.style.top=bounded(y-rect.top-drag.y,top,Math.max(top,rect.height-44))+'px';
 }
 bar.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.target.closest('button,a,input,select,textarea')||(touchOS()&&!tabletWindows())||innerWidth<=620||w.hidden||workspaceLock?.isLocked())return;
  const current=w.getBoundingClientRect();
  drag={id:e.pointerId,x:e.clientX-current.left,y:e.clientY-current.top,startX:e.clientX,startY:e.clientY,started:false};
  try{bar.setPointerCapture(e.pointerId)}catch(_){/* global listeners also cover capture failure */}
  e.preventDefault();
 });
 const moveDrag=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(w.hidden||!w.isConnected||(touchOS()&&!tabletWindows())||workspaceLock?.isLocked()||(e.pointerType==='mouse'&&e.buttons===0)){finishDrag();return}
  if(!drag.started){
   if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<5)return;
   const current=w.getBoundingClientRect(),bounds=shell.getBoundingClientRect();
   if(tabletWindows()&&!w.classList.contains('bc-tablet-floating')){
    const fraction=bounded(drag.x/Math.max(current.width,1),.06,.94);floatTabletWindow(w);drag.x=Math.round(w.offsetWidth*fraction);drag.y=bounded(drag.y,8,40);syncFullscreenShell();
   }else if(w.classList.contains('is-max')||w.classList.contains('bc-os-fullscreen')){
    const fraction=bounded(drag.x/Math.max(current.width,1),.06,.94);
    w.classList.remove('is-max','bc-os-fullscreen','bc-os-window-compact');
    const width=Math.min(bounds.width,Math.max(300,Math.min(1040,Math.round(current.width*.8))));
    const height=Math.min(bounds.height,Math.max(260,Math.min(740,Math.round(current.height*.82))));
    w.style.width=width+'px';w.style.height=height+'px';
    drag.x=Math.round(width*fraction);drag.y=bounded(drag.y,8,40);
    syncFullscreenShell();
   }
   drag.started=true;w.classList.add('bc-window-dragging');dockReveal(false);
  }
  moveDesktopWindow(e.clientX,e.clientY);
 };
 function finishDrag(e){
  if(!drag||(e?.pointerId!==undefined&&e.pointerId!==drag.id))return;
  const id=drag.id;drag=null;w.classList.remove('bc-window-dragging');
  window.removeEventListener('pointermove',moveDrag,true);window.removeEventListener('pointerup',finishDrag,true);window.removeEventListener('pointercancel',finishDrag,true);window.removeEventListener('blur',finishDrag);
  try{if(bar.hasPointerCapture(id))bar.releasePointerCapture(id)}catch(_){}
  if(w.isConnected)saveWorkspace();
 }
 bar.addEventListener('pointerdown',()=>{if(!drag)return;window.addEventListener('pointermove',moveDrag,true);window.addEventListener('pointerup',finishDrag,true);window.addEventListener('pointercancel',finishDrag,true);window.addEventListener('blur',finishDrag)});
 bar.addEventListener('lostpointercapture',finishDrag);
}
let appContext=null,contextTrigger=null,appHold=null,suppressedAppClick=null;
function contextAllowed(){return active&&!preview&&!leaving&&!workspaceLock?.isLocked()&&!$('desktop').hidden}
function closeAppContext(restore=false){if(appContext){appContext.remove();appContext=null}if(restore&&contextAllowed())contextTrigger?.focus({preventScroll:true});contextTrigger=null}
function openAppContext(tile,x,y,trigger=tile){
 if(appRearranging||!contextAllowed()||!tile||tile.hidden||tile.disabled||(tile!==recycleButton&&!installedApp(tile.dataset.app)))return false;
 closeMenu();closeAppContext();
 const isBin=tile===recycleButton,id=tile.dataset.app,removable=!isBin&&id!=='store'&&id!=='settings'&&id!=='developerpreview'&&!trainingApp(id)&&installedApp(id),pinned=!isBin&&dockPinned(id),title=isBin?'Recycle Bin':tile.dataset.title;
 const panel=document.createElement('div');panel.className='os-app-context';panel.setAttribute('role','group');panel.setAttribute('aria-label',title+' options');contextTrigger=trigger;
 const name=document.createElement('strong');name.textContent=title;panel.append(name);
 const item=(label,fn,cls='')=>{const btn=document.createElement('button');btn.type='button';btn.className=cls;btn.textContent=label;btn.onclick=()=>{closeAppContext();if(contextAllowed())fn()};panel.append(btn);return btn};
 if(isBin){item('Rearrange Apps',()=>startAppRearrange(tile));}
 else{
 item(pinned?'Remove from Dock':'Add to Dock',()=>setDockPin(id,!pinned));
 item(appProtected(id)?'Remove Password Protection':'Require Password',()=>toggleAppProtection(id,title));
 if(appProtected(id))item('Change App Password',()=>changeAppPassword(id,title));
 if(recycledApps.has(id))item('Restore Desktop Shortcut',()=>restoreRecycled(id));
 else{item('Rearrange Apps',()=>startAppRearrange(tile));if(id!=='store')item('Move to Recycle Bin',()=>recycleApp(tile));}
 if(removable)item('Uninstall',()=>{if(confirm('Uninstall '+tile.dataset.title+'? Your app data will be kept.'))void uninstallFromDesktop(id,tile.dataset.title)},'danger');
 else{const note=document.createElement('small');note.textContent=(id==='developerpreview'||trainingApp(id))?'Owner system tool cannot be uninstalled':'App Store cannot be uninstalled';panel.append(note)}
 }
 $('desktop').append(panel);appContext=panel;
 const rect=panel.getBoundingClientRect(),top=$('desktop').querySelector('.topbar').getBoundingClientRect().bottom,limit=window.visualViewport?.height||innerHeight;
 panel.style.left=Math.max(8,Math.min(x,innerWidth-rect.width-8))+'px';panel.style.top=Math.max(top+4,Math.min(y,limit-rect.height-8))+'px';
 panel.querySelector('button')?.focus({preventScroll:true});return true;
}
async function uninstallFromDesktop(id,title){
 if(!contextAllowed()||!installedApp(id)||id==='store'||id==='settings')return;
 const result=await installApp(id,false);
 if(contextAllowed())osNotice(result.ok?title+' uninstalled. Your app data is unchanged.':result.error||'Unable to uninstall application.');
 windows.get('store')?.refreshStore?.();
}
function contextSource(target){
 const trigger=target?.closest?.('.app[data-app],.dock button[data-open],.bc-recycle-shortcut');if(!trigger||trigger.hidden||trigger.disabled)return null;
 if(trigger===recycleButton)return {trigger,tile:trigger};
 const id=trigger.dataset.app||trigger.dataset.open,tile=document.querySelector('.app[data-app="'+id+'"]');
 if(!tile||tile.hidden||tile.disabled||!installedApp(id))return null;return {trigger,tile}
}
/* Desktop placement and Recycle Bin are local shortcut preferences only.
   Neither operation uninstalls apps, grants access, nor deletes user data. */
const HOMES_WIDGET_IDS=['clock','calendar','applications','session'];
const homeClamp=n=>Math.max(0,Math.min(1,n));
const defaultDesktopFolder=()=>({visible:false,x:.85,y:.14});
const emptyUnifiedHome=()=>({version:1,pins:[],desktopFolder:defaultDesktopFolder(),widgets:[{id:'clock',x:.04,y:.12,size:'medium'},{id:'calendar',x:.04,y:.37,size:'medium'}],changedAt:0});
function normalizeUnifiedHome(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return emptyUnifiedHome();
 const raw=input;
 const pins=[];const pinned=new Set();
 for(const p of Array.isArray(raw.pins)?raw.pins.slice(0,80):[]){
  if(!p||!validAppId(p.id)||pinned.has(p.id))continue;
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
  pinned.add(p.id);pins.push({id:p.id,x:homeClamp(p.x),y:homeClamp(p.y)});
 }
 const widgets=[];const added=new Set();
 for(const w of Array.isArray(raw.widgets)?raw.widgets.slice(0,12):[]){
  if(!w||!HOMES_WIDGET_IDS.includes(w.id)||added.has(w.id))continue;
  if(!Number.isFinite(w.x)||!Number.isFinite(w.y))continue;
  added.add(w.id);widgets.push({id:w.id,x:homeClamp(w.x),y:homeClamp(w.y),size:['small','medium','large'].includes(w.size)?w.size:'medium',...(w.id==='clock'&&w.ambient===true?{ambient:true}:{})});
 }
 const f=raw.desktopFolder,d=defaultDesktopFolder();const desktopFolder={visible:false,x:Number.isFinite(f?.x)?homeClamp(f.x):d.x,y:Number.isFinite(f?.y)?homeClamp(f.y):d.y};
 return {version:1,pins,widgets,desktopFolder,changedAt:Number.isSafeInteger(raw.changedAt)&&raw.changedAt>0?raw.changedAt:0};
}
let unifiedHome=emptyUnifiedHome(),unifiedHomeSaving=false;
let appLayout=[],appPositions=new Map(),recycledApps=new Set(),recyclePosition=null,appRearranging=false,appDrag=null,appEditBar=null,appLayoutRelease=null,recycleButton=null,recyclePanel=null,layoutFrame=0,layoutObserver=null,layoutObserved=false,canvasGeometry=null;
const appGrid=()=>document.querySelector('#desktop .workspace .apps');
const validAppId=id=>typeof id==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(id);
const clampUnit=x=>Math.max(0,Math.min(1,x));
function layoutKey(){return 'bc.os.app-layout.v2:'+String(storeProfile)}
function readAppLayout(){
 appLayout=[];appPositions=new Map();recycledApps=new Set();recyclePosition=null;widgetState=null;unifiedHome=emptyUnifiedHome();if(!storeProfile)return;
 for(const {store} of preferenceStores())try{
  const data=JSON.parse(store.getItem(layoutKey())||'null');
  if(data&&typeof data==='object'&&!Array.isArray(data)){
   appLayout=Array.isArray(data.order)?[...new Set(data.order.filter(validAppId))].slice(0,250):[];
   if(Array.isArray(data.positions))appPositions=new Map(data.positions.slice(0,250).filter(p=>Array.isArray(p)&&validAppId(p[0])&&p[1]&&Number.isFinite(p[1].x)&&Number.isFinite(p[1].y)).map(([id,p])=>[id,{x:clampUnit(p.x),y:clampUnit(p.y)}]));
   if(data.bin&&Number.isFinite(data.bin.x)&&Number.isFinite(data.bin.y))recyclePosition={x:clampUnit(data.bin.x),y:clampUnit(data.bin.y)};
   if(Array.isArray(data.recycled))recycledApps=new Set(data.recycled.filter(id=>validAppId(id)&&id!=='store').slice(0,250));widgetState=data.widgets&&typeof data.widgets==='object'?data.widgets:null;
    unifiedHome=normalizeUnifiedHome(data.unifiedHome);
    window.dispatchEvent(new Event('blackcell:widget-sync'));
    window.dispatchEvent(new Event('blackcell:desktop-layout-updated'));return;
  }
  const old=JSON.parse(store.getItem('bc.os.app-layout.v1:'+String(storeProfile))||'null');if(Array.isArray(old))appLayout=[...new Set(old.filter(validAppId))].slice(0,250);
 }catch(_){}
}
function orderedAppIds(current,preferred){const available=new Set(current);return [...new Set([...preferred.filter(id=>available.has(id)),...current])]}
function overlaps(a,b,gap=0){return a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y}
/* Snap to a fixed desktop lattice. Nearest unoccupied cell wins; empty
   rows and columns are preserved rather than packing shortcuts. */
function findAppSpot(w,h,iw,ih,desired,blocked){
 const maxX=Math.max(0,w-iw),maxY=Math.max(0,h-ih),dx=iw+8;
 // Distribute the spare vertical pixels between rows instead of leaving
 // an inaccessible strip underneath the last row.
 const rows=Math.floor(maxY/(ih+8));
 const candidates=[];
 for(let row=0;row<=rows;row++)for(let x=0;x<=maxX+.01;x+=dx){
  const y=rows?Math.round(row*maxY/rows):0;
  const slot={x,y,w:iw,h:ih};if(!blocked.some(b=>overlaps(slot,b,3)))candidates.push(slot);
 }
 if(desired)candidates.sort((a,b)=>(a.x-desired.x)**2+(a.y-desired.y)**2-((b.x-desired.x)**2+(b.y-desired.y)**2)||a.y-b.y||a.x-b.x);
 return candidates[0]||null;
}
function ensureRecycleButton(grid){
 if(recycleButton?.isConnected)return recycleButton;
 const btn=document.createElement('button');btn.type='button';btn.className='bc-recycle-shortcut';btn.setAttribute('aria-label','Open Recycle Bin');
 const icon=document.createElement('span');icon.className='bc-recycle-icon';const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');
 const path=document.createElementNS(ns,'path');path.setAttribute('d','M13 14H35L32 40H16Z M10 11H38 M19 11V7H29V11 M21 20V33 M27 20V33');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2.2');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);icon.append(svg);
 const name=document.createElement('span');name.textContent='Recycle Bin';name.className='bc-recycle-name';const count=document.createElement('small');count.className='bc-recycle-count';count.hidden=true;
 btn.append(icon,name,count);btn.onclick=()=>{if(contextAllowed()&&!appRearranging)openRecycleBin()};bindAppContext(btn);grid.append(btn);recycleButton=btn;return btn;
}
function visibleLayoutTiles(){return [...(appGrid()?.querySelectorAll(':scope > .app[data-app]')||[])].filter(t=>homeApp(t.dataset.app)&&!t.hidden&&!t.disabled&&!recycledApps.has(t.dataset.app)&&installedApp(t.dataset.app))}
function refreshRecycleCount(){
 if(!recycleButton)return;const count=[...recycledApps].filter(installedApp).length;const label=recycleButton.querySelector('.bc-recycle-count');label.textContent=String(count);label.hidden=count===0;recycleButton.dataset.full=String(count>0);
}
function applyAppLayout(){
 if(preview||!storeProfile||appDrag)return;
 const grid=appGrid();if(!grid)return;for(const tile of grid.querySelectorAll(':scope > .app[data-app]'))tile.classList.toggle('bc-recycled-shortcut',recycledApps.has(tile.dataset.app));
 if(!layoutFrame)layoutFrame=requestAnimationFrame(()=>{layoutFrame=0;renderFreeLayout()});
}
function renderFreeLayout(){
 if(preview||!active||leaving||workspaceLock?.isLocked()||$('desktop').hidden||appDrag)return;
 const grid=appGrid(),workspace=$('desktop').querySelector('.workspace');if(!grid||!workspace||!grid.getClientRects().length)return;
 const all=[...grid.querySelectorAll(':scope > .app[data-app]')],ids=all.map(t=>t.dataset.app),order=orderedAppIds(ids,appLayout);
 const byId=new Map(all.map(t=>[t.dataset.app,t]));const focused=document.activeElement;
 if(!ids.every((id,i)=>id===order[i])){for(const id of order)grid.append(byId.get(id));if(all.includes(focused))focused.focus({preventScroll:true})}
 const bin=ensureRecycleButton(grid);refreshRecycleCount();grid.classList.add('bc-free-app-canvas');
 const wr=workspace.getBoundingClientRect(),gr=grid.getBoundingClientRect(),pad=parseFloat(getComputedStyle(workspace).paddingRight)||12;
 const width=Math.max(80,Math.floor(wr.right-gr.left-pad));const iw=touchOS()?88:86,ih=touchOS()?96:88;
 grid.style.width=width+'px';grid.style.setProperty('--bc-free-icon-width',iw+'px');
 const visible=visibleLayoutTiles(),side=workspace.querySelector('.bc-system-panel'),sr=side?.getBoundingClientRect();
 let height=Math.max(ih+8,Math.floor(wr.bottom-gr.top-workspace.scrollTop-(parseFloat(getComputedStyle(workspace).paddingBottom)||12)));
 const obstacles=[];const widgetRects=workspace.classList.contains('bc-widget-free-mode')?[...side.querySelectorAll('.bc-draggable-widget')].filter(el=>!el.hidden&&getComputedStyle(el).display!=='none').map(el=>el.getBoundingClientRect()):sr?[sr]:[];
 for(const r of widgetRects)if(r.width&&r.height&&r.bottom>gr.top&&r.right>gr.left&&r.left<gr.left+width)obstacles.push({x:Math.max(0,r.left-gr.left-8),y:Math.max(0,r.top-gr.top-8),w:r.right-Math.max(gr.left,r.left-8)+8,h:r.bottom-Math.max(gr.top,r.top-8)+8});
 const minCols=Math.max(1,Math.floor((width+8)/(iw+8)));height=Math.max(height,Math.ceil((visible.length+1)/minCols)*(ih+8));
 let placed=null,binRect=null;for(let pass=0;pass<25;pass++){
  const binDesired=recyclePosition?{x:recyclePosition.x*Math.max(0,width-iw),y:recyclePosition.y*Math.max(0,height-ih)}:{x:Math.max(0,width-iw),y:Math.max(0,height-ih)};
  binRect=findAppSpot(width,height,iw,ih,binDesired,obstacles);
  if(!binRect||obstacles.some(o=>overlaps(binRect,o,3))){height+=ih+8;continue}
  const taken=[...obstacles,binRect],positions=new Map();
  const custom=visible.filter(t=>appPositions.has(t.dataset.app)),defaults=visible.filter(t=>!appPositions.has(t.dataset.app));let failed=false;
  for(const tile of [...custom,...defaults]){
   const p=appPositions.get(tile.dataset.app),desired=p?{x:p.x*Math.max(0,width-iw),y:p.y*Math.max(0,height-ih)}:null;
   const spot=findAppSpot(width,height,iw,ih,desired,taken);if(!spot){failed=true;break}taken.push(spot);positions.set(tile,spot);
  }
  if(!failed){placed=positions;break}height+=ih+8;
 }
 if(!placed){grid.classList.remove('bc-free-app-canvas');grid.style.removeProperty('width');grid.style.removeProperty('height');for(const tile of all){tile.style.removeProperty('left');tile.style.removeProperty('top')}canvasGeometry=null;return}
 grid.style.height=height+'px';for(const [tile,p] of placed){tile.style.left=p.x+'px';tile.style.top=p.y+'px'}
 bin.style.left=binRect.x+'px';bin.style.top=binRect.y+'px';canvasGeometry={width,height,iw,ih,obstacles,binRect,placed};
 if(!layoutObserved&&typeof ResizeObserver==='function'){layoutObserved=true;layoutObserver=new ResizeObserver(()=>applyAppLayout());layoutObserver.observe(workspace);if(side)layoutObserver.observe(side)}
}
function saveAppLayout(){
 if(!contextAllowed()||!storeProfile)return false;
 const record=JSON.stringify({order:appLayout,positions:[...appPositions],recycled:[...recycledApps],bin:recyclePosition,widgets:widgetState,unifiedHome});
 const cloud=cloudWorkspaceSave('layout',record);
 void cloud.then(ok=>{if(!preview)window.dispatchEvent(new CustomEvent('blackcell:home-sync-status',{detail:{ok:!!ok}}));});
 let saved=false;
 for(const {name,store} of preferenceStores())try{store.setItem(layoutKey(),record);if(name==='localStorage'&&store.getItem(layoutKey())===record)saved=true}catch(_){}
 if(!saved)osNotice('Layout changed for this session. Persistent device storage is unavailable.');window.dispatchEvent(new Event('blackcell:desktop-layout-updated'));return saved;
}

// Default shortcut only: never overwrite a saved layout or grant app access.
function defaultMemberHomePins(home,{eligible}){
 if(eligible&&home.changedAt===0&&home.pins.length===0)return [];
 return home.pins;
}
// Owner desktop shortcut is projected into the visible home layout, independently of catalog pins.
function setClockWidgetVisible(visible){
 const layout=window.BLACKCELL_OS_UNIFIED_LAYOUT;
 if(!layout?.ready())return {ok:false,message:'Unlock your workspace to manage widgets.'};
 const state=layout.read(),exists=state.widgets.some(w=>w.id==='clock');
 if(exists===!!visible)return {ok:true,message:'Clock widget preference is unchanged.'};
 if(visible){
  const occupied=[...state.pins,...state.widgets];
  const candidates=[{x:.04,y:.12},{x:.04,y:.37},{x:.32,y:.12},{x:.32,y:.37},{x:.56,y:.58},{x:.04,y:.65}];
  const score=c=>occupied.length?Math.min(...occupied.map(p=>Math.hypot(p.x-c.x,p.y-c.y))):1;
  const position=candidates.reduce((a,b)=>score(b)>score(a)?b:a,candidates[0]);
  state.widgets.push({id:'clock',...position,size:'medium'});
 }else state.widgets=state.widgets.filter(w=>w.id!=='clock');
 return layout.save(state);
}
function setAmbientPosition(position){
 const layout=window.BLACKCELL_OS_UNIFIED_LAYOUT;if(!layout?.ready()||!['left','center','right'].includes(position))return {ok:false,message:'Unlock your workspace to position the clock.'};
 const state=layout.read(),item=state.widgets.find(w=>w.id==='clock');if(!item)return {ok:false,message:'Enable Ambient Clock first.'};
 item.x={left:.04,center:.5,right:.96}[position];item.y=.12;item.ambient=true;return layout.save(state);
}
function ambientPosition(){const w=unifiedHome.widgets.find(w=>w.id==='clock');if(!w?.ambient)return 'center';if(Math.abs(w.y-.12)>.005)return 'custom';return ['left','center','right'].find(k=>Math.abs(w.x-({left:.04,center:.5,right:.96}[k]))<.005)||'custom'}
function visibleHomePins(){
 const pins=defaultMemberHomePins(unifiedHome,{eligible:false}).filter(p=>homeApp(p.id));
 for(const id of ['settings','store'])if(installedApp(id)&&!pins.some(p=>p.id===id)){const occupied=[...pins,...unifiedHome.widgets];const candidates=[{x:.88,y:.08},{x:.88,y:.25},{x:.72,y:.08},{x:.88,y:.43},{x:.56,y:.08}];const score=c=>occupied.length?Math.min(...occupied.map(p=>Math.hypot(p.x-c.x,p.y-c.y))):1;pins.push({id,...candidates.reduce((a,b)=>score(b)>score(a)?b:a,candidates[0])})}
 if(!['trainingground','militarytraining','imagediscovery','globaluniform'].some(trainingAccess))return pins.filter(p=>!trainingApp(p.id));
 const projected=pins.filter(p=>!trainingApp(p.id)||trainingAccess(p.id));
 const candidates=[{x:.73,y:.08},{x:.73,y:.26},{x:.73,y:.44},{x:.88,y:.44},{x:.56,y:.08},{x:.56,y:.26},{x:.88,y:.64},{x:.56,y:.64}];
 for(const id of ['trainingground','militarytraining','imagediscovery','globaluniform']){if(!trainingAccess(id)||projected.some(p=>p.id===id))continue;const occupied=[...projected,...unifiedHome.widgets,...(unifiedHome.desktopFolder.visible?[unifiedHome.desktopFolder]:[])];const score=c=>occupied.length?Math.min(...occupied.map(p=>Math.hypot(p.x-c.x,p.y-c.y))):1;const position=candidates.reduce((best,c)=>score(c)>score(best)?c:best,candidates[0]);projected.push({id,...position});}
 return projected;
}
window.BLACKCELL_OS_UNIFIED_LAYOUT=Object.freeze({
 searchAllowed:()=>contextAllowed()&&!!storeProfile&&!storeError&&(owner||storeAdmin||(storeLevel!==null&&Number(storeLevel)>0)),
 account:()=>storeProfile,
 clockText:date=>formatDesktopClock(date,desktopPrefs.desktopClockFormat),
 ready:()=>((preview&&!$('desktop').hidden)||contextAllowed())&&!!storeProfile,
 available:()=>[...document.querySelectorAll('#desktop .workspace .apps .app[data-app]')]
  .filter(t=>homeApp(t.dataset.app)&&!t.hidden&&!t.disabled&&installedApp(t.dataset.app)&&!recycledApps.has(t.dataset.app))
  .map(t=>({id:t.dataset.app,title:t.dataset.title||t.dataset.app})),
 read:()=>({version:1,pins:visibleHomePins().map(p=>({...p})),widgets:unifiedHome.widgets.map(w=>({...w})),desktopFolder:{...unifiedHome.desktopFolder},changedAt:unifiedHome.changedAt}),
 save:value=>{
  if((!preview&&!contextAllowed())||!storeProfile)return {ok:false,message:'Sign in and unlock your workspace to edit the desktop.'};
  const next=normalizeUnifiedHome(value);
  next.pins=next.pins.filter(p=>homeApp(p.id)&&installedApp(p.id)&&!recycledApps.has(p.id));
  next.changedAt=Math.max(Date.now(),unifiedHome.changedAt+1);
  unifiedHome=next;
  if(preview){window.dispatchEvent(new Event('blackcell:desktop-layout-updated'));return {ok:true,message:'Preview desktop updated. Sign in to synchronize.'}}
  const hasCloud=workspaceCloudReady;
  const ok=saveAppLayout();
  return {ok,message:!ok?'Desktop changed locally; saving is unavailable.':hasCloud?'Desktop layout saved locally. Synchronizing with your BLACKCELL account…':'Saved on this device. Cloud synchronization will resume when connected.'};
 },
 launch:id=>{
  if(typeof id!=='string'||!validAppId(id)||!installedApp(id)||recycledApps.has(id))return false;
  showApp(id);return true;
 },
 refresh:()=>refreshCloudHome()
});
let homeSyncInFlight=false,lastHomeSync=0;
async function refreshCloudHome(){
 if(homeSyncInFlight||Date.now()-lastHomeSync<(liteDevice()?60000:10000))return false;
 if(!active||leaving||!storeProfile||!workspaceCloudReady||!document.visibilityState||document.visibilityState!=='visible'||workspaceLock?.isLocked())return false;
 homeSyncInFlight=true;lastHomeSync=Date.now();
 const uid=storeProfile,starting=unifiedHome.changedAt,revision=cloudDesktopRevision;
 try{
  await cloudDesktopWrites.catch(()=>{});
  if(uid!==storeProfile||revision!==cloudDesktopRevision)return false;
  const {data,error}=await client.from('corp_os_workspace_preferences').select('value').eq('user_id',uid).eq('kind','layout').maybeSingle();
  if(error||uid!==storeProfile||!data?.value||revision!==cloudDesktopRevision)return false;
  const saved=data.value;
  if(!saved.unifiedHome)return false;
  const incoming=normalizeUnifiedHome(saved.unifiedHome);
  if(incoming.changedAt<unifiedHome.changedAt){
   // Local edits made during an outage are retried when the connection returns.
   // Only push the full account layout when this device has the newer change.
   const localValue=cloudDesktopCache.get(layoutKey())||localStorage.getItem(layoutKey());
   if(localValue){
    const parsed=JSON.parse(localValue);
    if(Number(parsed?.unifiedHome?.changedAt)===unifiedHome.changedAt){
     const ok=await cloudWorkspaceSave('layout',localValue);
     window.dispatchEvent(new CustomEvent('blackcell:home-sync-status',{detail:{ok:!!ok}}));
     return !!ok;
    }
   }
   return false;
  }
  if(incoming.changedAt<=starting||incoming.changedAt<=unifiedHome.changedAt)return false;
  const merged=JSON.stringify(saved);
  cloudDesktopCache.set(layoutKey(),merged);
  for(const {store} of preferenceStores())try{store.setItem(layoutKey(),merged)}catch(_){}
  readAppLayout();applyAppLayout();
  return true;
 }catch(_){return false}finally{homeSyncInFlight=false}
}
window.addEventListener('focus',()=>{void refreshCloudHome()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshCloudHome()});
setInterval(()=>{if(!document.hidden&&(!document.documentElement.classList.contains('bc-os-phone')||!$('desktop').querySelector('.os-window:not([hidden])')))void refreshCloudHome()},liteDevice()?120000:60000);

window.BLACKCELL_OS_WIDGET_LAYOUT={
 account:()=>storeProfile,read:()=>widgetState,
 save:value=>{
  if(!contextAllowed()||!storeProfile||!value||typeof value!=='object')return false;
  const ids=['identity','storage','worlds'],clamp=n=>Math.max(0,Math.min(1,n)),positions={};
  for(const id of ids){const p=value.positions?.[id];if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))positions[id]={x:clamp(p.x),y:clamp(p.y)}}
  const order=Array.isArray(value.order)?[...new Set([...value.order.filter(id=>ids.includes(id)),...ids])]:ids;
  widgetState={version:1,visible:value.visible!==false,positions,order};
  return saveAppLayout();
 }
};
function rememberVisiblePositions(){
 const g=canvasGeometry;if(!g)return;
 for(const [tile,p] of g.placed)if(!tile.hidden&&installedApp(tile.dataset.app))appPositions.set(tile.dataset.app,{x:p.x/Math.max(1,g.width-g.iw),y:p.y/Math.max(1,g.height-g.ih)});
}
function recycleApp(tile){
 if(!contextAllowed()||!tile||tile.hidden||!installedApp(tile.dataset.app)||recycledApps.has(tile.dataset.app))return;
 rememberVisiblePositions();recycledApps.add(tile.dataset.app);saveAppLayout();applyAppLayout();osNotice(tile.dataset.title+' shortcut moved to Recycle Bin. App and data kept.');
}
function restoreRecycled(id){
 if(!contextAllowed()||!installedApp(id)||!recycledApps.has(id))return;
 recycledApps.delete(id);saveAppLayout();applyAppLayout();if(recyclePanel)renderRecycleBin();osNotice('Desktop shortcut restored.');
}
function closeRecycleBin(){if(recyclePanel){recyclePanel.remove();recyclePanel=null}}
function renderRecycleBin(){
 if(!recyclePanel)return;const list=recyclePanel.querySelector('.bc-recycle-list');list.replaceChildren();
 const ids=[...recycledApps].filter(installedApp);if(!ids.length){const p=document.createElement('p');p.textContent='Recycle Bin is empty.';list.append(p);return}
 for(const id of ids){const tile=document.querySelector('.app[data-app="'+id+'"]');if(!tile||tile.hidden)continue;const row=document.createElement('div');row.className='bc-recycle-row';const label=document.createElement('strong');label.textContent=tile.dataset.title;const restore=document.createElement('button');restore.type='button';restore.textContent='Restore';restore.onclick=()=>restoreRecycled(id);row.append(label,restore);list.append(row)}
}
function openRecycleBin(){
 if(!contextAllowed())return;finishAppRearrange();closeAppContext();closeRecycleBin();
 const panel=document.createElement('section');panel.className='bc-recycle-panel';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Recycle Bin');
 const head=document.createElement('header'),title=document.createElement('strong'),close=document.createElement('button');title.textContent='Recycle Bin';close.type='button';close.textContent='Close';close.onclick=closeRecycleBin;head.append(title,close);
 const note=document.createElement('p');note.textContent='Removed desktop shortcuts appear here. Your apps and files are not deleted.';
 const list=document.createElement('div');list.className='bc-recycle-list';panel.append(head,note,list);$('desktop').append(panel);recyclePanel=panel;renderRecycleBin();close.focus({preventScroll:true})
}
function startAppRearrange(tile){
 if(!contextAllowed()||appRearranging||!canvasGeometry)return;
 closeAppContext();cancelAppHold();showDesktop();dockReveal(false);const grid=appGrid();if(!grid)return;
 appRearranging=true;grid.classList.add('bc-app-rearranging');
 const bar=document.createElement('div');bar.className='bc-app-rearrange-bar';const label=document.createElement('div');label.className='bc-rearrange-status';label.setAttribute('role','status');label.textContent='Drag apps or Recycle Bin to any open position. Icons snap into alignment.';
 const done=document.createElement('button');done.type='button';done.textContent='Done';done.onclick=()=>finishAppRearrange(true);bar.append(label,done);grid.parentElement.insertBefore(bar,grid);appEditBar=bar;
 try{appLayoutRelease=window.BLACKCELL_LIVE_UPDATE?.hold('Rearranging applications')}catch(_){}
 renderFreeLayout();if(tile&&!tile.hidden&&!recycledApps.has(tile.dataset.app))tile.focus({preventScroll:true});
}
function cancelAppDrag(){
 if(!appDrag)return;const drag=appDrag;appDrag=null;drag.ghost?.remove();drag.tile.classList.remove('bc-app-dragging');recycleButton?.classList.remove('bc-recycle-drop');try{if(drag.grid.hasPointerCapture(drag.id))drag.grid.releasePointerCapture(drag.id)}catch(_){}
}
function finishAppRearrange(notify=false){
 if(!appRearranging)return;cancelAppDrag();appRearranging=false;appGrid()?.classList.remove('bc-app-rearranging');appEditBar?.remove();appEditBar=null;appLayoutRelease?.();appLayoutRelease=null;applyAppLayout();if(notify&&contextAllowed())osNotice('Desktop layout updated.');
}
function beginAppDrag(e){
 if(!appRearranging||!contextAllowed()||!e.isPrimary||e.button!==0)return;const tile=e.target.closest?.('.bc-app-rearranging > .app[data-app],.bc-app-rearranging > .bc-recycle-shortcut');if(!tile||(tile!==recycleButton&&!visibleLayoutTiles().includes(tile))||!canvasGeometry)return;
 e.preventDefault();cancelAppDrag();const grid=appGrid();appDrag={grid,tile,id:e.pointerId,x:e.clientX,y:e.clientY,ghost:null,bin:false};try{grid.setPointerCapture(e.pointerId)}catch(_){}
}
function updateAppDrag(e){
 const d=appDrag;if(!d||d.id!==e.pointerId)return;if(!contextAllowed()||d.tile.hidden||recycledApps.has(d.tile.dataset.app)){cancelAppDrag();return}
 if(!d.ghost&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<7)return;if(e.cancelable)e.preventDefault();
 if(!d.ghost){const ghost=document.createElement('div');ghost.className='bc-app-drag-ghost';ghost.setAttribute('aria-hidden','true');const icon=d.tile.querySelector('.app-icon,.bc-recycle-icon'),name=d.tile.querySelector('.app-name,.bc-recycle-name');if(icon)ghost.append(icon.cloneNode(true));if(name)ghost.append(name.cloneNode(true));document.body.append(ghost);d.ghost=ghost;d.tile.classList.add('bc-app-dragging')}
 d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';const r=recycleButton?.getBoundingClientRect();d.bin=d.tile!==recycleButton&&!!r&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;recycleButton?.classList.toggle('bc-recycle-drop',d.bin);
 const ws=$('desktop').querySelector('.workspace'),wr=ws.getBoundingClientRect();if(e.clientY>wr.bottom-38)ws.scrollTop+=18;else if(e.clientY<wr.top+38)ws.scrollTop-=18;
}
function placeApp(tile,x,y){
 const g=canvasGeometry,isBin=tile===recycleButton;if(!g||!contextAllowed()||!appRearranging||(!isBin&&!visibleLayoutTiles().includes(tile)))return;
 const blocks=[...g.obstacles,...(isBin?[]:[g.binRect]),...[...g.placed].filter(([t])=>t!==tile).map(([,p])=>p)],spot=findAppSpot(g.width,g.height,g.iw,g.ih,{x,y},blocks);if(!spot){osNotice('Choose an open desktop area.');return}
 if(isBin){rememberVisiblePositions();recyclePosition={x:spot.x/Math.max(1,g.width-g.iw),y:spot.y/Math.max(1,g.height-g.ih)};saveAppLayout();renderFreeLayout();if(appEditBar)appEditBar.querySelector('.bc-rearrange-status').textContent='Recycle Bin moved.';return}
 rememberVisiblePositions();appPositions.set(tile.dataset.app,{x:spot.x/Math.max(1,g.width-g.iw),y:spot.y/Math.max(1,g.height-g.ih)});appLayout=orderedAppIds([...appGrid().querySelectorAll(':scope > .app[data-app]')].map(t=>t.dataset.app),appLayout);saveAppLayout();renderFreeLayout();if(appEditBar)appEditBar.querySelector('.bc-rearrange-status').textContent=tile.dataset.title+' moved.';
}
function endAppDrag(e,commit){
 const d=appDrag;if(!d||d.id!==e.pointerId)return;const tile=d.tile,dragged=!!d.ghost,r=d.grid.getBoundingClientRect(),br=recycleButton?.getBoundingClientRect(),bin=tile!==recycleButton&&!!br&&e.clientX>=br.left&&e.clientX<=br.right&&e.clientY>=br.top&&e.clientY<=br.bottom;
 cancelAppDrag();if(commit&&dragged&&contextAllowed()){if(bin)recycleApp(tile);else if(canvasGeometry&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=Math.min($('desktop').querySelector('.workspace').getBoundingClientRect().bottom,r.bottom+24))placeApp(tile,e.clientX-r.left-canvasGeometry.iw/2,e.clientY-r.top-canvasGeometry.ih/2)}if(dragged)suppressAppClick(tile);applyAppLayout()
}
document.addEventListener('pointerdown',beginAppDrag,true);
document.addEventListener('pointermove',updateAppDrag,{capture:true,passive:false});
document.addEventListener('pointerup',e=>endAppDrag(e,true),true);
document.addEventListener('pointercancel',e=>endAppDrag(e,false),true);
document.addEventListener('lostpointercapture',e=>{if(appDrag?.id===e.pointerId)cancelAppDrag()},true);
document.addEventListener('click',e=>{if(appRearranging&&e.target.closest?.('.bc-app-rearranging > .app[data-app],.bc-app-rearranging > .bc-recycle-shortcut')){e.preventDefault();e.stopImmediatePropagation()}},true);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&recyclePanel){e.preventDefault();closeRecycleBin();return}if(!appRearranging)return;if(e.key==='Escape'){e.preventDefault();finishAppRearrange(true);return}
 const tile=e.target.closest?.('.bc-app-rearranging > .app[data-app],.bc-app-rearranging > .bc-recycle-shortcut'),p=tile===recycleButton?canvasGeometry?.binRect:canvasGeometry?.placed.get(tile);if(!tile||!p)return;
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const dx=canvasGeometry.iw+8,maxY=Math.max(0,canvasGeometry.height-canvasGeometry.ih),rows=Math.floor(maxY/(canvasGeometry.ih+8)),dy=rows?maxY/rows:canvasGeometry.ih+8;placeApp(tile,p.x+(e.key==='ArrowRight'?dx:e.key==='ArrowLeft'?-dx:0),p.y+(e.key==='ArrowDown'?dy:e.key==='ArrowUp'?-dy:0));tile.focus({preventScroll:true})}
},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden){closeRecycleBin();finishAppRearrange()}else applyAppLayout()});
let trainingLastDesktop=computerDesktop();window.addEventListener('resize',()=>{cancelAppDrag();applyAppLayout();const next=computerDesktop();if(next!==trainingLastDesktop){trainingLastDesktop=next;if(active&&!preview)syncStore()}},{passive:true});
function cancelAppHold(){if(appHold){clearTimeout(appHold.timer);appHold=null}}
function suppressAppClick(trigger){suppressedAppClick={trigger,until:performance.now()+1200}}
function bindAppContext(tile){
 tile.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){if(!contextAllowed())return;e.preventDefault();const r=tile.getBoundingClientRect();openAppContext(tile,r.left,r.bottom)}});
}
document.addEventListener('pointerdown',e=>{
 cancelAppHold();suppressedAppClick=null;
 if(appContext&&!appContext.contains(e.target))closeAppContext();
 if(appRearranging||!contextAllowed()||!touchOS()||e.pointerType!=='touch'||!e.isPrimary)return;
 const source=contextSource(e.target);if(!source)return;
 const hold={...source,id:e.pointerId,x:e.clientX,y:e.clientY,timer:null,opened:false};appHold=hold;
 hold.timer=setTimeout(()=>{if(appHold!==hold||!contextAllowed()||!hold.trigger.isConnected)return;hold.opened=openAppContext(hold.tile,hold.x+6,hold.y+10,hold.trigger);if(hold.opened)suppressAppClick(hold.trigger)},500);
},{capture:true,passive:true});
document.addEventListener('pointermove',e=>{if(appHold?.id===e.pointerId&&!appHold.opened&&Math.hypot(e.clientX-appHold.x,e.clientY-appHold.y)>12)cancelAppHold()},{capture:true,passive:true});
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,e=>{if(appHold?.id!==e.pointerId)return;if(appHold.opened)suppressAppClick(appHold.trigger);cancelAppHold()},{capture:true,passive:true});
document.addEventListener('contextmenu',e=>{const source=contextSource(e.target);if(!source||!contextAllowed())return;e.preventDefault();if(appContext&&contextTrigger===source.trigger)return;cancelAppHold();if(openAppContext(source.tile,e.clientX||source.trigger.getBoundingClientRect().left,e.clientY||source.trigger.getBoundingClientRect().bottom,source.trigger)&&touchOS())suppressAppClick(source.trigger)});
document.addEventListener('click',e=>{const pending=suppressedAppClick;if(!pending)return;if(performance.now()>pending.until){suppressedAppClick=null;return}if(pending.trigger.contains(e.target)){suppressedAppClick=null;e.preventDefault();e.stopImmediatePropagation()}},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){cancelAppHold();closeAppContext(true)}else if((e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')&&e.target.closest?.('.dock button[data-open]')){const source=contextSource(e.target);if(source&&contextAllowed()){e.preventDefault();const r=source.trigger.getBoundingClientRect();openAppContext(source.tile,r.left,r.top,source.trigger)}}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAppHold();closeAppContext()}});
window.addEventListener('resize',()=>{cancelAppHold();closeAppContext()},{passive:true});
for(const button of document.querySelectorAll('[data-app]')){button.addEventListener('click',()=>showApp(button.dataset.app));bindAppContext(button)}
for(const button of document.querySelectorAll('[data-open]'))button.addEventListener('click',()=>showApp(button.dataset.open));
$('showDesktop').addEventListener('click',showDesktop);$('osTouchHome')?.addEventListener('click',()=>{closeMenu();showDesktop();if(desktopPrefs.dockAutoHide)dockReveal(true)});$('bcStorageManage')?.addEventListener('click',()=>openAppOrStore('settings','storage'));
async function signOut(force=false){if(preview){clearWorkspace();location.assign('login.html');return}if(leaving)return;if(!force&&windows.size&&!confirm('Sign out and close your open applications? Finish uploads, playback and unsaved work first.'))return;leaving=true;active=false;osNoticeHistory=[];wallpaperManager?.dispose();blocked('Ending your corporate session…');try{await client.rpc(owner?'corp_end_session':'corp_employee_end_session')}catch(_){}try{const result=await client.auth.signOut({scope:'local'});if(!result?.error)workspaceLock?.clear()}catch(_){}if(embeddedAdmin)window.top.location.replace('login.html');else location.replace('login.html')}
$('signOut').addEventListener('click',()=>void signOut());$('osLockButton')?.addEventListener('click',()=>lockWorkspace());document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='l'&&(active||preview)){e.preventDefault();lockWorkspace()}});
$('adminReturn').addEventListener('click',e=>{e.preventDefault();returnAdmin()});
function memberAllowed(m){return !!m&&(m.role==='owner'&&Number(m.clearance_level)===7||m.role==='employee'&&!!m.password_activated_at)}
function chatAllowed(m){return m.role==='owner'||m.can_chat===true}
async function recheck(){
 if(!active||checking||leaving)return;checking=true;
 try{
  if(Date.now()-last>=IDLE){await signOut(true);return}
  const result=await checkedIdentity();if(!active||leaving)return;
  if(result.reason==='verification-error'){pauseVerification('Corporate identity verification temporarily unavailable.');return}
  if(!result.ok||!memberAllowed(result.member)||(result.member.role==='owner')!==owner){window.BLACKCELL_LIVE_UPDATE?.setVerifiedRole(null);blocked('Your corporate session is no longer authorized.');return}
  window.BLACKCELL_LIVE_UPDATE?.setVerifiedRole(owner?'owner':'employee');
  if(!owner&&result.member.access_scope==='ledger_only'){location.replace('private-photo-ledger.html');return}
  const {data,error}=await checkedSecurity();if(!active||leaving)return;
  if(error){pauseVerification('Security verification service temporarily unavailable.');return}
  if(data?.ok!==true||data?.verified!==true){blocked('Your corporate authorization must be verified again.');return}
  if(!chatAllowed(result.member)&&windows.has('chat'))dispose(windows.get('chat'),true);if(!chatAllowed(result.member)){for(const el of document.querySelectorAll('[data-chat=true]'))el.hidden=true;storeRules.delete('chat');storeInstalled.delete('chat')}
  const catalog=await storeRequest('catalog');if(!active||leaving)return;
  if(catalog.ok&&bootComplete&&!workspaceReady&&!workspaceLock?.isLocked()){try{restoreWorkspace();restoreOptionalWorkspace()}catch(_){osNotice('Saved applications could not all be restored. Open them manually.')}}
  windows.get('store')?.refreshStore?.();
 }catch(error){if(active&&!leaving)pauseVerification((error?.osStep||'Corporate verification')+' temporarily unavailable.')}finally{checking=false}
}
async function activity(){
 if(!active||leaving||workspaceLock?.isLocked())return;if(Date.now()-last>=IDLE){await signOut(true);return}last=Date.now();
 if(embeddedAdmin){try{window.parent.dispatchEvent(new Event('pointerdown'))}catch(_){}}
 if(touching||Date.now()-touched<60000)return;touching=true;
 try{const {data,error}=await osDeadline(client.rpc(owner?'corp_touch_session':'corp_employee_touch_session'),'Session status');if(!active||leaving)return;
  if(error){pauseVerification('Session service temporarily unavailable.');return}
  if(data?.ok!==true){blocked('Your corporate session has expired.');return}touched=Date.now()
 }catch(_){if(active&&!leaving)pauseVerification('Session status check timed out.')}finally{touching=false}
}
if(preview){initStore('preview');initDesktopPrefs();setupWorkspaceLock();initFolderPins();restoreWorkspace();finishBoot();stopStorageWidget=mountStorageWidget(null,{preview:true})}
async function bootOS(){if(preview||leaving||bootInProgress)return;bootInProgress=true;stopRecovery();stopBootProgress();bootStarted=null;bootTarget=0;$('gateRetry').hidden=true;$('gateLink').hidden=true;$('gate').hidden=false;try{bootStage(18,recoveryAttempts?'Reconnecting securely…':'Initializing secure session…');if(!corporateClient||!corporateAuthorize)({corporateClient,corporateAuthorize}=await osDeadline(import('./corp-auth.js?v=20261114-transport-classification'),'Corporate login service'));let parentClient;try{if(window.parent!==window&&window.parent.location.origin===location.origin&&window.parent.location.pathname.endsWith('/dashboard.html')&&window.parent.document.documentElement.classList.contains('corp-ok')&&window.parent.document.getElementById('bcExecutiveOsFrame')?.contentWindow===window){parentClient=window.parent.BLACKCELL_CORPORATE_ADMIN_API?.client;embeddedAdmin=!!parentClient}}catch(_){}client=parentClient||client||corporateClient();bootStage(34,'Verifying corporate identity…');const result=await checkedIdentity();if(result.reason==='verification-error'){pauseVerification('Corporate identity service temporarily unavailable.');}else if(result.ok&&recoveryAccount&&result.user.id!==recoveryAccount){blocked('The active corporate account changed. Verify access again.');}else if(embeddedAdmin&&(!result.ok||result.member?.role!=='owner'||Number(result.member?.clearance_level)!==7)){blocked('Executive workspace requires a verified Level 7 administrator. Return to Administration.');}else if(!result.ok){blocked(result.reason==='signed-out'?'No active BLACKCELL sign-in was found. Return to Corporate Access.':result.reason==='not-approved'?'Your account is not approved for BLACKCELL OS.':'Corporate account verification is unavailable. Return to Corporate Access.');}else if(!memberAllowed(result.member)){blocked('Complete corporate activation before entering BLACKCELL OS.')}else if(recoveryLast!==null&&Date.now()-recoveryLast>=IDLE){blocked('Your corporate session has reached its inactivity limit. Verify access again.')}else{const member=result.member;owner=member.role==='owner';bootStage(50,'Verifying corporate security session…');const {data,error}=await checkedSecurity();if(error){pauseVerification('Security verification service temporarily unavailable.')}else if(data?.ok!==true||data?.verified!==true){blocked(owner?'Level 7 security session is not verified. Return to Corporate Access.':'Your employee access must be verified.')}else if(!owner&&member.access_scope==='ledger_only'){location.replace('private-photo-ledger.html')}else{window.BLACKCELL_LIVE_UPDATE?.setVerifiedRole(owner?'owner':'employee');const name=member.display_name||member.username||'BLACKCELL Member';$('memberName').textContent=name;$('memberUser').textContent=member.username?'@'+member.username:'Employee network';$('initials').textContent=name.trim().split(/\s+/).slice(0,2).map(p=>Array.from(p)[0]||'').join('').toUpperCase()||'BC';$('welcome').textContent='Welcome back, '+name.trim().split(/\s+/)[0]+'.';$('clearance').textContent='VERIFIED / LEVEL '+String(member.clearance_level??'—').padStart(2,'0');for(const el of document.querySelectorAll('[data-chat=true]'))el.hidden=!chatAllowed(member);if(owner){for(const item of document.querySelectorAll('[data-admin-only=true]'))item.hidden=false;$('adminReturn').hidden=false;$('accessLabel').textContent='Administrator';$('workspaceLabel').textContent='EXECUTIVE WORKSPACE / BLACKCELL CORPORATION';$('memberUser').textContent='Level 7 · Executive network';for(const el of document.querySelectorAll('[data-app=card],[data-open=card]'))el.hidden=true;}initStore(String(result.user.id));await cloudWorkspaceLoad();initDesktopPrefs();active=true;syncStore();last=recoveryLast??Date.now();touched=Date.now();bootStage(65,'Loading your workspace…');setupWorkspaceLock();const savedLock=workspaceLock.read();if(savedLock)workspaceLock.lock(savedLock,false);{const stopStorage=mountStorageWidget(client,{alive:()=>active&&!leaving});const stopWorld=mountWorldMonitor(client,{allowed:owner&&Number(member.clearance_level)===7,alive:()=>active&&!leaving&&owner,open:id=>showApp(id)});stopStorageWidget=()=>{stopStorage();stopWorld()}}initFolderPins();bootStage(76,'Checking available applications…');const catalog=await storeRequest('catalog');bootStage(88,'Preparing your desktop…');bootStage(100,'Workspace ready');if(await finishBoot()){stopRecovery();recoveryAttempts=0;recoveryAccount=null;recoveryLast=null;$('gateRetry').hidden=true;if(catalog.ok&&!workspaceLock?.isLocked()){try{restoreWorkspace();restoreOptionalWorkspace()}catch(_){osNotice('Some saved applications could not be restored. Open them manually.')}}else if(!catalog.ok&&!workspaceLock?.isLocked())osNotice('Application catalog unavailable. Your sign-in is intact; retry from App Store.');hostMessage('blackcell-os-ready');if(owner&&!preview)void import('./blackcell-soc-client.js?v=1').then(m=>{if(!active||leaving||!owner)return;securityNotifications=m.mountSecurityNotifications(client,{host:$('desktop').querySelector('.topright'),accountId:storeProfile,usable:()=>active&&owner&&!leaving&&bootComplete&&!workspaceLock?.isLocked()&&!$('desktop').hidden,openAdmin:()=>openAppOrStore('administration'),notice:osNotice})}).catch(()=>{});}windows.get('store')?.refreshStore?.();if(!runtimeWired){runtimeWired=true;warmAppComponents();for(const event of ['pointerdown','keydown','touchstart','wheel','pointermove'])window.addEventListener(event,()=>void activity(),{passive:true});window.addEventListener('focus',()=>void recheck());document.addEventListener('visibilitychange',()=>{if(!document.hidden)void recheck()});setInterval(()=>{if(!active||leaving)return;const idle=Date.now()-last;if(idle>=IDLE){void signOut(true);return}if(bootComplete&&!workspaceLock?.isLocked()&&desktopPrefs.autoLockMinutes>0&&idle>=desktopPrefs.autoLockMinutes*60000)lockWorkspace()},5000);setInterval(()=>{if(!document.hidden)void recheck()},60000);}}}}catch(error){console.error('BLACKCELL OS startup interrupted',error?.osStep||error?.name||'startup');pauseVerification(error?.osStep?error.osStep+' is taking too long.':'BLACKCELL OS startup could not complete.')}finally{bootInProgress=false}}
if(!preview){$('gateRetry').addEventListener('click',()=>void retryVerification());window.addEventListener('online',()=>{if($('gate').dataset.state==='paused')void retryVerification()});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$('gate').dataset.state==='paused')void retryVerification()});await bootOS()}

async function refreshCloudDesktop(){if(preview||!active||leaving||!storeProfile||cloudDesktopReading||document.hidden||appDrag)return;cloudDesktopReading=true;const uid=storeProfile,rev=cloudDesktopRevision;try{await cloudDesktopWrites;if(uid!==storeProfile||rev!==cloudDesktopRevision)return;const {data,error}=await client.from('corp_os_workspace_preferences').select('kind,value').eq('user_id',uid);if(error||uid!==storeProfile||rev!==cloudDesktopRevision||!active||leaving||appDrag)return;const keys={worlds:worldInstallKey(),dock:dockPreferenceKey(),layout:layoutKey(),settings:prefKey()};cloudDesktopAccount=uid;workspaceCloudReady=true;let changed=false;for(const row of data||[]){if(!Object.hasOwn(keys,row.kind))continue;const value=JSON.stringify(row.value);if(cloudDesktopCache.get(keys[row.kind])!==value){changed=true;for(const {store} of preferenceStores())try{store.setItem(keys[row.kind],value)}catch(_){}}}if(changed){readWorldInstalls();readDockPreferences();readAppLayout();initDesktopPrefs();syncStore();window.dispatchEvent(new Event('blackcell:widget-sync'))}}finally{cloudDesktopReading=false}}
window.addEventListener('focus',()=>void refreshCloudDesktop().catch(()=>{}));document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshCloudDesktop().catch(()=>{})});

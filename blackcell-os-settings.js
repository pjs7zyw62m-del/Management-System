/* BLACKCELL OS – real account settings and storage management. */
import {mountWallpaperControls} from './blackcell-os-wallpaper-settings.js?v=1';
export function mountSettings(host,api){
 const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
 const btn=(t,fn,cls='bc-settings-button')=>{const n=el('button',cls,t);n.type='button';n.onclick=fn;return n};
 host.classList.add('bc-settings','bc-system-settings');const navigation=el('nav','bc-settings-nav'),pane=el('div','bc-settings-pane'),toolbar=el('div','bc-settings-toolbar'),body=el('main','bc-settings-content');navigation.setAttribute('aria-label','Settings sections');pane.append(toolbar,body);host.append(navigation,pane);
 const groups=[['home','Settings','⚙','#777980','settings home search'],['general','General','⚙','#777980','workspace device settings date time clock military 24-hour 12-hour'],['account','BLACKCELL Account','◉','#537baa','identity profile clearance sign in'],['appearance','Appearance','◐','#41434c','dark glass wallpaper dock windows desktop controls motion search'],['sound','Sound','♪','#d65076','volume audio notifications tones'],['security','Privacy & Security','◇','#388ad3','password lock screen inactivity session restart sign out'],['storage','Storage','▱','#777980','cloud drive quota files photos videos space'],['apps','Applications','▦','#3187d9','install uninstall app store'],['updates','Software Update','↻','#777980','release version automatic updates'],['about','About','ⓘ','#777980','version platform build']];
 if(api.isOwner?.())groups.push(['administrator','Administrator Settings','◆','#454b58','owner corporate administration personnel security access']);
 let section=groups.some(x=>x[0]===api.initialSection)?api.initialSection:'home',closed=false,generation=0,storageData=null,breakdown=null,storageError='',loading=false,buttons=new Map();
 let history=section==='home'?['home']:['home',section],historyIndex=history.length-1;const search=el('input','bc-settings-search');search.type='search';search.placeholder='Search';search.setAttribute('aria-label','Search System Settings');const account=api.account(),identity=btn('',()=>select('account'),'bc-settings-identity'),avatar=el('span','bc-settings-avatar',(account.name||'B').trim().slice(0,1).toUpperCase()||'B'),identityText=el('span','bc-settings-identity-text');identityText.append(el('strong','',account.name||'BLACKCELL Member'),el('small','','BLACKCELL Account'));identity.append(avatar,identityText);navigation.append(search,identity);const navList=el('div','bc-settings-navlist');navigation.append(navList);const empty=el('p','bc-settings-no-results','No matching settings.');empty.hidden=true;
 for(const [id,label,icon,color] of groups){if(id==='account'||id==='home')continue;const b=btn('',()=>select(id),'bc-settings-navbtn');const art=el('span','bc-settings-glyph',icon);art.style.background=color;b.append(art,el('span','',label));navList.append(b);buttons.set(id,b)}navList.append(empty);buttons.set('account',identity);
 const back=btn('‹',()=>{if(historyIndex>0)select(history[--historyIndex],false)},'bc-settings-history'),forward=btn('›',()=>{if(historyIndex<history.length-1)select(history[++historyIndex],false)},'bc-settings-history');back.setAttribute('aria-label','Back');forward.setAttribute('aria-label','Forward');const historyGroup=el('div','bc-settings-history-group'),toolbarTitle=el('strong','bc-settings-toolbar-title','System Settings');historyGroup.append(back,forward);const navToggle=btn('☰',()=>{host.classList.toggle('bc-settings-show-nav');navToggle.setAttribute('aria-expanded',String(host.classList.contains('bc-settings-show-nav')))},'bc-settings-nav-toggle');navToggle.setAttribute('aria-label','Show settings categories');navToggle.setAttribute('aria-expanded','false');toolbar.append(navToggle,historyGroup,toolbarTitle);
 search.oninput=()=>{const q=search.value.trim().toLowerCase();let count=0;for(const [id,label,icon,color,terms] of groups){const b=buttons.get(id);if(!b)continue;b.hidden=!!q&&!(label+' '+terms).toLowerCase().includes(q);if(!b.hidden)count++}empty.hidden=!!count};
 function panel(title,subtitle){const p=el('section','bc-settings-panel');if(title)p.append(el('h2','',title));if(subtitle)p.append(el('p','bc-settings-muted',subtitle));body.append(p);return p}
 function row(p,label,value,detail){const r=el('div','bc-settings-row'),copy=el('div','bc-settings-copy');copy.append(el('strong','',label));if(detail)copy.append(el('small','',detail));r.append(copy);if(value instanceof Node)r.append(value);else r.append(el('span','bc-settings-value',String(value??'—')));p.append(r);return r}
 const n=x=>Math.max(0,Number(x)||0);
 function bytes(x){const a=n(x);return a>=1073741824?(a/1073741824).toFixed(2).replace(/\.?0+$/,'')+' GB':a>=1048576?(a/1048576).toFixed(1).replace(/\.0$/,'')+' MB':a>=1024?(a/1024).toFixed(1).replace(/\.0$/,'')+' KB':a+' B'}
 function select(id,record=true){
  if(closed||!api.alive()||!groups.some(g=>g[0]===id)||(id==='administrator'&&!api.isOwner?.()))return;
  if(record&&id!==section){history=history.slice(0,historyIndex+1);history.push(id);historyIndex=history.length-1}section=id;body.scrollTop=0;host.classList.remove('bc-settings-show-nav');navToggle.setAttribute('aria-expanded','false');
  // Render the requested section before saving its location. A failed
  // workspace persistence operation must never swallow navigation.
  render();try{api.onSection?.(id)}catch(_){}
  if(id==='storage')void loadStorage()
 }
 function refresh(){if(closed)return;render();if(section==='storage')void loadStorage()}
 async function rpc(action){const cfg=window.BLACKCELL_CORP_CONFIG;const {data,error}=await api.client.auth.getSession();if(error||!data?.session?.access_token||!cfg?.url||!cfg?.publishableKey)throw Error('Session unavailable');const r=await fetch(cfg.url+'/functions/v1/blackcell-os-private-drive?action='+action,{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,apikey:cfg.publishableKey,'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(35000)});const out=await r.json();if(!r.ok||!out.ok)throw Error(out.error||'Storage unavailable');return out}
 async function loadStorage(){if(closed||loading||!api.alive())return;loading=true;storageError='';if(section==='storage')render();const seq=++generation;try{if(api.preview){storageData={usedBytes:0,quotaBytes:2147483648,maxBytes:268435456,fileCount:0,reservedBytes:0,legacyBytes:0};breakdown={photos:0,videos:0,documents:0,other:0}}else{const [usage,list]=await Promise.all([rpc('usage'),rpc('list')]);if(closed||seq!==generation||!api.alive())return;storageData=usage;breakdown={photos:0,videos:0,documents:0,other:0};for(const file of list.rows||[]){if(file.state!=='ready')continue;const ext=String(file.path).split('.').at(-1).toLowerCase();const type=/^(jpe?g|png|gif|webp|heic|heif|avif|tiff?|bmp)$/.test(ext)?'photos':/^(mp4|mov|m4v|webm|avi|mkv|3gp)$/.test(ext)?'videos':/^(pdf|txt|docx?|xlsx?|pptx?|csv|rtf|pages|numbers|key|md|json)$/.test(ext)?'documents':'other';breakdown[type]+=n(file.size_bytes)}}}catch(e){if(!closed&&seq===generation){storageData=null;breakdown=null;storageError='Storage usage is unavailable. Refresh to retry.'}}finally{loading=false;if(!closed&&seq===generation&&section==='storage'&&api.alive())render()}}
 function render(){
  if(closed||!api.alive())return;if(section==='administrator'&&!api.isOwner?.())section='home';host.dataset.settingsSection=section;const previous=body.scrollTop;body.replaceChildren();for(const [id,b] of buttons){b.classList.toggle('selected',id===section);b.setAttribute('aria-current',id===section?'page':'false')}
  const group=groups.find(g=>g[0]===section),title=group[1],head=el('header','bc-settings-header'),art=el('span','bc-settings-hero-icon',group[2]);art.style.background=group[3];toolbarTitle.textContent=title;back.disabled=historyIndex<=0;forward.disabled=historyIndex>=history.length-1;head.append(art,el('h1','',title));if(section==='general')head.append(el('p','','Manage your BLACKCELL workspace, software updates, storage and account preferences.'));if(section!=='home'&&section!=='updates')body.append(head);
  const account=api.account(),prefs=api.preferences();
  if(section==='home'){
   body.append(el('h1','bc-settings-home-title','Settings'));
   const profile=btn('',()=>select('account'),'bc-settings-home-account'),pic=el('span','bc-settings-avatar',(account.name||'B').trim().slice(0,1).toUpperCase()||'B'),copy=el('span','bc-settings-home-account-copy');copy.append(el('strong','',account.name||'BLACKCELL Member'),el('small','','BLACKCELL Account, private storage, and more'));profile.append(pic,copy,el('span','bc-settings-chevron','›'));body.append(profile);
   const rows=[[['general','General','⚙','#929298'],['updates','Software Update','↻','#777980'],['appearance','Appearance','◐','#343439'],['appearance','Display & Home Screen','☀','#0984ff'],['appearance','Wallpaper','✿','#08b5d5']],[['sound','Sounds & Haptics','♪','#f73c65']],[['security','Privacy & Security','◇','#0984ff']],[['storage','BLACKCELL Storage','☁','#159bed'],['apps','Apps','▦','#6257ed']]];
   if(api.isOwner?.())rows.push([['administrator','Administrator Settings','◆','#494f60']]);
   const searchHome=el('input','bc-settings-home-search');searchHome.type='search';searchHome.placeholder='Search Settings';searchHome.setAttribute('aria-label','Search Settings');
   const groupBox=el('div','bc-settings-home-groups');body.append(groupBox,searchHome);
   const draw=()=>{groupBox.replaceChildren();const q=searchHome.value.trim().toLowerCase();for(const entries of rows){const filtered=entries.filter(x=>!q||(x[1]+' '+(groups.find(g=>g[0]===x[0])?.[4]||'')).toLowerCase().includes(q));if(!filtered.length)continue;const p=el('section','bc-settings-home-group');for(const [id,label,glyph,color] of filtered){const b=btn('',()=>{select(id);if(label==='Wallpaper')body.querySelector('.bc-settings-wallpaper-anchor')?.scrollIntoView({block:'start'})},'bc-settings-home-row');const art=el('span','bc-settings-glyph',glyph);art.style.background=color;b.append(art,el('span','bc-settings-home-label',label),el('span','bc-settings-chevron','›'));p.append(b)}groupBox.append(p)}if(!groupBox.childElementCount)groupBox.append(el('p','bc-settings-muted','No matching settings.'))};searchHome.oninput=draw;draw();
  }else if(section==='administrator'){
   if(!api.isOwner?.())return;
   const p=panel('Administrator Settings','Verified owner only. Corporate controls are managed in the existing secure Administration application.');
   row(p,'Corporate administration',btn('Open Administration ›',()=>api.openAdmin?.()),'Personnel, access, security, system configuration and operational oversight.');
   const q=panel('Your general settings','The same personal settings available to every BLACKCELL OS member.');row(q,'General Settings',btn('Open Settings ›',()=>select('home')));
  }else if(section==='general'){
   const links=(ids)=>{const p=panel();p.classList.add('bc-settings-link-panel');for(const id of ids){const g=groups.find(x=>x[0]===id),b=btn('',()=>select(id),'bc-settings-link-row'),icon=el('span','bc-settings-glyph',g[2]);icon.style.background=g[3];b.append(icon,el('span','',g[1]),el('span','bc-settings-chevron','›'));p.append(b)}};links(['updates','about','storage']);links(['account','apps']);links(['appearance','sound','security']);
   const timePanel=panel('Date & Time','Choose how time appears on your desktop. Uses your device’s local time zone.');const format=el('select','bc-settings-button');format.setAttribute('aria-label','Desktop clock format');for(const [value,label] of [['12h','12-hour (AM/PM)'],['24h','24-hour (Military time)']]){const option=el('option','',label);option.value=value;format.append(option)}format.value=prefs.desktopClockFormat==='24h'?'24h':'12h';const timeNotice=el('p','bc-settings-muted');timeNotice.setAttribute('role','status');format.onchange=()=>{const result=api.setPreference('desktopClockFormat',format.value);format.value=api.preferences().desktopClockFormat==='24h'?'24h':'12h';timeNotice.textContent=result?.message||'Clock format updated.';window.BLACKCELL_LIVE_UPDATE?.clean?.(format)};row(timePanel,'Clock format',format);
   const barClock=el('input','bc-settings-toggle');barClock.type='checkbox';barClock.checked=prefs.desktopClockVisible!==false;barClock.setAttribute('aria-label','Show clock in menu bar');barClock.onchange=()=>{const result=api.setPreference('desktopClockVisible',barClock.checked);barClock.checked=api.preferences().desktopClockVisible!==false;timeNotice.textContent=result?.message||'Menu bar updated.';window.BLACKCELL_LIVE_UPDATE?.clean?.(barClock)};
   row(timePanel,'Show clock in menu bar',barClock,'Hide the time while keeping Secure Session visible.');
   const widgetClock=el('input','bc-settings-toggle');widgetClock.type='checkbox';widgetClock.checked=api.clockWidgetVisible?.()===true;widgetClock.setAttribute('aria-label','Show Ambient Clock');widgetClock.onchange=()=>{const result=api.setClockWidgetVisible?.(widgetClock.checked);widgetClock.checked=api.clockWidgetVisible?.()===true;timeNotice.textContent=result?.message||'Clock widget preference updated.';window.BLACKCELL_LIVE_UPDATE?.clean?.(widgetClock)};
   row(timePanel,'Show Ambient Clock',widgetClock,'Show borderless time and date over the computer wallpaper. Tablet and phone retain the compact Clock widget.');timePanel.append(timeNotice);
   const ambient=panel('Ambient Clock','Customize the wallpaper clock independently of the menu bar. Drag the clock to move it anywhere on your computer desktop.');
   const saved=el('p','bc-settings-muted');saved.setAttribute('role','status');
   const commit=(key,value,control)=>{const result=api.setPreference(key,value);saved.textContent=result?.message||'Appearance updated.';window.BLACKCELL_LIVE_UPDATE?.clean?.(control);return api.preferences()[key]};
   function range(key,label,min,max,step,unit){const group=el('div','bc-ambient-setting-range'),input=el('input');input.type='range';input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(prefs[key]);input.setAttribute('aria-label',label);const output=el('output','bc-ambient-setting-value',input.value+unit);group.append(input,output);input.oninput=()=>output.textContent=input.value+unit;input.onchange=()=>{input.value=String(commit(key,Number(input.value),input));output.textContent=input.value+unit};row(ambient,label,group)}
   range('ambientClockSize','Clock size',40,160,1,' px');range('ambientDateSize','Date size',12,34,1,' px');range('ambientOpacity','Opacity',20,100,1,'%');
   function choice(key,label,values){const control=el('select','bc-settings-button');control.setAttribute('aria-label',label);for(const [value,title] of values){const option=el('option','',title);option.value=value;control.append(option)}control.value=prefs[key];control.onchange=()=>control.value=commit(key,control.value,control);row(ambient,label,control)}
   choice('ambientWeight','Font weight',[['thin','Thin'],['light','Light'],['regular','Regular'],['medium','Medium']]);
   choice('ambientColor','Text color',[['auto','White with contrast shadow'],['white','White'],['dark','Dark']]);
   const position=el('select','bc-settings-button');position.setAttribute('aria-label','Ambient Clock position');for(const [value,label] of [['left','Left'],['center','Center'],['right','Right'],['custom','Custom (drag to move)']]){const option=el('option','',label);option.value=value;if(value==='custom')option.disabled=true;position.append(option)}position.value=api.ambientPosition?.()||'center';position.onchange=()=>{const result=api.setAmbientPosition?.(position.value);position.value=api.ambientPosition?.()||'center';saved.textContent=result?.message||'Position updated.';window.BLACKCELL_LIVE_UPDATE?.clean?.(position)};row(ambient,'Position',position);
   for(const [key,label] of [['ambientTimeVisible','Show time'],['ambientDateVisible','Show date']]){const control=el('input','bc-settings-toggle');control.type='checkbox';control.checked=prefs[key]!==false;control.setAttribute('aria-label',label);control.onchange=()=>control.checked=commit(key,control.checked,control)!==false;row(ambient,label,control)}
   ambient.append(saved);
  }else if(section==='account'){
   const p=panel('Corporate identity','Your verified identity and access level.');row(p,'Display name',account.name);row(p,'Account',account.username);row(p,'Access',account.access);row(p,'Clearance',account.clearance);
   const q=panel('Profile');row(q,'Personal profile',btn('Open profile ›',()=>api.openOrStore('person')),'Manage your profile using the existing profile app.');
  }else if(section==='storage'){
   const p=panel('BLACKCELL Storage',api.preview?'Design preview · No account data':'Private cloud drive · Account-specific usage');
   if(!storageData){p.append(el('p','bc-settings-muted',loading?'Loading storage usage…':storageError||'Storage usage not loaded.'))}
   else{
    const used=n(storageData.usedBytes),reserved=n(storageData.reservedBytes),quota=n(storageData.quotaBytes),free=Math.max(0,quota-used-reserved);p.append(el('div','bc-settings-storage-total',bytes(used)+' of '+bytes(quota)+' used'));const track=el('div','bc-settings-storage-bar');track.setAttribute('role','img');track.setAttribute('aria-label',bytes(used)+' stored, '+bytes(reserved)+' reserved, '+bytes(free)+' available');const values=breakdown?[['Photos',breakdown.photos,'#efa654'],['Videos',breakdown.videos,'#538bda'],['Documents',breakdown.documents,'#a577d1'],['Other files',breakdown.other,'#9c9eaf']]:[['Private files',used,'#d94c62']];
    for(const [label,value,color] of [...values,['Reserved uploads',reserved,'#b88654']]){if(value<=0)continue;const segment=el('span');segment.style.width=(quota?Math.min(100,value/quota*100):0)+'%';segment.style.background=color;track.append(segment)}
    p.append(track);for(const [label,value,color] of values){const r=row(p,label,bytes(value));const dot=el('span','bc-settings-dot');dot.style.background=color;r.querySelector('.bc-settings-copy').prepend(dot)}
    row(p,'Available',bytes(free));row(p,'Upload limit',bytes(storageData.maxBytes));row(p,'Private files',String(n(storageData.fileCount)));if(reserved)row(p,'Reserved uploads',bytes(reserved),'Incomplete uploads count toward your allowance.');if(n(storageData.legacyBytes))row(p,'Legacy storage',bytes(storageData.legacyBytes),'Older private files, tracked separately.');
   }
   p.append(btn(loading?'Refreshing…':'Refresh storage',()=>void loadStorage()));const q=panel('Manage storage');row(q,'Files',btn('Open Files ›',()=>api.openOrStore('files')));row(q,'Photos and videos',btn('Open Photos ›',()=>api.openOrStore('personalphotos')));row(q,'Applications',btn('View apps ›',()=>select('apps')),'Installed web apps do not reserve native package space.');
  }else if(section==='apps'){
   const apps=api.catalog(),installed=apps.filter(a=>a.installed),p=panel('Installed applications',api.preview?'Design preview':(installed.length+1)+' installed, plus built-in System Settings');
   row(p,'App Store','Protected','Always installed.');row(p,'System Settings','Built in','Part of BLACKCELL OS; no installation required.');for(const a of installed){const action=btn('Open',()=>api.openOrStore(a.id));row(p,a.title,action,'Installed · Cloud application')}
   const q=panel('App management','Reinstall or uninstall available apps. Saved account data is not removed.');q.append(btn('Manage in App Store ›',()=>api.openStore('installed')));
  }else if(section==='appearance'){
   const p=panel('Wallpaper & appearance','Make BLACKCELL feel like your own device. Preferences sync across your devices where cloud workspace sync is available.');const savedStatus=el('p','bc-settings-muted');savedStatus.setAttribute('role','status');savedStatus.setAttribute('aria-live','polite');for(const [key,label,detail] of [['reduceMotion','Reduce motion','Disable decorative interface transitions. Install and uninstall timing stays unchanged.'],['dockLabels','Dock labels','Show labels beneath dock icons.'],['dockAutoHide','Automatically hide the Dock','Dock hides when idle. On iPhone tap Show Dock or swipe up from the bottom; on iPad and desktop reveal from the bottom edge. Turn off to keep it visible.']]){const toggle=el('input','bc-settings-toggle');toggle.type='checkbox';toggle.checked=!!prefs[key];toggle.setAttribute('aria-label',label);toggle.onchange=()=>{const result=api.setPreference(key,toggle.checked);toggle.checked=!!api.preferences()[key];savedStatus.textContent=result?.message||'Preference changed.';savedStatus.style.color=result?.ok===false?'#ef9aa8':'#8bd6ad'};const control=row(p,label,toggle,detail);control.querySelector('.bc-settings-copy').addEventListener('click',()=>toggle.click())}const clear=el('input','bc-settings-toggle');clear.type='checkbox';clear.checked=prefs.desktopClean!==false;
   clear.setAttribute('aria-label','Clean macOS-style desktop');
   clear.onchange=()=>{const r=api.setPreference('desktopClean',clear.checked);clear.checked=api.preferences().desktopClean!==false;savedStatus.textContent=r.message||'Desktop appearance updated.'};
   if(!document.documentElement.classList.contains('bc-os-phone')&&(innerWidth>620||document.documentElement.classList.contains('bc-os-tablet')))row(p,'Desktop layout','Clean Desktop','Your computer or tablet always uses the wallpaper-first desktop with movable shortcuts, widgets and the Dock.');
   else row(p,'Clean macOS-style desktop',clear,'Show a quiet wallpaper-first desktop; open apps from the Dock, search or Applications.');
   if(!document.documentElement.classList.contains('bc-os-phone')&&(innerWidth>620||document.documentElement.classList.contains('bc-os-tablet'))){
    const searchVisible=el('input','bc-settings-toggle');searchVisible.type='checkbox';searchVisible.checked=prefs.desktopSearchVisible!==false;searchVisible.setAttribute('aria-label','Show Search or Ask on desktop');
    searchVisible.onchange=()=>{const result=api.setPreference('desktopSearchVisible',searchVisible.checked);searchVisible.checked=api.preferences().desktopSearchVisible!==false;savedStatus.textContent=result?.message||'Search appearance updated.'};
    row(p,'Show Search or Ask on desktop',searchVisible,'Keep the small floating search bar visible on computer and tablet when the desktop is clear. Turn off to use the menu-bar search icon or Ctrl / Command + Space.');
   }
   const dockPosition=el('select','bc-settings-button');dockPosition.setAttribute('aria-label','Dock position');
   for(const [value,label] of [['bottom','Bottom'],['left','Left side'],['right','Right side']]){const o=el('option','',label);o.value=value;dockPosition.append(o)}
   dockPosition.value=['bottom','left','right'].includes(prefs.dockPosition)?prefs.dockPosition:'bottom';
   dockPosition.onchange=()=>{
    const r=api.setPreference('dockPosition',dockPosition.value);dockPosition.value=api.preferences().dockPosition||'bottom';
    savedStatus.textContent=r.message||'Dock position updated.';
   };
   row(p,'Dock position',dockPosition,'Place the Dock at the bottom, left or right on desktop and tablet. Phones keep the bottom Dock.');
      row(p,'Glass appearance','BLACKCELL Midnight','Dark translucent windows, a floating Dock, and silver typography.');
   p.append(savedStatus);
   const windowsPanel=panel('Windows','Customize the red, yellow and green controls on desktop. All desktop title bars stay slim; phone and tablet keep their larger touch targets.');
   const controlSize=el('select','bc-settings-button');controlSize.setAttribute('aria-label','Window control size');
   const sizes=[['small','Small (12 px)'],['medium','Medium (15 px)'],['large','Large (19 px)']];
   for(const [value,label] of sizes){const o=el('option','',label);o.value=value;controlSize.append(o)}
   controlSize.value=sizes.some(x=>x[0]===prefs.windowControlSize)?prefs.windowControlSize:'small';
   const sample=el('div','bc-window-control-sample');sample.setAttribute('role','img');sample.setAttribute('aria-label','Preview of red, yellow and green window controls');
   for(const name of ['red','yellow','green'])sample.append(el('i',name));
   const sizeNotice=el('p','bc-settings-muted');sizeNotice.setAttribute('role','status');
   const updateSample=()=>{sample.dataset.size=controlSize.value;sample.setAttribute('aria-label','Window controls preview: '+controlSize.value)};
   controlSize.onchange=()=>{const result=api.setPreference('windowControlSize',controlSize.value);controlSize.value=api.preferences().windowControlSize||'small';updateSample();sizeNotice.textContent=result?.message||'Window control size updated.';sizeNotice.style.color=result?.ok===false?'#ef9aa8':'#8bd6ad'};
   updateSample();row(windowsPanel,'Window control size',controlSize,'Applies immediately to open desktop windows and new windows.');row(windowsPanel,'Preview',sample);windowsPanel.append(sizeNotice);
   const wallpapers=panel('Wallpaper Studio','Choose a BLACKCELL wallpaper or use your own photograph. Pictures remain private to your account.');
   wallpapers.classList.add('bc-settings-wallpaper-anchor');mountWallpaperControls(wallpapers,{api,prefs,el,btn,row});
   }else if(section==='sound'){
   const system=window.BLACKCELL_SYSTEM_SOUNDS;
   const p=panel('System sounds','Original BLACKCELL tones inspired by the restraint of a desktop operating system. These preferences apply to this browser and do not change media playback volume.');
   const current=system?.preferences?.()||{enabled:false,volume:.35,available:false};
   const toggle=el('input','bc-settings-toggle');toggle.type='checkbox';toggle.checked=current.enabled;toggle.disabled=!current.available;toggle.setAttribute('aria-label','Enable system sounds');
   const volume=el('input','bc-settings-button');volume.type='range';volume.min='0';volume.max='100';volume.step='5';volume.value=String(Math.round(current.volume*100));volume.setAttribute('aria-label','System sound volume');volume.disabled=!current.available;
   const notice=el('p','bc-settings-muted','');notice.setAttribute('role','status');
   const playbackButtons=[];let playbackSerial=0;
   const stop=btn('Stop playback',()=>{++playbackSerial;system?.stop?.();notice.textContent='Playback stopped.';for(const b of playbackButtons)b.disabled=!system?.preferences?.().enabled;stop.disabled=true});
   stop.disabled=true;
   function previewButton(id,label){
    const button=btn('Play',()=>{});button.setAttribute('aria-label','Play '+label);button.disabled=!current.available||!current.enabled;
    playbackButtons.push(button);
    button.onclick=async event=>{
     const serial=++playbackSerial;stop.disabled=false;notice.textContent='Playing '+label+'…';
     try{
      const result=await system?.preview?.(event,id);
      if(serial!==playbackSerial)return;
      notice.textContent=result?.ok?'Playback completed: '+label+'.':({muted:'Enable system sounds and raise volume above zero.',announcement:'Startup announcement is still playing. Try again when it finishes.',blocked:'Browser denied audio playback. Tap Play again.',timeout:'Playback did not finish. Try again.',busy:'Another sound is playing.',gesture:'Tap Play directly.',stopped:'Playback stopped.'}[result?.reason]||'The audio player could not play this sample.');
     }catch(_){if(serial===playbackSerial)notice.textContent='Audio playback failed. Try again.'}
     finally{if(serial===playbackSerial)stop.disabled=true}
    };return button;
   }
   toggle.onchange=()=>{const prefs=system.setPreference({enabled:toggle.checked});for(const b of playbackButtons)b.disabled=!prefs.enabled;if(!prefs.enabled){++playbackSerial;stop.disabled=true}notice.textContent=prefs.enabled?'System sounds enabled.':'System sounds muted.'};
   volume.oninput=()=>{system.setPreference({volume:Number(volume.value)/100});notice.textContent='System sound volume: '+volume.value+'%'};
   row(p,'System sounds',toggle,'Startup, opening apps, window controls, security lock, incoming iMessage and system notices.');
   row(p,'Volume',volume,'Controls system sound previews, not music or video playback.');
   row(p,'Playback',stop,'Choose any sound below to hear it. Only one preview plays at a time.');
   if(!current.available)notice.textContent='Audio playback is not available in this browser.';
   p.append(notice);
   const library=system?.library?.()||[{id:'test',label:'Classic sample',group:'System'}];
   for(const group of ['System','New tones','Voice recordings']){
    const entries=library.filter(x=>x.group===group);if(!entries.length)continue;
    const collection=panel(group,group==='Voice recordings'?'Original BLACKCELL sign-in and startup audio files. Previewing them does not initiate authentication.':group==='New tones'?'Original BLACKCELL sound designs for auditioning.':'Sounds used by BLACKCELL OS.');
    for(const item of entries)row(collection,item.label,previewButton(item.id,item.label));
   }
   }else if(section==='security'){
   const p=panel('Session & screen lock','Choose your preferred BLACKCELL OS idle-lock interval. Your account setting synchronizes across devices where cloud preferences are available.');row(p,'Status',api.preview?'Preview':'Verified');row(p,'Corporate session inactivity limit','60 minutes','The corporate session signs out after 60 minutes of inactivity. This is separate from the adjustable screen lock.');const auto=el('select','bc-settings-button');auto.setAttribute('aria-label','Automatically lock workspace');for(const minutes of [1,5,10,15,30,60,0]){const o=el('option','',minutes===0?'Never':minutes+' minute'+(minutes===1?'':'s'));o.value=String(minutes);auto.append(o)}auto.value=String(prefs.autoLockMinutes??5);const saved=el('p','bc-settings-muted');saved.setAttribute('role','status');auto.onchange=()=>{const result=api.setPreference('autoLockMinutes',Number(auto.value));auto.value=String(api.preferences().autoLockMinutes);saved.textContent=result?.message||'Updated.'};row(p,'Lock workspace after',auto,'Choose 30 or 60 minutes, or another interval. Never disables the workspace lock only; corporate sign-out at 60 minutes still applies.');row(p,'Lock Screen',btn('Lock',api.lock),'Require your account password to resume the desktop.');row(p,'Log Off',btn('Log Off',api.logOff),'Return to OS login while keeping the corporate session and open apps.');row(p,'Restart',btn('Restart',api.restart),'Reload the desktop and restore saved window layout.');p.append(saved);row(p,'Private storage','Encrypted');row(p,'Sign out',btn('Sign out',api.signOut,'bc-settings-button danger'),'End the current corporate session.');if(api.preview){const buttons=p.querySelectorAll('button');if(buttons.length)buttons[buttons.length-1].disabled=true;}
  }else if(section==='updates'){
   const wrap=el('section','bc-update-screen'),policy=el('section','bc-update-policy'),card=el('section','bc-update-card');
   const installed=document.querySelector('meta[name="blackcell-os-client-build"]')?.content||'Unknown';
   const versionNumber=build=>String(build||'Unknown').split('-')[0];
   const friendly=build=>String(build||'').split('-').slice(1).map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' ');
   const notice=el('p','bc-update-notice');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
   for(const [label,value] of [['Automatic Updates','Off'],['Release Channel','Published releases'],['Installed Version','BLACKCELL OS '+versionNumber(installed)]]){
    const line=el('div','bc-update-row');line.append(el('span','',label),el('span','bc-update-value',value));policy.append(line)
   }
   const releaseHead=el('div','bc-update-release-head'),mark=el('div','bc-update-mark','BC');mark.setAttribute('aria-hidden','true');
   const releaseText=el('div','bc-update-release-text'),version=el('h2','','BLACKCELL OS '+versionNumber(installed)),name=el('p','bc-update-name',friendly(installed)||'Current version'),publisher=el('p','bc-update-publisher','BLACKCELL Corporation · Web app update');releaseText.append(version,name,publisher);releaseHead.append(mark,releaseText);
   const summary=el('p','bc-update-summary','Check for the latest published BLACKCELL OS release.');
   const notes=el('ul','bc-update-notes');notes.hidden=true;
   const progress=el('div','bc-update-progress');progress.hidden=true;progress.setAttribute('role','progressbar');progress.setAttribute('aria-label','Software update in progress');progress.append(el('span'));
   const actions=el('div','bc-update-actions');let verifiedBuild='',working=false,installing=false;
   const live=()=>!closed&&api.alive()&&section==='updates'&&wrap.isConnected;
   const install=btn('Update Now',async()=>{
    if(!live()||working||!verifiedBuild||api.preview)return;
    working=true;const expected=verifiedBuild;install.disabled=true;check.disabled=true;progress.hidden=false;notice.textContent='Preparing applications and saving your workspace…';
    try{const result=await window.BLACKCELL_LIVE_UPDATE?.install?.(expected);if(!live())return;
     if(result?.ok){installing=true;notice.textContent='Installing the verified release…';return}
     notice.textContent=result?.error||'Update unavailable. Check again.';
    }catch(_){if(live())notice.textContent='Update failed. Your session has been retained.'}
    finally{working=false;if(live()&&!installing){verifiedBuild='';install.hidden=true;check.disabled=false;progress.hidden=true}}
   },'bc-update-primary');install.hidden=true;
   const check=btn('Check for Updates',async()=>{
    if(!live()||working||installing)return;
    working=true;verifiedBuild='';install.hidden=true;check.disabled=true;progress.hidden=false;notes.hidden=true;notes.replaceChildren();notice.textContent='Checking the published release…';summary.textContent='Verifying the release manifest and published website.';
    try{
     const result=await window.BLACKCELL_LIVE_UPDATE?.show?.();if(!live())return;
     if(!result||result.error){summary.textContent='The published release could not be verified.';notice.textContent=result?.error||'Update service unavailable.';return}
     const build=result.build||installed;version.textContent='BLACKCELL OS '+versionNumber(build);name.textContent=result.release?.title||friendly(build)||'Published release';
     summary.textContent=result.release?.summary||(result.available?'A verified BLACKCELL OS update is available. Save unfinished work before installing.':'BLACKCELL OS is up to date.');
     for(const item of result.release?.notes||[])notes.append(el('li','',item));notes.hidden=!notes.childElementCount;
     if(result.available){verifiedBuild=build;install.hidden=false;install.disabled=false;notice.textContent='Update available. Choose Update Now when ready.';}
     else notice.textContent='You have the latest verified published release.';
    }catch(_){if(live()){summary.textContent='Unable to verify the published release.';notice.textContent='Check your connection and retry.'}}
    finally{working=false;if(live()){check.disabled=false;progress.hidden=true}}
   },'bc-update-secondary');
   const tonight=btn('Update Tonight',()=>{},'bc-update-secondary');tonight.disabled=true;tonight.title='Unattended installation is not supported in BLACKCELL OS.';
   const footer=el('p','bc-update-footnote','Checking for updates never installs them. Choose Update Now to install the verified release without manually refreshing. Automatic installation is off. Restarting or reloading the website can still load newly published web assets. Update Tonight is unavailable. Save unfinished work before updating.');
   actions.append(install,check,tonight);card.append(releaseHead,summary,notes,progress,notice,actions);wrap.append(policy,card,footer);body.append(wrap);
   if(api.preview){check.disabled=true;summary.textContent='Design preview only. Sign in to verify and install published releases.';notice.textContent='No update will be installed in preview.'}
   else queueMicrotask(()=>{if(live())check.click()});
   }else{const p=panel('BLACKCELL OS','Obsidian Edition');row(p,'Platform','Cloud workspace');row(p,'Version',document.querySelector('meta[name="blackcell-os-client-build"]')?.content||'Obsidian');row(p,'Storage','BLACKCELL Storage');p.append(el('p','bc-settings-motto','CONTROL IS EVERYTHING.'))}
  body.scrollTop=previous;
 }
 const change=()=>{if(section==='storage')void loadStorage()};window.addEventListener('bc-private-files-changed',change);try{api.onSection?.(section)}catch(_){}render();if(section==='storage')void loadStorage();
 return {select,refresh:()=>{if(!closed&&section==='apps')render()},dispose(){closed=true;generation++;window.removeEventListener('bc-private-files-changed',change)}};
}

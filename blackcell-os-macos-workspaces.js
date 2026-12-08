/* BLACKCELL OS Mac workspace UI: Launchpad, Mission Control, and Control Center.
   Runs entirely within the existing authenticated shell and reuses the original
   app tiles/window controller. No permissions are granted by this presentation. */
(()=>{
 'use strict';
 const shell=document.getElementById('desktop');
 if(!shell)return;
 const bridge=()=>window.BLACKCELL_MAC_BRIDGE;
 const allowed=()=>!shell.hidden&&!!bridge()?.ready();
 const el=(tag,cls,text)=>{
  const n=document.createElement(tag);if(cls)n.className=cls;
  if(text!==undefined)n.textContent=text;return n;
 };
 const action=(text,fn,cls='')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};
 let overlay=null,lastFocus=null,page=0,query='',kind='',grid=null,head=null,subtitle=null,back=null,next=null;
 let control=null,controlButton=null;
 let notificationsPanel=null;
 function closeNotifications(restore=false){notificationsPanel?.remove();notificationsPanel=null;const clock=shell.querySelector('#clock');clock?.setAttribute('aria-expanded','false');if(restore===true&&allowed())clock?.focus({preventScroll:true})}
 function showNotifications(focus=true){
  if(!allowed())return;
  if(notificationsPanel){closeNotifications(true);return}
  closeControl();
  notificationsPanel=el('aside','bc-mac-notifications');
  notificationsPanel.setAttribute('role','dialog');
  notificationsPanel.setAttribute('aria-label','BLACKCELL Notification Center');
  const header=el('div','bc-mac-notifications-head');
  header.append(el('h3','','Notification Center'),
    action('Close',()=>closeNotifications(true),'bc-mac-notifications-close'));
  notificationsPanel.append(header);
  const items=(bridge()?.notifications?.()||[]).filter(n=>Number.isFinite(Number(n.at))).sort((a,b)=>Number(b.at)-Number(a.at));
  if(!items.length)notificationsPanel.append(el('p','bc-mac-notifications-empty','No recent BLACKCELL OS notifications.'));
  else{
   const list=el('div','bc-mac-notifications-list');
   let previousDay='';const today=new Date().toDateString(),yesterday=new Date();yesterday.setDate(yesterday.getDate()-1);
   for(const note of items.slice(0,35)){
    const date=new Date(note.at),day=date.toDateString();if(day!==previousDay){const heading=el('h4','bc-gg-notification-day',day===today?'Today':day===yesterday.toDateString()?'Yesterday':date.toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'}));list.append(heading);previousDay=day}
    const card=el('article','bc-mac-notification');
    const stamp=el('small','',new Date(note.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}));
    card.append(el('p','',note.message),stamp);list.append(card);
   }
   notificationsPanel.append(list,action('Clear Notifications',()=>{
    closeNotifications(true);bridge()?.clearNotifications?.();
   },'bc-mac-notifications-clear'));
  }
  shell.append(notificationsPanel);shell.querySelector('#clock')?.setAttribute('aria-expanded','true');if(focus===true)notificationsPanel.querySelector('button')?.focus({preventScroll:true});
 }

 const getApps=()=>{
  const apps=new Map();
  for(const tile of shell.querySelectorAll('.workspace .apps .app[data-app]')){
   if(tile.hidden||tile.disabled||tile.dataset.app==='')continue;
   if(!apps.has(tile.dataset.app))apps.set(tile.dataset.app,{
    id:tile.dataset.app,title:tile.dataset.title||tile.dataset.app,tile
   });
  }
  return [...apps.values()].sort((a,b)=>a.title.localeCompare(b.title));
 };
 const size=()=>window.innerWidth>=1250?30:window.innerWidth>=860?24:window.innerWidth>=621?16:12;
 function dismiss(){
  overlay?.remove();overlay=null;kind='';page=0;query='';
  document.removeEventListener('keydown',modalKeys,true);
  if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});lastFocus=null;
 }
 function modalKeys(e){
  if(!overlay)return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss();return}
  if(e.key==='Tab'){
   const buttons=[...overlay.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')]
    .filter(b=>b.offsetParent!==null);
   if(!buttons.length)return;
   const first=buttons[0],last=buttons.at(-1);
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  }
 }
 function begin(type){
  if(!allowed()||bridge()?.isPhone())return;
  if(overlay&&kind===type){dismiss();return}
  dismiss();kind=type;page=0;query='';lastFocus=document.activeElement;
  overlay=el('section','bc-mac-overlay bc-mac-'+type);
  overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-label',type==='launchpad'?'BLACKCELL Applications':'BLACKCELL Mission Control');
  const shade=el('button','bc-mac-shade');shade.type='button';shade.setAttribute('aria-label','Close '+type);
  shade.addEventListener('click',dismiss);
  const panel=el('div','bc-mac-panel'),heading=el('header','bc-mac-overlay-heading');
  const close=action('×',dismiss,'bc-mac-close');close.setAttribute('aria-label','Close '+type);
  head=el('h2','',type==='launchpad'?'Applications':'Mission Control');
  subtitle=el('p','bc-mac-subtitle',type==='launchpad'?'Your BLACKCELL applications':'Your open windows, organized');
  heading.append(head,subtitle,close);panel.append(heading);
  const body=el('div','bc-mac-panel-body');
  if(type==='launchpad'){
   const field=el('input','bc-mac-search');field.type='search';field.autocomplete='off';
   field.placeholder='Search your applications';field.setAttribute('aria-label','Search installed applications');
   field.addEventListener('input',()=>{query=field.value.toLowerCase().trim();page=0;renderLaunchpad()});
   panel.append(field);
   grid=el('div','bc-mac-launch-grid');body.append(grid);
   const paging=el('div','bc-mac-paging');
   back=action('‹ Previous',()=>{page--;renderLaunchpad()},'bc-mac-page-button');
   next=action('Next ›',()=>{page++;renderLaunchpad()},'bc-mac-page-button');
   paging.append(back,el('span','bc-mac-page-status'),next);panel.append(body,paging);
  }else{grid=el('div','bc-mac-mission-body');body.append(grid);panel.append(body)}
  overlay.append(shade,panel);shell.append(overlay);
  document.addEventListener('keydown',modalKeys,true);
  if(type==='launchpad'){renderLaunchpad();panel.querySelector('.bc-mac-search').focus()}
  else{renderMission();close.focus()}
 }
 function renderLaunchpad(){
  if(!overlay||kind!=='launchpad')return;
  const apps=getApps().filter(a=>a.title.toLowerCase().includes(query)||a.id.toLowerCase().includes(query));
  const per=size(),total=Math.max(1,Math.ceil(apps.length/per));page=Math.min(Math.max(0,page),total-1);
  grid.replaceChildren();
  for(const app of apps.slice(page*per,(page+1)*per)){
   const button=action('',()=>{dismiss();if(!app.tile.hidden&&!app.tile.disabled)app.tile.click()},'bc-mac-app');
   button.setAttribute('aria-label','Open '+app.title);
   const icon=app.tile.querySelector('.app-icon'),art=el('span','bc-mac-app-art');
   if(icon)art.append(icon.cloneNode(true));else art.textContent='◈';
   button.append(art,el('span','bc-mac-app-name',app.title));
   const cell=el('div','bc-mac-launch-app-cell');
   const isSaved=window.BLACKCELL_OS_UNIFIED_LAYOUT?.read?.().pins?.some(x=>x.id===app.id);
   const pin=action(isSaved?'✓':'+',()=>{
    if(!isSaved)window.dispatchEvent(new CustomEvent('blackcell:desktop-add-app',{detail:{id:app.id}}));
    pin.textContent='✓';pin.setAttribute('aria-label',app.title+' saved to Desktop');
    pin.disabled=true;
   },'bc-mac-pin-shortcut');
   pin.title=isSaved?'Already on your Desktop':'Add '+app.title+' to Desktop on all devices';
   pin.setAttribute('aria-label',isSaved?app.title+' already on Desktop':'Add '+app.title+' to Desktop');
   pin.disabled=!!isSaved;cell.append(button,pin);grid.append(cell);
  }
  if(!apps.length)grid.append(el('p','bc-mac-empty','No installed applications match your search.'));
  const status=overlay.querySelector('.bc-mac-page-status');
  if(status)status.textContent=total===1?'':('Page '+(page+1)+' of '+total);
  back.disabled=page===0;next.disabled=page>=total-1;
 }
 function renderMission(){
  if(!overlay||kind!=='mission')return;
  const controller=bridge();if(!controller)return;
  const state=controller.spaces(),all=controller.windows();
  const focused=grid.contains(document.activeElement)?document.activeElement.dataset.ggFocus:null;
  const scroll=grid.querySelector('.bc-mac-window-grid')?.scrollTop||0;
  grid.replaceChildren();
  const toolbar=el('div','bc-mac-spaces');
  for(const sp of state.items){
   const selected=sp.id===state.active;
   const b=action(sp.name,()=>{controller.switchSpace(sp.id);renderMission()},'bc-mac-space'+(selected?' active':''));
   b.setAttribute('aria-current',String(selected));b.dataset.ggFocus='space:'+sp.id;
   const count=all.filter(w=>w.spaceId===sp.id).length;b.append(el('small','bc-gg-space-count',count+' window'+(count===1?'':'s')));
   toolbar.append(b);
  }
  const create=action('+ Desktop',()=>{const id=controller.addSpace();if(id){controller.switchSpace(id);renderMission()}},'bc-mac-newspace');
  create.disabled=state.items.length>=6;create.dataset.ggFocus='space:new';toolbar.append(create);
  grid.append(toolbar);
  const group=el('div','bc-mac-window-grid');
  for(const w of [...all].sort((a,b)=>Number(b.spaceId===state.active)-Number(a.spaceId===state.active)||Number(b.active)-Number(a.active)||String(a.title||a.id).localeCompare(String(b.title||b.id)))){
   const card=el('article','bc-mac-window');card.classList.toggle('bc-gg-window-current',!!w.active);
   const icon=el('div','bc-mac-window-icon');const app=getApps().find(a=>a.id===w.id);const art=app?.tile.querySelector('.app-icon');if(art)icon.append(art.cloneNode(true));else icon.textContent='▣';
   const title=el('strong','',w.title||w.id);
   const info=el('small','',(state.items.find(x=>x.id===w.spaceId)?.name||'Desktop 1')+' · '+(w.active?'Active':w.minimized?'Minimized or in another Space':'Open'));
   const focus=action(w.active?'Return to window':'Open',()=>{controller.focusWindow(w.id);dismiss()},'bc-mac-window-open');focus.dataset.ggFocus='window:'+w.id;focus.setAttribute('aria-label','Open '+(w.title||w.id));
   const move=el('select','bc-mac-window-move');move.setAttribute('aria-label','Move '+w.title+' to desktop');move.dataset.ggFocus='move:'+w.id;
   for(const sp of state.items){const option=el('option','',sp.name);option.value=sp.id;move.append(option)}
   move.value=w.spaceId;
   move.addEventListener('change',()=>{controller.moveWindow(w.id,move.value);renderMission()});
   card.append(icon,title,info,focus,move);group.append(card);
  }
  if(!all.length)group.append(el('p','bc-mac-empty','No open windows. Open an application from Launchpad or the Dock.'));
  grid.append(group);
  const footer=el('div','bc-mac-mission-footer');
  footer.append(action('Rename Desktop',()=>{
   const current=controller.spaces().active,initial=controller.spaces().items.find(s=>s.id===current)?.name||'Desktop';
   const value=prompt('Rename desktop (36 characters maximum)',initial);
   if(value!==null&&controller.renameSpace(current,value))renderMission();
  }));
  footer.append(action('Remove Current Desktop',()=>{
   const current=controller.spaces().active;
   if(current==='1')return;
   if(confirm('Remove this desktop? Its windows will move to Desktop 1.')){controller.removeSpace(current);renderMission()}
  }));
  footer.lastElementChild.disabled=state.active==='1';
  grid.append(footer);group.scrollTop=scroll;
  if(focused)[...grid.querySelectorAll('[data-gg-focus]')].find(n=>n.dataset.ggFocus===focused&&!n.disabled)?.focus({preventScroll:true});
 }
 function closeControl(restore=false){control?.remove();control=null;controlButton?.setAttribute('aria-expanded','false');if(restore===true&&allowed())controlButton?.focus({preventScroll:true})}
 function showControl(){
  if(!allowed())return;
  if(control){closeControl(true);return}
  closeNotifications();
  control=el('aside','bc-mac-control');
  control.setAttribute('role','dialog');control.setAttribute('aria-label','BLACKCELL Control Center');
  const title=el('h3','','Control Center');
  const status=el('small','bc-gg-network-status',navigator.onLine?'Browser online':'Browser offline');status.setAttribute('role','status');
  const prefs=bridge()?.preferences()||{};
  const message=el('small','bc-gg-control-message','');message.setAttribute('role','status');
  const toggle=(name,key,val)=>{
   const row=action('',()=>{if(!allowed())return;const next=bridge()?.setPreference(key,row.getAttribute('aria-pressed')!=='true');const actual=Boolean(bridge()?.preferences()?.[key]);row.setAttribute('aria-pressed',String(actual));message.textContent=next?.message||'Preference updated.'},'bc-mac-switch');
   row.textContent=name;row.setAttribute('aria-pressed',String(val));
   control.append(row);
  };
  const heading=el('div','bc-gg-control-heading');const close=action('×',()=>closeControl(true),'bc-gg-panel-close');close.setAttribute('aria-label','Close Control Center');heading.append(title,close);control.append(heading,status);
  toggle('Automatically hide Dock','dockAutoHide',prefs.dockAutoHide);
  if(!prefs.cleanDesktopFixed)toggle('Clean Desktop','desktopClean',prefs.desktopClean);
  toggle('Reduce motion','reduceMotion',prefs.reduceMotion);
  const stage=action('Stage Manager',()=>{if(!allowed())return;stage.setAttribute('aria-pressed',String(toggleStage()))},'bc-mac-switch');stage.setAttribute('aria-pressed',String(stageEnabled));control.append(stage);
  const tintRow=el('label','bc-gg-control-tint');const tintName=el('span','','Glass tint'),tint=el('input');tint.type='range';tint.min='0';tint.max='100';tint.step='1';tint.value=String(prefs.glassTint??60);tint.setAttribute('aria-label','Glass tint');const value=el('output','',tint.value+'%');tint.addEventListener('input',()=>{value.textContent=tint.value+'%'});tint.addEventListener('change',()=>{if(!allowed())return;const result=bridge()?.setPreference('glassTint',Number(tint.value));tint.value=String(bridge()?.preferences()?.glassTint??60);value.textContent=tint.value+'%';message.textContent=result?.message||'Glass tint updated.'});tintRow.append(tintName,tint,value);control.append(tintRow,message);
  control.append(action('Wallpaper & Appearance',()=>{closeControl();bridge()?.openSettings('appearance')},'bc-mac-control-link'));
  control.append(action('Lock Workspace',()=>{closeControl();bridge()?.lock()},'bc-mac-control-link'));
  shell.append(control);controlButton?.setAttribute('aria-expanded','true');control.querySelector('button')?.focus({preventScroll:true});
 }
 function controls(){
  const right=shell.querySelector('.topright');if(!right||right.querySelector('.bc-mac-control-button'))return;
  controlButton=action('◫',()=>{},'bc-mac-control-button');
  controlButton.title='BLACKCELL Control Center';controlButton.setAttribute('aria-label','Open Control Center');
  controlButton.setAttribute('aria-haspopup','dialog');controlButton.setAttribute('aria-expanded','false');
  controlButton.addEventListener('click',showControl);right.insertBefore(controlButton,right.firstChild);
  const clock=shell.querySelector('#clock');
  if(clock){
   clock.setAttribute('role','button');clock.tabIndex=0;clock.setAttribute('aria-haspopup','dialog');clock.setAttribute('aria-expanded','false');
   clock.setAttribute('aria-label','Open Notification Center');
   clock.title='Notification Center';
   clock.addEventListener('click',()=>showNotifications());
   clock.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();showNotifications()}
   });
  }
   const searchButton=action('⌕',openSpotlight,'bc-mac-spotlight-button');
  searchButton.title='BLACKCELL Spotlight';searchButton.setAttribute('aria-label','Open Spotlight Search');
  right.insertBefore(searchButton,controlButton);
  const dock=shell.querySelector('.dock');
  if(dock&&!dock.querySelector('.bc-mac-dock-launchpad')){
   const launch=action('▦',()=>begin('launchpad'),'bc-mac-dock-launchpad');
   launch.setAttribute('aria-label','Open BLACKCELL Applications');
   launch.title='Applications · Launchpad';launch.setAttribute('aria-haspopup','dialog');
   const home=dock.querySelector('#showDesktop');
   if(home?.nextSibling)dock.insertBefore(launch,home.nextSibling);else dock.prepend(launch);
  }
    document.addEventListener('pointerdown',e=>{
   if(control&&!control.contains(e.target)&&!controlButton.contains(e.target))closeControl();
   if(notificationsPanel&&!notificationsPanel.contains(e.target)&&!shell.querySelector('#clock')?.contains(e.target))closeNotifications();
  },{passive:true});
 }

 let spotlight=null,spotlightInput=null,spotlightList=null,spotlightFiles=[];
 function evalArithmetic(raw){
  if(!/^[0-9.\s()+*\/-]{1,64}$/.test(raw)||!/[+*/()-]/.test(raw))return null;
  const values=[],ops=[];let pending='',unary=true;
  const precedence=op=>op==='+'||op==='-'?1:2;
  const reduce=()=>{
   const op=ops.pop(),b=values.pop(),a=values.pop();
   if(!Number.isFinite(a)||!Number.isFinite(b))return false;
   const x=op==='+'?a+b:op==='-'?a-b:op==='*'?a*b:b===0?NaN:a/b;
   if(!Number.isFinite(x))return false;values.push(x);return true;
  };
  const commit=()=>{
   if(!pending)return true;
   if(!/^-?(?:\d+\.?\d*|\.\d+)$/.test(pending))return false;
   values.push(Number(pending));pending='';unary=false;return true;
  };
  for(const ch of raw.replace(/\s+/g,'')){
   if(/[\d.]/.test(ch)){pending+=ch;unary=false;continue}
   if(ch==='-'&&unary){pending='-';continue}
   if(!commit())return null;
   if(ch==='('){ops.push(ch);unary=true;continue}
   if(ch===')'){while(ops.length&&ops.at(-1)!=='(')if(!reduce())return null;if(ops.pop()!=='(')return null;continue}
   if(!'+-*/'.includes(ch))return null;
   while(ops.length&&ops.at(-1)!=='('&&precedence(ops.at(-1))>=precedence(ch))if(!reduce())return null;
   ops.push(ch);unary=true;
  }
  if(!commit())return null;
  while(ops.length){if(ops.at(-1)==='('||!reduce())return null}
  return values.length===1?Number(values[0].toPrecision(10)):null;
 }
 function closeSpotlight(){spotlight?.remove();spotlight=null;spotlightInput=null;spotlightList=null;spotlightFiles=[]}
 function renderSpotlight(){
  if(!spotlight||!spotlightInput)return;
  const q=spotlightInput.value.trim().toLowerCase();spotlightList.replaceChildren();
  if(!q){spotlightList.append(el('p','bc-mac-empty','Find apps or calculate an expression.'));return}
  const value=evalArithmetic(q);
  if(value!==null){
   const item=action(q+' = '+String(value),()=>{navigator.clipboard?.writeText(String(value));closeSpotlight()},'bc-mac-spotlight-result');
   item.title='Copy calculated result';spotlightList.append(item);
  }
  for(const app of getApps().filter(a=>a.title.toLowerCase().includes(q)||a.id.toLowerCase().includes(q)).slice(0,8)){
   const item=action(app.title,()=>{closeSpotlight();if(!app.tile.hidden&&!app.tile.disabled)app.tile.click()},'bc-mac-spotlight-result');
   spotlightList.append(item);
  }
  for(const file of spotlightFiles.filter(f=>f.name.toLowerCase().includes(q)).slice(0,6)){
   const item=action('Desktop · '+file.name,()=>{closeSpotlight();bridge()?.openDesktopFiles()},'bc-mac-spotlight-result');
   item.title='Open the Desktop folder in BLACKCELL Files';spotlightList.append(item);
  }
  if(!spotlightList.children.length)spotlightList.append(el('p','bc-mac-empty','No matching applications or Desktop files.'));
 }
 function openSpotlight(){
  if(!allowed()||bridge()?.isPhone())return;
  if(shell.classList.contains('bc-search-ask-ready')){window.dispatchEvent(new Event('blackcell:search-ask-open'));return}
  if(spotlight){spotlightInput?.focus();return}
  dismiss();closeControl();spotlight=el('section','bc-mac-spotlight');
  spotlight.setAttribute('role','dialog');spotlight.setAttribute('aria-modal','true');
  spotlight.setAttribute('aria-label','BLACKCELL Spotlight Search');
  const inner=el('div','bc-mac-spotlight-panel');
  spotlightInput=el('input');spotlightInput.type='search';spotlightInput.autocomplete='off';
  spotlightInput.setAttribute('aria-label','Search installed applications or calculate');
  spotlightInput.placeholder='Search BLACKCELL…';
  spotlightList=el('div','bc-mac-spotlight-results');
  spotlightInput.addEventListener('input',renderSpotlight);
  spotlightInput.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();closeSpotlight()}
   if(e.key==='Enter'&&spotlightList.querySelector('button')){e.preventDefault();spotlightList.querySelector('button').click()}
  });
  inner.append(spotlightInput,spotlightList);spotlight.append(inner);shell.append(spotlight);
  spotlight.addEventListener('pointerdown',e=>{if(e.target===spotlight)closeSpotlight()});
  spotlightFiles=[];renderSpotlight();spotlightInput.focus();
  const ref=spotlight;
  if(bridge()?.listDesktopFiles)void bridge().listDesktopFiles().then(items=>{
   if(ref===spotlight){spotlightFiles=Array.isArray(items)?items:[];renderSpotlight()}
  }).catch(()=>{});

 }
 let stageEnabled=false,stageRail=null;
 function stageSync(){
  if(!stageEnabled||!allowed()){shell.classList.remove('bc-stage-manager');shell.querySelectorAll('.os-window.bc-stage-background').forEach(n=>n.classList.remove('bc-stage-background'));stageRail?.remove();stageRail=null;return}
  const state=bridge()?.windows()||[];
  shell.classList.add('bc-stage-manager');
  if(!stageRail){stageRail=el('nav','bc-mac-stage-rail');stageRail.setAttribute('aria-label','Stage Manager windows');shell.append(stageRail)}
  stageRail.replaceChildren();
  for(const item of state){
   const element=[...shell.querySelectorAll('.os-window')].find(n=>n.dataset.osApp===item.id);
   if(!element||element.hidden||item.minimized||element.classList.contains('bc-os-fullscreen')){element?.classList.remove('bc-stage-background');continue}
   element.classList.toggle('bc-stage-background',!item.active);
   if(item.active)continue;
   const button=action('',()=>bridge().focusWindow(item.id),'bc-mac-stage-thumb');const app=getApps().find(a=>a.id===item.id),art=app?.tile.querySelector('.app-icon');if(art)button.append(art.cloneNode(true));button.append(el('span','bc-gg-stage-title',item.title));button.setAttribute('aria-label','Switch to '+item.title);
   button.title='Switch to '+item.title;stageRail.append(button);
  }
 }
 function toggleStage(){
  stageEnabled=!stageEnabled;stageSync();
  return stageEnabled;
 }
 function renderDesktopCanvas(){
  if(!allowed()||bridge()?.isPhone())return;
  let desktop=shell.querySelector('.bc-mac-desktop-canvas');
  if(!desktop){
   desktop=el('section','bc-mac-desktop-canvas');
   desktop.setAttribute('aria-label','BLACKCELL Desktop folder');
   const heading=el('div','bc-mac-desktop-caption','DESKTOP');
   const contents=el('div','bc-mac-desktop-items');
   desktop.append(heading,contents);shell.querySelector('.workspace')?.append(desktop);
   desktop.addEventListener('contextmenu',e=>{
    if(e.target.closest('.bc-mac-desktop-item'))return;
    e.preventDefault();
    const stacks=!desktop.classList.contains('bc-mac-desktop-stacks');
    desktop.classList.toggle('bc-mac-desktop-stacks',stacks);
    desktop.setAttribute('aria-label',stacks?'BLACKCELL Desktop folder (Stacks)':'BLACKCELL Desktop folder');
    desktop.dataset.expandedStack='';renderDesktopCanvas();
   });
  }
  const list=desktop.querySelector('.bc-mac-desktop-items');
  const view=items=>{
   if(!list.isConnected)return;
   list.replaceChildren();
   const folder=action('Desktop',()=>bridge()?.openDesktopFiles(),'bc-mac-desktop-item bc-mac-desktop-folder');
   folder.prepend(el('span','bc-mac-desktop-file-icon','▣'));
   folder.setAttribute('aria-label','Open Desktop folder in BLACKCELL Files');
   const computer=!document.documentElement.classList.contains('bc-os-phone')&&(innerWidth>620||document.documentElement.classList.contains('bc-os-tablet'));
   if(!computer)list.append(folder);
   desktop.classList.toggle('bc-mac-empty-desktop-files',computer&&!items.length);
   const fileIcon=file=>file.folder?'▣':/\\.(jpe?g|png|webp|gif|heic|avif)$/i.test(file.name)?'▧':/\\.pdf$/i.test(file.name)?'▤':'▤';
   const groupOf=file=>file.folder?'Folders':/\\.(jpe?g|png|webp|gif|heic|avif)$/i.test(file.name)?'Images':/\\.pdf$/i.test(file.name)?'PDFs':'Documents';
   const addFile=file=>{
    const item=action(file.name,()=>bridge()?.openDesktopFiles(),'bc-mac-desktop-item');
    item.setAttribute('aria-label','Open '+file.name+' in BLACKCELL Files');
    item.prepend(el('span','bc-mac-desktop-file-icon',fileIcon(file)));
    item.dataset.group=groupOf(file);
    list.append(item);
   };
   if(desktop.classList.contains('bc-mac-desktop-stacks')){
    const groups=new Map();
    for(const file of items){const group=groupOf(file);if(!groups.has(group))groups.set(group,[]);groups.get(group).push(file)}
    for(const [name,files] of groups){
     const button=action(name+' ('+files.length+')',()=>{
      desktop.dataset.expandedStack=desktop.dataset.expandedStack===name?'':name;
      view(items);
     },'bc-mac-desktop-item bc-mac-stack');
     button.setAttribute('aria-expanded',String(desktop.dataset.expandedStack===name));
     button.prepend(el('span','bc-mac-desktop-file-icon','▦'));list.append(button);
     if(desktop.dataset.expandedStack===name)for(const file of files)addFile(file);
    }
   }else for(const file of items)addFile(file);
  };
  view([]);
  if(!bridge()?.listDesktopFiles)return;
  void bridge().listDesktopFiles().then(view).catch(()=>{});
 }
 function keybind(e){
  if(!allowed()||e.target.closest?.('input,textarea,[contenteditable]'))return;
  const ctrl=e.ctrlKey||e.metaKey;
  if(ctrl&&e.key===' '){e.preventDefault();openSpotlight();return}
  if(ctrl&&e.key==='Tab'&&!e.altKey){const visible=bridge()?.windows().filter(w=>!w.minimized)||[];if(visible.length>1){e.preventDefault();const i=visible.findIndex(w=>w.active);bridge().focusWindow(visible[(i+1)%visible.length].id)}return}
  if(ctrl&&(e.key==='\`'||e.key==='~')){const list=bridge()?.windows().filter(w=>!w.minimized)||[];if(list.length>1){e.preventDefault();const i=list.findIndex(w=>w.active);bridge().focusWindow(list[(i+1)%list.length].id)}return}
  if(ctrl&&e.altKey&&e.key==='Tab'){e.preventDefault();begin('mission');return}
  if(ctrl&&e.key==='ArrowUp'){e.preventDefault();begin('mission');return}
  if(ctrl&&(e.key==='ArrowLeft'||e.key==='ArrowRight')&&!overlay){
   e.preventDefault();
   const state=bridge()?.spaces();if(!state)return;
   const i=state.items.findIndex(s=>s.id===state.active);
   const dest=state.items[i+(e.key==='ArrowLeft'?-1:1)];if(dest)bridge().switchSpace(dest.id);
  }
  if(e.key==='F3'){e.preventDefault();begin('mission')}
 }
 window.addEventListener('blackcell:notification',()=>{
  if(notificationsPanel){const focused=notificationsPanel.contains(document.activeElement);closeNotifications();showNotifications(focused)}
 });
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&control){e.preventDefault();closeControl(true)}else if(e.key==='Escape'&&notificationsPanel){e.preventDefault();closeNotifications(true)}
 });
  window.addEventListener('blackcell:spotlight-open',openSpotlight);
 window.addEventListener('blackcell:stage-toggle',()=>{toggleStage();stageSync()});
 window.addEventListener('blackcell:desktop-files-refresh',renderDesktopCanvas);
 window.addEventListener('bc-private-files-changed',renderDesktopCanvas);
 window.addEventListener('blackcell:spaces-updated',stageSync);
 window.addEventListener('blackcell:windows-updated',()=>{stageSync();if(kind==='mission')renderMission()});
 window.addEventListener('blackcell:mac-shell-ready',renderDesktopCanvas);
 for(const event of ['online','offline'])window.addEventListener(event,()=>{const status=control?.querySelector('.bc-gg-network-status');if(status)status.textContent=navigator.onLine?'Browser online':'Browser offline'});
 const panelObserver=new MutationObserver(()=>{if(shell.hidden){closeControl();closeNotifications();if(overlay)dismiss()}});panelObserver.observe(shell,{attributes:true,attributeFilter:['hidden']});
 const stageObserver=new MutationObserver(stageSync);
 stageObserver.observe(shell,{childList:true,subtree:false});
  window.addEventListener('blackcell:launchpad-open',()=>begin('launchpad'));
 window.addEventListener('blackcell:mission-open',()=>begin('mission'));
 window.addEventListener('blackcell:spaces-updated',()=>{if(kind==='mission')renderMission()});
 window.addEventListener('resize',()=>{if(kind==='launchpad')renderLaunchpad()},{passive:true});
 document.addEventListener('keydown',keybind);
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)shell.classList.remove('bc-os-menu-edge-open')});
 shell.addEventListener('pointermove',e=>{
  if(shell.classList.contains('bc-os-fullscreen-active')){
   shell.classList.toggle('bc-os-menu-edge-open',e.clientY<9);
   shell.classList.toggle('bc-os-dock-edge-open',e.clientY>window.innerHeight-12);
  }
 },{passive:true});
 controls();
 const renderWhenReady=()=>{if(allowed())renderDesktopCanvas()};
 window.addEventListener('blackcell:desktop-ready',renderWhenReady);
 setTimeout(renderWhenReady,1200);
})();

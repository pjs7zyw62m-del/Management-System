/* BLACKCELL OS Unified Home — one account-synced app/widget layout on computer, tablet and phone.
   Interactive positions are normalized to the current display; edits are persisted
   through the existing authenticated OS workspace preference API. */
(()=>{
 'use strict';
 const shell=document.getElementById('desktop');
 if(!shell)return;
 const service=()=>window.BLACKCELL_OS_UNIFIED_LAYOUT;
 const widgets={
  clock:{title:'Clock',description:'Ambient wallpaper clock on computers; local time widget on mobile and tablet',symbol:'◷'},
  calendar:{title:'Calendar',description:'Today and the current date',symbol:'▦'},
  applications:{title:'Applications',description:'Installed apps at a glance',symbol:'▤'},
  session:{title:'Session',description:'Your BLACKCELL session status',symbol:'◆'}
 };
 let layer=null,menu=null,gallery=null,phoneButton=null,clockTimer=0,lastAccount=null,renderQueued=false;
 let drag=null,suppressClickUntil=0,desktopSelection=null;
 const computer=()=>!document.documentElement.classList.contains('bc-os-phone')&&!document.documentElement.classList.contains('bc-os-tablet')&&innerWidth>620;
 function selectDesktop(id){desktopSelection=id;for(const node of layer?.querySelectorAll('.bc-home-desktop-app')||[])node.classList.toggle('bc-native-selected',computer()&&node.dataset.id===id)}
 function desktopActivate(e,id,launch){if(Date.now()<suppressClickUntil||!accountReady())return; if(!computer()||e.detail===0||e.pointerType==='touch'||e.pointerType==='pen'){launch();return}selectDesktop(id);if(e.detail>=2)launch()}
 const clamp=n=>Math.max(0,Math.min(1,Number(n)||0));
 const create=(tag,cls,text)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!==undefined)node.textContent=text;
  return node;
 };
 const makeButton=(text,callback,cls)=>{
  const b=create('button',cls||'',text);b.type='button';b.addEventListener('click',callback);return b;
 };
 const accountReady=()=>!!service()?.ready()&&!shell.hidden;
 const snap=()=>service()?.read()||{pins:[],widgets:[],changedAt:0};
 const available=()=>service()?.available()||[];
 const readApp=id=>document.querySelector('#desktop .workspace .apps .app[data-app="'+id+'"]');
 function titleFor(id){return available().find(x=>x.id===id)?.title||id}
 function iconFor(id){
  const original=readApp(id)?.querySelector('.app-icon');
  const icon=create('span','bc-home-app-icon');
  if(id==='photoledger')icon.dataset.appArt='photoledger';
  // Movable desktop shortcuts and gallery icons clone only the glyph, not
  // the source tile's background. Give the App Store its approved colorway.
  if(id==='store'){
   icon.dataset.appArt='store';
   icon.style.setProperty('background','transparent','important');
   icon.style.setProperty('border-color','transparent','important');
  }
  if(original)for(const child of original.childNodes)icon.append(child.cloneNode(true));
  else icon.textContent='◈';
  return icon;
 }
 function write(state,message){
  const response=service()?.save?.(state)||{ok:false,message:'Desktop layout could not be saved.'};
  if(message)showNotice(response.ok&&response.message?.includes('Saved on this device')?response.message:(response.ok?message:response.message));
  return response;
 }
 function showNotice(text){
  let node=shell.querySelector('.bc-home-layout-notice');
  if(!node){node=create('div','bc-home-layout-notice');node.setAttribute('role','status');shell.append(node)}
  node.textContent=text;node.hidden=false;
  clearTimeout(showNotice.timeout);
  showNotice.timeout=setTimeout(()=>{node.hidden=true},4200);
 }
 function positionInitial(type,existing){
  const n=existing.length;
  if(type==='pin')return {x:clamp(.11+(n%6)*.115),y:clamp(.18+Math.floor(n/6)*.14)};
  return {x:clamp(.05+(n%3)*.21),y:clamp(.14+Math.floor(n/3)*.23)};
 }
 function addApp(id){
  if(!accountReady()||!available().some(x=>x.id===id))return;
  const data=snap();if(data.pins.some(x=>x.id===id))return showNotice('That app is already on your desktop.');
  const pos=positionInitial('pin',data.pins);
  data.pins.push({id,...pos});
  const result=write(data,titleFor(id)+' added to Desktop. Synchronizing…');
  if(result.ok)closeGallery();
 }
 function removeApp(id){
  if(id==='store')return showNotice('App Store is a built-in system application.');
  const data=snap();data.pins=data.pins.filter(x=>x.id!==id);
  write(data,titleFor(id)+' removed from Desktop. App data remains safe. Synchronizing…');
 }
 function layoutItem(data,id,type){return data[type==='widget'?'widgets':'pins'].find(p=>p.id===id)}
 function addWidget(id){
  if(!accountReady()||!Object.hasOwn(widgets,id))return;
  const data=snap();if(data.widgets.some(x=>x.id===id))return showNotice('This widget is already on your desktop.');
  const pos=positionInitial('widget',data.widgets);
  data.widgets.push({id,...pos,size:'medium'});
  const result=write(data,widgets[id].title+' widget added. Synchronizing…');
  if(result.ok)closeGallery();
 }
 function removeWidget(id){
  const data=snap();data.widgets=data.widgets.filter(x=>x.id!==id);
  write(data,widgets[id].title+' widget removed. Synchronizing…');
 }
 function resizeWidget(id){
  const data=snap(),item=data.widgets.find(x=>x.id===id);if(!item)return;
  const sizes=['small','medium','large'];
  item.size=sizes[(sizes.indexOf(item.size)+1)%sizes.length];
  write(data,widgets[id].title+' resized.');
 }
 function reorderPhone(id,target,isWidget=false){
  const data=snap(),key=isWidget?'widgets':'pins',arr=data[key],i=arr.findIndex(x=>x.id===id),j=arr.findIndex(x=>x.id===target);
  if(i<0||j<0||i===j)return;
  const originalSlots=arr.map(v=>({x:v.x,y:v.y}));
  const [moved]=arr.splice(i,1);arr.splice(j,0,moved);
  arr.forEach((v,n)=>{v.x=originalSlots[n].x;v.y=originalSlots[n].y});
  write(data);
 }
 // One-time organization only: no continuous grid or changes to installed apps.
 function arrangeDesktopApps(kind='clean'){
  if(!accountReady()||!shell.classList.contains('bc-macos-desktop')||!layer||layer.hidden)return;
  const data=snap(),apps=[...layer.querySelectorAll('.bc-home-desktop-app')],box=layer.getBoundingClientRect(),width=layer.clientWidth,height=layer.clientHeight;
  if(!apps.length){showNotice('Add applications to your desktop first.');return}
  if(!width||!height)return;
  const byId=new Map(apps.map(node=>[node.dataset.id,node]));
  const items=data.pins.filter(p=>byId.has(p.id));
  const name=(a,b)=>titleFor(a.id).localeCompare(titleFor(b.id),undefined,{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id);
  if(kind==='az'||kind==='za')items.sort((a,b)=>kind==='za'?-name(a,b):name(a,b));
  else items.sort((a,b)=>b.x-a.x||a.y-b.y||name(a,b));
  const iw=Math.max(...apps.map(n=>n.offsetWidth)),ih=Math.max(...apps.map(n=>n.offsetHeight));
  const pad=8,gap=8,stepX=iw+gap,stepY=ih+gap;
  const obstacles=[...layer.querySelectorAll('.bc-home-widget'),...shell.querySelectorAll('.bc-mac-desktop-canvas .bc-mac-desktop-item,.workspace .bc-macos-actions button,.workspace .bc-system-panel:not([hidden]) .glass')].filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden').map(n=>{const r=n.getBoundingClientRect();return {x:r.left-box.left,y:r.top-box.top,w:r.width,h:r.height}});
  const slots=[];
  for(let x=width-iw-pad;x>=pad;x-=stepX){
   for(let y=pad;y+ih<=height-pad;y+=stepY){
    if(obstacles.some(r=>x<r.x+r.w+gap&&x+iw+gap>r.x&&y<r.y+r.h+gap&&y+ih+gap>r.y))continue;
    slots.push({x,y});
   }
  }
  if(slots.length<items.length){showNotice('Not enough clear desktop space. Move or resize a widget, or remove an app shortcut and retry.');return}
  const positions=new Map(items.map((p,i)=>{const n=byId.get(p.id),s=slots[i];return [p.id,{...p,x:clamp((s.x+(iw-n.offsetWidth)/2)/Math.max(1,width-n.offsetWidth)),y:clamp(s.y/Math.max(1,height-n.offsetHeight))}]}));
  // Preserve any currently unavailable shortcut and all widget positions.
  // Array order is preserved so a desktop tidy-up does not reorder the phone.
  data.pins=data.pins.map(p=>positions.get(p.id)||p);
  write(data,kind==='az'?'Desktop apps sorted A–Z.':kind==='za'?'Desktop apps sorted Z–A.':'Desktop apps organized.');
 }
 function desktopMenuChoices(){
  return [
   ['Clean Up',()=>arrangeDesktopApps('clean')],
   ['Sort by Name (A–Z)',()=>arrangeDesktopApps('az')],
   ['Sort by Name (Z–A)',()=>arrangeDesktopApps('za')],
   ['Add Applications…',()=>showGallery('apps')],
   ['Add Widgets…',()=>showGallery('widgets')],
  ];
 }
 function closeMenu(){menu?.remove();menu=null}
 function popupAt(x,y,choices){
  closeMenu();
  menu=create('div','bc-home-context-menu');
  menu.setAttribute('role','menu');
  for(const [name,fn] of choices){
   if(name==='Add Applications…'&&choices.some(([label])=>label==='Clean Up'))menu.append(create('div','bc-home-menu-divider'));
   const b=makeButton(name,()=>{closeMenu();if(accountReady())fn()},'bc-home-menu-choice');
   b.setAttribute('role','menuitem');menu.append(b);
  }
  shell.append(menu);
  const r=menu.getBoundingClientRect();
  menu.style.left=Math.min(Math.max(8,x),window.innerWidth-r.width-8)+'px';
  menu.style.top=Math.min(Math.max(34,y),window.innerHeight-r.height-8)+'px';
  menu.querySelector('button')?.focus({preventScroll:true});
 }
 function closeGallery(){gallery?.remove();gallery=null}
 function showGallery(type){
  if(!accountReady())return;
  closeMenu();closeGallery();
  gallery=create('div','bc-home-gallery-shell');
  gallery.setAttribute('role','dialog');gallery.setAttribute('aria-modal','true');
  gallery.setAttribute('aria-label',type==='apps'?'Add desktop apps':'Add desktop widgets');
  const shade=makeButton('',closeGallery,'bc-home-gallery-shade');shade.setAttribute('aria-label','Close gallery');
  const panel=create('div','bc-home-gallery');
  const header=create('header','bc-home-gallery-header');
  const name=create('h2','',type==='apps'?'Add Applications':'Widget Gallery');
  const close=makeButton('×',closeGallery,'bc-home-gallery-close');close.setAttribute('aria-label','Close gallery');
  header.append(name,close);
  const intro=create('p','',type==='apps'
   ?'Choose the apps to keep on your desktop. They appear on your computer, tablet and phone.'
   :'Add widgets to your desktop, then drag or resize them. Your selections sync to all devices.');
  const grid=create('div','bc-home-gallery-grid');
  const state=snap();
  if(type==='apps'){
   for(const app of available()){
    const added=state.pins.some(p=>p.id===app.id);
    const row=create('div','bc-home-gallery-option');
    row.append(iconFor(app.id),create('span','bc-home-gallery-name',app.title),
     makeButton(app.id==='store'&&added?'Built in':added?'Remove':'Add',()=>{if(app.id==='store'&&added)return;added?removeApp(app.id):addApp(app.id);showGallery('apps')},'bc-home-gallery-toggle'));
    grid.append(row);
   }
  }else for(const [id,w] of Object.entries(widgets)){
   const added=state.widgets.some(item=>item.id===id);
   const row=create('div','bc-home-gallery-option');
   row.append(create('span','bc-home-gallery-symbol',w.symbol));
   const info=create('div','bc-home-gallery-info');
   info.append(create('strong','',w.title),create('small','',w.description));
   row.append(info,makeButton(added?'Remove':'Add',()=>{added?removeWidget(id):addWidget(id);showGallery('widgets')},'bc-home-gallery-toggle'));
   grid.append(row);
  }
  const hint=create('p','bc-home-gallery-hint','Changes are saved to your BLACKCELL account. Positions adapt to each screen.');
  panel.append(header,intro,grid,hint);gallery.append(shade,panel);shell.append(gallery);
  gallery.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeGallery()}});
  close.focus({preventScroll:true});
 }
 function updateLiveValues(root){
  const now=new Date();
  for(const el of root.querySelectorAll('[data-home-widget-value]')){
   const kind=el.dataset.homeWidgetValue;
   if(kind==='clock'){
    const value=service()?.clockText?.(now)||new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(now);
    const digits=el.querySelector('.bc-clock-digits'),period=el.querySelector('.bc-clock-period');
    if(digits&&period){const parts=value.match(/^(\d{1,2}:\d{2})(?:\s*(AM|PM))?$/i);digits.textContent=parts?.[1]||value;period.textContent=parts?.[2]||'';period.hidden=!period.textContent;el.setAttribute('aria-label',value)}
    else el.textContent=value;
   }
   else if(kind==='clock-date')el.textContent=new Intl.DateTimeFormat('en-US',{weekday:'long',month:el.closest('.bc-ambient-clock')?'long':'short',day:'numeric'}).format(now);
   else if(kind==='calendar')el.textContent=new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'}).format(now);
   else if(kind==='applications')el.textContent=String(available().length)+' installed apps';
   else if(kind==='session')el.textContent=document.querySelector('#topStatus')?.textContent?.trim()||'Verified workspace';
  }
 }
 function widgetCard(info,compact=false){
  const w=widgets[info.id];
  const card=create('section','bc-home-widget bc-home-widget-'+info.id+(compact?' bc-home-phone-widget':''));
  card.dataset.widget=info.id;card.dataset.size=info.size||'medium';
  if(info.id==='clock'&&!compact&&computer()){
   card.classList.add('bc-ambient-clock');card.tabIndex=0;card.setAttribute('aria-label','Ambient Clock. Drag to move, or open context menu for settings.');
   const date=create('span','bc-home-clock-date');date.dataset.homeWidgetValue='clock-date';
   const display=create('time','bc-home-widget-value');display.dataset.homeWidgetValue='clock';display.append(create('span','bc-clock-digits'),create('span','bc-clock-period'));
   const choices=()=>[['Date & Time Settings…',()=>window.BLACKCELL_MAC_BRIDGE?.openSettings('general')],['Remove Ambient Clock',()=>removeWidget('clock')]];
   card.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();if(accountReady())popupAt(e.clientX,e.clientY,choices())});
   card.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'||e.key==='Enter'){e.preventDefault();const rect=card.getBoundingClientRect();if(accountReady())popupAt(rect.left,rect.bottom,choices())}});
   card.append(date,display);updateLiveValues(card);return card;
  }
  if(info.id==='clock'&&!compact){
   card.classList.add('bc-clock-refined');card.tabIndex=0;card.setAttribute('aria-label','Clock widget');
   const date=create('span','bc-home-clock-date');date.dataset.homeWidgetValue='clock-date';
   const display=create('time','bc-home-widget-value');display.dataset.homeWidgetValue='clock';display.append(create('span','bc-clock-digits'),create('span','bc-clock-period'));
   const header=create('header','bc-home-widget-header');header.append(date);
   const choices=()=>[['Small',()=>setClockSize('small')],['Medium',()=>setClockSize('medium')],['Large',()=>setClockSize('large')],['Date & Time Settings…',()=>window.BLACKCELL_MAC_BRIDGE?.openSettings('general')],['Remove Widget',()=>removeWidget('clock')]];
   function setClockSize(size){const data=snap(),item=data.widgets.find(x=>x.id==='clock');if(!item||!['small','medium','large'].includes(size))return;item.size=size;write(data,'Clock widget resized.')}
   const more=makeButton('⋯',()=>{const rect=more.getBoundingClientRect();popupAt(rect.left,rect.bottom+5,choices())},'bc-clock-more');more.setAttribute('aria-label','Clock widget options');more.setAttribute('aria-haspopup','menu');header.append(more);
   card.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();if(accountReady())popupAt(e.clientX,e.clientY,choices())});
   card.append(header,display);updateLiveValues(card);return card;
  }
  const title=create('span','bc-home-widget-name',w.title);
  const display=create('strong','bc-home-widget-value');
  display.dataset.homeWidgetValue=info.id;
  const actions=create('div','bc-home-widget-actions');
  const edit=makeButton('⋯',()=>showGallery('widgets'),'bc-home-widget-manage');
  edit.setAttribute('aria-label','Manage widgets');
  if(!compact){
   const resize=makeButton('⤢',()=>resizeWidget(info.id),'bc-home-widget-resize');
   resize.title='Resize widget';resize.setAttribute('aria-label','Resize '+w.title+' widget');
   const remove=makeButton('×',()=>removeWidget(info.id),'bc-home-widget-remove');
   remove.title='Remove widget';remove.setAttribute('aria-label','Remove '+w.title+' widget');
   actions.append(resize,remove);
  }else{
   const menuOpen=makeButton('⋯',()=>{
    const all=snap().widgets,index=all.findIndex(x=>x.id===info.id),r=menuOpen.getBoundingClientRect();
    popupAt(r.left,r.bottom+5,[
     ['Move Earlier',()=>{if(index>0)reorderPhone(info.id,all[index-1].id,true)}],
     ['Move Later',()=>{if(index>=0&&index<all.length-1)reorderPhone(info.id,all[index+1].id,true)}],
     ['Resize Widget',()=>resizeWidget(info.id)],
     ['Remove Widget',()=>removeWidget(info.id)],
     ['Widget Gallery…',()=>showGallery('widgets')]
    ]);
   },'bc-home-widget-manage');
   menuOpen.setAttribute('aria-label','Arrange '+w.title+' widget');
   actions.append(menuOpen);
  }
  const header=create('header','bc-home-widget-header');header.append(title,actions);
  card.append(header,display);
  if(info.id==='clock'&&!compact){const date=create('span','bc-home-clock-date');date.dataset.homeWidgetValue='clock-date';card.append(date)}
  updateLiveValues(card);return card;
 }
 function attachDrag(element,id,type){
  const handle=type==='widget'&&!element.matches('.bc-clock-refined,.bc-ambient-clock')?element.querySelector('.bc-home-widget-header'):element;
  if(!handle)return;
  let origin=null,holdTimer=null;
  const cancelHold=()=>{clearTimeout(holdTimer);holdTimer=null};
  handle.addEventListener('pointerdown',e=>{
   // Desktop app shortcuts ARE buttons; only ignore nested widget controls.
   // The previous unconditional closest('button') rejected every app drag.
   if(e.button!==0||(type==='widget'&&e.target.closest('button'))||!accountReady()||!!gallery)return;
   const item=layoutItem(snap(),id,type);
   if(!item)return;
   const rect=element.getBoundingClientRect(),host=layer.getBoundingClientRect();
   origin={pointer:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left-host.left,top:rect.top-host.top,moved:false,host};
   try{handle.setPointerCapture(e.pointerId)}catch(_){}
   if(e.pointerType==='touch'&&type!=='widget'&&document.documentElement.classList.contains('bc-os-tablet')){cancelHold();holdTimer=setTimeout(()=>{if(!origin||origin.moved)return;const p=origin;origin=null;suppressClickUntil=Date.now()+1800;try{handle.releasePointerCapture(p.pointer)}catch(_){}element.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:p.x,clientY:p.y}))},500)}
  });
  handle.addEventListener('pointermove',e=>{
   if(!origin||e.pointerId!==origin.pointer)return;
   const dx=e.clientX-origin.x,dy=e.clientY-origin.y;
   if(!origin.moved&&Math.hypot(dx,dy)<7)return;
   cancelHold();origin.moved=true;
   element.classList.add('bc-home-dragging');
   const maxX=Math.max(0,origin.host.width-element.offsetWidth);
   const maxY=Math.max(0,origin.host.height-element.offsetHeight);
   element.style.left=Math.max(0,Math.min(maxX,origin.left+dx))+'px';
   element.style.top=Math.max(0,Math.min(maxY,origin.top+dy))+'px';
   e.preventDefault();
  });
  function end(e){
   cancelHold();if(!origin||e.pointerId!==origin.pointer)return;
   const moved=origin.moved;origin=null;
   try{handle.releasePointerCapture(e.pointerId)}catch(_){}
   element.classList.remove('bc-home-dragging');
   if(!moved)return;
   suppressClickUntil=Date.now()+300;
   const data=snap(),item=layoutItem(data,id,type);
   if(!item)return;
   if(element.classList.contains('bc-ambient-clock'))item.ambient=true;
   item.x=clamp((parseFloat(element.style.left)||0)/Math.max(1,layer.clientWidth-element.offsetWidth));
   item.y=clamp((parseFloat(element.style.top)||0)/Math.max(1,layer.clientHeight-element.offsetHeight));
   write(data,'Desktop position saved for all your devices.');
  }
  handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);
  handle.addEventListener('keydown',e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)||!e.altKey)return;
   e.preventDefault();const data=snap(),item=layoutItem(data,id,type);
   if(!item)return;
   if(element.classList.contains('bc-ambient-clock')&&!item.ambient){item.x=.5;item.y=.12;item.ambient=true;}
   const step=e.shiftKey?.08:.02;
   item.x=clamp(item.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0));
   item.y=clamp(item.y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0));write(data);
  });
 }
 function ensureLayer(){
  if(layer?.isConnected)return layer;
  const work=shell.querySelector('.workspace');if(!work)return null;
  layer=create('section','bc-unified-home-layer');layer.setAttribute('aria-label','Movable desktop shortcuts and widgets');
  work.append(layer);
  work.addEventListener('pointerdown',e=>{if(computer()&&!e.target.closest('.bc-home-desktop-app,.bc-home-widget,.bc-home-context-menu,.bc-home-gallery-shell'))selectDesktop(null)});
  layer.addEventListener('keydown',e=>{if(computer()&&e.key==='Escape'&&e.target.closest('.bc-home-desktop-app')){selectDesktop(null);e.target.blur()}});
  return layer;
 }
 function desktopItemPosition(element,p){
  if(element.classList.contains('bc-ambient-clock')&&!p.ambient)p={...p,x:.5,y:.12};
  const w=Math.max(1,layer.clientWidth-element.offsetWidth),h=Math.max(1,layer.clientHeight-element.offsetHeight);
  element.style.left=Math.round(clamp(p.x)*w)+'px';
  element.style.top=Math.round(clamp(p.y)*h)+'px';
 }
 function renderDesktop(){
  if(!ensureLayer())return;
  layer.replaceChildren();
  const data=snap();const seen=new Set();let visiblePinCount=0;
  for(const p of data.pins){
   if(seen.has(p.id)||!available().some(x=>x.id===p.id))continue;seen.add(p.id);
   const b=makeButton('',e=>desktopActivate(e,p.id,()=>service()?.launch?.(p.id)),'bc-home-desktop-app');b.dataset.id=p.id;b.setAttribute('aria-label','Open '+titleFor(p.id));if(!computer())b.title=titleFor(p.id);
   b.append(iconFor(p.id),create('span','bc-home-desktop-label',titleFor(p.id)));
   b.addEventListener('contextmenu',e=>{
    e.preventDefault();if(computer())selectDesktop(p.id);popupAt(e.clientX,e.clientY,[
     ['Open '+titleFor(p.id),()=>service()?.launch?.(p.id)],
     ...(p.id==='store'?[]:[['Remove from Desktop',()=>removeApp(p.id)]]),
     ...desktopMenuChoices()]);});
   layer.append(b);visiblePinCount++;desktopItemPosition(b,p);attachDrag(b,p.id,'pin');
  }
  for(const w of data.widgets){
   if(!widgets[w.id])continue;
   const card=widgetCard(w);layer.append(card);
   desktopItemPosition(card,w);attachDrag(card,w.id,'widget');
  }
  selectDesktop(desktopSelection);
  const empty=visiblePinCount===0;
  if(empty){
   const begin=makeButton('+ Add Apps and Widgets',()=>showGallery('apps'),'bc-home-empty-cta');
   layer.append(begin);
  }
 }
 function renderPhone(){
  const root=shell.querySelector('.bc-sb'),target=root?.querySelector('.bc-sb-widgets');
  if(!target)return;
  let wrap=target.querySelector('.bc-home-phone-widget-strip');
  if(!wrap){wrap=create('div','bc-home-phone-widget-strip');target.append(wrap)}
  wrap.replaceChildren(...snap().widgets.filter(w=>widgets[w.id]).map(w=>widgetCard(w,true)));
  for(const card of wrap.querySelectorAll('.bc-home-phone-widget')){
   const handle=card.querySelector('.bc-home-widget-header'),id=card.dataset.widget;
   let pointer=null;
   handle?.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.target.closest('button'))return;
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0};
    handle.setPointerCapture(e.pointerId);
   });
   handle?.addEventListener('pointermove',e=>{
    if(!pointer||pointer.id!==e.pointerId)return;
    pointer.dx=e.clientX-pointer.x;
    if(Math.abs(pointer.dx)>8){
     card.classList.add('bc-home-phone-widget-moving');
     card.style.transform='translateX('+pointer.dx+'px)';
    }
   });
   function end(e){
    if(!pointer||pointer.id!==e.pointerId)return;
    const dx=pointer.dx;pointer=null;card.style.removeProperty('transform');
    card.classList.remove('bc-home-phone-widget-moving');
    try{handle.releasePointerCapture(e.pointerId)}catch(_){}
    if(Math.abs(dx)<38)return;
    const current=snap().widgets,i=current.findIndex(w=>w.id===id);
    const j=Math.max(0,Math.min(current.length-1,i+(dx<0?1:-1)));
    if(i>=0&&j!==i)reorderPhone(id,current[j].id,true);
   }
   handle?.addEventListener('pointerup',end);
   handle?.addEventListener('pointercancel',end);
  }
  target.classList.toggle('bc-home-custom-phone-widgets',!!snap().widgets.length);
  if(!phoneButton||!phoneButton.isConnected){
   const actions=root.querySelector('.bc-sb-status-actions');
   if(actions){
    phoneButton=makeButton('Widgets',()=>showGallery('widgets'),'bc-home-phone-widget-picker');
    phoneButton.setAttribute('aria-label','Add or edit home screen widgets');
    phoneButton.title='Widget Gallery';actions.prepend(phoneButton);
   }
  }
  const apps=root.querySelector('.bc-sb-page-controls');
  if(apps&&!apps.querySelector('.bc-home-phone-app-picker')){
   const button=makeButton('+ Apps',()=>showGallery('apps'),'bc-home-phone-app-picker');
   button.setAttribute('aria-label','Choose desktop apps to sync to all devices');apps.append(button);
  }
 }
 function draw(){
  renderQueued=false;
  if(!accountReady())return;
  const account=service()?.account();
  if(account!==lastAccount){lastAccount=account;desktopSelection=null;closeGallery();closeMenu()}
  const phone=document.documentElement.classList.contains('bc-os-phone');
  if(layer)layer.hidden=phone||!shell.classList.contains('bc-macos-desktop');
  if(phone)renderPhone();
  else if(shell.classList.contains('bc-macos-desktop'))renderDesktop();
  if(layer)layer.hidden=phone||!shell.classList.contains('bc-macos-desktop');
 }
 function schedule(){
  if(renderQueued)return;renderQueued=true;
  requestAnimationFrame(draw);
 }
 shell.querySelector('#bcWidgetsToggle')?.addEventListener('click',e=>{
  if(!accountReady())return;
  e.preventDefault();e.stopImmediatePropagation();showGallery('widgets');
 },true);
 // Apply edits immediately: deferred frames in installed mobile web apps can be
 // delayed when the shell is waking or the browser throttles rendering.
 window.addEventListener('blackcell:desktop-layout-updated',()=>{renderQueued=false;draw()});
 window.addEventListener('blackcell:home-sync-status',e=>{
  if(!accountReady())return;
  showNotice(e.detail?.ok?'Home layout synced to your BLACKCELL account.':'Account sync failed. Your local layout is kept; reconnect to retry.');
 });
 window.addEventListener('blackcell:clock-preference-updated',()=>{if(accountReady()){updateLiveValues(shell);const ambient=layer?.querySelector('.bc-ambient-clock'),p=snap().widgets.find(w=>w.id==='clock');if(ambient&&p)desktopItemPosition(ambient,p)}});
 window.addEventListener('blackcell:desktop-ready',schedule);
 window.addEventListener('blackcell:springboard-ready',schedule);
 // Auth and mobile shell activation can follow DOMContentLoaded.
 // Menu, dock and window classes change during clicks. Rebuilding the
 // shortcuts for those changes discards focus and interrupts drag gestures.
 const shellReadyObserver=new MutationObserver(records=>{
  const clean=shell.classList.contains('bc-macos-desktop');
  if(!computer()||!layer||records.some(r=>r.attributeName==='hidden'||
   (r.oldValue||'').split(/\s+/).includes('bc-macos-desktop')!==clean))schedule();
 });
 shellReadyObserver.observe(shell,{attributes:true,attributeOldValue:true,attributeFilter:['hidden','class']});
 window.addEventListener('blackcell:home-apps-open',()=>showGallery('apps'));
 window.addEventListener('blackcell:home-widgets-open',()=>showGallery('widgets'));
 window.addEventListener('blackcell:desktop-add-app',e=>addApp(e.detail?.id));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
 window.addEventListener('resize',schedule,{passive:true});
 document.addEventListener('pointerdown',e=>{
  if(menu&&!menu.contains(e.target))closeMenu();
 },{passive:true});
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closeMenu();closeGallery()}
 });
 // Desktop context-menu entries are visible even when the classic wallpaper canvas is quiet.
 shell.querySelector('.workspace')?.addEventListener('contextmenu',e=>{
  if(!accountReady()||document.documentElement.classList.contains('bc-os-phone')||e.target.closest('.bc-home-desktop-app,.bc-home-widget,.bc-mac-desktop-item,.os-window,.app,.dock,.bc-system-panel,button,a,input,textarea,select'))return;
  if(shell.classList.contains('bc-macos-desktop')){
   // Capture blank canvas clicks before the older desktop-folder stack toggle.
   e.preventDefault();e.stopPropagation();popupAt(e.clientX,e.clientY,desktopMenuChoices());return;
  }
  if(e.target.closest('.bc-mac-desktop-canvas'))return;
  e.preventDefault();popupAt(e.clientX,e.clientY,[
   ['Add Applications…',()=>showGallery('apps')],
   ['Add Widgets…',()=>showGallery('widgets')]
  ]);
 },true);
 let blankHold=null;
 const clearBlank=()=>{if(blankHold)clearTimeout(blankHold.timer);blankHold=null};
 const work=shell.querySelector('.workspace');
 work?.addEventListener('pointerdown',e=>{if(!accountReady()||!document.documentElement.classList.contains('bc-os-tablet')||e.pointerType!=='touch'||e.target.closest('button,a,input,.bc-home-widget,.bc-mac-desktop-item'))return;clearBlank();const p={id:e.pointerId,x:e.clientX,y:e.clientY,timer:null};p.timer=setTimeout(()=>{if(blankHold!==p)return;blankHold=null;popupAt(p.x,p.y,desktopMenuChoices())},500);blankHold=p});
 work?.addEventListener('pointermove',e=>{if(blankHold?.id===e.pointerId&&Math.hypot(e.clientX-blankHold.x,e.clientY-blankHold.y)>8)clearBlank()});
 for(const event of ['pointerup','pointercancel','pointerleave'])work?.addEventListener(event,clearBlank);
 clockTimer=setInterval(()=>{
  if(!shell.hidden&&document.visibilityState==='visible')updateLiveValues(shell);
 },30000);
 window.addEventListener('pagehide',()=>clearInterval(clockTimer),{once:true});
 schedule();
})();
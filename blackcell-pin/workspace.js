// Photo-first private PIN workspace. The gateway remains authoritative for boards and delivery.
export function mountPinWorkspace(host,{api,onOpenRedline,alive=()=>true,pickerMode=false,receiver=false,onBusyChange=()=>{}}){
 if(!host||!api||['boards','peers','invite','respond','pins','thumbnail','chooseAndAdd','favorite','send'].some(k=>typeof api[k]!=='function')||typeof onOpenRedline!=='function')throw Error('PIN gateway is not ready');
 let disposed=false,generation=0,boardList=[],selected=null,filter='all',cursor=null,loading=false,uploading=false,sending=false,selecting=false;
 const pending=[],jobs=new Map(),picked=new Map(),urls=new Set(),thumbQueue=[],shown=new Map();
 let thumbActive=0,menu=null,menuCleanup=null,resize=null,lastGridWidth=0,layoutFrame=0;
 const active=()=>!disposed&&alive();
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
 const btn=(label,run,cls='bc-pin-button')=>{const n=el('button',cls,label);n.type='button';n.addEventListener('click',e=>{if(!active()||n.disabled)return;try{Promise.resolve(run(e)).catch(report)}catch(e){report(e)}});return n};
 const root=el('section','bc-pin-workspace'),header=el('header','bc-pin-header'),heading=el('h1','','BLACKCELL PIN');
 const brand=el('div','bc-pin-brand');brand.append(el('span','bc-pin-mark','P'),heading);
 const status=el('p','bc-pin-status');status.setAttribute('role','status');
 const boards=el('nav','bc-pin-boards'),panel=el('section','bc-pin-panel'),toolbar=el('div','bc-pin-toolbar'),grid=el('div','bc-pin-grid');
 const footer=el('nav','bc-pin-float'),queueBar=el('div','bc-pin-queue');queueBar.hidden=true;
 const more=btn('Load more',()=>loadPage(false));more.classList.add('bc-pin-more');more.hidden=true;
 const search=el('input','bc-pin-search');search.type='search';search.placeholder='Search loaded photos';search.setAttribute('aria-label','Search loaded photos');search.hidden=true;
 const tell=message=>{if(active())status.textContent=message};
 const report=e=>tell(String(e?.message||'PIN request failed. Retry.').slice(0,180));
 const busy=()=>uploading||sending||pending.length>0;
 const signalBusy=()=>{onBusyChange(busy());updateQueue()};
 function pumpThumbs(){while(active()&&thumbActive<2&&thumbQueue.length){const job=thumbQueue.shift();thumbActive++;Promise.resolve().then(job).catch(()=>{}).finally(()=>{thumbActive--;pumpThumbs()})}}
 const queueThumb=job=>{thumbQueue.push(job);pumpThumbs()};
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);queueThumb(()=>e.target.pinLoad?.())}},{rootMargin:'220px'}):null;
 const release=()=>{observer?.disconnect();thumbQueue.length=0;for(const u of urls)URL.revokeObjectURL(u);urls.clear();shown.clear()};
 function closeMenu(){menuCleanup?.();menuCleanup=null;if(menu){const old=menu;menu=null;old.close?.();old.remove()}}
 function dialog(title){closeMenu();const d=el('dialog','bc-pin-dialog');d.append(el('h2','',title));root.append(d);menu=d;d.addEventListener('close',()=>{if(menu===d){menuCleanup?.();menuCleanup=null;menu=null}d.remove()},{once:true});d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeMenu()}});return d}
 function openDialog(d){d.append(btn('Cancel',closeMenu,'bc-pin-action bc-pin-cancel'));d.showModal()}
 async function inviteBoard(){
  const peers=await api.peers();if(!active())return;if(!peers.length){tell('No assigned REDLINE participants found.');return}
  const d=dialog('New private board'),form=el('form','bc-pin-invite-form'),select=el('select','bc-pin-button'),title=el('input','bc-pin-button');
  select.setAttribute('aria-label','Choose REDLINE participant');for(const p of peers){const o=el('option','',p.name);o.value=p.id;select.append(o)}
  title.placeholder='Board name';title.setAttribute('aria-label','Board name');title.required=true;title.maxLength=100;
  const save=el('button','bc-pin-button','Send invitation');save.type='submit';form.append(select,title,save);d.append(form);
  form.addEventListener('submit',async e=>{e.preventDefault();if(save.disabled||!active())return;save.disabled=true;try{await api.invite({peerId:select.value,title:title.value.trim()});closeMenu();await loadBoards()}catch(e){report(e);save.disabled=false}});openDialog(d);
 }
 async function upload(){
  if(uploading||!selected||selected.status!=='accepted')return;const id=selected.id;uploading=true;signalBusy();tell('Choose photos to add to this board.');
  try{const result=await api.chooseAndAdd(id);if(active()&&selected?.id===id&&result){if(result.saved)await loadPage(true);tell(result.saved+' saved · '+result.failed+' failed'+(result.missingThumbnail?' · '+result.missingThumbnail+' previews unavailable':''))}}
  finally{uploading=false;signalBusy()}
 }
 const add=btn('+',()=>{const d=dialog('Add to BLACKCELL PIN');if(selected?.status==='accepted')d.append(btn('＋ Add photos',()=>{closeMenu();void upload().catch(report)},'bc-pin-action'));if(!pickerMode)d.append(btn('＋ New shared board',()=>{closeMenu();void inviteBoard().catch(report)},'bc-pin-action'));if(!pickerMode&&selected?.status==='accepted')d.append(btn('Open / reactivate REDLINE',()=>{closeMenu();void onOpenRedline(selected.id)},'bc-pin-action'));openDialog(d)},'bc-pin-top-action');add.setAttribute('aria-label','Add photos or board');
 const refresh=btn('↻',()=>refreshBoards(),'bc-pin-top-action');refresh.setAttribute('aria-label','Refresh collection');
 header.append(brand,add,refresh);panel.append(toolbar,search,grid,more);root.append(header,boards,status,panel,queueBar,footer);host.replaceChildren(root);
 const home=btn('⌂',()=>{search.hidden=true;search.value='';applySearch();root.scrollIntoView({block:'start'});},'bc-pin-dock-button');home.setAttribute('aria-label','Collection home');
 const find=btn('⌕',()=>{search.hidden=!search.hidden;if(!search.hidden){search.focus();search.scrollIntoView({block:'nearest'})}else{search.value='';applySearch()}},'bc-pin-dock-button');find.setAttribute('aria-label','Search loaded photos');
 const rd=btn('↗',()=>{if(selected?.status==='accepted')return onOpenRedline(selected.id);tell('Select an accepted board first.')},'bc-pin-dock-button');rd.setAttribute('aria-label','Open REDLINE');rd.title='Open REDLINE';
 const select=btn('✓',()=>{selecting=!selecting;picked.clear();paintSelection();updateQueue()},'bc-pin-dock-button');select.setAttribute('aria-label','Select multiple photos');
 footer.append(home,find);if(!receiver)footer.append(select);footer.append(rd);
 search.addEventListener('input',applySearch);
 function applySearch(){const term=search.value.trim().toLowerCase();for(const x of shown.values())x.tile.hidden=!!term&&!String(x.p.name||'').toLowerCase().includes(term);layout()}
 function updateQueue(){
  queueBar.replaceChildren();const failed=[...jobs.values()].filter(j=>j.state==='error'||j.state==='pending');
  const outstanding=pending.length+(sending?1:0);queueBar.hidden=!(outstanding||failed.length||selecting||uploading);
  if(uploading)queueBar.append(el('span','','Uploading photos…'));
  if(outstanding)queueBar.append(el('span','',outstanding+' photo'+(outstanding===1?'':'s')+' sending / queued'));
  if(selecting){queueBar.append(el('span','',picked.size+' selected'),btn('Send selected',()=>{for(const x of picked.values())enqueue(x.p,x.board);picked.clear();selecting=false;paintSelection();updateQueue()},'bc-pin-queue-send'),btn('Cancel',()=>{selecting=false;picked.clear();paintSelection();updateQueue()},'bc-pin-queue-cancel'))}
  if(failed.length)queueBar.append(btn(failed.length+' need attention',()=>{const d=dialog('Delivery status');for(const j of failed){const line=el('div','bc-pin-delivery-row');line.append(el('span','',j.p.name||'Photo'),el('small','',j.message));if(j.retry)line.append(btn('Retry / verify',()=>{closeMenu();enqueue(j.p,j.board,true)},'bc-pin-action'));else if(j.state==='error')line.append(btn('Try again',()=>{closeMenu();enqueue(j.p,j.board,true)},'bc-pin-action'));d.append(line)}openDialog(d)},'bc-pin-queue-cancel'));
 }
 const keyOf=(board,p)=>board+':'+p.id;
 function paintSelection(){for(const [key,x] of shown){const marked=picked.has(key);x.tile.classList.toggle('is-selected',marked);x.hit.setAttribute('aria-pressed',String(marked));x.tile.classList.toggle('is-selecting',selecting)}select.setAttribute('aria-pressed',String(selecting))}
 function choose(p,board){const key=keyOf(board,p);if(picked.has(key))picked.delete(key);else picked.set(key,{p,board});paintSelection();updateQueue()}
 function drawToolbar(){
  toolbar.replaceChildren();boards.replaceChildren();for(const b of boardList){const button=btn(b.title+(b.status==='pending'?' · Pending':''),async()=>{if(selected?.id===b.id)return;closeMenu();selected=b;filter='all';drawToolbar();await loadPage(true)},'bc-pin-tab');button.setAttribute('aria-current',String(b.id===selected?.id));boards.append(button)}
  if(!selected){toolbar.append(el('p','','Create a shared board to get started.'));return}
  if(selected.status!=='accepted'){toolbar.append(el('p','','Waiting for invitation acceptance.'));if(selected.incoming&&selected.status==='pending')for(const [label,accept] of [['Accept invitation',true],['Decline',false]])toolbar.append(btn(label,async()=>{await api.respond(selected.id,accept);selected=null;await loadBoards()}));return}
  for(const [label,value] of [['All','all'],['Favorites','favorites'],['Sent','sent'],['Unsent','unsent']]){const b=btn(label,async()=>{if(filter===value)return;filter=value;drawToolbar();await loadPage(true)},'bc-pin-tab');b.setAttribute('aria-pressed',String(filter===value));toolbar.append(b)}
 }
 async function loadBoards(){const list=await api.boards();if(!active())return;boardList=list;selected=list.find(b=>b.id===selected?.id)||list.find(b=>b.status==='accepted')||list[0]||null;drawToolbar();await loadPage(true)}
 async function refreshBoards(){if(busy()){tell('Finish queued photo operations before refreshing.');return}const scroller=root.closest('#bcPinSheet main')||document.scrollingElement;const top=scroller?.scrollTop||0;await loadBoards();if(scroller)scroller.scrollTop=top}
 async function loadPage(reset){
  if(!active()||!reset&&loading)return;
  if(reset){generation++;release();grid.replaceChildren();cursor=null;more.hidden=true}
  if(!selected||selected.status!=='accepted'){loading=false;return}
  const g=generation,board=selected.id;loading=true;more.disabled=true;
  const valid=()=>active()&&g===generation&&selected?.id===board;
  try{const page=await api.pins(board,{filter,cursor,limit:24});if(!valid())return;for(const p of page.items){const key=keyOf(board,p);if(!shown.has(key))grid.append(card(p,board,valid))}cursor=page.nextCursor||null;more.hidden=!cursor;applySearch();paintSelection();tell(grid.childElementCount?'':'No photos in this view yet.')}
  catch(e){if(valid())report(e)}finally{if(valid()){loading=false;more.disabled=false}}
 }
 // CSS grid with measured row spans. New pages append without rebuilding earlier cards.
 function layoutTile(x){if(!active()||x.tile.hidden)return;const w=x.tile.getBoundingClientRect().width;if(w>0){const span='span '+Math.max(8,Math.ceil((w/(x.ratio||.72)+26+6)/8));if(x.tile.style.gridRowEnd!==span)x.tile.style.gridRowEnd=span}}
 function layout(){if(!active()||layoutFrame)return;layoutFrame=requestAnimationFrame(()=>{layoutFrame=0;if(active())for(const x of shown.values())layoutTile(x)})}
 if(typeof ResizeObserver==='function'){resize=new ResizeObserver(entries=>{const w=entries[0]?.contentRect?.width||0;if(w!==lastGridWidth){lastGridWidth=w;layout()}});resize.observe(grid)}
 else window.addEventListener('resize',layout);
 function paintJob(j){const x=shown.get(j.key);if(!x)return;x.p.sent=j.p.sent;x.badge.textContent=j.state==='queued'?'Queued':j.state==='sending'?'Sending…':j.state==='sent'?'Sent ✓':j.state==='pending'?'Verify':j.state==='error'?'Retry':x.p.sent?'Sent':'';
  x.badge.hidden=!x.badge.textContent;x.tile.dataset.delivery=j.state;x.tile.classList.toggle('is-favorite',!!x.p.favorite)}
 function enqueue(p,board,retry=false){
  if(receiver||!active())return;const key=keyOf(board,p),old=jobs.get(key);
  if(old&&(old.state==='queued'||old.state==='sending'))return;
  if(old?.state==='sent'&&Date.now()-old.finished<1600){tell('Photo already sent.');return}
  // Keep the same request ID after ambiguous failures; intentional re-sends get a new ID.
  const j={key,p,board,id:old?.retry?old.id:crypto.randomUUID(),state:'queued',message:'',retry:false};
  if(old?.state==='pending'&&!retry){tell('Previous delivery needs verification. Use delivery status to retry.');return}
  jobs.set(key,j);pending.push(j);paintJob(j);tell('Photo queued for REDLINE.');signalBusy();void pumpSends()
 }
 async function pumpSends(){
  if(sending||!active())return;sending=true;signalBusy();
  try{while(pending.length&&active()){
   const j=pending.shift();j.state='sending';paintJob(j);updateQueue();
   try{const r=await api.send(j.board,j.p.id,{requestId:j.id});if(!active())break;
    if(r?.status==='sent'&&r.entryId){j.state='sent';j.p.sent=true;j.finished=Date.now();tell('Sent to REDLINE ✓');}
    else if(r?.status==='pending'){j.state='pending';j.retry=true;j.message='Delivery not yet confirmed. Verify the existing request.';tell(j.message)}
    else{j.state='error';j.message=r?.status==='paused'?'Receiver paused photo sending.':r?.status==='room_required'?'Open or reactivate the REDLINE room before sending.':r?.status==='sender_required'?'Only the REDLINE sender can send photos.':'Delivery not confirmed.';j.retry=!['paused','room_required','sender_required'].includes(r?.status);tell(j.message)}
   }catch(e){j.state='pending';j.retry=true;j.message=String(e?.message||'Delivery not confirmed').slice(0,160);tell('Delivery not confirmed. Verify in delivery status.')}
   paintJob(j);updateQueue()
  }}finally{sending=false;signalBusy()}
 }
 async function favorite(p,board){const value=!p.favorite;await api.favorite(board,p.id,value);if(!active())return;p.favorite=value;const x=shown.get(keyOf(board,p));x?.tile.classList.toggle('is-favorite',value);tell(value?'Added to Favorites':'Removed from Favorites')}
 function openActions(p,board,img){
  if(selecting){choose(p,board);return}
  const d=dialog('Photo actions');
  const preview=el('img','bc-pin-action-preview');preview.alt=p.name||'Photo';if(img.src&&img.src.startsWith('blob:'))preview.src=img.src;else preview.hidden=true;d.append(preview);
  const j=jobs.get(keyOf(board,p));
  if(!receiver){const send=btn(j?.state==='pending'?'Verify delivery':p.sent?'Send again to REDLINE':'Send to BLACKCELL REDLINE',()=>{closeMenu();enqueue(p,board,j?.state==='pending'||j?.state==='error')},'bc-pin-action bc-pin-primary');send.disabled=j?.state==='queued'||j?.state==='sending';d.append(send)}
  d.append(btn(p.favorite?'★ Remove from Favorites':'☆ Add to Favorites',()=>{closeMenu();void favorite(p,board).catch(report)},'bc-pin-action'));
  if(typeof api.original==='function')d.append(btn('View full photo',()=>{closeMenu();void fullPhoto(p,board).catch(report)},'bc-pin-action'));
  if(!receiver)d.append(btn('Select multiple photos',()=>{closeMenu();selecting=true;choose(p,board)},'bc-pin-action'));
  openDialog(d)
 }
 async function fullPhoto(p,board){
  const d=dialog('Full photo'),img=el('img','bc-pin-full-image');img.alt=p.name||'Photo';const note=el('p','','Loading original…');d.append(note,img);
  if(!receiver)d.append(btn('Send to BLACKCELL REDLINE',()=>{closeMenu();enqueue(p,board)},'bc-pin-action bc-pin-primary'));
  let url=null;menuCleanup=()=>{if(url)URL.revokeObjectURL(url)};openDialog(d);
  try{const blob=await api.original(board,p.id);if(!active()||menu!==d)return;url=URL.createObjectURL(blob);img.src=url;note.remove()}catch(e){if(menu===d)note.textContent=String(e?.message||'Original unavailable')}
 }
 function card(p,board,valid){
  const key=keyOf(board,p),tile=el('article','bc-pin-tile'),img=el('img','bc-pin-image'),hit=btn('',()=>openActions(p,board,img),'bc-pin-photo-hit'),badge=el('span','bc-pin-delivery-badge'),dots=btn('•••',()=>openActions(p,board,img),'bc-pin-dots');
  hit.setAttribute('aria-label','Photo actions: '+(p.name||'Photo'));dots.setAttribute('aria-label','More photo actions');img.alt=p.name||'Private photo';img.decoding='async';img.loading='lazy';img.draggable=false;
  const fav=el('span','bc-pin-favorite-mark','★');fav.setAttribute('aria-hidden','true');hit.append(img,badge,fav);tile.append(hit,dots);tile.classList.toggle('is-favorite',!!p.favorite);
  const x={tile,hit,p,badge,ratio:.72};shown.set(key,x);const old=jobs.get(key);if(old){if(old.state==='sent')p.sent=true;old.p=p;paintJob(old)}else{badge.textContent=p.sent?'Sent':'';badge.hidden=!p.sent}
  let hold=null,origin=null,suppress=0;
  const cancel=()=>{clearTimeout(hold);hold=null;origin=null};
  hit.addEventListener('pointerdown',e=>{if(e.button!==0)return;cancel();origin=[e.clientX,e.clientY];hold=setTimeout(()=>{hold=null;suppress=Date.now()+800;openActions(p,board,img)},360)});
  hit.addEventListener('pointermove',e=>{if(origin&&Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>9)cancel()});
  for(const ev of ['pointerup','pointercancel','pointerleave'])hit.addEventListener(ev,cancel);
  hit.addEventListener('click',e=>{if(Date.now()<suppress){e.preventDefault();e.stopImmediatePropagation()}},true);
  hit.addEventListener('contextmenu',e=>{e.preventDefault();cancel();if(Date.now()>=suppress){suppress=Date.now()+800;openActions(p,board,img)}});
  img.pinLoad=async()=>{try{if(!valid())return;const blob=await api.thumbnail(board,p.id);if(!valid())return;if(!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size>262144)throw Error('Invalid thumbnail');const url=URL.createObjectURL(blob);urls.add(url);img.onload=()=>{if(valid()&&img.naturalWidth&&img.naturalHeight){x.ratio=img.naturalWidth/img.naturalHeight;hit.style.aspectRatio=String(x.ratio);layoutTile(x)}};img.src=url}catch(_){if(valid()){img.alt='Preview unavailable · Tap photo actions';tile.classList.add('bc-pin-missing')}}};
  if(observer)observer.observe(img);else queueThumb(()=>img.pinLoad());
  return tile
 }
 void loadBoards().catch(report);
 const dispose=()=>{disposed=true;generation++;pending.length=0;closeMenu();release();resize?.disconnect();if(layoutFrame)cancelAnimationFrame(layoutFrame);window.removeEventListener('resize',layout);root.remove();onBusyChange(false)};
 dispose.refresh=refreshBoards;dispose.busy=busy;return dispose
}

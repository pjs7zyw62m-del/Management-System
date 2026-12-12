// BLACKCELL PIN UI component. Mount only after the server-backed gateway
// implements the complete contract. Never substitute browser/local storage.
export function mountPinWorkspace(host,{api,onOpenRedline,alive=()=>true,pickerMode=false,receiver=false}){
 if(!host||!api)throw new Error('PIN workspace requires an authenticated API');
 const required=['boards','peers','invite','respond','pins','thumbnail','chooseAndAdd','favorite','send'];
 if(required.some(k=>typeof api[k]!=='function')||typeof onOpenRedline!=='function')
   throw new Error('PIN gateway is not ready');
 let disposed=false,generation=0,selected=null,filter='all',cursor=null,loading=false;
 const busyPins=new Set(),requestIds=new Map(),urls=new Set(),thumbQueue=[];let thumbActive=0;
 function pumpThumbs(){while(active()&&thumbActive<2&&thumbQueue.length){const job=thumbQueue.shift();thumbActive++;Promise.resolve().then(job).finally(()=>{thumbActive--;pumpThumbs()})}}
 const queueThumb=job=>{thumbQueue.push(job);pumpThumbs()};
 const active=()=>!disposed&&alive();
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
 const btn=(text,run)=>{const n=el('button','bc-pin-button',text);n.type='button';n.addEventListener('click',()=>{if(!active()||n.disabled)return;Promise.resolve().then(run).catch(report)});return n};
 const root=el('section','bc-pin-workspace'),header=el('header','bc-pin-header');
 const heading=el('h1','','BLACKCELL PIN'),sub=el('p','','Private shared photo boards');
 const status=el('p','bc-pin-status');status.setAttribute('role','status');
 const boards=el('nav','bc-pin-boards'),panel=el('section','bc-pin-panel');
 const toolbar=el('div','bc-pin-toolbar'),grid=el('div','bc-pin-grid');
 const more=btn('Load more',()=>loadPage(false));more.hidden=true;
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);queueThumb(()=>entry.target.pinLoad?.())}
 },{rootMargin:'150px'}):null;
 const release=()=>{observer?.disconnect();thumbQueue.length=0;for(const u of urls)URL.revokeObjectURL(u);urls.clear()};
 const report=e=>{if(active())status.textContent=String(e?.message||'PIN request failed. Retry.').slice(0,180)};
 const invite=btn('＋ New shared board',async()=>{
   const peers=await api.peers();if(!active())return;
   if(!peers.length){status.textContent='No assigned REDLINE participants found.';return}
   const dialog=el('dialog','bc-pin-invite'),form=el('form','bc-pin-invite-form');
   const select=el('select','bc-pin-button'),title=el('input','bc-pin-button');
   select.setAttribute('aria-label','Choose REDLINE participant');
   for(const peer of peers){const option=el('option','',peer.name);option.value=peer.id;select.append(option)}
   title.placeholder='Board name';title.setAttribute('aria-label','Board name');title.required=true;title.maxLength=100;
   const save=el('button','bc-pin-button','Send invitation');save.type='submit';
   form.append(el('h2','','New private board'),select,title,save,btn('Cancel',()=>dialog.close()));
   dialog.append(form);root.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   form.addEventListener('submit',async e=>{e.preventDefault();if(save.disabled||!active())return;save.disabled=true;try{
     await api.invite({peerId:select.value,title:title.value.trim()});dialog.close();if(active())await loadBoards();
   }catch(e){report(e);save.disabled=false}});
   dialog.showModal();
 });
 header.append(heading,sub);if(!pickerMode)header.append(invite);panel.append(toolbar,grid,more);
 root.append(header,status,boards,panel);host.replaceChildren(root);
 function drawToolbar(){
   toolbar.replaceChildren();
   if(!selected)return;
   toolbar.append(el('h2','',selected.title));
   if(selected.status!=='accepted'){
     toolbar.append(el('p','','Waiting for invitation acceptance.'));
     if(selected.incoming&&selected.status==='pending'){
       for(const [label,accept] of [['Accept invitation',true],['Decline',false]])
         toolbar.append(btn(label,async()=>{await api.respond(selected.id,accept);selected=null;await loadBoards()}));
     }
     return;
   }
   toolbar.append(btn('Add photos',async()=>{
      const id=selected.id;const result=await api.chooseAndAdd(id);
      if(active()&&selected?.id===id){await loadPage(true);if(result)status.textContent=result.saved+' saved · '+result.failed+' failed · '+result.missingThumbnail+' previews unavailable';}
   }));if(!pickerMode)toolbar.append(btn('Open / reactivate REDLINE',()=>onOpenRedline(selected.id)));
   for(const [label,value] of [['All Pins','all'],['Favorites','favorites'],['Sent','sent'],['Unsent','unsent']]){
     const b=btn(label,async()=>{filter=value;drawToolbar();await loadPage(true)});
     b.setAttribute('aria-pressed',String(filter===value));toolbar.append(b);
   }
 }
 async function loadBoards(){
   const list=await api.boards();if(!active())return;
   boards.replaceChildren();
   for(const b of list){
     boards.append(btn(b.title+(b.status==='pending'?' · Pending':''),async()=>{selected=b;filter='all';drawToolbar();await loadPage(true)}));
   }
   selected=list.find(b=>b.id===selected?.id)||list.find(b=>b.status==='accepted')||list[0]||null;
   drawToolbar();await loadPage(true);
   if(!selected)status.textContent=pickerMode?'No accepted PIN board for this REDLINE room.':'Create a shared board to get started.';
 }
 async function loadPage(reset){
   if(!active())return;
   if(!reset&&loading)return;
   if(reset){generation++;release();grid.replaceChildren();cursor=null;more.hidden=true}
   if(!selected||selected.status!=='accepted'){loading=false;return}
   const g=generation,boardId=selected.id;loading=true;more.disabled=true;
   const valid=()=>active()&&g===generation&&selected?.id===boardId;
   try{
     const page=await api.pins(boardId,{filter,cursor,limit:24});
     if(!valid())return;
     for(const p of page.items)grid.append(card(p,boardId,valid));
     cursor=page.nextCursor||null;more.hidden=!cursor;
     status.textContent=grid.childElementCount?'Private shared collection':'No photos in this view yet.';
   }catch(e){if(valid())report(e)}finally{if(valid()){loading=false;more.disabled=false}}
 }
 function card(p,boardId,valid){
   const tile=el('article','bc-pin-tile'),img=el('img','bc-pin-image');
   img.alt=p.name||'Private photo';img.decoding='async';img.loading='lazy';
   img.pinLoad=async()=>{try{
     if(!valid())return;
     const blob=await api.thumbnail(boardId,p.id);
     if(!valid())return;
     if(!(blob instanceof Blob)||!blob.type.startsWith('image/')||blob.type==='image/svg+xml'||blob.size>1048576)throw Error('Invalid thumbnail');
     const url=URL.createObjectURL(blob);urls.add(url);img.src=url;
   }catch(_){if(valid())img.alt='Thumbnail unavailable'}};
   const name=el('p','bc-pin-name',p.name),tag=el('small','',p.sent?'Previously sent':'Unsent');
   const favorite=btn(p.favorite?'★ Favorited':'☆ Favorite',async()=>{
      favorite.disabled=true;try{await api.favorite(boardId,p.id,!p.favorite);if(valid()){p.favorite=!p.favorite;favorite.textContent=p.favorite?'★ Favorited':'☆ Favorite';if(filter==='favorites'&&!p.favorite)tile.remove()}}finally{favorite.disabled=false}
   });
   const send=btn('Send to REDLINE',async()=>{
      if(busyPins.has(p.id)||!valid())return;
      const requestId=requestIds.get(p.id)||crypto.randomUUID();requestIds.set(p.id,requestId);busyPins.add(p.id);send.disabled=true;
      try{
        const receipt=await api.send(boardId,p.id,{requestId});
        if(!valid())return;
        if(receipt?.status==='room_required'){requestIds.delete(p.id);status.textContent='Reactivate REDLINE before sending.';await onOpenRedline(boardId);return}
        if(receipt?.status==='paused'||receipt?.status==='sender_required'){requestIds.delete(p.id);status.textContent=receipt.status==='paused'?'The receiver paused photo sending.':'Only the REDLINE sender can send photos.';return}
        if(receipt?.status==='pending'){status.textContent='Previous delivery is awaiting verification. No additional photo was sent.';return}
        if(receipt?.status!=='sent'||!receipt.entryId)throw Error('REDLINE has not confirmed delivery.');
        requestIds.delete(p.id);p.sent=true;tag.textContent='Sent to REDLINE';status.textContent='Photo sent successfully.';
        if(filter==='unsent')tile.remove();
      }finally{busyPins.delete(p.id);send.disabled=false}
   });
   tile.append(img,name,tag,favorite);if(!receiver)tile.append(send);
   if(observer)observer.observe(img);else queueThumb(()=>img.pinLoad());
   return tile;
 }
 void loadBoards().catch(report);
 return ()=>{disposed=true;generation++;release();root.remove()};
}

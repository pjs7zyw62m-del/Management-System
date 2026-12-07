/* Sender Control: no automatic focus, no browser-authorized money. */
(()=>{
'use strict';
const api=()=>window.BLACKCELL_REDLINE_API;
const snap=()=>api()?.snapshot?.({light:true});
const full=()=>api()?.snapshot?.();
const make=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
const btn=(label,fn,cls='')=>{const b=make('button',cls,label);b.type='button';b.addEventListener('click',fn);return b};
const cash=n=>'$'+(Number(n||0)/100).toFixed(2);
const moneyInput=()=>{const x=make('input','rd-sc-money');x.type='text';x.inputMode='decimal';x.placeholder='USD';x.setAttribute('aria-label','Amount in US dollars');return x};
const cents=x=>/^\d{1,4}(?:\.\d{1,2})?$/.test(x.trim())?Math.round(Number(x)*100):null;
const panel=make('section','rd-sc-panel');panel.hidden=true;panel.setAttribute('aria-label','Sender Control Mode');
const top=make('div','rd-sc-top'),title=make('strong','','SENDER CONTROL MODE'),clock=make('output','rd-sc-clock','05:00');
const status=make('small','rd-sc-status');top.append(title,clock,status);
const controls=make('div','rd-sc-controls'),notice=make('p','rd-sc-notice');notice.setAttribute('role','status');
panel.append(top,controls,notice);
const pop=make('section','rd-sc-pop');pop.hidden=true;pop.setAttribute('role','region');pop.setAttribute('aria-label','Sender Control notification');document.body.append(pop);
let key='',data=null,at=0,busy=false,signature='',pollAt=0,skipped=new Set(),draft='',budgetDraft='',error='',queuedStop=false,polling=false,revision=0,budgetOpen=false;
const context=s=>s?.roomActive&&!s.archiveMode?s.roomId+'|'+(s.resetAt||''):'';
// Mount the original-quality photo beside the existing verified chat. Never
// reparent the conversation or create a new financial action.
const stage=make('section','rd-sc-photo-stage');stage.hidden=true;
stage.setAttribute('aria-label','Current private photograph');
const stageHead=make('header','rd-sc-photo-head');
const stageTitle=make('strong','','PHOTO REVIEW'),stageMeta=make('small','','');
stageHead.append(stageTitle,stageMeta);
const stageImage=make('img','rd-sc-photo-original');stageImage.alt='Current private photograph';stageImage.decoding='async';
const stageEmpty=make('span','rd-sc-photo-empty','Waiting for a pending photograph');
const stageOpen=btn('',()=>{if(stagePhotoId)window.BLACKCELL_REDLINE_HD_VIEWER?.open(stagePhotoId)},'rd-sc-photo-open');
stageOpen.setAttribute('aria-label','Open current photo in full-screen HD viewer');
stageOpen.append(stageImage,stageEmpty);
const stageFoot=make('footer','rd-sc-photo-foot');
stageFoot.append(make('span','','ORIGINAL QUALITY · FIT TO SCREEN'),make('span','','Tap photo to zoom'));
stage.append(stageHead,stageOpen,stageFoot);
let stageHost=null,stagePhotoId='',selectedRequest='',stageUrl='',stageLayout=false,previewRetryAt=0,previewTarget='',previewBusy=false;
const visible=e=>Boolean(e&&!e.hidden&&e.getClientRects().length);
function receiverLayout(s,on){
 const card=document.querySelector('#redlineReceiverChatMount > .redline-message-card');
 const host=card?.parentElement;
 const wide=innerWidth>=800&&innerWidth>innerHeight;
 const popupMode=document.body.classList.contains('rr-popup-menu-mode');
 const show=Boolean(on&&s?.isOwner&&wide&&popupMode&&visible(card)&&visible(host)&&!document.body.hasAttribute('data-redline-room-home'));
 if(stageHost&&(!show||stageHost!==host)){
  stageHost.classList.remove('rd-sc-photo-split');
  stage.remove();stageHost=null;
 }
 if(show){
  if(stage.parentNode!==host)host.insertBefore(stage,card);
  stageHost=host;host.classList.add('rd-sc-photo-split');stage.hidden=false;
  const all=full()?.photoHistory||[];
  const eligible=all.filter(x=>!x.removal_status&&!x.removed);
  // The server's queue is authoritative even if local history is a few
  // seconds behind. A submitted/declined price leaves the queue immediately.
  // Outstanding higher-price requests remain selectable in the right rail.
  const requests=data.pending_prices||[],pending=data.photos||[];
  const explicit=requests.find(q=>q.id===selectedRequest);
  if(!explicit)selectedRequest='';
  const chosen=explicit||(!pending.length?requests[0]:null);
  const target=chosen?.photo_id||pending[0]?.id||'';
  const photo=eligible.find(x=>x.id===target);
  const src=photo?.image_url||'';
  stagePhotoId=target;
  stageTitle.textContent=chosen?'PRICE APPROVAL · '+cash(chosen.amount_cents):'PHOTO REVIEW';
  stageMeta.textContent=chosen?'Requested photo '+chosen.photo_id.slice(0,8):target?pending.length+' PENDING · OLDEST FIRST':'ALL ELIGIBLE PHOTOS REVIEWED';
  if(target!==previewTarget){previewTarget=target;previewRetryAt=0;}
  if(target&&!src&&!previewBusy&&Date.now()>=previewRetryAt){
   previewBusy=true;previewRetryAt=Date.now()+5000;
   const originalKey=key;
   Promise.resolve(api()?.prioritizeSenderControlPhoto?.(target)).catch(()=>{}).finally(()=>{
    previewBusy=false;if(key===originalKey&&stagePhotoId===target)render();
   });
  }
  const validSrc=src.startsWith('blob:')||src.startsWith('https:')||(location.href==='about:srcdoc'&&/^data:image\/(png|jpeg|webp);base64,/.test(src));
  const nextUrl=validSrc?src:'';
  if(nextUrl!==stageUrl){stageUrl=nextUrl;if(nextUrl)stageImage.src=nextUrl;else stageImage.removeAttribute('src')}
  stageImage.hidden=!nextUrl;stageEmpty.hidden=!!nextUrl;
  stageEmpty.textContent=target?'Loading private original…':'No more eligible photos · waiting for new submissions';
  stageOpen.disabled=!nextUrl;
 }else{
  stage.hidden=true;stagePhotoId='';stageUrl='';selectedRequest='';previewTarget='';previewRetryAt=0;stageImage.removeAttribute('src');stageImage.hidden=true;
 }
 if(stageLayout!==show){
  stageLayout=show;document.body.classList.toggle('rd-sc-receiver-photo-first',show);
  window.dispatchEvent(new Event('blackcell:redline:sender-control-layout'));
 }
 return show;
}
function attach(){const card=[...document.querySelectorAll('.redline-message-card')].find(e=>e.getClientRects().length);if(card&&panel.parentNode!==card)card.insertBefore(panel,card.querySelector('.redline-message-feed')||card.firstChild);return card}
function remaining(){return data?.status==='active'?Math.max(0,Math.ceil((Date.parse(data.expires_at)-Date.parse(data.server_now)-(performance.now()-at))/1000)):300}
function duration(n){return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function render(){
 const s=snap(),active=context(s)===key&&!!key;
 panel.hidden=!active||!attach();if(!active){receiverLayout(s,false);pop.hidden=true;return}
 const left=remaining();
 const split=receiverLayout(s,data?.status==='active'&&left>0);clock.textContent=duration(left);
 status.textContent=data?.status==='active'?(left?'ACTIVE':'EXPIRED'):data?.status==='invited'?'AWAITING CONSENT':data?.status==='ended'?'ENDED':'READY';
 const candidate=(data?.photos||[]).find(p=>!skipped.has(p.id));
 const queueId=data?.photos?.[0]?.id||'';
 const fingerprint=JSON.stringify([key,data?.run_id,data?.status,data?.budget_cents,data?.spent_cents,data?.extension_id,data?.pending_prices,candidate?.id,!!left,s.isOwner,error,busy,queuedStop,budgetOpen,split,selectedRequest,queueId]);
 if(fingerprint===signature)return;signature=fingerprint;
 controls.replaceChildren();pop.replaceChildren();pop.hidden=true;
 notice.textContent=error;
 if(!data){controls.append(make('small','','Connecting to Sender Control…'));return;}
 if(data.status==='invited'){
  if(s.isOwner){controls.append(make('span','','Waiting for sender consent'),btn('Cancel',()=>void action('stop')))}
  else{
   pop.hidden=false;pop.append(make('strong','','RECEIVER REQUESTS SENDER CONTROL'),make('p','','Five minutes · Existing and new pending photos · Photo prices up to $0.50 automatically approved · Total authorized budget '+cash(data.budget_cents)+'. Either person can end at any time. Paid sender timers are not enabled yet.'),btn('Accept 5 minutes',()=>void action('accept'),'rd-sc-primary'),btn('Decline',()=>void action('stop')));
  }
 }else if(data.status==='active'&&left){
  controls.append(make('span','rd-sc-budget','Budget '+cash(data.budget_cents)+' · remaining '+cash(data.budget_cents-data.spent_cents)));
  controls.append(btn('End Mode · Free',()=>void action('stop'),'rd-sc-stop'));
  if(data.extension_id){
   controls.append(make('small','','Extension requested: +'+Math.round(data.extension_seconds/60)+' min'));
   if(data.extension_by!==s.userId)controls.append(btn('Approve extension',()=>void action('approve_extension',{request:data.extension_id}),'rd-sc-primary'));
   controls.append(btn('Decline / cancel',()=>void action('decline_extension',{request:data.extension_id})));
   if(data.extension_by!==s.userId&&!s.isOwner){pop.hidden=false;pop.append(make('strong','','EXTENSION REQUEST'),make('p','','+'+Math.round(data.extension_seconds/60)+' minutes · Existing budget unchanged'),btn('Approve',()=>void action('approve_extension',{request:data.extension_id}),'rd-sc-primary'),btn('Decline',()=>void action('decline_extension',{request:data.extension_id})))}
  }else for(const v of [60,300,600])controls.append(btn('Request +'+v/60+' min',()=>void action('extend',{value:v})));
  if(s.isOwner){
   const requests=data.pending_prices||[];
   if(split&&selectedRequest&&(data.photos||[]).length)controls.append(btn('Return to live photo queue',()=>{selectedRequest='';signature='';render()}));
   if(requests.length)controls.append(make('small','rd-sc-approval-heading',requests.length+' PRICE APPROVAL'+(requests.length===1?'':'S')+' REQUIRED'));
   for(const q of requests){
    const line=make('div','rd-sc-price');
    line.classList.toggle('rd-sc-price-selected',split&&q.id===selectedRequest);
    const view=btn('Photo '+q.photo_id.slice(0,8)+' · '+cash(q.amount_cents),()=>{
     if(split){selectedRequest=q.id;signature='';render()}
     else window.BLACKCELL_REDLINE_HD_VIEWER?.open(q.photo_id);
    },'rd-sc-view-price');
    view.setAttribute('aria-label','View requested photograph '+q.photo_id.slice(0,8)+' for '+cash(q.amount_cents));
    line.append(view,btn('Approve',()=>void action('approve_price',{request:q.id}),'rd-sc-primary'),btn('Decline',()=>void action('decline_price',{request:q.id})));
    controls.append(line);
   }
  }
  else if(candidate&&!data.extension_id){
   pop.hidden=false;pop.append(make('strong','','RECEIVER IN SENDER CONTROL MODE'),make('p','','Set price for your pending photo · '+candidate.id.slice(0,8)));
   const photo=full()?.photoHistory?.find(x=>x.id===candidate.id&&!x.removal_status&&!x.removed);
   if(photo?.image_url){const img=make('img','rd-sc-thumb');img.src=photo.image_url;img.alt='Your submitted photo';pop.append(img)}
   else api()?.requestSenderPreviews?.([candidate.id]);
   const input=moneyInput();input.value=draft;const feedback=make('small','');const send=btn('Submit price',()=>{const value=cents(input.value);if(value!==null)void action('price',{photo:candidate.id,value})},'rd-sc-primary');
   const update=()=>{draft=input.value;const value=cents(input.value);send.disabled=busy||value===null||value>data.budget_cents-data.spent_cents;send.textContent=value!==null&&value>50?'Request receiver approval':'Submit price';feedback.textContent=value===null?'Enter a valid amount.':value>50?'Receiver approval required.':'Automatically approved within budget.'};input.addEventListener('input',update);update();
   pop.append(input,feedback,send,btn('Not now',()=>{skipped.add(candidate.id);draft='';signature='';render()}));
  }
  if(!s.isOwner){controls.append(make('small','','Pending photos available: '+(data.photos||[]).length+' · Oldest first'),make('small','','Paid sender timer controls not enabled.'));if(skipped.size)controls.append(btn('Show skipped pricing prompts',()=>{skipped.clear();signature='';render()}))}
 }else if(s.isOwner){
  controls.append(btn('Request 5 min',()=>{budgetOpen=true;signature='';render()},'rd-sc-primary'),
   make('small','','Choose a spending limit before sending the request.'));
  if(budgetOpen){
   pop.hidden=false;
   pop.append(make('strong','','REQUEST 5 MINUTES'),make('p','','Enter the total amount you authorize for this session. Existing and new pending photos can be priced up to $0.50 automatically within that limit. Higher prices need your approval.'));
   const input=moneyInput();input.value=budgetDraft;input.placeholder='Total limit (USD)';input.setAttribute('aria-label','Total authorized spending limit in US dollars');
   const hint=make('small','','Enter a positive dollar amount to continue.');
   const start=btn('Send 5-minute request',()=>{const value=cents(input.value);if(value!==null&&value>=1&&value<=100000)void action('invite',{value})},'rd-sc-primary');
   const update=()=>{budgetDraft=input.value;const v=cents(input.value);start.disabled=busy||v===null||v<1||v>100000;hint.textContent=v===null||v<1||v>100000?'Enter a limit from $0.01 to $1,000.00.':'Total authorized limit: '+cash(v)};
   input.addEventListener('input',update);update();
   pop.append(input,hint,start,btn('Cancel',()=>{budgetOpen=false;signature='';render()}));
   if(error)pop.append(make('small','rd-sc-notice',error));
  }
 }
 for(const b of [...controls.querySelectorAll('button'),...pop.querySelectorAll('button')])if(busy&&!b.classList.contains('rd-sc-stop'))b.disabled=true;
}
async function action(name,options={}){
 if(!key||!api()?.senderControl)return;
 if(busy){if(name==='stop'){queuedStop=true;signature='';render()}return}
 const current=key,run=data?.run_id;revision++;busy=true;error='';signature='';render();
 try{const result=await api().senderControl(name,{run,...options});if(current!==key)return;data=result;at=performance.now();if(name==='invite')budgetOpen=false;if(name==='price')draft='';if(['approve_price','decline_price'].includes(name))selectedRequest='';if(['price','approve_price'].includes(name))void api().refreshEdgeBonusBalance?.().catch(()=>{})}
 catch(e){if(current===key)error=String(e.message||e).replaceAll('_',' ').slice(0,150)}
 finally{busy=false;signature='';render();if(queuedStop){queuedStop=false;if(current===key&&run===data?.run_id)void action('stop')}}
}
async function sync(){
 const next=context(snap());if(next!==key){key=next;revision++;data=null;at=0;error='';signature='';skipped.clear();draft='';budgetDraft='';budgetOpen=false;queuedStop=false;pollAt=0}
 if(!key||document.hidden){receiverLayout(null,false);panel.hidden=true;pop.hidden=true;return}
 render();if(busy||polling||Date.now()<pollAt||!api()?.senderControl)return;
 // Background status reads never disable or replace actionable buttons.
 // An explicit action invalidates an older poll so its result cannot undo
 // a newly accepted invitation or extension.
 const current=key,version=revision;polling=true;pollAt=Date.now()+3000;
 try{const result=await api().senderControl();if(current!==key||version!==revision||busy)return;data=result;at=performance.now();if(error==='Sender Control unavailable')error=''}
 catch(e){if(current===key&&version===revision&&!busy){error='Sender Control unavailable';pollAt=Date.now()+10000}}
 finally{polling=false;render()}
}
for(const event of ['blackcell:redline:bridge','blackcell:redline:state','blackcell:redline:sender-tab','resize'])window.addEventListener(event,()=>void sync());
document.addEventListener('visibilitychange',()=>{if(!document.hidden){pollAt=0;void sync()}});
setInterval(()=>void sync(),1000);void sync();
})();

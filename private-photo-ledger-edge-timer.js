import {edgeProjection,edgeTime,customEdgeSeconds} from './private-photo-ledger-edge-timer-core.mjs?v=20261207-3';
(()=>{
'use strict';
const $=q=>document.querySelector(q);
const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
const button=(label,fn,cls='')=>{const b=make('button',cls,label);b.type='button';b.addEventListener('click',fn);return b};
const api=()=>window.BLACKCELL_REDLINE_API;
const snapshot=()=>api()?.snapshot?.({light:true});
let roomKey='',state=null,receivedAt=0,inflight=false,nextPoll=0,unavailable=false,localStop=null,notice='',lastRender='',queuedAction=null,durationMinutes='5',durationSeconds='0';
const panel=make('section','rd-edge-panel');panel.hidden=true;panel.setAttribute('aria-label','REDLINE Edge Timer');
const top=make('div','rd-edge-top');
const heading=make('strong','','EDGE TIMER');
const clock=make('output','rd-edge-clock','00:00:00');clock.setAttribute('aria-label','Remaining session extension');
const status=make('span','rd-edge-status','');
top.append(heading,clock,status);
const controls=make('div','rd-edge-controls'),note=make('p','rd-edge-note');
note.setAttribute('role','status');
const details=make('details','rd-edge-details'),summary=make('summary','','Time breakdown');
const breakdown=make('div','rd-edge-breakdown');
details.append(summary,breakdown);panel.append(top,controls,note,details);
const contextKey=s=>s?.roomActive&&!s.archiveMode?s.roomId+'|'+(s.resetAt||''):null;
// Incoming start confirmation must not depend on the chat card being visible.
const incoming=make('section','rd-edge-incoming');incoming.hidden=true;
incoming.setAttribute('role','region');incoming.setAttribute('aria-label','Edge Timer start request');
const incomingLabel=make('strong','rd-edge-incoming-label','EDGE TIMER REQUEST');
const incomingTime=make('output','rd-edge-incoming-time');
const incomingText=make('p','','Your session partner has requested a timer. Confirm to start, or decline to continue without it. You can stop at any time.');
const incomingActions=make('div','rd-edge-incoming-actions');
const confirmStart=button('Confirm · Start Timer',()=>void act('accept'),'rd-edge-primary');
const declineStart=button('Decline',()=>void act('stop'),'rd-edge-stop');
incomingActions.append(confirmStart,declineStart);
incoming.append(incomingLabel,incomingTime,incomingText,incomingActions);
document.body.append(incoming);
function drawIncoming(s){
 const visible=Boolean(contextKey(s)&&state?.status==='invited'&&state.proposer!==s.userId&&localStop!==state.run_id);
 incoming.hidden=!visible;
 if(!visible)return;
 incomingTime.textContent=edgeTime(state.base_seconds);
 confirmStart.disabled=Boolean(performance.now()-receivedAt>10000||queuedAction);
 declineStart.disabled=Boolean(queuedAction);
}

function attach(){
 const cards=[...document.querySelectorAll('.redline-message-card')];
 const card=cards.find(c=>c.isConnected&&c.getClientRects().length>0)||cards[0];
 if(card&&panel.parentNode!==card)card.insertBefore(panel,card.querySelector('.redline-chat-timer-slot')||card.firstChild);
 return card&&card.isConnected&&card.getClientRects().length>0;
}
function draw(){
 const s=snapshot();
 drawIncoming(s);
 if(!contextKey(s)||!attach()){panel.hidden=true;return}
 panel.hidden=false;
 const stale=state&&performance.now()-receivedAt>10000;
 const stopped=Boolean(localStop&&state?.run_id===localStop);
 const projection=edgeProjection(state,stale||stopped?0:(performance.now()-receivedAt)/1000);
 clock.textContent=state?.status==='active'&&!stopped&&!stale?edgeTime(projection.remaining):state?.status==='active'&&stale?'—:—:—':state?.status==='invited'&&!stopped?edgeTime(state.base_seconds):'00:00:00';
 status.textContent=unavailable?'Setup required':stopped?'Stopped locally':stale?'Reconnecting':state?.status==='active'?(state.photo_active?'Photo timer active · accumulating':projection.remaining?'Counting down':'Time complete'):state?.status==='invited'?'Awaiting confirmation':state?.status==='ended'?'Ended':'Ready';
 const fingerprint=JSON.stringify([state?.status,state?.run_id,state?.request_id,state?.requester,state?.requested_seconds,state?.proposer,state?.bust_bonus_cents,s.userId,unavailable,stopped,stale,inflight,notice]);
 if(fingerprint!==lastRender){
  lastRender=fingerprint;controls.replaceChildren();note.textContent=notice;
  details.hidden=state?.status!=='active'||stopped;
  if(unavailable){note.textContent='Edge Timer backend installation required. Existing REDLINE controls are unchanged.';controls.append(button('Check again',()=>{unavailable=false;nextPoll=0;void sync()}));return}
  if(!state){note.textContent=notice||'Connecting to the shared timer…';return}
  if(stopped){
   note.textContent=notice||'Timer stopped on this device. You can leave at any time.';
   controls.append(button('Confirm stop with server',()=>void act('stop'),'rd-edge-stop'));return;
  }
  if(state.status==='invited'){
   note.textContent=state.proposer===s.userId?'Start requested in this room. Waiting for confirmation.':'Your current session partner wants to start the optional Edge Timer. Confirm to begin, or decline to continue without it. Either participant may stop at any time.';
   if(state.proposer!==s.userId)controls.append(button('Confirm '+edgeTime(state.base_seconds),()=>void act('accept'),'rd-edge-primary'));
   controls.append(button(state.proposer===s.userId?'Cancel request':'Decline',()=>void act('stop'),'rd-edge-stop'));
  }else if(state.status==='active'){
   if(state.request_id){
    const own=state.requester===s.userId;
    controls.append(make('span','rd-edge-request',own?'Extension requested: '+edgeTime(state.requested_seconds):'Requested extension: '+edgeTime(state.requested_seconds)));
    if(!own)controls.append(button('Accept',()=>void act('approve',{requestId:state.request_id}),'rd-edge-primary'));
    controls.append(button(own?'Cancel request':'Decline',()=>void act('decline',{requestId:state.request_id})));
   }else{
    for(const [sec,label] of [[30,'+30 sec'],[60,'+1 min'],[300,'+5 min']])controls.append(button(label,()=>void act('request',{seconds:sec})));
   }
   controls.append(button('End Edge Timer · Free',()=>void act('stop'),'rd-edge-stop'));
   if(s.isOwner===true)controls.append(button('BUST · Gift $5.00 & end',()=>void act('bust'),'rd-edge-bust'));
   if(!notice)note.textContent=s.isOwner?'BUST voluntarily gives $5.00 to your sender. End Edge Timer is always free.':'Either participant can end the timer freely. BUST is an optional receiver gift.';
  }else{
   const fields=make('div','rd-edge-custom-duration');
   const field=(name,max,value)=>{const label=make('label','rd-edge-duration-field');const input=make('input','rd-edge-duration');input.type='number';input.min='0';input.max=String(max);input.step='1';input.inputMode='numeric';input.value=value;input.setAttribute('aria-label',name);label.append(input,make('span','',name));fields.append(label);return input};
   const mins=field('Minutes',120,durationMinutes),secs=field('Seconds',59,durationSeconds);
   const start=button('Start Edge Timer',()=>{const duration=customEdgeSeconds(mins.value,secs.value);if(duration!==null)void act('invite',{seconds:duration})},'rd-edge-primary');
   const update=()=>{durationMinutes=mins.value;durationSeconds=secs.value;const valid=customEdgeSeconds(durationMinutes,durationSeconds)!==null;start.disabled=!valid||inflight||Boolean(stale);note.textContent=valid?(notice||(state?.bust_bonus_cents===500?(s.isOwner?'BUST · $5.00 gift recorded.':'BUST · +$5.00 bonus recorded. No response required.'):'Starts in your current room after your partner confirms. No new room invitation.')):'Enter a duration from 1 second to 120 minutes.'};
   mins.addEventListener('input',update);secs.addEventListener('input',update);
   controls.append(fields,start);update();
  }
  for(const b of controls.querySelectorAll('button'))if(!b.classList.contains('rd-edge-stop'))b.disabled=b.disabled||inflight||Boolean(stale);
 }
 if(state?.status==='active'&&!stopped){
  const values=state.breakdown||{};
  const displayed=[['Photo submissions',values.photo||0],['Ratings',values.rating||0],['Trigger words',values.trigger||0],['Timed photo viewing',(values.viewing||0)+(state.photo_active&&!stale?Math.min(8,(performance.now()-receivedAt)/1000):0)],['Agreed extensions',values.manual||0],['Total added',projection.total]];
  const key=JSON.stringify(displayed.map(([k,v])=>[k,Math.floor(v)]));
  if(breakdown.dataset.key!==key){
   breakdown.dataset.key=key;breakdown.replaceChildren();
   for(const [label,value] of displayed){const row=make('div','rd-edge-line');row.append(make('span','',label),make('strong','','+'+edgeTime(value)));breakdown.append(row)}
  }
 }
}
async function act(action,options={}){
 if(!api()?.edgeTimer||!roomKey)return;
 if(action==='stop'&&state?.run_id){localStop=state.run_id;notice='Stopping the optional timer…';draw()}
 if(inflight){
  if(action==='stop'||action==='accept'||action==='bust'){queuedAction={action,options,roomKey,runId:state?.run_id};nextPoll=0;draw()}
  return;
 }
 const key=roomKey;inflight=true;draw();
 try{
  const result=await api().edgeTimer(action,{runId:state?.run_id,...options});
  if(roomKey!==key)return;
  state=result;receivedAt=performance.now();notice='';
  if(state.status==='ended')localStop=null;
  if(action==='bust'&&state.bust_bonus_cents===500)void api()?.refreshEdgeBonusBalance?.().catch(()=>{});
 }catch(e){if(roomKey===key){notice=action==='stop'?'Stopped locally. Server confirmation unavailable; you may leave or retry.':String(e.message||'Request unavailable.').slice(0,130);if(e.code==='PGRST202'||e.code==='42883')unavailable=true}}
 finally{inflight=false;nextPoll=Date.now()+4000;draw();flushQueuedAction()}
}
function flushQueuedAction(){
 const q=queuedAction;queuedAction=null;
 if(q&&q.roomKey===roomKey&&q.runId===state?.run_id&&(q.action==='stop'||(q.action==='accept'&&state?.status==='invited')||(q.action==='bust'&&state?.status==='active')))void act(q.action,q.options);
 else draw();
}
async function sync(){
 const s=snapshot(),key=contextKey(s);
 if(key!==roomKey){roomKey=key||'';state=null;localStop=null;queuedAction=null;receivedAt=0;notice='';unavailable=false;nextPoll=0;lastRender=''}
 if(!key||document.hidden){panel.hidden=true;incoming.hidden=true;return}
 draw();
 if(inflight||unavailable||Date.now()<nextPoll||!api()?.edgeTimer)return;
 // If a stop was clicked during a status request, confirm it at the next poll.
 if(localStop&&state?.run_id===localStop){await act('stop');return}
 const current=roomKey;inflight=true;nextPoll=Date.now()+4000;
 try{
  const result=await api().edgeTimer('status');
  if(current!==roomKey)return;
  const newBonus=result.bust_bonus_cents===500&&(state?.run_id!==result.run_id||state?.bust_bonus_cents!==500);
  state=result;receivedAt=performance.now();notice='';
  if(state.status==='ended')localStop=null;
  if(newBonus)void api()?.refreshEdgeBonusBalance?.().catch(()=>{});
 }catch(e){if(current===roomKey){if(e.code==='PGRST202'||e.code==='42883')unavailable=true;notice='Shared timer unavailable. No local countdown will be treated as authoritative.';nextPoll=Date.now()+12000}}
 finally{inflight=false;draw();flushQueuedAction()}
}
window.addEventListener('blackcell:redline:bridge',()=>void sync());
window.addEventListener('blackcell:redline:receiver-ready',()=>void sync());
window.addEventListener('blackcell:redline:state',()=>void sync());
window.addEventListener('blackcell:redline:sender-tab',()=>{nextPoll=0;void sync()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){nextPoll=0;void sync()}});
setInterval(()=>{if(!document.hidden)void sync()},1000);
void sync();
})();

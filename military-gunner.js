/* BLACKCELL / Gunner Thompson – military-only floating assistant */
export function mountMilitaryGunner({client,getContext,mount=document.body,visible=true}){
 if(!mount)return {open:()=>{},setVisible:()=>{}};
 if(!document.getElementById('militaryGunnerStyle')){
  const tag=document.createElement('link');tag.id='militaryGunnerStyle';
  tag.rel='stylesheet';tag.href='military-gunner.css?v=20261117-journal-r1';document.head.append(tag);
 }
 const $=id=>document.getElementById(id);
 const root=document.createElement('aside');root.id='bcGunner';root.hidden=!visible;
 root.setAttribute('aria-label','Gunner Thompson Military Library companion');
 const launcher=document.createElement('button');launcher.type='button';launcher.id='bcGunnerLauncher';
 const badge=document.createElement('span');badge.className='gunner-avatar';badge.textContent='G';
 const label=document.createElement('span');label.textContent='GUNNER THOMPSON  ✦';
 launcher.append(badge,label);
 const panel=document.createElement('section');panel.id='bcGunnerPanel';panel.hidden=true;
 panel.setAttribute('aria-label','Gunner Thompson Military Library chat');
 panel.innerHTML='<div class="gunner-head"><div class="gunner-badge">G</div><div><strong>Gunner Thompson</strong><small>GUNNER / LOCAL INTELLIGENCE</small></div><button type="button" id="bcGunnerClose" aria-label="Close Gunner chat">✕</button></div><div class="gunner-intro">Gunner Thompson uses BLACKCELL’s private intelligence gateway. His thoughts about the Military Library are proposals for your approval, not automatic changes.</div><div id="bcGunnerMessages" class="gunner-messages" role="log" aria-live="polite"></div><form id="bcGunnerForm" class="gunner-input"><textarea id="bcGunnerText" maxlength="20000" placeholder="Ask Gunner something…" aria-label="Message Gunner"></textarea><div class="gunner-actions"><button id="bcGunnerVision" type="button">✦ GUNNER\'S VISION</button><button id="bcGunnerJournal" type="button" title="Recall private fictional 1999 journal">↶ 1999 JOURNAL</button><button id="bcGunnerCheck" type="button" hidden>↻ CHECK REPLY</button><small id="bcGunnerStatus">LOCAL GUNNER · CONNECTING</small><button id="bcGunnerSend" type="submit">SEND ↗</button></div></form>';
 root.append(launcher,panel);mount.append(root);
 let loaded=false,busy=false,activeJob=null,pendingPlaceholder=null;
 const messages=$('bcGunnerMessages'),input=$('bcGunnerText'),status=$('bcGunnerStatus');
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function append(role,text){
  const node=document.createElement('div');node.className='gunner-message '+role;node.textContent=String(text);
  messages.append(node);messages.scrollTop=messages.scrollHeight;return node;
 }
 function setStatus(text){status.textContent=text}
 function setBusy(next){busy=next;$('bcGunnerSend').disabled=next;$('bcGunnerVision').disabled=next;$('bcGunnerJournal').disabled=next;$('bcGunnerCheck').disabled=next}
 function errorText(error){
  return String(error?.message||error||'Local Gunner unavailable').slice(0,300)
 }
 async function callGunner(body){
  const {data,error}=await client.functions.invoke('blackcell-military-gunner',{body});
  if(error){
   let detail=error.message||'Cannot reach the original Gunner';
   try{const payload=await error.context?.json?.();if(payload?.error)detail=payload.error}catch(_){}
   throw Error(detail);
  }
  if(data?.ok!==true||data.provider!=='Ollama / Mem0 local pilot')throw Error(data?.error||'Unverified local Gunner response');
  return data;
 }
 async function pollJob(id,placeholder){
  if(busy&&activeJob)return;
  activeJob=id;pendingPlaceholder=placeholder;
  $('bcGunnerCheck').hidden=true;
  setBusy(true);
  const begun=Date.now();
  let finished=false,failed=false;
  try{
   for(let attempt=0;attempt<180;attempt++){
    // Rapid checking for a warm worker; fewer checks during expensive cold starts.
    if(attempt>0)await pause(attempt<10?1600:attempt<26?3300:6000);
    const result=await callGunner({action:'status',bridge_job_id:id});
    const secs=Number.isFinite(result.elapsed_seconds)?Math.max(0,Math.round(result.elapsed_seconds)):Math.max(0,Math.round((Date.now()-begun)/1000));
    if(result.bridge_job_id!==id)throw Error('Mismatched local job reference');
    if(result.status==='completed'&&result.answer){
     placeholder.textContent=result.answer;
     if(result.notice)append('system',result.notice);
     setStatus('✓ LOCAL GUNNER · RESPONSE RECEIVED');
     finished=true;activeJob=null;pendingPlaceholder=null;
     return;
    }
    if(result.status==='failed'){
     failed=true;placeholder.textContent=result.error||'Local inference failed.';
     setStatus('LOCAL GUNNER · JOB FAILED');return;
    }
    if(result.status!=='pending')throw Error('Unexpected local job status');
    const stage=String(result.job_state||'queued').toUpperCase();
    if(stage==='IN_QUEUE'||stage==='QUEUED'){
     placeholder.textContent='The local intelligence gateway is preparing your request.';
     setStatus('LOCAL GUNNER · QUEUED · '+secs+'s');
    }else if(stage==='IN_PROGRESS'||stage==='RUNNING'){
     placeholder.textContent='Gunner is generating a local reply…';
     setStatus('LOCAL GUNNER · GENERATING · '+secs+'s');
    }else{
     placeholder.textContent='Local job status: '+stage.replace(/_/g,' ')+' · Checking the same job.';
     setStatus('LOCAL GUNNER · '+stage.replace(/_/g,' ')+' · '+secs+'s');
    }
   }
   placeholder.textContent='Gunner is still processing locally. Use CHECK REPLY to resume this same job; do not send another message.';
   setStatus('LOCAL GUNNER · CHECK REPLY');
  }catch(error){
   const message=errorText(error);
   failed=false; // A polling failure is not proof that the local job failed.
   placeholder.textContent=failed?
    'The local request failed: '+message:
    'Could not check the pending reply: '+message+'. You can use CHECK REPLY; it does not start a new job.';
   setStatus(failed?'LOCAL JOB FAILED':'LOCAL GUNNER · RETRY CHECK');
  }finally{
   if(finished||failed){activeJob=null;pendingPlaceholder=null;}
   $('bcGunnerCheck').hidden=!activeJob;
   setBusy(false);messages.scrollTop=messages.scrollHeight;
  }
 }
 async function recoverLocalJob(){
  const result=await callGunner({action:'list'});
  if(!Array.isArray(result.jobs))throw Error('Invalid local job list');
  const job=result.jobs.find(j=>j&&typeof j.id==='string'&&['queued','running'].includes(j.state));
  if(!job)return false;
  const placeholder=pendingPlaceholder||append('assistant','Recovering an active local reply…');
  await pollJob(job.id,placeholder);
  return true;
 }
 async function loadMessages(){
  if(loaded||busy)return;
  setBusy(true);
  try{
   const {data:auth,error:authError}=await client.auth.getSession();
   const owner=auth?.session?.user?.id;
   if(authError||!owner)throw Error('Verified corporate session required');
   const {data,error}=await client.from('corp_social_gunner_messages')
    .select('id,role,content,bridge_job_id,created_at').eq('user_id',owner).not('bridge_job_id','is',null).order('id',{ascending:false}).limit(30);
   if(error)append('system','Private archive history is unavailable: '+error.message);
   else if(data?.length)for(const row of [...data].reverse())append(row.role,row.content);
   else append('assistant',"Director, Gunner is ready. Ask about the Military Library.");
   loaded=true;
   // Do not poll historical remote bridge IDs or automatically replay a request.
   // Only the verified gateway's current local queue can supply a recoverable job.
   if(!await recoverLocalJob())setStatus('LOCAL GUNNER · READY');
  }catch(error){setStatus('LOCAL GUNNER · NOT VERIFIED');append('system',errorText(error))}
  finally{setBusy(false)}
 }
 function open(){root.hidden=false;panel.hidden=false;void loadMessages();input.focus()}
 function close(){panel.hidden=true}
 launcher.addEventListener('click',()=>panel.hidden?open():close());
 $('bcGunnerClose').addEventListener('click',close);
 $('bcGunnerCheck').addEventListener('click',()=>{
  if(busy||!activeJob)return;
  const placeholder=pendingPlaceholder||append('assistant','Checking local Gunner…');
  void pollJob(activeJob,placeholder);
 });
 $('bcGunnerJournal').addEventListener('click',()=>{
  input.value="Gunner, tell me about the first time we met in your fictional 1999 journal. What did you see at the veterans' hall, and how did you start teaching me to collect uniforms?";
  input.focus();setStatus('PRIVATE 1999 JOURNAL · READY TO ASK');
 });
 $('bcGunnerVision').addEventListener('click',()=>{
  const ctx=typeof getContext==='function'?getContext()||{}:{};
  const name=String(ctx.page_title||'Blackcell Military Library');
  input.value=("Gunner, what\'s the first thing YOU would change about "+name+"? Give me your strongest idea in a couple of sentences, like we\'re talking. No long plans. I\'ll approve changes before anything is built.").slice(0,20000);
  input.focus();
  setStatus("GUNNER'S VISION · READY TO SEND");
 });
 $('bcGunnerForm').addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;
  const value=input.value.trim();if(!value||value.length>20000)return;
  if(activeJob){setStatus('CHECK THE EXISTING LOCAL REPLY FIRST');$('bcGunnerCheck').hidden=false;return}
  setBusy(true);
  try{
   if(await recoverLocalJob()){setBusy(false);return}
  }catch(error){setStatus('LOCAL GUNNER · CONNECTION UNVERIFIED');setBusy(false);return}
  input.value='';
  append('user',value);setStatus('SENDING TO LOCAL GUNNER…');
  const placeholder=append('assistant','Sending to the private gateway…');
  try{
   const ctx=typeof getContext==='function'?getContext()||{}:{};
   const started=await callGunner({
    action:'start',message:value,
    page_title:String(ctx.page_title||'Military Library').slice(0,100),
    countries:Array.isArray(ctx.countries)?ctx.countries.slice(0,12):[],
    photo_id:ctx.photo_id||null,
    collection_mode:ctx.collection_mode===true
   });
   if(started.status!=='pending'||!started.bridge_job_id)throw Error('Local Gunner did not return a processing job.');
   await pollJob(started.bridge_job_id,placeholder);
  }catch(error){
   placeholder.textContent='Local Gunner request could not be confirmed: '+errorText(error)+'. Checking the local queue; no fallback or automatic resend.';
   try{pendingPlaceholder=placeholder;if(!await recoverLocalJob()){pendingPlaceholder=null;setStatus('LOCAL GUNNER · REQUEST UNCONFIRMED')}}catch(_){pendingPlaceholder=null;setStatus('LOCAL GUNNER · CHECK CONNECTION')}

  }finally{setBusy(false);messages.scrollTop=messages.scrollHeight}
 });
 function setVisible(v){root.hidden=!v;if(!v)close()}
 const api={open,close,setVisible,setPrompt:text=>{input.value=String(text||'').slice(0,20000);open()}};
 window.BLACKCELL_GUNNER=api;
 return api;
}

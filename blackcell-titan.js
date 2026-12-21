export function createTitanWorkspace({rpc, eligible}){
 let shell=null, token=null, epoch=0, heartbeat=null, idle=null, listeners=null, lastTouch=0, verifying=false;
 const bounded=p=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Verification timed out')),10000);Promise.resolve(p).then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)})});
 const revoke=t=>{if(t)void Promise.resolve(rpc('bc_titan_lock',{p_token:t})).catch(()=>{});};
 function close(){
  epoch++;const old=token;token=null;clearInterval(heartbeat);clearTimeout(idle);heartbeat=idle=null;
  listeners?.abort();listeners=null;shell?.remove();shell=null;verifying=false;revoke(old);
 }
 async function verify(touch=false){
  if(!token||verifying)return;
  if(!eligible()||document.hidden){close();return}
  const generation=epoch,old=token;verifying=true;
  try{
   const {data,error}=await bounded(rpc('bc_titan_session',{p_token:old,p_touch:touch}));
   if(generation===epoch&&(error||data?.ok!==true))close();
  }catch(_){if(generation===epoch)close()}
  finally{if(generation===epoch)verifying=false}
 }
 function armIdle(){clearTimeout(idle);idle=setTimeout(close,300000)}
 function open(){
  if(shell||!eligible())return;
  const generation=++epoch;
  shell=document.createElement('div');shell.id='blackcell-titan-workspace';
  shell.style.cssText='position:fixed;inset:0;z-index:2147483000;';
  const root=shell.attachShadow({mode:'closed'});
  root.innerHTML=`<style>
  :host{all:initial}*{box-sizing:border-box}main{position:absolute;inset:0;overflow:auto;background:radial-gradient(ellipse at 50% 30%,#19191d,#070709 60%);color:#eeeef1;font:15px system-ui,sans-serif;display:flex;flex-direction:column}
  header{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:18px 24px;border-bottom:1px solid #2b2b30;background:#0a0a0c}
  header strong{font-size:12px;letter-spacing:.16em}button{font:inherit;cursor:pointer;color:#e9e9eb;background:#1a1a1f;border:1px solid #424249;border-radius:8px;padding:11px 15px}button:disabled{opacity:.5;cursor:not-allowed}
  .center{flex:1;display:grid;place-items:center;padding:24px}.panel{width:min(100%,440px);border:1px solid #39393f;background:#111114;border-radius:18px;padding:32px;box-shadow:0 18px 70px #0009}
  .brand{font-size:11px;letter-spacing:.22em;color:#b6b6bf;text-align:center}.title{font-size:48px;letter-spacing:.22em;text-indent:.22em;text-align:center;margin:10px 0 0;font-weight:650}.sub{font-size:12px;text-align:center;color:#a9a9b1;letter-spacing:.1em}.rule{width:65px;height:2px;background:#bd263b;margin:23px auto}.status{font-size:13px;color:#b3b3bd;line-height:1.5;margin:16px 0;min-height:22px}label{display:block;font-size:13px;margin:0 0 8px}.field{display:flex;gap:6px}.field input{flex:1;min-width:0;color:#fff;background:#09090b;border:1px solid #51515a;border-radius:8px;padding:14px;font:16px system-ui}.field input:focus{outline:2px solid #ba2940;outline-offset:2px}
  .authorize{width:100%;margin-top:15px;background:#8c1d30;border-color:#b1263e;font-weight:650}.foot{font-size:11px;text-align:center;letter-spacing:.13em;color:#a7a7ae;margin-top:24px}.work{width:min(100%,1100px);margin:auto;padding:32px}.work h1{font-size:30px;font-weight:600}.work p{color:#b3b3bd;line-height:1.6}.work .secure{color:#8acfa5;font-size:13px}
  [hidden]{display:none!important}@media(max-width:520px){header{padding:12px;flex-wrap:wrap}.panel{padding:24px}.title{font-size:39px}}
  </style><main aria-label="BLACKCELL CORPORATION TITAN"><header><strong>BLACKCELL CORPORATION / TITAN</strong><button id="exit" type="button">Return to Desktop</button></header>
  <div class="center" id="gate"><section class="panel"><div class="brand">BLACKCELL CORPORATION</div><div class="title">TITAN</div><div class="sub">CORE INTELLIGENCE ENGINE</div><div class="rule"></div>
  <p class="status" id="status" role="status" aria-live="polite">Verifying corporate authorization…</p>
  <form id="form" hidden><label for="secret">TITAN Security Password</label><div class="field"><input id="secret" type="password" autocomplete="current-password" required minlength="20" maxlength="256" spellcheck="false"><button id="show" type="button" aria-label="Show password">Show</button></div><button class="authorize" id="submit" type="submit">Authorize Access</button></form><div class="foot">OMEGA · RESTRICTED LEVEL 7 ACCESS</div></section></div>
  <section class="work" id="work" hidden><span class="secure">TITAN session verified</span><h1>BLACKCELL CORPORATION TITAN</h1><p>Core Intelligence Engine</p><p>This permanent corporate workspace is ready for its first application. No source repositories or deployment capabilities have been enabled yet.</p><button id="lock" type="button">Lock TITAN</button></section></main>`;
  const $=id=>root.getElementById(id),form=$('form'),input=$('secret'),status=$('status'),submit=$('submit');
  listeners=new AbortController();const opts={signal:listeners.signal};
  const valid=()=>generation===epoch&&shell&&eligible();
  $('exit').addEventListener('click',close,opts);$('lock').addEventListener('click',close,opts);
  $('show').addEventListener('click',()=>{input.type=input.type==='password'?'text':'password';$('show').textContent=input.type==='password'?'Show':'Hide';$('show').setAttribute('aria-label',input.type==='password'?'Show password':'Hide password')},opts);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)close()},opts);
  window.addEventListener('pagehide',close,opts);
  root.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close()}},opts);
  for(const event of ['pointerdown','keydown','touchstart']){
   root.addEventListener(event,e=>{if(token&&e.isTrusted){armIdle();if(Date.now()-lastTouch>=15000){lastTouch=Date.now();void verify(true)}}},opts);
  }
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(!valid()||submit.disabled)return;
   let password=input.value;input.value='';input.type='password';$('show').textContent='Show';
   if([...password].length<20||[...password].length>128){status.textContent='Enter a password between 20 and 128 characters.';password='';input.focus();return}
   submit.disabled=true;status.textContent='Verifying TITAN password…';
   try{
    const result=await rpc('bc_titan_unlock',{p_password:password});password='';
    const data=result.data;
    if(!valid()){if(data?.ok===true)revoke(data.token);return}
    if(result.error||data?.ok!==true||typeof data.token!=='string'){
     status.textContent=data?.state==='locked'?'Too many failed attempts. TITAN is temporarily locked.':data?.state==='unconfigured'?'TITAN has not been configured.':'Access denied or verification unavailable.';
     return;
    }
    token=data.token;lastTouch=Date.now();$('gate').hidden=true;$('work').hidden=false;
    armIdle();heartbeat=setInterval(()=>void verify(false),15000);
   }catch(_){if(valid())status.textContent='Verification unavailable. TITAN remains locked.'}
   finally{password='';if(valid()){submit.disabled=false;if(!token)input.focus()}}
  },opts);
  document.body.append(shell);$('exit').focus();
  void(async()=>{
   try{
    const {data,error}=await rpc('bc_titan_status',{});
    if(!valid())return;
    if(error||data?.ok!==true){status.textContent='Authorization unavailable. TITAN remains locked.';return}
    if(!data.configured){status.textContent='TITAN is locked. Configure its independent security password from the private VPS terminal.';return}
    status.textContent='Level 7 corporate authorization verified.';form.hidden=false;input.focus();
   }catch(_){if(valid())status.textContent='Verification unavailable. TITAN remains locked.'}
  })();
 }
 return Object.freeze({open,close});
}

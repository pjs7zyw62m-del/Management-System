import {corporateClient,corporateAuthorize} from './corp-auth.js?v=20261220-omega490';
const $=id=>document.getElementById(id);
let client, member, accountId, pending=false, leaving=false, queuedTarget=null, last=Date.now(), touched=0;
const IDLE=60*60*1000;
function hide(message){member=null;if($('redlineChoice'))$('redlineChoice').hidden=true;$('choices').hidden=true;$('account').hidden=true;$('session').hidden=true;$('gate').hidden=false;$('status').textContent=message;$('retry').hidden=false;$('returnLogin').hidden=false;}
function timed(p){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Verification timeout')),15000)})]).finally(()=>clearTimeout(timer))}
function show(m,restricted){member=m;const name=m.display_name||m.username||'BLACKCELL User';$('name').textContent=name;$('initials').textContent=name.trim().split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]||'').join('').toUpperCase()||'BC';$('gate').hidden=true;$('choices').hidden=restricted;$('account').hidden=false;$('session').hidden=restricted;if($('redlineChoice'))$('redlineChoice').hidden=!restricted;}
async function verify({touch=false,target=null}={}){
 if(leaving)return;if(pending){if(target)queuedTarget=target;return;}pending=true;
 try{
  client ||= corporateClient();
  const r=await timed(corporateAuthorize(client,{allowLedgerOnly:true,classifyTransport:true}));
  if(!r.ok){hide(r.reason==='verification-error'?'Corporate verification is unavailable. Retry your connection.':'Your corporate session is not authorized. Sign in again.');return;}
  if(accountId&&accountId!==r.user.id){hide('Your active account changed. Sign in again.');return;}
  const m=r.member,level=Number(m.clearance_level),owner=m.role==='owner'&&level===7,employee=m.role==='employee'&&!!m.password_activated_at;
  if(!owner&&!employee){hide('Complete your corporate account activation before continuing.');return;}
  const {data,error}=await timed(client.rpc(owner?'corp_code_status':'corp_employee_code_status'));
  if(error||data?.ok!==true||data?.verified!==true){hide('Your security session must be verified again.');return;}
  const restricted=employee&&(m.access_scope==='ledger_only'||level===0);
  if(restricted&&!$('redlineChoice')){leaving=true;location.replace('private-photo-ledger.html?v=20261220-omega490');return;}
  if(!restricted&&(!Number.isInteger(level)||level<1||level>7)){hide('Your clearance does not permit this destination.');return;}
  if(Date.now()-last>=IDLE){hide('Your session has expired. Sign in again.');return;}
  if(touch&&Date.now()-touched>=60000){const t=await timed(client.rpc(owner?'corp_touch_session':'corp_employee_touch_session'));if(t.error||t.data?.ok!==true){hide('Your security session must be verified again.');return;}touched=Date.now();}
  if(leaving)return;accountId=r.user.id;show(m,restricted);
  if(target&&(restricted?target!=='redline':!['profiles','os','adult'].includes(target)))return;
  if(target){leaving=true;if(target==='os'){try{sessionStorage.setItem('bc.os.fresh-launch.v1',String(Date.now()))}catch(_){}location.assign('blackcell-os.html?bc_os_release=20261125-mobile-startup-refresh6');}else if(target==='profiles')location.assign('corporate-network.html?view=profile');else if(target==='adult')location.assign('blackcell-adult-network.html');else if(target==='redline')location.assign('private-photo-ledger.html?v=20261220-omega490');}
 }catch(_){hide('Unable to verify your corporate session. Check your connection and retry.');}finally{pending=false;const next=queuedTarget;queuedTarget=null;if(next&&member&&!leaving)void verify({touch:true,target:next});}
}
for(const target of ['profiles','os','adult','redline'])$(target)?.addEventListener('click',e=>{e.preventDefault();if(member)void verify({touch:true,target});});
$('retry').addEventListener('click',()=>void verify());
$('signout').addEventListener('click',async()=>{if(!member||leaving)return;leaving=true;$('signout').disabled=true;const owner=member.role==='owner';hide('Signing out…');$('retry').hidden=true;$('returnLogin').hidden=true;try{if(!owner)await timed(client.rpc('corp_employee_end_session'));else await timed(client.rpc('corp_end_session'));}catch(_){}try{await timed(client.auth.signOut({scope:'local'}))}catch(_){}location.replace('login.html?fresh=1');});
for(const ev of ['pointerdown','keydown','touchstart'])window.addEventListener(ev,()=>{if(member&&!leaving&&Date.now()-last<IDLE){last=Date.now();}},{passive:true});
window.addEventListener('focus',()=>void verify());window.addEventListener('pageshow',e=>{if(e.persisted){hide('Rechecking your session…');void verify();}});document.addEventListener('visibilitychange',()=>{if(!document.hidden)void verify();});setInterval(()=>{if(!leaving&&!document.hidden&&member)void verify({touch:Date.now()-last<60000})},60000);
void verify();
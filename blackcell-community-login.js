import {corporateClient,corporateAuthorize} from './corp-auth.js?v=20261114-transport-classification';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm';
const $=id=>document.getElementById(id);
const status=$('communityLoginStatus'),form=$('communitySignIn'),passwordForm=$('communitySetPassword');
const recoveryHint=['invite','recovery'].includes(new URLSearchParams(location.hash.slice(1)).get('type'))||new URLSearchParams(location.search).get('setup')==='1';
let client,residentClient,sharedClient,identity=null,owner=false,busy=false,revision=0,settingPassword=recoveryHint;
const exitKey='blackcell-community-signed-out-v1';
let exited=false;try{exited=localStorage.getItem(exitKey)==='1'}catch(_){}
function setExited(value){exited=value;try{if(value)localStorage.setItem(exitKey,'1');else localStorage.removeItem(exitKey)}catch(_){}}
function clearIdentity(){++revision;identity=null;owner=false;settingPassword=false;$('communityPassword').value='';$('communityNewPassword').value='';$('communityConfirmPassword').value='';$('communityApprovalList').replaceChildren();resetPanel()}
function getSharedClient(){
 if(!sharedClient){
  sharedClient=corporateClient();
  sharedClient.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&client===sharedClient){setExited(true);clearIdentity();client=residentClient;gate('Corporate session ended. Sign in to Residential Community.')}});
 }
 return sharedClient;
}
async function continueCorporate(){
 if(busy)return;busy=true;
 try{client=getSharedClient();settingPassword=false;setExited(false);await access();if(!identity){client=residentClient;setExited(true)}}catch(_){client=residentClient;setExited(true);message('Corporate session unavailable. Sign in or verify Corporate Access first.')}finally{busy=false}
}
const message=t=>status.textContent=t;
function gate(text){document.body.dataset.communityAuth='pending';$('role').disabled=true; $('communityApprovals').hidden=true;for(const d of document.querySelectorAll('dialog[open]'))d.close();window.BLACKCELL_OS_PAUSE_MEDIA?.();message(text)}
function resetPanel(){form.hidden=settingPassword;passwordForm.hidden=!settingPassword}
async function access(){
 const seq=++revision;if(exited&&!settingPassword){gate('Signed out of Residential Community. Sign in to continue.');return}gate('Checking secure access…');
 try{
  const {data,error}=await client.auth.getUser();
  if(seq!==revision)return;
  if(error||!data?.user){identity=null;owner=false;settingPassword=false;resetPanel();message('');return}
  const u=data.user;
  const [corp,approval,verified]=await Promise.all([corporateAuthorize(client),client.from('blackcell_community_approvals').select('email').eq('email',(u.email||'').toLowerCase()).maybeSingle(),client.rpc('corp_owner_validated')]);
  if(seq!==revision)return;
  const admin=corp.ok&&corp.member.role==='owner'&&verified.data===true&&!verified.error;
  const member=corp.ok&&corp.member.role==='employee'&&!!corp.member.password_activated_at;
  const invited=!approval.error&&!!approval.data&&!!u.email_confirmed_at;
  if(!admin&&!member&&!invited){
   identity=null;owner=false;settingPassword=false;resetPanel();
   message(corp.ok&&corp.member.role==='owner'?'Verify your administrator session through Corporate Access first.':'This email is not approved for Residential Community access, or verification is unavailable. Contact the owner.');
   return;
  }
  identity=u;owner=admin;
  if(settingPassword){resetPanel();message('Your account is verified. Choose a private password.');return}
  // The preview role switch is available only to the independently verified owner.
  $('role').disabled=!owner;$('role').value=owner?'Manager':'Resident';$('role').dispatchEvent(new Event('change'));
  $('communityApprovals').hidden=!owner;
  document.body.dataset.communityAuth='ready';message('');
 }catch(_){if(seq===revision){identity=null;owner=false;settingPassword=false;resetPanel();message('Unable to verify access. Check your connection and try again.');}}
}
async function refreshApprovals(){
 const host=$('communityApprovalList');host.replaceChildren();
 if(!owner)return;
 const {data,error}=await client.from('blackcell_community_approvals').select('email,approved_at').order('approved_at',{ascending:false});
 if(error){$('communityApprovalStatus').textContent='Unable to load approved emails.';return}
 for(const row of data||[]){
  const line=document.createElement('div'),label=document.createElement('span'),revoke=document.createElement('button');label.textContent=row.email;revoke.type='button';revoke.textContent='Revoke';
  revoke.onclick=async()=>{if(!owner||!confirm('Remove community-only approval for '+row.email+'?'))return;const {error}=await client.from('blackcell_community_approvals').delete().eq('email',row.email);$('communityApprovalStatus').textContent=error?'Revocation failed.':'Community approval removed. Existing corporate member access is unchanged.';await refreshApprovals()};
  line.append(label,revoke);host.append(line);
 }
}
try{
 const config=window.BLACKCELL_CORP_CONFIG;
 residentClient=createClient(config.url,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'blackcell-community-login'}});
 client=residentClient;
 $('communityContinueCorporate').onclick=continueCorporate;
 $('communityShowPassword').onclick=()=>{const p=$('communityPassword'),b=$('communityShowPassword'),show=p.type==='password';p.type=show?'text':'password';b.setAttribute('aria-pressed',String(show));b.setAttribute('aria-label',show?'Hide password':'Show password')};
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;message('Signing in…');try{client=residentClient;const {error}=await residentClient.auth.signInWithPassword({email:$('communityEmail').value.trim(),password:$('communityPassword').value});$('communityPassword').value='';if(error){message('Email or password was not accepted.');return}settingPassword=false;setExited(false);await access()}catch(_){message('Sign-in unavailable.')}finally{busy=false}};
 $('communityForgotPassword').onclick=$('communityRecovery').onclick=async()=>{const email=$('communityEmail').value.trim();if(!$('communityEmail').checkValidity()){message('Enter your registered or approved email address first.');$('communityEmail').focus();return}if(busy)return;busy=true;try{const {error}=await residentClient.auth.resetPasswordForEmail(email,{redirectTo:'https://blackcellcorp.com/blackcell-community.html?setup=1'});message(error?'Unable to request a link right now.':'If an eligible account exists, a secure password setup link has been requested. Check your email.')}catch(_){message('Could not request the link.')}finally{busy=false}};
 passwordForm.onsubmit=async e=>{e.preventDefault();if(busy||!identity)return;const p=$('communityNewPassword').value;if(p.length<12||p!==$('communityConfirmPassword').value){message('Use at least 12 characters and matching passwords.');return}busy=true;try{const {error}=await client.auth.updateUser({password:p});if(error){message('Unable to save password. Please try again.');return}$('communityNewPassword').value=$('communityConfirmPassword').value='';settingPassword=false;history.replaceState(null,'',location.pathname);resetPanel();await access()}catch(_){message('Password update unavailable.')}finally{busy=false}};
 $('communityCancelPassword').onclick=()=>{settingPassword=false;resetPanel();void access()};
 $('communityChangePassword').onclick=()=>{if(!identity)return;settingPassword=true;gate('Choose your new BLACKCELL account password. This also changes your existing corporate password if you use the same account.');resetPanel()};
 $('communitySignOut').onclick=async()=>{
  if(busy)return;busy=true;
  // A corporate SSO grant is borrowed, not owned by this application.
  // Never call signOut on that client, or remove its storage.
  const independent=client===residentClient;
  setExited(true);clearIdentity();client=residentClient;
  gate('Signed out of Residential Community. Your corporate session is unchanged.');
  try{if(independent){const {error}=await residentClient.auth.signOut({scope:'local'});if(error)message('Community access closed locally. Session revocation could not be confirmed; retry when connected.')}}catch(_){message('Community access closed locally. Session revocation could not be confirmed.')}finally{busy=false}
 };
 $('communityApprovals').onclick=async()=>{if(!owner)return;$('communityApprovalDialog').showModal();await refreshApprovals()};
 $('communityCloseApprovals').onclick=()=>$('communityApprovalDialog').close();
 $('communityApproveForm').onsubmit=async e=>{e.preventDefault();if(!owner||busy)return;busy=true;$('communityApprovalStatus').textContent='Approving email…';try{const {data,error}=await client.functions.invoke('blackcell-community-invite',{body:{email:$('communityApproveEmail').value.trim()}});$('communityApprovalStatus').textContent=error?'Approval failed. Verify your administrator session.':data?.message||'Approval response received.';if(data?.approved)$('communityApproveEmail').value='';await refreshApprovals()}catch(_){$('communityApprovalStatus').textContent='Approval unavailable.'}finally{busy=false}};
 residentClient.auth.onAuthStateChange(event=>{
  if(event==='PASSWORD_RECOVERY'){client=residentClient;settingPassword=true;setExited(false);setTimeout(()=>void access(),0)}
  else if(event==='SIGNED_OUT'&&client===residentClient){setExited(true);clearIdentity();gate('Sign in to Residential Community.')}
 });
 async function start(){
  if(recoveryHint){setExited(false);await access();return}
  if(exited){gate('Signed out of Residential Community. Sign in to continue.');return}
  const {data}=await residentClient.auth.getSession();
  if(data?.session){await access();return}
  // Reuse the existing corporate login only after verifying its actual session.
  // No copying tokens, changing credentials or revoking corporate sessions.
  client=getSharedClient();await access();
  if(!identity)client=residentClient;
 }
 void start().catch(()=>{client=residentClient;gate('Secure login could not initialize. Sign in to continue.')});
 window.addEventListener('storage',e=>{if(e.key===exitKey&&e.newValue==='1'){exited=true;clearIdentity();client=residentClient;gate('Signed out of Residential Community. Sign in to continue.')}});
 // Recheck server-side grants on return; no actual private resident data is stored by the prototype.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&identity&&!busy&&!settingPassword)void access()});
}catch(_){message('Secure login could not initialize. Reload the page.')}

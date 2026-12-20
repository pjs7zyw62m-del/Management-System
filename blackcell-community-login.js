import {corporateClient,corporateAuthorize} from './corp-auth.js?v=20261114-transport-classification';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm';
const $=id=>document.getElementById(id);
const status=$('communityLoginStatus'),form=$('communitySignIn'),passwordForm=$('communitySetPassword');
const recoveryHint=['invite','recovery'].includes(new URLSearchParams(location.hash.slice(1)).get('type'))||new URLSearchParams(location.search).get('setup')==='1';
let client,residentClient,sharedClient,identity=null,owner=false,busy=false,revision=0,settingPassword=recoveryHint;
const exitKey='blackcell-community-signed-out-v1';
let exited=false;try{exited=localStorage.getItem(exitKey)==='1'}catch(_){}
function setExited(value){exited=value;try{if(value)localStorage.setItem(exitKey,'1');else localStorage.removeItem(exitKey)}catch(_){}}
function clearIdentity(){window.dispatchEvent(new Event('blackcell:community-view-ended'));++revision;identity=null;owner=false;settingPassword=false;$('communityPassword').value='';$('communityNewPassword').value='';$('communityConfirmPassword').value='';$('communityApprovalList').replaceChildren();resetPanel()}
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
  if(error||!data?.user){identity=null;owner=false;settingPassword=false;resetPanel();message(client===sharedClient?'No verified corporate session found. Sign in through Corporate Access (Levels 1–7), then return here.':'');return}
  const u=data.user;
  const corporateRoute=client===sharedClient;
  let admin=false,member=false,invited=false,corporateName='';
  if(corporateRoute){
   // Corporate credentials alone are insufficient: require an active corporate
   // membership, a permitted clearance and the existing verified session.
   const corp=await corporateAuthorize(client,{allowLedgerOnly:false});
   if(seq!==revision)return;
   const level=Number(corp.member?.clearance_level);
   if(corp.ok&&Number.isInteger(level)&&level>=1&&level<=7&&corp.member.access_scope!=='ledger_only'){
     corporateName=corp.member.display_name||'';
    if(corp.member.role==='owner'&&level===7){
     const verified=await client.rpc('corp_owner_validated');admin=verified.data===true&&!verified.error;
    }else if(corp.member.role==='employee'&&corp.member.password_activated_at){
     const verified=await client.rpc('corp_employee_code_status');member=!verified.error&&verified.data?.ok===true&&verified.data?.verified===true;
    }
   }
  }else{
   // Community passwords are an isolated sign-in route and grant resident
   // access only through an owner-approved, verified email.
   const approval=await client.from('blackcell_community_approvals').select('email').eq('email',(u.email||'').toLowerCase()).maybeSingle();
   invited=!approval.error&&!!approval.data&&!!u.email_confirmed_at;
  }
  if(seq!==revision)return;
  if(!admin&&!member&&!invited){
   identity=null;owner=false;settingPassword=false;resetPanel();
   message(corporateRoute?'Corporate session requires verified Level 1–7 access. Sign in through Corporate Access and complete verification. Level 0 and restricted accounts cannot use this option.':'Community access is not approved or your lease is not currently active. Contact management. Corporate members may use the Level 1–7 option.');
   return;
  }
  identity=u;owner=admin;
  if(settingPassword){resetPanel();message('Your account is verified. Choose a private password.');return}
  // The preview role switch is available only to the independently verified owner.
  $('role').disabled=!owner;$('role').value=owner?'Manager':'Resident';$('role').dispatchEvent(new Event('change'));
  $('communityApprovals').hidden=!owner;
  $('communityChangePassword').hidden=corporateRoute;
  document.body.dataset.communityAuth='ready';message('');
  $('role').dispatchEvent(new Event('change'));
  // Display identity only. Metadata never grants a role, clearance or community access.
  const nameValue=v=>String(v||'').trim().replace(/\s+/g,' ').slice(0,100);
  const personName=v=>!!v&&!v.includes('@')&&!/^(corporate owner|owner|verified account|verified officer|administrator|security officer|account|resident|employee)$/i.test(v);
  const memberName=nameValue(corporateName);
  const profileNames=[[u.user_metadata?.first_name,u.user_metadata?.last_name].filter(Boolean).join(' '),u.user_metadata?.full_name,u.user_metadata?.name,u.user_metadata?.display_name].map(nameValue);
  const displayName=[memberName,...profileNames].find(v=>personName(v)&&v.split(' ').length>=2)||[memberName,...profileNames].find(personName)||'Verified account';
  window.dispatchEvent(new CustomEvent('blackcell:community-view-ready',{detail:{id:u.id,route:corporateRoute?'corporate':'resident',displayName}}));
 }catch(_){if(seq===revision){identity=null;owner=false;settingPassword=false;resetPanel();message('Unable to verify access. Check your connection and try again.');}}
}
const createDialog=$('communityCreateUser'),createForm=$('communityCreateForm'),createSubmit=$('communityCreateSubmit'),createStatus=$('communityCreateStatus');
let creatingResident=false;
function updateCreateSubmit(){const renter=$('communityResidentType').value==='renter',a=createForm.elements.lease_start,b=createForm.elements.lease_end;$('communityLeaseFields').hidden=!renter;for(const input of [a,b]){input.disabled=!renter;input.required=renter}b.min=a.value||'';b.setCustomValidity(renter&&a.value&&b.value&&b.value<a.value?'Lease expiration must be on or after the start date.':'');createSubmit.disabled=creatingResident||!createForm.checkValidity()}
function addResidentInput(kind){
 const host=$('communityCreatePhones');if(host.children.length>=10)return;
 const row=document.createElement('div');row.className='resident-create-repeat';
 if(kind==='phone'){const prefix=document.createElement('select');prefix.setAttribute('aria-label','Country calling code');for(const [code,label] of [['+1','🇺🇸 +1'],['+44','+44'],['+61','+61'],['+33','+33'],['+49','+49'],['+52','+52'],['+234','+234'],['+233','+233'],['','Other']]){const o=document.createElement('option');o.value=code;o.textContent=label;prefix.append(o)}prefix.className='resident-phone-prefix';row.append(prefix)}
 const input=document.createElement('input');input.type=kind==='phone'?'tel':'text';input.placeholder=kind==='phone'?'(000) 000-0000':'1ABC234';input.maxLength=kind==='phone'?52:200;input.setAttribute('aria-label',kind==='phone'?'Phone number':'Vehicle description');row.append(input);
 if(host.children.length){const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove '+kind);remove.onclick=()=>row.remove();row.append(remove)}host.append(row)
}
function openCreateUser(){if(!owner||!identity||document.body.dataset.communityAuth!=='ready'||creatingResident)return;createForm.reset();createStatus.textContent='';$('communityCreatePhones').replaceChildren();addResidentInput('phone');updateCreateSubmit();createDialog.showModal()}
for(const id of ['communityCreateClose','communityCreateCancel'])$(id).onclick=()=>{if(!creatingResident)createDialog.close()};
createDialog.addEventListener('cancel',e=>{if(creatingResident)e.preventDefault()});
$('communityAddPhone').onclick=()=>addResidentInput('phone');createForm.addEventListener('input',updateCreateSubmit);createForm.addEventListener('change',updateCreateSubmit);
createForm.onsubmit=async e=>{
 e.preventDefault();if(!owner||!identity||client!==sharedClient||creatingResident||busy||!createForm.reportValidity())return;
 const data=Object.fromEntries(new FormData(createForm)),email=String(data.email||'').trim();const phones=[...$('communityCreatePhones').children].map(r=>{const value=r.querySelector('input').value.trim();return value?[r.querySelector('select').value,value].filter(Boolean).join(' '):''}).filter(Boolean);
 const profile={first_name:data.first_name,last_name:data.last_name,preferred_name:data.preferred_name,phones,resident_type:data.resident_type,property_address:data.property_address,lease_start:data.lease_start||null,lease_end:data.lease_end||null,guest_permissions:{visitors:data.visitors==='on',service_providers:data.service_providers==='on',recurring:data.recurring==='on'}};
 creatingResident=true;busy=true;updateCreateSubmit();createSubmit.textContent='Creating…';createStatus.textContent='Saving resident profile and requesting invitation…';
 try{const {data:result,error}=await client.functions.invoke('blackcell-community-invite',{body:{email,profile}});if(error||!result?.approved){createStatus.textContent='Could not create user. Verify your administrator session and try again.';return}createStatus.textContent=result.message||'Community account approved.';createForm.reset();$('communityCreatePhones').replaceChildren();addResidentInput('phone');window.dispatchEvent(new Event('blackcell:community-approvals-updated'))}
 catch(_){createStatus.textContent='Unable to create user. Please try again.'}
 finally{creatingResident=false;busy=false;createSubmit.textContent='Create user';updateCreateSubmit()}
};
window.BLACKCELL_COMMUNITY_RESIDENTS=Object.freeze({
 createUser:openCreateUser,
 async approvedEmails(){
  if(!owner||!identity||document.body.dataset.communityAuth!=='ready')return {rows:[],error:'Owner access required.'};
  const {data,error}=await client.from('blackcell_community_approvals').select('email,approved_at,resident_type,property_address,lease_start,lease_end,first_name:resident_profile->>first_name,last_name:resident_profile->>last_name,preferred_name:resident_profile->>preferred_name').order('approved_at',{ascending:false});
  if(!owner||!identity)return {rows:[],error:'Owner access required.'};
  return {rows:error?[]:data||[],error:error?'Unable to load approved email addresses.':''};
 }
});
async function refreshApprovals(){
 const host=$('communityApprovalList');host.replaceChildren();
 if(!owner)return;
 const {data,error}=await client.from('blackcell_community_approvals').select('email,approved_at,resident_type,property_address,lease_start,lease_end').order('approved_at',{ascending:false});
 if(error){$('communityApprovalStatus').textContent='Unable to load approved emails.';return}
 for(const row of data||[]){
  const line=document.createElement('div'),label=document.createElement('span'),revoke=document.createElement('button');label.textContent=row.email;revoke.type='button';revoke.textContent='Revoke';
  revoke.onclick=async()=>{if(!owner||!confirm('Remove community-only approval for '+row.email+'?'))return;const {error}=await client.from('blackcell_community_approvals').delete().eq('email',row.email);$('communityApprovalStatus').textContent=error?'Revocation failed.':'Community approval removed. Existing corporate member access is unchanged.';await refreshApprovals()};
  line.append(label,revoke);if(row.resident_type==='renter'){const end=document.createElement('input');end.type='date';end.value=row.lease_end;end.min=row.lease_start;end.setAttribute('aria-label','Lease expiration for '+row.email);const save=document.createElement('button');save.type='button';save.textContent='Update lease';save.onclick=async()=>{if(!owner||!end.reportValidity()||!end.value||!confirm('Change lease expiration for '+row.email+'?'))return;const {data,error}=await client.from('blackcell_community_approvals').update({lease_end:end.value}).eq('email',row.email).eq('resident_type','renter').select('email');$('communityApprovalStatus').textContent=error||!data?.length?'Lease update failed.':'Lease expiration updated.';await refreshApprovals()};line.append(end,save)}host.append(line);
 }
 window.dispatchEvent(new Event('blackcell:community-approvals-updated'));
}
try{
 const config=window.BLACKCELL_CORP_CONFIG;
 residentClient=createClient(config.url,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'blackcell-community-login'}});
 client=residentClient;
 $('communityContinueCorporate').onclick=continueCorporate;
 $('communityShowPassword').onclick=()=>{const p=$('communityPassword'),b=$('communityShowPassword'),show=p.type==='password';p.type=show?'text':'password';b.setAttribute('aria-pressed',String(show));b.setAttribute('aria-label',show?'Hide password':'Show password')};
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;message('Signing in…');try{client=residentClient;const {error}=await residentClient.auth.signInWithPassword({email:$('communityEmail').value.trim(),password:$('communityPassword').value});$('communityPassword').value='';if(error){message('Email or password was not accepted.');return}settingPassword=false;setExited(false);await access()}catch(_){message('Sign-in unavailable.')}finally{busy=false}};
 $('communityForgotPassword').onclick=$('communityRecovery').onclick=async()=>{const email=$('communityEmail').value.trim();if(!$('communityEmail').checkValidity()){message('Enter your registered or approved email address first.');$('communityEmail').focus();return}if(busy)return;busy=true;try{const {error}=await residentClient.auth.resetPasswordForEmail(email,{redirectTo:'https://blackcellcorp.com/blackcell-community.html?setup=1'});message(error?'Unable to request a link right now.':'If an eligible account exists, a secure password setup link has been requested. Check your email.')}catch(_){message('Could not request the link.')}finally{busy=false}};
 passwordForm.onsubmit=async e=>{e.preventDefault();if(busy||!identity||client!==residentClient)return;const p=$('communityNewPassword').value;if(p.length<12||p!==$('communityConfirmPassword').value){message('Use at least 12 characters and matching passwords.');return}busy=true;try{const {error}=await client.auth.updateUser({password:p});if(error){message('Unable to save password. Please try again.');return}$('communityNewPassword').value=$('communityConfirmPassword').value='';settingPassword=false;history.replaceState(null,'',location.pathname);resetPanel();await access()}catch(_){message('Password update unavailable.')}finally{busy=false}};
 $('communityCancelPassword').onclick=()=>{settingPassword=false;resetPanel();void access()};
 $('communityChangePassword').onclick=()=>{if(!identity||client!==residentClient)return;settingPassword=true;gate('Choose your new BLACKCELL account password. This also changes your existing corporate password if you use the same account.');resetPanel()};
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
  if(data?.session){await access();if(identity)return;}
  // Reuse the existing corporate login only after verifying its actual session.
  // No copying tokens, changing credentials or revoking corporate sessions.
  client=getSharedClient();await access();
  if(!identity)client=residentClient;
 }
 void start().catch(()=>{client=residentClient;gate('Secure login could not initialize. Sign in to continue.')});
 window.addEventListener('storage',e=>{if(e.key===exitKey&&e.newValue==='1'){exited=true;clearIdentity();client=residentClient;gate('Signed out of Residential Community. Sign in to continue.')}});
 // Recheck server-side grants on return; no actual private resident data is stored by the prototype.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&identity&&!busy&&!settingPassword)void access()});
 setInterval(()=>{if(identity&&client===residentClient&&!busy&&!settingPassword&&document.body.dataset.communityAuth==='ready')void access()},300000);
}catch(_){message('Secure login could not initialize. Reload the page.')}

import {corporateClient,corporateAuthorize} from './corp-auth.js?v=20261114-transport-classification';
const $=id=>document.getElementById(id);
const status=$('communityLoginStatus'),form=$('communitySignIn'),passwordForm=$('communitySetPassword');
const recoveryHint=['invite','recovery'].includes(new URLSearchParams(location.hash.slice(1)).get('type'))||new URLSearchParams(location.search).get('setup')==='1';
let client,identity=null,owner=false,busy=false,revision=0,settingPassword=recoveryHint;
const message=t=>status.textContent=t;
function gate(text){document.body.dataset.communityAuth='pending';$('role').disabled=true; $('communityApprovals').hidden=true;for(const d of document.querySelectorAll('dialog[open]'))d.close();window.BLACKCELL_OS_PAUSE_MEDIA?.();message(text)}
function resetPanel(){form.hidden=settingPassword;passwordForm.hidden=!settingPassword}
async function access(){
 const seq=++revision;gate('Checking secure access…');
 try{
  const {data,error}=await client.auth.getUser();
  if(seq!==revision)return;
  if(error||!data?.user){identity=null;owner=false;settingPassword=false;resetPanel();message('Sign in with your existing account or an approved email address.');return}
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
 client=corporateClient();
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;message('Signing in…');try{const {error}=await client.auth.signInWithPassword({email:$('communityEmail').value.trim(),password:$('communityPassword').value});$('communityPassword').value='';if(error){message('Email or password was not accepted.');return}settingPassword=false;await access()}catch(_){message('Sign-in unavailable.')}finally{busy=false}};
 $('communityRecovery').onclick=async()=>{const email=$('communityEmail').value.trim();if(!$('communityEmail').checkValidity()){message('Enter your registered or approved email address first.');return}if(busy)return;busy=true;try{const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:'https://blackcellcorp.com/blackcell-community.html?setup=1'});message(error?'Unable to request a link right now.':'If an eligible account exists, a secure password setup link has been requested. Check your email.')}catch(_){message('Could not request the link.')}finally{busy=false}};
 passwordForm.onsubmit=async e=>{e.preventDefault();if(busy||!identity)return;const p=$('communityNewPassword').value;if(p.length<12||p!==$('communityConfirmPassword').value){message('Use at least 12 characters and matching passwords.');return}busy=true;try{const {error}=await client.auth.updateUser({password:p});if(error){message('Unable to save password. Please try again.');return}$('communityNewPassword').value=$('communityConfirmPassword').value='';settingPassword=false;history.replaceState(null,'',location.pathname);resetPanel();await access()}catch(_){message('Password update unavailable.')}finally{busy=false}};
 $('communityCancelPassword').onclick=()=>{settingPassword=false;resetPanel();void access()};
 $('communityChangePassword').onclick=()=>{if(!identity)return;settingPassword=true;gate('Choose your new BLACKCELL account password. This also changes your existing corporate password if you use the same account.');resetPanel()};
 $('communitySignOut').onclick=async()=>{++revision;identity=null;owner=false;settingPassword=false;gate('Signing out of BLACKCELL…');resetPanel();await client.auth.signOut({scope:'local'});message('Signed out.')};
 $('communityApprovals').onclick=async()=>{if(!owner)return;$('communityApprovalDialog').showModal();await refreshApprovals()};
 $('communityCloseApprovals').onclick=()=>$('communityApprovalDialog').close();
 $('communityApproveForm').onsubmit=async e=>{e.preventDefault();if(!owner||busy)return;busy=true;$('communityApprovalStatus').textContent='Approving email…';try{const {data,error}=await client.functions.invoke('blackcell-community-invite',{body:{email:$('communityApproveEmail').value.trim()}});$('communityApprovalStatus').textContent=error?'Approval failed. Verify your administrator session.':data?.message||'Approval response received.';if(data?.approved)$('communityApproveEmail').value='';await refreshApprovals()}catch(_){$('communityApprovalStatus').textContent='Approval unavailable.'}finally{busy=false}};
 client.auth.onAuthStateChange(event=>{if(event==='PASSWORD_RECOVERY'){settingPassword=true;setTimeout(()=>void access(),0)}else if(event==='SIGNED_OUT'){identity=null;owner=false;settingPassword=false;gate('Sign in to Residential Community.');resetPanel()}});
 void access();
 // Recheck server-side grants on return; no actual private resident data is stored by the prototype.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&identity&&!busy&&!settingPassword)void access()});
}catch(_){message('Secure login could not initialize. Reload the page.')}

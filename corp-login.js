import {corporateClient,corporateAuthorize} from './corp-auth.js?v=20261220-omega490';

const stage=document.getElementById('stageWindow');
const loginPanel=document.getElementById('loginPanel');
const passPanel=document.getElementById('passPanel');
const loginCard=document.getElementById('loginCard');
const loginHeading=document.getElementById('loginHeading');
// Presentation only. Never use these visual states as authorization.
const gatewayStatus=document.getElementById('bcGatewayStatus');
function gatewayState(state,label){
  if(!gatewayStatus)return;
  loginCard.dataset.gatewayState=state;
  const phase=document.getElementById('bcGatewayPhase');if(phase)phase.textContent=({standby:'Ready',verifying:'Verifying…',verified:'Verified',rejected:'Access denied',unavailable:'Unavailable'})[state]||'Ready';
  gatewayStatus.textContent=state==='standby'&&selectedPortal==='admin'&&label==='Gateway standby'?'Administrator gateway ready':label;
}
const executivePass=document.getElementById('executivePass');
const clearanceLevel=document.getElementById('clearanceLevel');
const changeAccount=document.getElementById('accountChange');
const emailInput=document.getElementById('email');
const passwordToggle=document.getElementById('toggle');
const form=document.getElementById('login');
const formCode=document.getElementById('codeForm');
const status=document.getElementById('status');
const codeStatus=document.getElementById('codeStatus');
const loginButton=document.getElementById('submit');
const authButton=document.getElementById('authenticate');
const password=document.getElementById('password');
const access=document.getElementById('accessCode');
const security=document.getElementById('securityCode');
const launch=document.getElementById('launchScreen');
const continueVerified=document.getElementById('continueVerified');
const codeSupport=document.getElementById('codeSupport');
const originalSupport=codeSupport.textContent;
const adminLoginTab=document.getElementById('adminLoginTab');
const employeeLoginTab=document.getElementById('employeeLoginTab');
const accessPassTab=document.getElementById('accessPassTab');
const inlineAccessStep=document.getElementById('inlineAccessStep');
const loginRoleDescription=document.getElementById('loginRoleDescription');
window.BLACKCELL_LOGIN_BOOTED=true;
const LOGIN_DEADLINE_MS=35000;
function navigateAuthorizedWorkspace(path){
  const url=new URL(path,location.href);
  if(url.pathname.endsWith('/blackcell-os.html?v=20261220-omega490'))url.searchParams.set('bc_os_release','20261125-mobile-startup-refresh6');
  try{
    if(window.parent!==window&&window.parent===window.top&&window.parent.location.origin===location.origin&&window.parent.document.getElementById('bcGlassLoginFrame')===window.frameElement){
      window.top.location.replace(url.href);return;
    }
  }catch(_){}
  location.replace(url.href);
}
let savedSessionEpoch=0;
let loginInProgress=false;
let approvalPending=false;
let selectedPortal=new URLSearchParams(location.search).get('portal')==='admin'?'admin':'employee';
const portalLoginToggle=document.getElementById('portalLoginToggle');
function renderPortalChoice(){
  const admin=selectedPortal==='admin';
  loginCard.dataset.gatewayPortal=admin?'admin':'employee';
  const badge=document.getElementById('bcGatewayBadge');
  if(badge)badge.textContent=admin?'EXECUTIVE SYSTEMS DIVISION · ADMINISTRATOR ACCESS':'◈ CORPORATE ACCESS GATEWAY';
  if(!loginCard.dataset.gatewayState||loginCard.dataset.gatewayState==='standby')gatewayState('standby','Gateway standby');
  if(portalLoginToggle){
    portalLoginToggle.textContent=admin?'User Network Login':'Administrator Login';
    portalLoginToggle.setAttribute('aria-pressed',String(admin));
    loginHeading.textContent=admin?'Administrator Login':'User Network Sign In';
  }
}

function choosePortal(portal,{quiet=false,force=false}={}){
  if((loginInProgress||approvalPending||stage.classList.contains('show-pass'))&&!force)return;
  selectedPortal=portal==='employee'?'employee':'admin';
  adminLoginTab.setAttribute('aria-selected',String(selectedPortal==='admin'));
  employeeLoginTab.setAttribute('aria-selected',String(selectedPortal==='employee'));
  adminLoginTab.tabIndex=selectedPortal==='admin'?0:-1;
  employeeLoginTab.tabIndex=selectedPortal==='employee'?0:-1;
  loginRoleDescription.textContent='';
  renderPortalChoice();
  loginButton.textContent='SIGN IN';
  if(!quiet){clearMessage(status);gatewayState('standby','Gateway standby');}
}
function handleAuthorizedRole(member){
  if(member?.role==='employee'){
    gatewayState('verifying','Corporate identity confirmed · checking workspace access');
    message(status,'Employee account recognized. Opening your secure workspace…');
    // The employee page enforces account activation and
    // activation checks; no access is granted by this redirect.
    navigateAuthorizedWorkspace('employee.html?v=20261220-omega490');
    return true;
  }
  if(member?.role==='owner'&&Number(member?.clearance_level)===7){
    if(selectedPortal==='employee'){
      choosePortal('admin',{quiet:true,force:true});
      message(status,'Level 7 administrator account recognized. Opening executive verification.');
    }
    return false;
  }
  gatewayState('rejected','Corporate access denied');
  message(status,'This account is not authorized for either Blackcell sign-in portal. Contact your administrator.');
  return true;
}
for(const [tab,portal] of [[adminLoginTab,'admin'],[employeeLoginTab,'employee']]){
  tab.addEventListener('click',()=>choosePortal(portal));
  tab.addEventListener('keydown',event=>{
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();
      const target=portal==='admin'?'employee':'admin';
      choosePortal(target);
      (target==='admin'?adminLoginTab:employeeLoginTab).focus();
    }
  });
}
portalLoginToggle?.addEventListener('click',()=>choosePortal(selectedPortal==='admin'?'employee':'admin'));
choosePortal(selectedPortal,{quiet:true});
// The QR view uses the same three-mode interface. Return through the existing
// portal selector and let the QR module cancel its outstanding request.
for(const [id,portal] of [['bcQrUserMode','employee'],['bcQrAdminMode','admin']]){
  document.getElementById(id)?.addEventListener('click',()=>{
    const cancel=document.getElementById('bcQrCancel');
    if(!cancel||cancel.disabled||loginInProgress||approvalPending||stage.classList.contains('show-pass'))return;
    cancel.click();choosePortal(portal);
    (portal==='admin'?adminLoginTab:employeeLoginTab).focus();
  });
}

// Leave the QR view through its existing cancellation path before returning
// to Corporate Access. Do not interrupt an in-progress token exchange.
document.getElementById('bcQrReturnGateway')?.addEventListener('click',event=>{
  const cancel=document.getElementById('bcQrCancel');
  if(!cancel||cancel.disabled){event.preventDefault();return;}
  cancel.click();
});

function timed(promise, description, timeout=LOGIN_DEADLINE_MS){
  let timer;
  return Promise.race([
    promise,
    new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Object.assign(new Error(description+' timed out.'),{loginStep:description})),timeout);
    })
  ]).finally(()=>clearTimeout(timer));
}
function explain(error, fallback){
  const text=String(error?.message||'');
  if(/timed out/i.test(text))return (error.loginStep||'Secure login')+' is taking longer than expected. No access has been granted by this attempt. Try again; if it repeats, close other BLACKCELL tabs and reopen Corporate Access.';
  return fallback;
}

let client;

function message(element,text){element.hidden=false;element.textContent=text;}
function clearMessage(element){element.hidden=true;element.textContent='';}

function applyClearance(member){
  const level=Number(member?.clearance_level);
  if(!Number.isInteger(level)||level<0||level>7)return false;
  clearanceLevel.textContent='LEVEL '+String(level);
  executivePass.setAttribute('aria-label','Blackcell Level '+level+' employee access pass');
  return true;
}

function showPass(){
  maskNexusCodes();
  gatewayState('verifying','NEXUS access and security codes required');
  // The second credential form lives INSIDE the original login card.
  // No second window or executive pass is made visible.
  const before=adminLoginTab.getBoundingClientRect();
  formCode.hidden=false;
  continueVerified.hidden=true;
  codeSupport.textContent=originalSupport;
  clearMessage(codeStatus);
  stage.classList.remove('codes-approved');
  accessPassTab.hidden=false;
  accessPassTab.querySelector('small').textContent='SECURITY VERIFICATION';
  accessPassTab.setAttribute('aria-selected','true');
  adminLoginTab.setAttribute('aria-selected','false');
  adminLoginTab.querySelector('small').textContent='VERIFIED ✓';
  employeeLoginTab.setAttribute('aria-selected','false');
  accessPassTab.tabIndex=0;
  adminLoginTab.tabIndex=-1;
  employeeLoginTab.tabIndex=-1;
  stage.classList.add('show-pass');
  loginPanel.setAttribute('aria-hidden','false');
  passPanel.setAttribute('aria-hidden','true');
  form.hidden=true;
  inlineAccessStep.hidden=false;
  loginHeading.textContent='Sign In';
  loginRoleDescription.textContent='Administration verified · Level 7 access pass required.';
  emailInput.disabled=true;
  password.value='';
  password.disabled=true;
  passwordToggle.disabled=true;
  loginButton.disabled=true;
  loginButton.textContent='IDENTITY VERIFIED ✓';
  changeAccount.hidden=false;
  clearMessage(status);
  // FLIP animation makes Administration physically move from left to right.
  requestAnimationFrame(()=>{
    const after=adminLoginTab.getBoundingClientRect();
    const shift=before.left-after.left;
    if(adminLoginTab.animate&&Math.abs(shift)>2){
      adminLoginTab.animate([{transform:'translateX('+shift+'px)'},{transform:'translateX(0)'}],
        {duration:680,easing:'cubic-bezier(.22,.78,.25,1)'});
    }
    if(accessPassTab.animate){
      accessPassTab.animate([{opacity:0,transform:'translateX(-20px)'},{opacity:1,transform:'translateX(0)'}],
        {duration:550,easing:'cubic-bezier(.22,.78,.25,1)'});
    }
  });
  window.setTimeout(()=>{
    if(stage.classList.contains('show-pass'))access.focus({preventScroll:true});
  },750);
}

function verifiedResume(){
  showPass();
  formCode.hidden=true;
  continueVerified.hidden=false;
  stage.classList.add('codes-approved');
  accessPassTab.querySelector('small').textContent='VERIFIED ✓';
  codeSupport.textContent='Both credentials already verified. Opening BLACKCELL OS.';
  window.setTimeout(()=>continueVerified.focus({preventScroll:true}),750);
}

function showLogin(){
  maskNexusCodes();
  gatewayState('standby','Gateway standby');
  stage.classList.remove('show-pass','codes-approved');
  loginPanel.setAttribute('aria-hidden','false');
  passPanel.setAttribute('aria-hidden','true');
  loginCard.classList.remove('signed-in');
  form.hidden=false;
  inlineAccessStep.hidden=true;
  accessPassTab.hidden=true;
  accessPassTab.setAttribute('aria-selected','false');
  accessPassTab.tabIndex=-1;
  accessPassTab.querySelector('small').textContent='SECURITY VERIFICATION';
  adminLoginTab.querySelector('small').textContent='NETWORK ACCESS';
  adminLoginTab.setAttribute('aria-selected',String(selectedPortal==='admin'));
  employeeLoginTab.setAttribute('aria-selected',String(selectedPortal==='employee'));
  adminLoginTab.tabIndex=selectedPortal==='admin'?0:-1;
  employeeLoginTab.tabIndex=selectedPortal==='employee'?0:-1;
  loginRoleDescription.textContent='';
  loginHeading.textContent='Sign In';
  renderPortalChoice();
  executivePass.classList.remove('authorized','pass-verified','pass-condensed','merge-source');
  loginCard.classList.remove('merge-source');
  document.getElementById('accessMergeScene')?.classList.remove('active','converging','approved');
  changeAccount.disabled=false;
  approvalPending=false;
  emailInput.disabled=false;
  password.disabled=false;
  passwordToggle.disabled=false;
  loginButton.disabled=false;
  loginButton.textContent='SIGN IN';
  changeAccount.hidden=true;
  access.value='';
  security.value='';
  password.value='';
  clearMessage(status);
  clearMessage(codeStatus);
  window.setTimeout(()=>emailInput.focus({preventScroll:true}),400);
}

function approvalAndLaunch(){
  // This visual sequence only runs after server-side second-factor
  // verification and Corporate Session authorization both succeeded.
  if(approvalPending)return;
  approvalPending=true;
  maskNexusCodes();
  gatewayState('verified','Session verified');
  access.value='';
  security.value='';
  authButton.disabled=true;
  continueVerified.disabled=true;
  changeAccount.disabled=true;
  clearMessage(codeStatus);
  // The Access Pass becomes verified GREEN only after the server approves both
  // codes and the corporate session is finalized.
  stage.classList.add('codes-approved');
  accessPassTab.querySelector('small').textContent='VERIFIED ✓';
  accessPassTab.setAttribute('aria-selected','false');
  message(codeStatus,'✓ ACCESS PASS VERIFIED');
  executivePass.classList.add('pass-verified');
  displayLaunch();
}

function displayLaunch(){
  access.value='';
  security.value='';
  const navigate=()=>{
    // Presentation hint only; the OS independently verifies authorization.
    navigateAuthorizedWorkspace('blackcell-destination.html?v=20261220-omega490');
  };
  if(window.bcAccessApproval?.run){
    try{Promise.resolve(window.bcAccessApproval.run(navigate)).catch(navigate)}catch{navigate()}
  }else navigate();
}

async function initialState(epoch){
  const current=()=>epoch===savedSessionEpoch&&!loginInProgress;
  const state=await timed(corporateAuthorize(client,{allowLedgerOnly:true}),'Saved session check');
  if(!current())return;
  if(!state.ok){
    if(state.reason==='not-approved'){
      await client.auth.signOut({scope:'local'});
      if(current())message(status,'This account is not approved for Corporate Access.');
    }else if(state.reason==='verification-error'){
      message(status,'Unable to verify employee authorization.');
    }
    return;
  }
  if(handleAuthorizedRole(state.member))return;
  if(!applyClearance(state.member)){
    message(status,'Administrator clearance cannot be verified.');
    return;
  }
  emailInput.value=state.user?.email||emailInput.value;
  const {data,error}=await timed(client.rpc('corp_code_status'),'Saved code status check');
  if(!current())return;
  if(error||data?.ok!==true){
    message(status,'Unable to verify the security session. Please try again.');
    return;
  }
  if(data.verified===true){gatewayState('verified','Session verified');navigateAuthorizedWorkspace('blackcell-destination.html?v=20261220-omega490');return;}
  if(data.expired===true){
    await client.auth.signOut({scope:'local'});
    if(current())message(status,'Signed out after 60 minutes of inactivity. Please sign in again.');
    return;
  }
  showPass();
}


// Custom validation stays local to the visible form. The server remains authoritative.
function clearFieldValidation(fields,pill){
  for(const field of fields)field.removeAttribute('aria-invalid');
  if(pill?.hasAttribute('data-validation-error')){
    pill.removeAttribute('data-validation-error');
    pill.textContent='Ready';
  }
}
function validateFields(rules,pill,statusBox){
  clearFieldValidation(rules.map(rule=>rule[0]),pill);
  for(const [field,invalid,label] of rules){
    if(!invalid())continue;
    if(statusBox){statusBox.hidden=true;statusBox.textContent='';}
    field.setAttribute('aria-invalid','true');
    if(pill){pill.setAttribute('data-validation-error','true');pill.textContent=label;}
    field.focus({preventScroll:true});
    return false;
  }
  return true;
}
const credentialPhase=document.getElementById('bcGatewayPhase');
const codePhase=document.getElementById('bcCodePhase');
const credentialRules=[
  [emailInput,()=>!emailInput.value.trim(),'EMAIL REQUIRED'],
  [emailInput,()=>emailInput.validity.typeMismatch,'VALID EMAIL REQUIRED'],
  [password,()=>password.value.length===0,'PASSCODE REQUIRED']
];
const codeRules=[
  [access,()=>access.value.length===0,'ACCESS CODE REQUIRED'],
  [security,()=>security.value.length===0,'SECURITY CODE REQUIRED'],
  [access,()=>access.value.length>256,'ACCESS CODE TOO LONG'],
  [security,()=>security.value.length>256,'SECURITY CODE TOO LONG']
];
for(const [fields,pill] of [[[emailInput,password],credentialPhase],[[access,security],codePhase]]){
  for(const field of fields)field.addEventListener('input',()=>clearFieldValidation(fields,pill));
}
// The two code visibility controls are independent and never alter code values.
function setNexusVisibility(field,button,visible,label){
  field.type=visible?'text':'password';
  if(!button)return;
  button.textContent=visible?'HIDE':'SHOW';
  button.setAttribute('aria-pressed',String(visible));
  button.setAttribute('aria-label',(visible?'Hide ':'Show ')+label);
}
function maskNexusCodes(){
  setNexusVisibility(access,document.getElementById('bcShowAccessCode'),false,'access code');
  setNexusVisibility(security,document.getElementById('bcShowSecurityCode'),false,'security code');
}
for(const [field,id,label] of [[access,'bcShowAccessCode','access code'],[security,'bcShowSecurityCode','security code']]){
  const button=document.getElementById(id);
  button?.addEventListener('click',()=>{
    if(authButton.disabled||approvalPending)return;
    setNexusVisibility(field,button,field.type==='password',label);
  });
}
passwordToggle.addEventListener('click',()=>{
  const show=password.type==='password';
  password.type=show?'text':'password';
  passwordToggle.textContent=show?'HIDE':'SHOW';
});

form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(loginInProgress)return;
  if(!validateFields(credentialRules,credentialPhase,status))return;
  if(!client){message(status,'Secure login is still starting. Please try again.');return;}
  ++savedSessionEpoch;
  loginInProgress=true;
  gatewayState('verifying','Verifying credentials');
  loginButton.disabled=true;
  loginButton.textContent='SIGNING IN…';
  message(status,'Verifying your email and password…');
  try{
    const submittedEmail=emailInput.value.trim();
    const submittedPassword=password.value;
    if(!submittedEmail||!submittedPassword){gatewayState('standby','Enter your credentials');message(status,'Enter your email and password.');return;}
    const {error}=await timed(client.auth.signInWithPassword({
      email:submittedEmail,
      password:submittedPassword
    }), 'Email and password sign-in');
    if(error){
      const code=String(error.code||'');
      const hint=code==='invalid_credentials'?'The private authentication server rejected the email or password. Check the exact password, including capitalization and spaces.':code==='over_request_rate_limit'||error.status===429?'Too many sign-in attempts. Try again later.':error.status===403?'The authentication connection was denied.':error.status>=500?'The authentication server is temporarily unavailable.':'Sign-in could not be completed. Check your connection.';
      gatewayState(code==='invalid_credentials'?'rejected':'unavailable',code==='invalid_credentials'?'Credentials rejected':'Verification unavailable');
      message(status,hint+( /^[a-z0-9_]{1,64}$/.test(code)?' ('+code+')':''));return;
    }
    gatewayState('verifying','Checking corporate authorization');
    message(status,'Email and password accepted. Checking corporate authorization…');
    const member=await timed(corporateAuthorize(client,{allowLedgerOnly:true}),'Corporate employee check');
    if(!member.ok){
      await client.auth.signOut({scope:'local'});
      gatewayState(member.reason==='verification-error'?'unavailable':'rejected',member.reason==='verification-error'?'Verification unavailable':'Corporate access denied');
      message(status,member.reason==='verification-error'?'Cannot verify access right now.':'This account is not approved for Corporate Access.');
      return;
    }
    if(handleAuthorizedRole(member.member))return;
    if(!applyClearance(member.member)){
      gatewayState('rejected','Administrator clearance denied');
      message(status,'Administrator clearance cannot be verified.');
      return;
    }
    const {data, error:checkError}=await timed(client.rpc('corp_code_status'),'Corporate code status check');
    if(checkError||data?.ok!==true){
      gatewayState('unavailable','Verification unavailable');
      message(status,'Unable to start code verification.');
      return;
    }
    if(data.verified===true){showPass();approvalAndLaunch();return;}
    showPass();
  }catch(error){
    gatewayState('unavailable','Verification unavailable');
    message(status,explain(error,'Sign in could not be completed. Check your connection.'));
  }finally{
    loginInProgress=false;
    if(!stage.classList.contains('show-pass')){
      loginButton.disabled=false;
      loginButton.textContent='SIGN IN';
    }
  }
});

continueVerified.addEventListener('click',async()=>{
  continueVerified.disabled=true;
  gatewayState('verifying','Rechecking authorization');
  clearMessage(codeStatus);
  try{
    const {data,error}=await client.rpc('corp_code_status');
    if(error || data?.ok!==true || data?.verified!==true){
      showPass();
      message(codeStatus,'Your previous authorization has expired. Re-enter both security codes.');
      return;
    }
    approvalAndLaunch();
  }catch(_){
    showPass();
    message(codeStatus,'Could not recheck your authorization. Enter both security codes.');
  }finally{
    continueVerified.disabled=false;
  }
});

formCode.addEventListener('submit',async event=>{
  event.preventDefault();
  if(authButton.disabled)return;
  if(!validateFields(codeRules,codePhase,codeStatus))return;
  if(!client)return;
  maskNexusCodes();
  authButton.disabled=true;
  gatewayState('verifying','Verifying NEXUS security codes');
  if(codePhase)codePhase.textContent='Verifying…';
  authButton.textContent='AUTHENTICATING…';
  clearMessage(codeStatus);
  try{
    const {data:verified,error:verificationError}=await client.functions.invoke('nexus-gateway-verify',{
      body:{accessCode:access.value,securityCode:security.value}
    });
    if(verificationError||verified?.verified!==true){
      gatewayState(verificationError?'unavailable':'rejected',verificationError?'Verification unavailable':'Security codes rejected');
      message(codeStatus,'Access denied. Recheck both codes. Too many failed attempts may cause a temporary lock.');
      security.value='';
      return;
    }
    const {data:finalized,error:finalizeError}=await client.rpc('corp_finalize_nexus_verification');
    if(finalizeError||finalized?.ok!==true){
      gatewayState('unavailable','Authorization could not be finalized');
      message(codeStatus,'Security verification succeeded, but Corporate Access could not be finalized. Please try again.');
      return;
    }
    approvalAndLaunch();
  }catch(_){
    gatewayState('unavailable','Verification unavailable');
    message(codeStatus,'Authentication is unavailable. Try again later.');
  }finally{
    authButton.disabled=false;
    authButton.textContent='AUTHENTICATE ↗';
    if(codePhase)codePhase.textContent=loginCard.dataset.gatewayState==='verified'?'Verified':'Ready';
  }
});

changeAccount.addEventListener('click',async()=>{
  ++savedSessionEpoch;
  try{await client?.auth.signOut({scope:'local'});}catch(_){}
  showLogin();
});

document.getElementById('reset').addEventListener('click',async()=>{
  const email=document.getElementById('email').value.trim();
  if(!email){message(status,'Enter your email address first.');return;}
  try{
    await client?.auth.resetPasswordForEmail(email,{
      redirectTo:new URL(selectedPortal==='employee'?'employee.html?v=20261220-omega490':'login.html?portal=admin',location.href).href
    });
    message(status,'If this email has an account, password reset instructions were requested.');
  }catch(_){message(status,'Password reset is unavailable.');}
});

// The login form's event handlers are installed before any async session lookup.
// A stalled saved-session request therefore cannot freeze the Sign In button.
async function initializeLogin(){
  try{
    client=corporateClient();
  }catch(error){
    message(status,'Secure login cannot initialize. Refresh the page.');
    return;
  }
  // An explicit recovery entrance must never automatically resume an old session.
  if(new URLSearchParams(location.search).get('fresh')==='1'){
    ++savedSessionEpoch;
    showLogin();
    message(status,'Enter your email and password to start a fresh corporate session.');
    return;
  }
  const epoch=++savedSessionEpoch;
  try{
    await initialState(epoch);
  }catch(error){
    if(epoch===savedSessionEpoch&&!loginInProgress && !stage.classList.contains('show-pass'))
      message(status,explain(error,'Saved session could not be checked. You may still sign in with your email and password.'));
  }
}
void initializeLogin();

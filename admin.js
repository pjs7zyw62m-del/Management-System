'use strict';
(()=>{
const $=id=>document.getElementById(id), modal=$('modalBackdrop'), content=$('modalContent'), pane=modal.querySelector('.admin-modal');
let lastTrigger=null,activeModal='',activeTab='',searchTerm='',period='all',selectedEvent=null,selectedSystem=null;
let pendingReinvite=null;
const systems=[{id:'nexus',name:'NEXUS Management',kind:'Corporate application',provider:'GitHub Pages · Supabase',desc:'Inmate profiles, financial management, records, communications and analysis.',href:'https://www.blackcellcorp.com',icon:'▦'},{id:'maf',name:'BLACKCELL Uniform Dominion',kind:'Media collection',provider:'Private media archive',desc:'Native Uniform Dominion dashboard; owner access enforced by BLACKCELL OS.',href:'https://blackcellcorp.com/blackcell-os.html?v=20261220-omega490',icon:'◇'},{id:'gunner',name:'Gunner Thompson AI',kind:'AI application',provider:'AI inference services',desc:'Character AI service; account-level connectivity not monitored.',href:null,icon:'✳'},{id:'corporate',name:'Blackcell Corporate Portal',kind:'Administrative interface',provider:'GitHub Pages',desc:'Corporate dashboard and administration preview.',href:null,icon:'▤'}];
const names={nexus:'NEXUS Management',mans:"Man's Armed Forces",users:'Personnel Command',chat:'Employee Chat',security:'Security Center',settings:'System Settings',logs:'Activity Logs',backups:'Backup & Recovery',systems:'Corporate Systems',account:'My Account',notifications:'Corporate Notifications',signout:'Corporate Session Sign Out',restricted:'Restricted Infrastructure'};
const tabs={users:[['profiles','Directory'],['presence','Live Presence'],['preview','Experience Preview'],['accounts','Invitations'],['roles','Clearance'],['access','Permissions']],security:[['overview','Overview'],['sessions','Sessions'],['settings','Settings']],settings:[['general','General'],['appearance','Appearance'],['divisions','Divisions'],['preferences','Preferences']],logs:[['all','All'],['admin','Admin'],['security','Security'],['access','Access']],backups:[['overview','Overview'],['history','History'],['settings','Settings']],systems:[['systems','Systems'],['infrastructure','Infrastructure'],['monitoring','Monitoring']]};
const el=(tag,cls='',txt)=>{let n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const add=(parent,...children)=>{children.forEach(c=>parent.append(c));return parent};
const p=(s)=>el('p','muted',s);
const block=(title)=>{let n=el('section','content-block');if(title)n.append(el('h3','',title));return n};
const row=(name,desc,right)=>{let r=el('div','list-row'),left=el('div');add(left,el('b','',name),el('small','',desc));add(r,left,typeof right==='string'?el('span','mock-state',right):right||el('span','mock-state','Planned'));return r};
const grid=()=>el('div','grid-two');
const card=(label,value)=>{let n=el('div','info-card');add(n,el('small','',label),el('strong','',value));return n};
const action=(label,fn,disabled=false,emphasis=false)=>{let b=el('button','text-action'+(emphasis?' emphasis':''),label);b.type='button';b.disabled=disabled;if(fn)b.addEventListener('click',fn);return b};
const note=(message)=>el('div','disabled-callout',message);
const select=(options,value,handler)=>{const s=el('select');for(let [v,title] of options){const o=new Option(title,v);s.add(o)}s.value=value;s.addEventListener('change',()=>handler(s.value));return s};
function open(id,trigger){closeDrawer();lastTrigger=trigger||document.activeElement;activeModal=id;activeTab=(tabs[id]||[['overview']])[0][0];searchTerm='';period='all';selectedEvent=null;selectedSystem=null;modal.hidden=false;document.body.style.overflow='hidden';render();content.scrollTop=0;pane.scrollTop=0;$('closeModal').focus();}
function close(){modal.hidden=true;document.body.classList.remove('bc-user-management-open');document.body.style.overflow='';activeModal='';content.replaceChildren();content.scrollTop=0;pane.scrollTop=0;if(lastTrigger&&lastTrigger.isConnected)lastTrigger.focus();}
function render(){ const isUserManagement=activeModal==='users';pane.classList.toggle('user-management-v2',isUserManagement);document.body.classList.toggle('bc-user-management-open',isUserManagement);if(isUserManagement){content.scrollTop=0;pane.scrollTop=0;}$('modalTitle').textContent=names[activeModal]||'Corporate System'; $('modalEyebrow').textContent=activeModal==='nexus'||activeModal==='mans'?'BLACKCELL CORPORATION / DIVISION CONTROL':'BLACKCELL CORPORATION / ADMINISTRATION'; const disclaimer=document.querySelector('.preview-disclaimer');if(disclaimer)disclaimer.textContent=activeModal==='users'?'SECURE CORPORATE MANAGEMENT · ACTIONS REQUIRE VERIFIED OWNER AUTHORIZATION':'INTERACTIVE DESIGN PREVIEW · NO LIVE ADMINISTRATIVE CHANGES'; content.replaceChildren(); if(activeModal==='users')renderUserManagementHeader();if(tabs[activeModal]){let bar=el('div','modal-tabbar');for(const [id,label] of tabs[activeModal]){let b=action(label,()=>{activeTab=id;render();});b.className=id===activeTab?'active':'';bar.append(b)}content.append(bar)}switch(activeModal){case 'users':users();break;case 'chat':chat();break;case 'security':security();break;case 'settings':settings();break;case 'logs':logs();break;case 'backups':backups();break;case 'systems':corporateSystems();break;case 'nexus':case 'mans':division();break;case 'notifications':notifications();break;case 'account':account();break;case 'signout':signout();break;case 'restricted':restricted();break;}}



/* BLACKCELL 2.0 user-management dashboard, reading only verified owner-accessible directory data. */
function renderUserManagementHeader(){
 const wrap=el('section','um2-header');
 const lead=el('div','um2-lead');
 lead.append(el('span','um2-eyebrow','BLACKCELL CORPORATION  /  PERSONNEL COMMAND'),
   el('h3','','Personnel Command'),
   el('p','','Identity, live connections, access control and member experience.'));
 const actions=el('div','um2-shortcuts');
 actions.append(action('＋ Invite employee',()=>{activeTab='accounts';render();},false,true));
 const upper=el('div','um2-upper'); upper.append(lead,actions);wrap.append(upper);
 const cards=el('div','um2-stats');
 const metrics=[['ALL PERSONNEL','total','Includes corporate owner'],['ACTIVE ACCOUNTS','active','Activated & enabled'],['AWAITING ACTIVATION','pending','Invited accounts'],['DISABLED ACCOUNTS','disabled','Access turned off']];
 const values={};
 for(const [label,key,description] of metrics){
   const box=el('div','um2-stat');
   box.append(el('small','',label));const value=el('strong','','—');
   box.append(value,el('span','',description));cards.append(box);values[key]=value;
 }
 wrap.append(cards);content.append(wrap);
 const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;
 if(!api)return;
 void (async()=>{
   try{
     const {data,error}=await api.rpc('corp_admin_members');
     if(!wrap.isConnected||error||data?.ok!==true||!Array.isArray(data.members))return;
     const members=data.members;
     values.total.textContent=String(members.length);
     values.active.textContent=String(members.filter(m=>m.active===true&&(m.role==='owner'||m.password_activated===true)).length);
     values.pending.textContent=String(members.filter(m=>m.active===true&&m.role!=='owner'&&!m.password_activated).length);
     values.disabled.textContent=String(members.filter(m=>m.active===false).length);
   }catch(_){}
 })();
}

function chat(){
  content.append(p('Private Blackcell messaging. Only verified corporate accounts with Chat access can send and receive messages.'));
  const frame=el('iframe');
  frame.src='corporate-chat.html?v=20261220-omega490';
  frame.title='Private Blackcell Employee Chat';
  frame.style.cssText='width:100%;height:min(67vh,690px);border:1px solid #4a3a47;border-radius:16px;background:#030305;display:block;margin-top:14px';
  content.append(frame);
}
// Generate staff credentials locally with browser CSPRNG. Never persist plain-text codes.
function corporateRandomDigits(n){
 const out=[];const bytes=new Uint8Array(Math.max(16,n*2));
 while(out.length<n){
  crypto.getRandomValues(bytes);
  for(const b of bytes){
   if(b<250)out.push(String(b%10));
   if(out.length===n)break;
  }
 }
 return out.join('');
}
function corporateUsername(name){
 const cleaned=String(name||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
 return ('bc_'+(cleaned||'employee').slice(0,17)+'_'+corporateRandomDigits(5)).slice(0,32);
}

function memberSecurityLabel(member){
 return member?.role==='employee'&&member?.access_scope==='ledger_only'
  ?'LEVEL 0 · REDLINE ONLY'
  :'Level '+String(member?.clearance_level??'—');
}
function memberSecurityAccess(member){return member?.role==='employee'&&member?.access_scope==='ledger_only'?'REDLINE ONLY — RESTRICTED':'Full corporate access'}
function employeeCardView(member,sample=false){
  const blockEl=el('div','employee-profile-layout');
  const card=el('article','employee-profile-pass');
  card.setAttribute('aria-label',sample?'Sample employee card':'Employee card for '+(member.display_name||'employee'));
  card.append(el('div','employee-profile-crest','B'),
    el('div','employee-profile-corporate','BLACKCELL'),
    el('div','employee-profile-corporate','CORPORATION'),
    el('div','employee-profile-network','NETWORK'),
    el('div','employee-profile-stripe',''));
  const pass=el('div','employee-profile-clearance');
  pass.append(el('strong','',memberSecurityLabel(member)),el('span','','ACCESS PASS'));
  card.append(pass,el('div','employee-profile-name',member.display_name||'Sample Employee'),
    el('div','employee-profile-username',(member.username||'USERNAME NOT ASSIGNED').toUpperCase()));
  if(sample)card.append(el('div','employee-profile-watermark','PREVIEW ONLY'));
  const details=el('section','employee-profile-fields');
  details.append(el('div','employee-profile-fields-heading','CORPORATE ACCOUNT PROFILE'));
  function field(title,value){
    const item=el('div','employee-profile-field');
    item.append(el('small','',title),el('strong','',String(value)));
    details.append(item);
  }
  field('FULL NAME',member.display_name||'Sample Employee');
  field('USERNAME',member.username||'Not assigned');
  field('EMAIL',member.email||'Not assigned');
  field('ACCOUNT TYPE',member.role==='owner'?'Corporate Owner':'Employee');
  field('CLEARANCE LEVEL','Level '+(member.clearance_level??1));
  if(member.role==='employee'&&!sample)field('SECURITY ACCESS',memberSecurityAccess(member));
  field('ACCOUNT STATUS',sample?'Preview / not registered':
    !member.active?'Disabled':member.role==='owner'?'Owner account':
    member.password_activated?'Activated':'Pending employee activation');
  field('EMPLOYEE CHAT',sample?'Not activated':member.access_scope==='ledger_only'?'Blocked · REDLINE ONLY':member.can_chat?'Enabled':'Disabled');
  field('ACCESS CODE','4 digits — never displayed');
  field('SECURITY CODE','12 digits — never displayed');
  const noteEl=p(sample?
    'This is a visual demonstration. No account or invitation has been created.':
    'This is an administrative profile preview, not a sign-in as this employee. Secrets and passwords cannot be viewed here.');
  details.append(noteEl);
  blockEl.append(card,details);
  return blockEl;
}

function confirmEmployeeDelete(member,returnTab='profiles'){
  if(!member||member.role!=='employee'||!member.user_id||!member.email)return;
  const targetId=String(member.user_id);
  const targetEmail=String(member.email).trim().toLowerCase();
  const targetName=String(member.display_name||'Employee');
  const container=el('div','employee-delete-dialog');
  const warning=block('Permanently Delete Employee Profile');
  warning.classList.add('employee-delete-warning');
  warning.append(
    p('This permanently removes the employee account, their access pass, assigned codes, active verification sessions, and associated corporate chat messages. The existing invitation link will no longer work.'),
    row('NAME',targetName,'EMPLOYEE'),
    row('EMAIL',targetEmail,'DELETE TARGET')
  );
  const label=el('label','field','TYPE EMPLOYEE EMAIL TO CONFIRM');
  const typed=el('input');
  typed.type='email';
  typed.placeholder=targetEmail;
  typed.autocomplete='off';
  typed.spellcheck=false;
  typed.autocapitalize='none';
  typed.setAttribute('aria-label','Type employee email to confirm permanent deletion');
  label.append(typed);
  const status=el('p','muted','This cannot be undone. You can send a completely new invitation to the same email after deletion.');
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  const buttons=el('div','employee-delete-actions');
  const cancel=action('CANCEL — KEEP EMPLOYEE',()=>{
    activeTab=returnTab;render();
  });
  const erase=action('PERMANENTLY DELETE PROFILE',null,true);
  erase.classList.add('delete-employee-button');
  typed.addEventListener('input',()=>{
    erase.disabled=typed.value.trim().toLowerCase()!==targetEmail;
  });
  erase.addEventListener('click',async()=>{
    if(typed.value.trim().toLowerCase()!==targetEmail)return;
    const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;
    if(!api){status.textContent='Your Level 7 owner session is unavailable. Sign in again.';return;}
    erase.disabled=true;cancel.disabled=true;typed.disabled=true;
    status.textContent='Checking owner authorization and removing employee account…';
    try{
      const {data,error}=await api.functions.invoke('blackcell-delete-employee',{
        body:{action:'delete_employee',employee_id:targetId,confirm_email:typed.value.trim()}
      });
      let response=data;
      if(error?.context && typeof error.context.clone==='function'){
        try{response=await error.context.clone().json()}catch(_){}
      }
      if(error||response?.ok!==true||response?.status!=='employee_deleted'){
        const reasons={
          verified_level7_owner_required:'Your Level 7 security verification expired. Reauthorize and try again.',
          invalid_owner_session:'Your administrator session expired. Sign in again.',
          cannot_delete_owner:'The corporate owner account is protected from deletion.',
          employee_email_does_not_match:'The email confirmation did not match the account.',
          employee_not_found:'This employee record no longer exists. Refresh the directory.',
          employee_auth_lookup_failed:'Supabase could not locate the employee login. Nothing was deleted.',
          employee_delete_failed:'Supabase could not permanently remove the user.',
          employee_lookup_failed:'The employee record lookup failed.',
          delete_service_unavailable:'The deletion service is currently unavailable.',
          owner_verification_unavailable:'The owner authorization check is temporarily unavailable.'
        };
        const reason=response?.reason||'request_failed';
        throw new Error((error?.context?.status?'HTTP '+error.context.status+' — ':'')+
          (reasons[reason]||error?.message||'Deletion was not completed')+' ['+reason+']');
      }
      pendingReinvite={name:targetName,email:targetEmail};
      $('modalTitle').textContent='Employee Profile Deleted';
      $('modalEyebrow').textContent='BLACKCELL CORPORATION / USER MANAGEMENT';
      const success=block('Employee Account Removed');
      success.append(
        p('The Blackcell corporate employee account was deleted successfully. The old invitation and codes are no longer usable.'),
        row('EMPLOYEE',targetName,'DELETED'),
        row('EMAIL',targetEmail,'READY TO INVITE')
      );
      const actions=el('div','employee-delete-actions');
      const reinvite=action('CREATE NEW INVITATION',()=>{activeTab='accounts';render()},false,true);
      const back=action('VIEW EMPLOYEE PROFILES',()=>{activeTab='profiles';render()});
      actions.append(reinvite,back);
      content.replaceChildren(success,actions);
    }catch(err){
      status.textContent='Employee was not deleted: '+String(err?.message||err);
      erase.disabled=false;cancel.disabled=false;typed.disabled=false;
    }
  });
  buttons.append(cancel,erase);
  container.append(warning,label,status,buttons);
  $('modalTitle').textContent='Delete Employee Profile';
  $('modalEyebrow').textContent='BLACKCELL / RESTRICTED ADMINISTRATOR ACTION';
  content.replaceChildren(container);
  typed.focus();
}

function showEmployeeProfile(member,sample=false){
  $('modalTitle').textContent=sample?'Sample Employee Profile':(member.display_name||'Employee Profile');
  $('modalEyebrow').textContent='BLACKCELL CORPORATION / USER MANAGEMENT';
  content.replaceChildren();
  const back=action('‹ Directory',()=>{activeTab='profiles';render()});back.classList.add('profile-back-button');
  const heading=el('div','um3-profile-title'),avatar=el('span','um3-avatar',String(member.display_name||'BC').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()),copy=el('div');
  copy.append(el('h3','',member.display_name||'Corporate member'),el('p','muted',member.role==='owner'?'Corporate Owner':'Employee · '+(member.email||'No email')));heading.append(avatar,copy);
  content.append(back,heading);
  if(!sample&&member.role!=='owner'){const controls=el('div','bc-personnel-actions');controls.append(action('Live presence',()=>{personnelSelection=member.user_id;activeTab='presence';render()}),action('Preview clearance',()=>{personnelPreviewLevel={level:member.clearance_level,chat:member.can_chat===true};activeTab='preview';render()}));content.append(controls)}
  const cardPanel=block('Digital access pass');cardPanel.classList.add('um3-profile-panel');cardPanel.append(employeeCardView(member,sample));content.append(cardPanel);
  if(!sample&&member.role==='employee'){
   const panel=block('Account permissions');panel.classList.add('um3-profile-panel');
   panel.append(p('Changes apply to this employee only. Division permissions are separate.'));
   const fields=el('div','um3-permission-grid'),levelLabel=el('label','um3-field','Security clearance'),level=el('select');
   level.add(new Option('Level 0 — REDLINE ONLY','0'));for(let i=1;i<=6;i++)level.add(new Option('Level '+i,String(i)));level.value=String(member.clearance_level);levelLabel.append(level);fields.append(levelLabel);
   function check(labelText,value){const {label,input}=permissionSwitch(labelText,value);label.classList.add('um3-permission-check');fields.append(label);return input}
   const enabled=check('Account enabled',member.active),chat=check('Employee chat',member.can_chat);
   const feedback=el('p','muted','');feedback.setAttribute('role','status');
   const clearanceFeedback=el('span','um3-clearance-status','');clearanceFeedback.setAttribute('role','status');levelLabel.append(clearanceFeedback);
   const save=action('Save permissions',async()=>{
    if(save.disabled)return;const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;if(!api){feedback.textContent='Verified owner session unavailable.';return}
    if(!/^[1-6]$/.test(level.value)){feedback.textContent='Choose a valid clearance level.';return}
    save.disabled=true;level.disabled=enabled.disabled=chat.disabled=true;panel.setAttribute('aria-busy','true');feedback.textContent='Checking current account…';
    try{
     const {data:latest,error:checkError}=await api.rpc('corp_admin_members');const current=latest?.members?.find(m=>m.user_id===member.user_id);
     if(checkError||latest?.ok!==true||!current||current.role!=='employee')throw Error('Employee permissions cannot be verified.');
     if(current.clearance_level!==member.clearance_level||current.active!==member.active||current.can_chat!==member.can_chat)throw Error('Permissions changed elsewhere. Return to the directory and reopen this profile.');
     const {data,error}=await api.rpc('corp_admin_update_employee',{p_user_id:member.user_id,p_level:Number(level.value),p_can_chat:chat.checked,p_active:enabled.checked});
     if(error||data?.ok!==true)throw Error('The server did not save the changes.');
     member={...member,clearance_level:Number(level.value),access_scope:Number(level.value)===0?'ledger_only':'full',active:enabled.checked,can_chat:Number(level.value)===0?false:chat.checked};chat.checked=member.can_chat;
     cardPanel.replaceChildren(el('h3','','Digital access pass'),employeeCardView(member));feedback.textContent='Changes saved.';
    }catch(e){feedback.textContent=String(e?.message||'Unable to save.')}finally{save.disabled=false;level.disabled=enabled.disabled=chat.disabled=false;panel.removeAttribute('aria-busy')}
   },false,true);
   level.addEventListener('change',async()=>{
    const next=Number(level.value),previous=Number(member.clearance_level);if(level.disabled||save.disabled||next===previous||!Number.isInteger(next)||next<0||next>6)return;
    const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;if(!api){level.value=String(previous);clearanceFeedback.dataset.state='error';clearanceFeedback.textContent='Session unavailable';return}
    save.disabled=level.disabled=enabled.disabled=chat.disabled=true;panel.setAttribute('aria-busy','true');clearanceFeedback.dataset.state='saving';clearanceFeedback.textContent='Saving…';
    try{
      const {data,error}=await api.rpc('corp_set_clearance_level',{p_user_id:member.user_id,p_level:next});
      if(error||data?.ok!==true)throw Error('Not confirmed');
      member={...member,clearance_level:next,access_scope:next===0?'ledger_only':'full',can_chat:next===0?false:member.can_chat};chat.checked=member.can_chat;access.value=member.access_scope==='ledger_only'?'ledger_only':'full';stateText.textContent=memberSecurityAccess(member);clearanceFeedback.dataset.state='saved';clearanceFeedback.textContent='Saved ✓';
    }catch(_){
      clearanceFeedback.dataset.state='error';clearanceFeedback.textContent='Not confirmed';
      try{const {data:fresh,error}=await api.rpc('corp_list_clearance');const actual=fresh?.members?.find(m=>m.user_id===member.user_id);
       if(error||fresh?.ok!==true||!actual||!Number.isInteger(Number(actual.clearance_level))||Number(actual.clearance_level)<0||Number(actual.clearance_level)>6)throw Error('Unavailable');
       member={...member,clearance_level:Number(actual.clearance_level)};clearanceFeedback.textContent=member.clearance_level===next?'Saved ✓':'Not saved';clearanceFeedback.dataset.state=member.clearance_level===next?'saved':'error';
      }catch(_){level.value=String(previous);clearanceFeedback.textContent='Reopen profile to verify';panel.removeAttribute('aria-busy');return}
    }
    level.value=String(member.clearance_level);cardPanel.replaceChildren(el('h3','','Digital access pass'),employeeCardView(member));save.disabled=level.disabled=enabled.disabled=chat.disabled=false;panel.removeAttribute('aria-busy');
   });
   panel.append(fields,save,feedback);content.append(panel);

   const security=block('Security access · BLACKCELL REDLINE');
   security.classList.add('um3-profile-panel','bc-redline-security-section');
   security.append(p('Special Level R restricts this employee to BLACKCELL REDLINE only. All other BLACKCELL apps, Network, messaging, Dock and OS access are blocked. Existing photos and the employee’s numeric clearance remain unchanged.'));
   const accessRow=el('label','um3-field','Application access level');
   const access=el('select','bc-redline-security-select');
   access.setAttribute('aria-label','Security access level for '+(member.display_name||'employee'));
   access.add(new Option('Full corporate access (current clearance)','full'));
   access.add(new Option('Level 0 · REDLINE ONLY','ledger_only'));
   access.value=member.access_scope==='ledger_only'?'ledger_only':'full';
   accessRow.append(access);
   const stateText=el('p','bc-redline-security-state',memberSecurityAccess(member));
   const changeStatus=el('p','muted','');
   changeStatus.setAttribute('role','status');
   changeStatus.setAttribute('aria-live','polite');
   const saveAccess=action('Save security access',async()=>{
    if(saveAccess.disabled)return;
    const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;
    if(!api){changeStatus.textContent='Verified Level 7 owner session required.';return}
    const restrict=access.value==='ledger_only';
    if(restrict===(member.access_scope==='ledger_only')){changeStatus.textContent='Security level already saved.';return}
    const explanation=restrict
     ?'Assign LEVEL 0 · REDLINE ONLY to '+(member.display_name||'this employee')+'?\n\nThis blocks every other BLACKCELL application. The private REDLINE photo exchange remains available.'
     :'Restore full corporate access for '+(member.display_name||'this employee')+'?\n\nThis restores only the permissions allowed by their existing clearance.';
    if(!window.confirm(explanation)){access.value=member.access_scope==='ledger_only'?'ledger_only':'full';return}
    saveAccess.disabled=access.disabled=true;security.setAttribute('aria-busy','true');
    changeStatus.textContent='Verifying Level 7 authorization and saving…';
    try{
     const {data:current,error:readError}=await api.rpc('corp_admin_members');
     const found=current?.members?.find(m=>m.user_id===member.user_id);
     if(readError||current?.ok!==true||!found||found.role!=='employee')throw Error('Unable to verify employee permissions.');
     if((found.access_scope==='ledger_only')!==(member.access_scope==='ledger_only'))
      throw Error('Permissions changed in another session. Reopen the employee profile.');
     const {data,error}=await api.rpc('corp_owner_redline_access',{
      p_member_id:member.user_id,p_redline_only:restrict
     });
     if(error||data?.ok!==true||data.access_scope!==(restrict?'ledger_only':'full'))
      throw Error('The security server did not confirm the change.');
     member={...member,access_scope:data.access_scope};
     stateText.textContent=memberSecurityAccess(member);
     cardPanel.replaceChildren(el('h3','','Digital access pass'),employeeCardView(member));
     changeStatus.textContent=restrict
      ?'Level 0 active. BLACKCELL REDLINE is the only accessible application.'
      :'Full access restored within the employee’s existing clearance.';
    }catch(e){
     access.value=member.access_scope==='ledger_only'?'ledger_only':'full';
     changeStatus.textContent=String(e?.message||'Security access could not be changed.');
    }finally{
     saveAccess.disabled=access.disabled=false;
     security.removeAttribute('aria-busy');
    }
   },false,true);
   security.append(accessRow,stateText,saveAccess,changeStatus);
   content.append(security);

   const danger=block('Account removal');danger.classList.add('um3-danger');danger.append(p('Permanently delete this employee only after confirming their email.'),action('Delete employee profile',()=>confirmEmployeeDelete(member,'profiles')));danger.querySelector('button').classList.add('delete-employee-button');content.append(danger)
  }
}
async function employeeProfiles(){
  const container=block('Corporate members');container.classList.add('um3-directory');
  container.append(p('Select an account to manage its profile, access pass and permissions.'))
  const preview=action('Preview sample card',()=>{
    showEmployeeProfile({display_name:'Sample Employee',username:'bc_sample_48271',
      email:'sample@example.com',clearance_level:3,role:'employee',
      active:false,can_chat:false,password_activated:false},true);
  });
  preview.classList.add('profile-demo-button');
  container.append(preview);
  const tools=el('div','um2-directory-tools');
  const search=el('input','um2-search');search.type='search';search.placeholder='Search employee name, email or username';search.setAttribute('aria-label','Search employee profiles');
  const filter=el('select','um2-directory-filter');filter.setAttribute('aria-label','Filter employee accounts by status');
  for(const [value,label] of [['all','All statuses'],['active','Active'],['pending','Pending'],['disabled','Disabled']])filter.add(new Option(label,value));
  const reload=action('↻ Refresh',()=>{activeTab='profiles';render()});tools.append(search,filter,reload);container.append(tools);const resultCount=el('p','um3-results','');container.append(resultCount);
  const list=el('div','employee-profile-list');
  list.append(p('Loading profiles…'));
  container.append(list);
  content.append(container);
  const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;
  if(!api){list.replaceChildren(p('Unable to verify your administrative session.'));return;}
  try{
    const {data,error}=await api.rpc('corp_admin_members');
    if(!list.isConnected)return;
    if(error||data?.ok!==true||!Array.isArray(data.members)){
      list.replaceChildren(p('Could not load authorized employee profiles.'));return;
    }
    const members=data.members;
    const paint=()=>{
      list.replaceChildren();
      const needle=search.value.trim().toLowerCase(),status=filter.value;
      const filtered=members.filter(m=>{
        const label=!m.active?'disabled':(m.role==='owner'||m.password_activated)?'active':'pending';
        const text=[m.display_name,m.email,m.username].join(' ').toLowerCase();
        return (status==='all'||label===status)&&(!needle||text.includes(needle));
      });
      resultCount.textContent=filtered.length+' of '+members.length+' corporate members';
      if(!filtered.length){list.append(p('No members match the current filters.'));return}
      const header=el('div','um3-directory-head');for(const label of ['Member','Clearance','Status','Account'])header.append(el('span','',label));list.append(header);
      for(const member of filtered.sort((a,b)=>(a.role==='owner'?0:1)-(b.role==='owner'?0:1)||String(a.display_name||'').localeCompare(String(b.display_name||'')))){
       const item=el('button','um3-member');item.type='button';item.setAttribute('aria-label','Open profile for '+String(member.display_name||'Member'));
       const identity=el('div','um3-identity'),avatar=el('span','um3-avatar',String(member.display_name||member.username||'BC').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()),copy=el('div','um3-member-copy');
       copy.append(el('strong','',member.display_name||'Corporate member'),el('small','',member.username?'@'+member.username:member.email||'No username'));identity.append(avatar,copy);
       const status=!member.active?'disabled':member.role==='owner'||member.password_activated?'active':'pending';
       const pill=el('span','um3-status',status==='active'?'Active':status==='pending'?'Invited':'Disabled');pill.dataset.state=status;
       const role=el('span','um3-role',member.role==='owner'?'Owner':'Employee');role.append(el('span','um3-chevron','›'));
       item.append(identity,el('span','um3-level',memberSecurityLabel(member)),pill,role);item.addEventListener('click',()=>showEmployeeProfile(member));list.append(item)
      }
    };
    search.addEventListener('input',paint);
    filter.addEventListener('change',paint);
    paint();
  }catch(_){if(list.isConnected)list.replaceChildren(p('Unable to load employee profile list.'))}
}
function showInvitationPreview(inputs,showPreview,closePreview){
  const {name,email,username,level}=inputs;

  const wrapper=el('section','invitation-preview');
  wrapper.setAttribute('aria-label','Blackcell corporate invitation concept preview — not sent');

  const top=el('div','invitation-preview-top');
  top.append(
    el('strong','invitation-preview-eyebrow','BLACKCELL CORPORATION / EXECUTIVE NETWORK'),
    el('span','invitation-preview-status','PREVIEW ONLY · NOT SENT')
  );
  wrapper.append(top);
  wrapper.dataset.sidePreview='v6';
  top.append(el('span','um4-email-build','SIDE PREVIEW · V6'));

  const address=el('div','invitation-preview-address');
  address.append(
    el('div','','TO: '+(email.value.trim()||'employee@example.com')),
    el('div','','SUBJECT: Blackcell Corporation — Employee Access Invitation (concept)')
  );
  wrapper.append(address);

  const card=el('div','invitation-preview-card');
  const brand=el('div','invitation-preview-brand');
  brand.append(el('div','invitation-preview-mark','B'));
  const brandText=el('div','invitation-preview-brandtext');
  brandText.append(
    el('strong','','BLACKCELL CORPORATION'),
    el('span','','EMPLOYEE ACCESS INVITATION')
  );
  brand.append(brandText);
  card.append(brand);

  const body=el('div','invitation-preview-body');
  body.append(
    el('div','invitation-preview-kicker','BLACKCELL / CORPORATE ONBOARDING'),
    el('h3','','Your corporate invitation'),
    el('p','', 'You are invited to activate a private Blackcell Corporation employee account.')
  );

  const grid=el('div','invitation-preview-grid');
  function detail(label,value){
    const item=el('div','invitation-preview-item');
    item.append(el('small','',label),el('strong','',value));
    return item;
  }
  grid.append(
    detail('NAME',name.value.trim()||'Sample Employee'),
    detail('EMAIL RECIPIENT',email.value.trim()||'employee@example.com'),
    detail('USERNAME',username.value.trim()||'bc_sample_48271'),
    detail('CLEARANCE LEVEL','LEVEL '+level.value),
    detail('ACCESS CODE','4 DIGITS · EMAILED AFTER ACTIVATION'),
    detail('SECURITY CODE','12 DIGITS · EMAILED AFTER ACTIVATION')
  );
  body.append(grid);

  const flow=el('div','invitation-preview-summary');
  flow.append(el('strong','invitation-preview-summary-title','EMPLOYEE ACTIVATION PROCESS'));
  const steps=el('ol','invitation-preview-steps');
  for(const message of [
    'Receive the secure employee invitation.',
    'Verify your email address and create a private password.',
    'Reveal your personalized Blackcell employee access card.',
    'Sign in securely using your activated email and password.',
    'Access only the employee features approved for your account.'
  ])steps.append(el('li','',message));
  flow.append(steps);
  body.append(flow);

  body.append(el('div','invitation-preview-actionrow',
    'ACTIVATE EMPLOYEE ACCESS  ↗'));

  const caution=el('div','invitation-preview-warning');
  caution.append(
    el('strong','','SECURITY NOTICE'),
    el('p','','Access and Security Codes are automatically emailed after password activation. No security codes are included in the first invitation.')
  );
  body.append(caution);
  card.append(body);
  wrapper.append(card);

  wrapper.append(el('p','invitation-preview-bottomnote',
    'Visual concept preview only. No invitation has been sent. The real invitation is generated using the email template configured in Supabase and may have different wording or styling.'));
  const closeButton=action('CLOSE PREVIEW',()=>closePreview(true));
  closeButton.type='button';
  closeButton.classList.add('invitation-preview-close');
  wrapper.append(closeButton);
  showPreview(wrapper);
}

function ensureInvitationCardPreviewStyle(){
  if(document.getElementById('um4-card-preview-style'))return;
  const style=el('style');style.id='um4-card-preview-style';
  style.textContent=`
    #modalContent .um4-card-preview-slot[hidden]{display:none!important}
    #modalContent .um4-card-preview-slot[data-kind=email]{overflow-y:auto!important;overflow-x:hidden!important;scrollbar-width:none;overscroll-behavior:contain;overflow-anchor:none;background:#111116;border-radius:18px}
    #modalContent .um4-email-build{font-size:9px;letter-spacing:.1em;color:#9d9da7}
    @keyframes bcEmailSideV6{from{transform:translate3d(100%,0,0);opacity:.65}to{transform:translate3d(0,0,0);opacity:1}}
    #modalContent .um4-card-preview-slot[data-kind=email]::-webkit-scrollbar{display:none}
    #modalContent .um4-card-preview-slot[data-kind=email]>.invitation-preview{position:relative!important;inset:auto!important;transform:none!important;animation:none!important;transition:none!important}
    #modalContent .um4-preview-open{overflow-anchor:none}
    #modalContent .um4-card-preview-slot{min-width:0;box-sizing:border-box;align-self:flex-start;container-type:inline-size;overflow:hidden}
    #modalContent .um4-card-preview-slot>.invitation-preview,
    #modalContent .um4-card-preview-slot>.employee-card-inline-preview,
    #modalContent .um4-card-preview-slot>.security-credential-preview{margin:0!important;max-width:100%;width:100%;box-sizing:border-box}
    #modalContent .um4-preview-row button[aria-pressed="true"]{border-color:#c76274;background:#59303d;color:#fff}
    @container(max-width:570px){
      #modalContent .um4-card-preview-slot .invitation-preview-grid{grid-template-columns:minmax(0,1fr)}
      #modalContent .um4-card-preview-slot .invitation-preview-brandtext{min-width:0;overflow-wrap:anywhere}
      #modalContent .um4-card-preview-slot .employee-profile-layout{grid-template-columns:minmax(0,1fr)}
      #modalContent .um4-card-preview-slot .employee-profile-pass{width:min(100%,310px);box-sizing:border-box;justify-self:center}
      #modalContent .um4-card-preview-slot .security-credential-fields{grid-template-columns:repeat(auto-fit,minmax(110px,1fr))}
      #modalContent .um4-card-preview-slot .security-credential-code-grid{grid-template-columns:minmax(0,1fr)}
    }
  `;
  document.head.append(style);
}
function showSecurityCodeCardPreview(inputs,showPreview,closePreview){
  const {name,username,level,accessCode,securityCode}=inputs;
  const panel=el('section','security-credential-preview');
  panel.setAttribute('aria-label','Private Access and Security Code preview — not issued');
  const indicator=el('div','security-credential-preview-status');
  indicator.append(el('strong','','BLACKCELL / CREDENTIAL ISSUANCE'),
    el('span','','PREVIEW ONLY · NOT ISSUED'));
  panel.append(indicator);
  const card=el('article','security-credential-card');
  const header=el('div','security-credential-head');
  header.append(el('div','security-credential-mark','B'));
  const brand=el('div','security-credential-brand');
  brand.append(el('strong','','BLACKCELL CORPORATION'),
    el('small','','NETWORK / AUTHORIZED CREDENTIALS'));
  header.append(brand);
  card.append(header,el('div','security-credential-stripe',''));
  const body=el('div','security-credential-body');
  body.append(el('div','security-credential-kicker','PERSONAL SECURITY CREDENTIALS'),
    el('h3','','Access & Security Codes'));
  const fields=el('div','security-credential-fields');
  for(const item of [
    ['NAME',name.value.trim()||'Sample Employee'],
    ['USERNAME',username.value.trim()||'Generate username first'],
    ['CLEARANCE','LEVEL '+level.value]
  ]){
    const cell=el('div','security-credential-field');
    cell.append(el('small','',item[0]),el('strong','',item[1]));
    fields.append(cell);
  }
  body.append(fields);
  const codes=el('div','security-credential-code-grid');
  for(const cfg of [
    {label:'ACCESS CODE',digits:4,input:accessCode},
    {label:'SECURITY CODE',digits:12,input:securityCode}
  ]){
    const value=String(cfg.input.value||'');
    const valid=(new RegExp('^[0-9]{'+cfg.digits+'}$')).test(value);
    const slot=el('div','security-credential-code-slot');
    slot.append(el('small','',cfg.label+' · '+cfg.digits+' DIGITS'));
    const display=el('strong','security-credential-code-value',valid?'•'.repeat(cfg.digits):'NOT GENERATED');
    slot.append(display);
    const controls=el('div','security-credential-code-controls');
    controls.append(el('small','',valid?'CODE GENERATED · MASKED':'GENERATE CODE ABOVE'));
    if(valid){
      let open=false;
      const reveal=action('REVEAL',()=>{
        open=!open;
        display.textContent=open?value:'•'.repeat(cfg.digits);
        reveal.textContent=open?'HIDE':'REVEAL';
      });
      reveal.type='button';
      controls.append(reveal);
    }
    slot.append(controls);
    codes.append(slot);
  }
  body.append(codes);
  const warning=el('div','security-credential-caution');
  warning.append(el('strong','','PRIVATE / DO NOT SEND IN ORDINARY EMAIL'),
    el('p','','Only you can preview the generated codes here. Their values are stored as salted hashes after registration and must be delivered to the employee through a trusted separate channel.'));
  body.append(warning);
  card.append(body);
  panel.append(card,el('p','muted','Preview only. Nothing has been issued or sent. Codes are masked until you choose Reveal.'));
  const closeButton=action('CLOSE CODE CARD',()=>closePreview(true));
  closeButton.type='button';
  panel.append(closeButton);
  showPreview(panel);
}


// Personnel Command reuses the existing owner-verified RPC; no new tracking or permission grants.
let personnelSelection=null,personnelPreviewLevel=null;
function personnelState(member){
 const sessions=Array.isArray(member?.sessions)?member.sessions:[];
 return sessions.some(s=>s.status==='online')?'online':sessions.some(s=>s.status==='left')?'left':'offline';
}
function personnelDate(value){const d=new Date(value);return value&&Number.isFinite(d.getTime())?d.toLocaleString():'Not recorded'}
function renderPersonnelPresence(){
 const root=el('section','bc-personnel-presence'),head=el('div','bc-personnel-head'),notice=el('p','bc-personnel-note','Loading verified presence…');
 notice.setAttribute('role','status');head.append(el('h3','','Live connections'),action('Refresh',()=>void refresh()));root.append(head,notice);
 const metrics=el('div','bc-personnel-metrics'),values={};
 for(const [id,label] of [['online','Online now'],['left','Left website'],['offline','Offline / no record']]){const cell=el('div','bc-personnel-metric'),v=el('strong','','—');values[id]=v;cell.append(el('small','',label),v);metrics.append(cell)}root.append(metrics);
 const layout=el('div','bc-personnel-grid'),directory=el('section','bc-personnel-list'),detail=el('section','bc-personnel-detail'),search=el('input','bc-personnel-search'),filter=el('select','bc-personnel-filter'),list=el('div','bc-personnel-rows');
 search.type='search';search.placeholder='Search personnel';search.setAttribute('aria-label','Search live personnel');
 filter.setAttribute('aria-label','Filter presence');for(const [v,l] of [['all','All statuses'],['online','Online'],['left','Left website'],['offline','Offline']])filter.add(new Option(l,v));
 directory.append(search,filter,list);layout.append(directory,detail);root.append(layout,el('p','bc-personnel-note','Presence is based on browser visibility and heartbeats. Network loss or suspension may take about 105 seconds to appear offline. Only active accounts appear here; the Directory includes disabled and invited accounts.'));content.append(root);
 let members=[],events=[],busy=false,interval;
 const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;
 const labels={online:'Online',left:'Left website',offline:'Offline / no record'};
 const stillOpen=()=>root.isConnected&&activeModal==='users'&&activeTab==='presence'&&!modal.hidden&&document.documentElement.classList.contains('corp-ok');
 function paint(){
  if(!stillOpen())return;
  for(const k of Object.keys(values))values[k].textContent=String(members.filter(m=>personnelState(m)===k).length);
  const filtered=members.filter(m=>(filter.value==='all'||personnelState(m)===filter.value)&&String(m.name||'').toLowerCase().includes(search.value.trim().toLowerCase())).sort((a,b)=>Number(personnelState(b)==='online')-Number(personnelState(a)==='online')||String(a.name).localeCompare(String(b.name)));
  if(!filtered.some(m=>m.user_id===personnelSelection))personnelSelection=filtered[0]?.user_id||null;
  list.replaceChildren();
  for(const m of filtered){const b=el('button','bc-personnel-row');b.type='button';b.setAttribute('aria-pressed',String(m.user_id===personnelSelection));b.append(el('span','bc-personnel-dot '+personnelState(m)),el('strong','',m.name||'Member'),el('small','',labels[personnelState(m)]));b.onclick=()=>{personnelSelection=m.user_id;paint()};list.append(b)}
  if(!filtered.length)list.append(p('No members match the filter.'));
  detail.replaceChildren();const m=filtered.find(x=>x.user_id===personnelSelection);
  if(!m){detail.append(p('Select a member to review their recorded connections.'));return}
  const title=el('div','bc-personnel-head');title.append(el('h3','',m.name||'Member'),el('span','bc-personnel-status '+personnelState(m),labels[personnelState(m)]));detail.append(title);
  const actions=el('div','bc-personnel-actions');
  async function lookup(preview){const selected=m.user_id;try{const {data,error}=await api.rpc('corp_admin_members');if(!stillOpen()||personnelSelection!==selected)return;const member=data?.members?.find(x=>x.user_id===selected);if(error||data?.ok!==true||!member)throw Error();if(preview){if(member.role==='owner'){notice.textContent='Owner privileges are not simulated. Select a standard member.';return}personnelPreviewLevel={level:member.clearance_level,chat:member.can_chat===true};activeTab='preview';render()}else showEmployeeProfile(member)}catch(_){if(stillOpen())notice.textContent='Unable to verify this profile. Refresh your owner session.'}}
  actions.append(action('Manage profile',()=>void lookup(false)),action('Preview clearance',()=>void lookup(true)));detail.append(actions);
  detail.append(el('h4','','Recorded device sessions'));
  const sessions=Array.isArray(m.sessions)?m.sessions:[];
  for(const session of sessions){detail.append(row(session.device||'Device',personnelDate(session.last_seen),labels[session.status]||'Unknown'))}
  if(!sessions.length)detail.append(p('No visits recorded since tracking was enabled.'));
  detail.append(el('h4','','Recent arrival, departure and return'));
  const history=events.filter(e=>e.user_id===m.user_id);
  for(const e of history){const title={arrived:'Entered BLACKCELL',left:'Left BLACKCELL',returned:'Returned to BLACKCELL'}[e.event]||'Site activity';detail.append(row(title,(e.device||'Device')+(e.estimated?' · Estimated timeout':''),personnelDate(e.at)))}
  if(!history.length)detail.append(p('No recent events in the returned history.'));
 }
 async function refresh(){if(!stillOpen()||busy||document.hidden||root.getClientRects().length===0)return;busy=true;try{if(!api)throw Error();const {data,error}=await api.rpc('corp_site_presence_overview');if(!stillOpen())return;if(error||data?.ok!==true)throw Error();members=Array.isArray(data.members)?data.members:[];events=Array.isArray(data.events)?data.events:[];paint();notice.textContent='Last checked '+new Date().toLocaleTimeString()+' · Refreshes every 15 seconds while visible.'}catch(_){if(stillOpen()){members=[];events=[];list.replaceChildren();detail.replaceChildren();for(const v of Object.values(values))v.textContent='—';notice.textContent='Presence unavailable. Verify your Level 7 session and refresh.'}}finally{busy=false}}
 search.addEventListener('input',paint);filter.addEventListener('change',paint);
 interval=setInterval(()=>{if(!stillOpen()){clearInterval(interval);return}void refresh()},15000);void refresh();
}
function renderPersonnelPreview(){
 const root=el('section','bc-personnel-preview');root.append(el('h3','','Member experience simulation'),p('Preview a fresh account using its clearance and iMessage setting. This is not a live member session and never exposes private data or changes an account.'));
 const frame=el('iframe','bc-personnel-preview-frame');frame.title='Isolated member experience preview';frame.referrerPolicy='no-referrer';
 const url=new URL('blackcell-member-preview.html?v=20261220-omega490',location.href);url.searchParams.set('personnel','1');
 if(personnelPreviewLevel){const level=Number(personnelPreviewLevel.level);if(Number.isInteger(level)&&level>=0&&level<=6){url.searchParams.set('level',String(level));url.searchParams.set('chat',personnelPreviewLevel.chat?'1':'0')}personnelPreviewLevel=null}
 frame.addEventListener('load',()=>{try{if(frame.contentWindow.location.origin!==location.origin||!frame.contentWindow.location.pathname.endsWith('/blackcell-member-preview.html?v=20261220-omega490'))return;for(const evt of ['pointerdown','keydown','touchstart','wheel'])frame.contentDocument.addEventListener(evt,()=>{if(window.parent!==window&&location.pathname.endsWith('/blackcell-administration-app.html?v=20261220-omega490'))window.parent.postMessage({type:'blackcell-admin-app-activity'},location.origin)},{passive:true})}catch(_){}});
 frame.src=url.href;root.append(frame);content.append(root);
}
window.addEventListener('blackcell-personnel-tab',event=>{const tab=event.detail;if(activeModal==='users'&&!modal.hidden&&['profiles','presence','preview','accounts','roles','access'].includes(tab)){activeTab=tab;render()}});

function users(){
  if(activeTab==='presence'){renderPersonnelPresence();return}
  if(activeTab==='preview'){renderPersonnelPreview();return}
  if(activeTab==='accounts'){
    ensureInvitationCardPreviewStyle();
    const section=block('Register New Employee');
    const cardSlot=el('aside','um4-card-preview-slot');
    cardSlot.id='um4-card-preview-slot';cardSlot.hidden=true;cardSlot.dataset.previewBuild='horizontal-v6-email';
    cardSlot.setAttribute('aria-label','Employee invitation and credential previews');
    let activeCardButton=null,previewObserver=null,previewMotion=null;
    const applyImportant=(node,styles)=>{for(const [key,value] of Object.entries(styles))node.style.setProperty(key,value,'important')};
    const clearStyles=(node,keys)=>{for(const key of keys)node.style.removeProperty(key)};
    function layoutCardPreview(){
      if(!workspace.isConnected||cardSlot.hidden){previewObserver?.disconnect();return}
      const wide=workspace.getBoundingClientRect().width>=920;
      // Explicit horizontal, non-wrapping layout: legacy grid rules cannot put the card below.
      applyImportant(workspace,{'display':'flex','flex-flow':'row nowrap','align-items':'flex-start','position':'relative','gap':'14px'});
      applyImportant(section,{'flex':wide?'0 0 min(52%,850px)':'0 0 100%','min-width':'0'});
      if(cardSlot.dataset.kind==='email'){
        // The email is an overlay anchored at the top RIGHT of this workspace,
        // not a flow/grid item. Its height can never add a row under the form.
        const workspaceWidth=workspace.clientWidth;
        const formWidth=section.getBoundingClientRect().width;
        const sideWidth=wide?Math.max(1,workspaceWidth-formWidth-14):Math.min(workspaceWidth,520);
        applyImportant(cardSlot,{'display':'block','position':'absolute','inset':'0 0 auto auto','flex':'none','width':Math.floor(sideWidth)+'px','z-index':'30','min-width':'0','margin':'0'});
        const visibleBottom=Math.min(window.innerHeight,content.getBoundingClientRect().bottom);
        const available=Math.max(180,visibleBottom-workspace.getBoundingClientRect().top-12);
        cardSlot.style.setProperty('max-height',Math.floor(available)+'px','important');
      }else{
        clearStyles(cardSlot,['inset','margin','animation']);
        applyImportant(cardSlot,{'display':'block','position':wide?'relative':'absolute','top':'0','right':'0','flex':wide?'1 1 0':'0 0 auto','width':wide?'auto':'min(94%,520px)','z-index':'20','min-width':'0'});
        cardSlot.style.removeProperty('max-height');
      }
      if(!wide&&cardSlot.dataset.kind!=='email')workspace.style.setProperty('min-height',Math.ceil(Math.max(section.offsetHeight,cardSlot.offsetHeight))+'px','important');
      else workspace.style.removeProperty('min-height');
    }
    function closeCardPreview(restoreFocus=false){
      const previous=activeCardButton;
      if(previous)previous.setAttribute('aria-pressed','false');
      activeCardButton=null;previewObserver?.disconnect();previewObserver=null;previewMotion?.cancel();previewMotion=null;
      cardSlot.replaceChildren();cardSlot.hidden=true;delete cardSlot.dataset.kind;
      workspace.classList.remove('um4-preview-open');
      clearStyles(workspace,['display','flex-flow','align-items','position','gap','min-height']);
      clearStyles(section,['flex','min-width']);
      clearStyles(cardSlot,['display','position','inset','top','right','flex','width','z-index','min-width','max-height','margin','animation']);
      if(list.parentElement!==workspace)workspace.append(list);
      if(restoreFocus&&previous?.isConnected)previous.focus({preventScroll:true});
    }
    function showCardPreview(panel,button){
      const isEmail=panel.classList.contains('invitation-preview');
      const savedTop=content.scrollTop;
      if(activeCardButton)activeCardButton.setAttribute('aria-pressed','false');
      activeCardButton=button;button.setAttribute('aria-pressed','true');
      previewMotion?.cancel();cardSlot.replaceChildren();cardSlot.dataset.kind=isEmail?'email':'card';cardSlot.hidden=false;
      workspace.classList.add('um4-preview-open');
      // Keep the existing account list available outside the horizontal row on the regular dashboard.
      if(list.parentElement===workspace){
        if(getComputedStyle(list).display!=='none')workspace.after(list);
      }
      layoutCardPreview();
      cardSlot.append(panel);cardSlot.scrollTop=0;
      layoutCardPreview();
      if(isEmail)content.scrollTop=savedTop;
      if(!previewObserver&&typeof ResizeObserver==='function'){
        previewObserver=new ResizeObserver(()=>layoutCardPreview());previewObserver.observe(workspace);previewObserver.observe(cardSlot);
      }
      cardSlot.style.removeProperty('animation');
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        if(isEmail){
          // Full-width horizontal motion, from right edge only.
          void cardSlot.offsetWidth;
          cardSlot.style.setProperty('animation','bcEmailSideV6 420ms cubic-bezier(.2,.75,.25,1) both','important');
        }else if(typeof cardSlot.animate==='function'){
          previewMotion=cardSlot.animate([{transform:'translate3d(56px,0,0)',opacity:0},{transform:'translate3d(0,0,0)',opacity:1}],{duration:360,easing:'cubic-bezier(.2,.75,.25,1)'});
        }
      }
    }
    section.append(p('Create a private invitation and digital access pass. The employee sets their own password.'));
    const form=el('form','um4-invite-form');
    const field=(label,type,placeholder)=>{
      const wrap=el('label','um4-field');
      wrap.append(el('span','',label));
      const input=el('input');input.type=type;input.required=true;input.placeholder=placeholder;input.style.width='100%';
      wrap.append(input);form.append(wrap);return input;
    };
    const identity=el('div','um4-form-group');identity.append(el('h4','','Employee identity'));
    const name=field('Full name','text','Full name');
    name.minLength=2;name.maxLength=80;
    const email=field('Email address','email','name@example.com');
    const identityGrid=el('div','um4-form-grid');identityGrid.append(name.parentElement,email.parentElement);identity.append(identityGrid);form.append(identity);

    const uniqueUser=field('Username','text','bc_employee_12345');const usernameField=uniqueUser.parentElement;const usernameRow=el('div','um4-inline-input');usernameRow.append(uniqueUser);usernameField.append(usernameRow);
    uniqueUser.pattern='[a-z][a-z0-9_]{5,31}';
    uniqueUser.maxLength=32;uniqueUser.autocapitalize='off';uniqueUser.spellcheck=false;
    const usernameButton=action('Generate',()=>{
      uniqueUser.value=corporateUsername(name.value);
    },false);
    usernameButton.type='button';usernameRow.append(usernameButton);identityGrid.append(usernameField);

    function codeGenerator(label,count){
      const wrap=el('div','um4-field');
      const caption=el('label','',label);
      const input=el('input');
      input.type='password';input.id='um4-code-'+count;caption.htmlFor=input.id;input.readOnly=true;input.required=true;
      input.autocomplete='off';input.inputMode='numeric';
      input.maxLength=count;input.minLength=count;
      input.placeholder=count+' random digits';input.style.width='100%';
      const buttons=el('div','um4-inline-input um4-code-actions');buttons.append(input);
      const gen=action('Generate',()=>{input.value=corporateRandomDigits(count);},false);
      gen.type='button';
      const reveal=action('Reveal',()=>{
        input.type=input.type==='password'?'text':'password';
        reveal.textContent=input.type==='text'?'Hide':'Reveal';
      },false);
      reveal.type='button';
      const copy=action('Copy',()=>{
        if(input.value)navigator.clipboard?.writeText(input.value).then(()=>{
          copy.textContent='COPIED ✓';
        }).catch(()=>{copy.textContent='SELECT TO COPY';input.type='text';input.select();});
      },false);
      copy.type='button';
      buttons.append(gen,reveal,copy);
      wrap.append(caption,buttons);credentialGrid.append(wrap);
      return input;
    }
    const credentials=el('div','um4-form-group'),credentialGrid=el('div','um4-form-grid');credentials.append(el('h4','','Access credentials'),p('Generate both codes before sending the invitation.'),credentialGrid);form.append(credentials);
    const accessCode=codeGenerator('Access code · 4 digits',4);
    const securityCode=codeGenerator('Security code · 12 digits',12);
    if(pendingReinvite){
      name.value=pendingReinvite.name;
      email.value=pendingReinvite.email;
      uniqueUser.value=corporateUsername(pendingReinvite.name);
      accessCode.value=corporateRandomDigits(4);
      securityCode.value=corporateRandomDigits(12);
      pendingReinvite=null;
    }
    const levelLabel=el('label','um4-field');
    levelLabel.append(el('span','','Clearance'));
    const level=el('select');for(let i=1;i<=6;i++)level.add(new Option('Level '+i,i));
    level.value='1';levelLabel.append(level);identityGrid.append(levelLabel);
    const previewGroup=el('div','um4-form-group');previewGroup.append(el('h4','','Preview & send'));const previewRow=el('div','um4-preview-row'),sendRow=el('div','um4-send-row');previewGroup.append(previewRow,sendRow);form.append(previewGroup);
    const previewInvite=action('PREVIEW INVITATION',()=>{
      showInvitationPreview({name,email,username:uniqueUser,level},panel=>showCardPreview(panel,previewInvite),closeCardPreview);
    });
    previewInvite.type='button';
    previewInvite.textContent='Invitation email';
    previewRow.append(previewInvite);
    const previewCard=action('PREVIEW EMPLOYEE CARD',()=>{
      const preview=el('div','employee-card-inline-preview');
      preview.append(el('h3','','SAMPLE EMPLOYEE CARD · NOT REGISTERED'));
      preview.append(employeeCardView({
        display_name:name.value.trim()||'Sample Employee',
        username:uniqueUser.value.trim()||'bc_sample_48271',
        email:email.value.trim()||'sample@example.com',
        clearance_level:Number(level.value),role:'employee',active:false,
        can_chat:true,password_activated:false
      },true));
      preview.append(action('CLOSE CARD PREVIEW',()=>closeCardPreview(true)));
      showCardPreview(preview,previewCard);
    });
    previewCard.type='button';previewCard.textContent='Employee card';
    previewRow.append(previewCard);
    const previewCodes=action('PREVIEW ACCESS & SECURITY CARD',()=>{
      showSecurityCodeCardPreview({name,username:uniqueUser,level,accessCode,securityCode},panel=>showCardPreview(panel,previewCodes),closeCardPreview);
    });
    previewCodes.type='button';
    previewCodes.textContent='Access & security card';
    previewRow.append(previewCodes);
    for(const button of [previewInvite,previewCard,previewCodes]){button.setAttribute('aria-controls',cardSlot.id);button.setAttribute('aria-pressed','false');}
    const testConnection=action('CHECK CONNECTION — NO EMAIL',null,false);
    testConnection.type='button';
    testConnection.textContent='Check connection';testConnection.title='Check secure connection without sending email';
    sendRow.append(testConnection);
    const submit=action('SEND EMPLOYEE INVITATION',null,false,true);
    submit.type='submit';submit.textContent='Send invitation';
    sendRow.append(submit);
    const feedback=el('p','muted','');
    feedback.setAttribute('role','status');
    feedback.setAttribute('aria-live','polite');
    const inviteReasons={
      verified_level7_owner_required:'Your Level 7 owner verification has expired. Sign in and verify your master codes again.',
      sign_in_required:'Sign in to the corporate network again.',
      username_check_unavailable:'Supabase could not check existing usernames. The invitation was not sent.',
      invite_limit_check_failed:'Supabase could not check the hourly invitation limit.',
      invitation_backend_not_ready:'The secure Supabase invitation backend is not ready.',
      invitation_service_not_configured:'Supabase employee invitation configuration is incomplete.',
      invitation_service_unavailable:'The employee invitation service is unavailable.',
      invalid_employee_credentials:'Check the email, name, username, 4-digit Access Code, and 12-digit Security Code.',
      username_already_used:'This username is already in use. Generate a different one.',
      cannot_invite_owner:'You cannot invite your own owner email as an employee.',
      invitation_failed:'Supabase could not send the invitation. Check Authentication → Email settings.',
      supabase_email_rate_limit:'Supabase has temporarily reached its built-in email sending limit. The employee was not invited. Try again after the quota resets, or configure custom SMTP for larger volumes.',
      employee_email_already_registered:'An Auth user with this email already exists. Check User Management → Profiles before creating another invitation.',
      email_recipient_not_authorized:'Supabase built-in email sending is restricted to authorized recipients. Set up custom SMTP to invite other addresses.',
      registration_not_completed:'The account could not be provisioned; employee access was not activated.',
      hourly_invitation_limit:'The hourly employee invitation limit has been reached.'
    };
    async function inviteOutcome(data,error){
      let detail=data;
      let status=Number(error?.context?.status)||0;
      if(error?.context && typeof error.context.clone==='function'){
        try{
          const raw=await error.context.clone().text();
          if(raw)detail=JSON.parse(raw);
        }catch(_){}
      }
      if(!error && detail?.ok===true)return {ok:true,detail,status};
      const reason=typeof detail?.reason==='string'?detail.reason:'request_error';
      const message=inviteReasons[reason]||(typeof detail?.detail==='string'&&detail.detail)||error?.message||'The request was rejected.';
      return {ok:false,detail,status,reason,message:(status?'HTTP '+status+' — ':'')+message+' ['+reason+']'};
    }
    testConnection.addEventListener('click',async()=>{
      const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;
      if(!api){feedback.textContent='Corporate owner authentication is not available. Please sign in again.';return;}
      testConnection.disabled=true;
      testConnection.textContent='CHECKING SECURE CONNECTION…';
      feedback.textContent='Checking Level 7 authorization, employee database access, and invitation administration. No email will be sent.';
      try{
        const {data,error}=await api.functions.invoke('blackcell-invite-employee',{body:{action:'check'}});
        const result=await inviteOutcome(data,error);
        if(!result.ok){feedback.textContent='Connection check failed: '+result.message;return;}
        if(result.detail?.status!=='backend_ready'){feedback.textContent='Connection check returned an unexpected result. No email was sent.';return;}
        feedback.textContent='✓ CONNECTION VERIFIED — owner authorization, employee database, and Auth administration are reachable. No invitation was sent.';
      }catch(err){
        feedback.textContent='Connection check failed: '+String(err?.message||'Network unavailable');
      }finally{
        testConnection.disabled=false;
        testConnection.textContent='CHECK CONNECTION — NO EMAIL';
      }
    });
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(!name.value.trim()||!email.value.trim())return;
      if(!/^[a-z][a-z0-9_]{5,31}$/.test(uniqueUser.value)){
        feedback.textContent='Generate a valid unique employee username first.';return;
      }
      if(!/^[0-9]{4}$/.test(accessCode.value)||!/^[0-9]{12}$/.test(securityCode.value)){
        feedback.textContent='Generate both codes: 4 digits for Access Code and 12 for Security Code.';return;
      }
      const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;
      if(!api){feedback.textContent='Corporate administrator authentication is unavailable.';return}
      submit.disabled=true;submit.textContent='SENDING INVITATION…';
      feedback.textContent='Requesting a secure employee invitation…';
      try{
        const {data,error}=await api.functions.invoke('blackcell-invite-employee',{
          body:{email:email.value.trim(),display_name:name.value.trim(),clearance_level:Number(level.value),
            username:uniqueUser.value,access_code:accessCode.value,security_code:securityCode.value}
        });
        const outcome=await inviteOutcome(data,error);
        if(!outcome.ok){
          feedback.textContent='Invitation not sent: '+outcome.message;
          return;
        }
        feedback.textContent='Invitation created. Codes are encrypted for automatic delivery in a second email after password activation. Keep a backup until the credential email service is verified.';
        const receipt=el('div','content-block');
        receipt.dataset.blackcellReceipt='true';
        receipt.style.cssText='border:1px solid #648774;border-radius:14px;padding:16px;margin-top:15px';
        receipt.append(el('h3','','EMPLOYEE CREDENTIALS · ADMIN BACKUP'));
        const textReceipt='Blackcell Employee: '+name.value.trim()+
          '\nUsername: '+uniqueUser.value+'\nAccess Code (4 digits): '+accessCode.value+
          '\nSecurity Code (12 digits): '+securityCode.value+
          '\nEmployee activation: https://blackcellcorp.com/employee.html?v=20261220-omega490';
        const pre=el('pre','',textReceipt);
        pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px';
        const copyReceipt=action('COPY CREDENTIALS',()=>{
          navigator.clipboard?.writeText(textReceipt).then(()=>{
            copyReceipt.textContent='COPIED ✓';
          }).catch(()=>{pre.tabIndex=0;pre.focus();});
        },false);
        copyReceipt.type='button';
        const dismiss=action('HIDE CREDENTIALS',()=>{
          receipt.remove();
          accessCode.value='';securityCode.value='';uniqueUser.value='';
        },false);
        dismiss.type='button';
        receipt.append(pre,copyReceipt,dismiss);
        feedback.after(receipt);
        closeCardPreview();
        name.value='';email.value='';accessCode.value='';securityCode.value='';uniqueUser.value='';
        void displayCorporateAccounts(list);
      }catch(err){feedback.textContent='Invitation not sent: '+String(err?.message||'Check the network and email service.')}
      finally{submit.disabled=false;submit.textContent='SEND EMPLOYEE INVITATION';}
    });
    section.append(form,feedback);
    section.classList.add('um2-invite-panel','um4-invite-panel');
    const list=block('Approved & Invited Accounts');
    list.classList.add('um2-account-panel');
    list.append(p('Loading corporate accounts…'));
    const workspace=el('div','um2-workspace um3-invitation-workspace');workspace.append(section,cardSlot,list);
    content.append(workspace);
    void displayCorporateAccounts(list);
  }else if(activeTab==='profiles'){
    void employeeProfiles();
  }else if(activeTab==='roles'){
    const section=block('Security Clearance Levels');
    section.append(p('Level 0 — REDLINE ONLY: the employee can access BLACKCELL REDLINE but no other BLACKCELL apps. Levels 1–6 retain their standard permissions. Level 7 is reserved for the corporate owner. Clearance changes are verified by the server.'));
    content.append(section);
    void loadClearanceLevels(section);
  }else{
    const section=block('Employee Access Permissions');
    section.append(p('Enable or disable employee chat and corporate access. Divisions remain separately protected; these controls do not grant NEXUS or MansArmedForces permissions.'));
    content.append(section);
    void displayEmployeeAccess(section);
  }
}
async function displayCorporateAccounts(container){
  const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;
  if(!api)return;
  try{
    const {data,error}=await api.rpc('corp_admin_members');
    if(!container.isConnected)return;
    if(error||data?.ok!==true||!Array.isArray(data.members)){
      container.append(p('Accounts could not be loaded. Please verify your Level 7 session.'));return;
    }
    container.replaceChildren(el('h3','','Approved & Invited Accounts'));
    for(const member of data.members){
      const right=member.role==='owner'?'LEVEL 7 · OWNER':
        (member.active?(member.password_activated?'ACTIVE':'INVITED · PASSWORD PENDING'):'DISABLED');
      const view=el('div','employee-profile-actions');
      view.append(el('span','mock-state',right),
        action('VIEW PROFILE',()=>showEmployeeProfile(member)));
      if(member.role==='employee'){
        const deleteAction=action('DELETE PROFILE',()=>confirmEmployeeDelete(member,'accounts'));
        deleteAction.classList.add('delete-employee-button');
        view.append(deleteAction);
      }
      container.append(row(member.display_name||'Employee',
        (member.email||'')+' · '+(member.username||'No username')+' · Level '+member.clearance_level,view));
    }
  }catch(_){if(container.isConnected)container.append(p('Unable to load accounts.'))}
}
function permissionSwitch(labelText,checked){
 const label=el('label','um3-switch-label'),input=el('input','um3-switch-input');input.type='checkbox';input.setAttribute('role','switch');input.checked=checked===true;
 label.append(el('span','um3-switch-label-text',labelText),input,el('span','um3-switch-track'));label.lastElementChild.setAttribute('aria-hidden','true');return {label,input}
}
async function displayEmployeeAccess(container){
  const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;
  if(!api)return;
  const status=el('p','muted','Loading employee permissions…');container.append(status);
  try{
    const {data,error}=await api.rpc('corp_admin_members');
    if(!container.isConnected)return;
    if(error||data?.ok!==true||!Array.isArray(data.members)){
      status.textContent='Unable to verify permissions.';return;
    }
    status.remove();
    const employees=data.members.filter(m=>m.role!=='owner');
    if(!employees.length){container.append(p('No employee accounts yet. Start from the Accounts tab.'));return;}
    container.classList.add('um3-access-list');
    for(const member of employees){
      const section=el('div','um3-access-row'),identity=el('div','um3-access-identity'),copy=el('div','um3-access-copy');
      const avatar=el('span','um3-avatar',String(member.display_name||'BC').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase());
      copy.append(el('strong','',member.display_name||'Employee'),el('small','',member.email||''));identity.append(avatar,copy);section.append(identity);
      const controls=el('div','um3-access-controls');
      const enabled=permissionSwitch('Account enabled',member.active),chat=permissionSwitch('Employee Chat',member.can_chat);
      controls.append(enabled.label,chat.label);
      const save=action('SAVE PERMISSIONS',async()=>{
        save.disabled=true;enabled.input.disabled=chat.input.disabled=true;save.textContent='SAVING…';
        try{
          const {data:updated,error:updateError}=await api.rpc('corp_admin_update_employee',{
            p_user_id:member.user_id,p_level:member.clearance_level,
            p_can_chat:chat.input.checked,p_active:enabled.input.checked
          });
          save.textContent=updateError||updated?.ok!==true?'NOT SAVED':'SAVED ✓';
        }catch(_){save.textContent='NOT SAVED'}
        finally{save.disabled=false;enabled.input.disabled=chat.input.disabled=false}
      },false,true);
      save.classList.add('um3-access-save');for(const input of [enabled.input,chat.input])input.addEventListener('change',()=>{save.textContent='SAVE PERMISSIONS'});
      controls.append(save);section.append(controls);container.append(section);
    }
  }catch(_){status.textContent='Could not load employee access permissions.'}
}
async function loadClearanceLevels(container){
  const api=window.BLACKCELL_CORPORATE_ADMIN_API?.client;
  const status=el('p','muted','Loading approved corporate members…');
  container.append(status);
  if(!api){status.textContent='Corporate session is unavailable.';return}
  try{
    const {data,error}=await api.rpc('corp_list_clearance');
    if(!container.isConnected)return;
    if(error||data?.ok!==true||!Array.isArray(data.members)){
      status.textContent='Could not verify administrator clearance. No changes are allowed.';
      return;
    }
    status.remove();
    if(!data.members.length){
      container.append(p('No approved accounts were found.'));
      return;
    }
    container.classList.add('um3-clearance-list');
    for(const member of data.members){
      const entry=el('div','um3-clearance-row');
      const identity=el('div','um3-access-identity'),details=el('div','um3-access-copy');
      const avatar=el('span','um3-avatar',String(member.display_name||'BC').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase());
      details.append(el('b','',member.display_name||'Corporate Member'),
        el('small','',String(member.role||'employee').toUpperCase()+
          ' · Current Level '+String(member.clearance_level)+(Number(member.clearance_level)===0?' · REDLINE ONLY':'')));
      identity.append(avatar,details);entry.append(identity);
      if(member.role==='owner'){
        entry.append(el('span','um3-owner-clearance','Level 7 · Owner'));
      }else{
        const controls=el('div','um3-clearance-controls');
        const dropdown=el('select','um3-clearance-select');
        dropdown.setAttribute('aria-label','Clearance level for '+(member.display_name||'employee'));
        dropdown.add(new Option('Level 0 — REDLINE ONLY','0'));
        for(let level=1;level<=6;level++){
          const option=new Option('Level '+level,String(level));
          dropdown.add(option);
        }
        dropdown.value=String(member.clearance_level);
        const feedback=el('span','um3-clearance-status','');feedback.setAttribute('role','status');
        dropdown.addEventListener('change',async()=>{
          const next=Number(dropdown.value),previous=Number(member.clearance_level);
          if(dropdown.disabled||next===previous||!Number.isInteger(next)||next<0||next>6)return;
           if(next===0&&!window.confirm('Assign LEVEL 0 — REDLINE ONLY to '+(member.display_name||'this employee')+'? This blocks all other BLACKCELL applications.')){dropdown.value=String(previous);return;}
          dropdown.disabled=true;entry.setAttribute('aria-busy','true');feedback.dataset.state='saving';feedback.textContent='Saving…';
          try{
            const {data:changed,error:changeError}=await api.rpc('corp_set_clearance_level',{p_user_id:member.user_id,p_level:next});
            if(changeError||changed?.ok!==true)throw Error('Not confirmed');
            member.clearance_level=next;feedback.dataset.state='saved';feedback.textContent=next===0?'Level 0 · REDLINE ONLY saved ✓':'Saved ✓';
          }catch(_){
            feedback.dataset.state='error';feedback.textContent='Not confirmed';
            try{const {data:fresh,error}=await api.rpc('corp_list_clearance');const actual=fresh?.members?.find(m=>m.user_id===member.user_id);
              if(error||fresh?.ok!==true||!actual||!Number.isInteger(Number(actual.clearance_level))||Number(actual.clearance_level)<0||Number(actual.clearance_level)>6)throw Error('Unavailable');
              member.clearance_level=Number(actual.clearance_level);feedback.textContent=member.clearance_level===next?'Saved ✓':'Not saved';feedback.dataset.state=member.clearance_level===next?'saved':'error';
            }catch(_){feedback.textContent='Refresh to verify';dropdown.value=String(previous);entry.removeAttribute('aria-busy');return}
          }
          dropdown.value=String(member.clearance_level);details.querySelector('small').textContent=String(member.role).toUpperCase()+' · Current Level '+member.clearance_level+(Number(member.clearance_level)===0?' · REDLINE ONLY':'');
          dropdown.disabled=false;entry.removeAttribute('aria-busy');
        });
        controls.append(dropdown,feedback);
        entry.append(controls);
      }
      container.append(entry);
    }
  }catch(_){if(container.isConnected)status.textContent='Clearance levels could not be loaded.'}
}

/* Corporate operations. All privileged functions below execute with an owner-
   validated Supabase session. No admin-side changes rely on client-only role flags. */
const defaultCorpPreferences=Object.freeze({theme:'glass',animations:true,notifications:true,confirm_actions:true});
let corporatePreferences={...defaultCorpPreferences};
function corporateApi(){return window.BLACKCELL_CORPORATE_ADMIN_API?.client||null;}
async function corporateRpc(name,params={}){
  const client=corporateApi();
  if(!client)throw new Error('Administrator session not available. Sign in with your Level 7 account.');
  const {data,error}=await client.rpc(name,params);
  if(error)throw new Error(error.message||'Secure operation failed');
  if(!data||data.ok!==true)throw new Error(data?.reason==='owner_verification_required'?
    'Level 7 owner verification has expired. Please sign in again.':data?.reason||'Secure operation was not accepted.');
  return data;
}
function corpDate(value){
  if(!value)return 'Not recorded';
  const d=new Date(value);
  return Number.isNaN(d.getTime())?'Not recorded':d.toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
}
function corpStatus(container,text,error=false){
  container.textContent=text;
  container.setAttribute('role','status');
  container.classList.toggle('corp-error',error);
}
function corpDownload(filename,obj){
  const bytes=new Blob([JSON.stringify(obj,null,2)],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(bytes),link=document.createElement('a');
  link.href=url;link.download=filename;link.style.display='none';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function applyCorporatePreferences(value){
  corporatePreferences={...defaultCorpPreferences,...value};
  const theme=corporatePreferences.theme;
  document.body.dataset.appearance=['glass','black','silver'].includes(theme)?theme:'glass';
  document.body.classList.toggle('corp-motion-reduced',!corporatePreferences.animations);
  const icon=document.querySelector('.header-end [data-open="notifications"]');
  if(icon)icon.hidden=!corporatePreferences.notifications;
}
async function loadCorporatePreferences(){
  try{
    const data=await corporateRpc('corp_admin_console_preferences',{p_action:'get'});
    applyCorporatePreferences(data.preferences);
  }catch(_){ /* owner authorization will block in other workflows */ }
}
function corporatePanel(title,intro){
  const shell=el('section','content-block corp-live-panel');
  shell.append(el('div','corp-panel-overline','BLACKCELL / OWNER OPERATIONS'),
    el('h3','',title),p(intro));
  content.append(shell);return shell;
}
function security(){
  if(activeTab==='overview'){
    const shell=corporatePanel('Corporate Security Overview','Live verification, employee status, and identity activity from the secured corporate database.');
    const result=el('div','corp-live-result');result.append(p('Loading corporate security information…'));shell.append(result);
    const control=el('div','actions');
    control.append(action('⟳ REFRESH SECURITY CHECK',()=>{activeTab='overview';render();}));
    shell.append(control);
    void (async()=>{
      try{
        const info=await corporateRpc('corp_admin_security_overview');
        if(!result.isConnected||activeModal!=='security')return;
        result.replaceChildren();
        const g=grid();
        [['Owner verified',info.owner_verified?'YES':'NO'],
         ['Owner sessions',String(info.owner_sessions?.length||0)],
         ['Active employees',String(info.active_employees??0)],
         ['Employee sessions',String(info.active_employee_verifications??0)],
         ['Failed master-code attempts',String(info.master_code_failed_attempts??0)],
         ['Disabled employees',String(info.disabled_employees??0)]].forEach(x=>g.append(card(...x)));
        result.append(g);
        const notes=block('Verification details');
        notes.append(row('Master code lock','Applies only if the existing gateway has enforced a lock',
          info.owner_master_code_locked_until&&new Date(info.owner_master_code_locked_until)>new Date()?
          'LOCKED UNTIL '+corpDate(info.owner_master_code_locked_until):'NO ACTIVE LOCK'));
        notes.append(row('Security read time','Supabase database time',corpDate(info.read_at)));
        result.append(notes);
        if(info.master_code_failed_attempts>0)
          result.append(note('Master-code failure count is cumulative in the current gateway record, not a count of unique login events.'));
      }catch(err){if(result.isConnected)result.replaceChildren(note('Security check unavailable: '+String(err.message||err)));}
    })();
  }else if(activeTab==='sessions'){
    const shell=corporatePanel('Corporate Verification Sessions',
      'Review Level 7 owner verification sessions. Revoke other corporate verification grants without deleting user accounts.');
    const result=el('div');result.append(p('Loading secure session list…'));shell.append(result);
    void (async()=>{
      try{
        const data=await corporateRpc('corp_admin_security_overview');
        if(!result.isConnected||activeModal!=='security')return;
        result.replaceChildren();
        const sessions=data.owner_sessions||[];
        if(!sessions.length)result.append(note('No unexpired corporate verification grants found.'));
        for(const item of sessions){
          result.append(row(item.current?'Current owner session':'Another owner session',
            'Verified '+corpDate(item.verified_at),
            item.current?'THIS DEVICE':'Expires '+corpDate(item.expires_at)));
        }
        const feedback=el('p','muted','');feedback.setAttribute('role','status');
        const actions=el('div','actions');
        const revoke=action('REVOKE OTHER CORPORATE SESSIONS',async()=>{
          if(!confirm('Revoke all other Level 7 corporate verification grants? Those sessions will need to reverify. This does not revoke Supabase Auth tokens or sessions in other applications.'))return;
          revoke.disabled=true;corpStatus(feedback,'Revoking other corporate verification grants…');
          try{
            const response=await corporateRpc('corp_admin_revoke_other_verified_sessions');
            corpStatus(feedback,'Revoked '+response.revoked+' other corporate verification grant(s). Your current session remains active.');
            setTimeout(()=>{if(activeModal==='security'&&activeTab==='sessions')render()},1000);
          }catch(err){corpStatus(feedback,String(err.message||err),true);revoke.disabled=false;}
        });
        actions.append(revoke);result.append(actions,feedback);
        result.append(note('This action revokes corporate code verification grants only. It does not log users out of NEXUS, Supabase Auth, or other independent applications.'));
      }catch(err){if(result.isConnected)result.replaceChildren(note('Unable to inspect verified sessions: '+String(err.message||err)));}
    })();
  }else{
    const shell=corporatePanel('Security Notifications & Controls','Only configured capabilities are available. Server alerts are not silently enabled by a cosmetic switch.');
    const status=el('p','muted','Loading your preferences…');shell.append(status);
    const goto=action('OPEN CONFIGURED PREFERENCES',()=>{activeModal='settings';activeTab='preferences';render()});
    shell.append(goto);
    shell.append(note('Live checks and recorded security events are available. Automatic new-device email/SMS alerts require a separate server-side notification pipeline and are not enabled here.'));
    void loadCorporatePreferences().then(()=>{if(status.isConnected)status.textContent='Saved Administration preferences loaded. You can change them in System Settings.'});
  }
}
function settings(){
  if(activeTab==='general'){
    const shell=corporatePanel('Corporate Identity','Verified account details and the connected corporate application—not an editable fake profile.');
    const body=el('div');body.append(p('Loading administrator account…'));shell.append(body);
    void (async()=>{
      try{
        const client=corporateApi();
        if(!client)throw new Error('Administrator session unavailable');
        const {data,error}=await client.auth.getUser();
        if(error||!data?.user)throw new Error('Account authentication failed');
        const members=await corporateRpc('corp_admin_members');
        if(!body.isConnected||activeModal!=='settings')return;
        const owner=members.members?.find(m=>m.user_id===data.user.id);
        body.replaceChildren();
        body.append(row('Corporation','Official network name','BLACKCELL CORPORATION'),
          row('Owner name','From the secured personnel directory',owner?.display_name||'Verified owner'),
          row('Administrator email','Supabase Authentication',data.user.email||'Not available'),
          row('Clearance','Server-enforced permissions','LEVEL 7 / OWNER'));
      }catch(err){if(body.isConnected)body.replaceChildren(note('Identity unavailable: '+String(err.message||err)));}
    })();
  }else if(activeTab==='appearance'||activeTab==='preferences'){
    const shell=corporatePanel(activeTab==='appearance'?'Appearance & Layout':'Administration Preferences',
      'Saved to your Level 7 owner profile in Supabase. These controls affect this Administration interface, not other BLACKCELL applications.');
    const form=el('form','corp-settings-form');
    const theme=el('label','field','ADMINISTRATION THEME');
    const chooser=select([['glass','Ultra-Dark Apple Glass'],['black','Pure Black'],['silver','Charcoal & Silver']],corporatePreferences.theme,()=>{});
    theme.append(chooser);form.append(theme);
    function toggle(title,description,key){
      const label=el('label','corp-pref-toggle'),copy=el('div');
      copy.append(el('b','',title),el('small','',description));
      const input=el('input');input.type='checkbox';input.checked=!!corporatePreferences[key];
      label.append(copy,input);form.append(label);return input;
    }
    const animation=toggle('Interface animations','Control dashboard motion and transitions','animations');
    const notifications=toggle('Show notification shortcut','Show or hide the Administration notification icon','notifications');
    const confirmActions=toggle('Confirm routine actions','Ask before creating configuration snapshots','confirm_actions');
    const feedback=el('p','muted','');
    const save=action('SAVE ADMINISTRATION SETTINGS',null,false,true);save.type='submit';
    form.append(save,feedback);shell.append(form);
    form.addEventListener('submit',async event=>{
      event.preventDefault();save.disabled=true;corpStatus(feedback,'Saving settings securely…');
      const updated={theme:chooser.value,animations:animation.checked,notifications:notifications.checked,confirm_actions:confirmActions.checked};
      try{
        const resp=await corporateRpc('corp_admin_console_preferences',{p_action:'set',p_value:updated});
        applyCorporatePreferences(resp.preferences);
        corpStatus(feedback,'Settings saved to your verified owner profile.');
      }catch(err){corpStatus(feedback,'Save failed: '+String(err.message||err),true)}
      finally{save.disabled=false}
    });
    void (async()=>{try{
      const result=await corporateRpc('corp_admin_console_preferences',{p_action:'get'});
      if(!form.isConnected)return;
      applyCorporatePreferences(result.preferences);
      chooser.value=corporatePreferences.theme;animation.checked=corporatePreferences.animations;
      notifications.checked=corporatePreferences.notifications;
      confirmActions.checked=corporatePreferences.confirm_actions;
    }catch(err){if(feedback.isConnected)corpStatus(feedback,'Settings could not be loaded: '+String(err.message||err),true)}})();
  }else{
    const shell=corporatePanel('Corporate Divisions','Direct links to connected BLACKCELL applications. Access continues to require each application’s own permissions.');
    for(const item of systems.filter(x=>['nexus','maf','corporate'].includes(x.id))){
      const link=el('a','btn outline','OPEN '+item.name.toUpperCase()+'  ↗');
      link.href=item.href||'dashboard.html?v=20261220-omega490';
      link.rel='noopener noreferrer';link.target='_blank';
      shell.append(row(item.name,item.desc,link));
    }
  }
}
function logRows(container,events,query='',category='all',range='all'){
  container.replaceChildren();
  const now=Date.now(),periodMs={day:86400000,week:604800000,month:2592000000}[range]||0;
  const rows=events.filter(e=>(category==='all'||e.category===category)
    &&(!query||[e.name,e.description,e.source].join(' ').toLowerCase().includes(query.toLowerCase()))
    &&(!periodMs||now-new Date(e.at).getTime()<=periodMs));
  container.append(el('p','muted',rows.length+' recorded event(s) match these filters.'));
  if(!rows.length){container.append(el('div','empty-state','No recorded events for these filters.'));return rows;}
  rows.forEach(e=>{
    const item=el('div','corp-activity-row');
    item.append(el('span','corp-event-kind',String(e.category||'EVENT').toUpperCase()));
    const body=el('div');
    body.append(el('strong','',String(e.description||e.name)),el('small','',corpDate(e.at)+' · '+String(e.source||'database record')));
    item.append(body);container.append(item);
  });
  return rows;
}
function logs(){
  const shell=corporatePanel('Recorded Corporate Activity',
    'Actual events from owner verification sessions, employee invitations, account activation, and logged administrator actions. Not fabricated sample events.');
  const toolbar=el('div','corp-log-toolbar');
  const search=el('input');search.type='search';search.placeholder='Search recorded activity…';search.setAttribute('aria-label','Search recorded events');
  const category=select([['all','All categories'],['security','Security'],['access','Employee access'],['admin','Administration']],'all',()=>{});
  const range=select([['all','All available'],['day','Past 24 hours'],['week','Past 7 days'],['month','Past 30 days']],'all',()=>{});
  toolbar.append(search,category,range);shell.append(toolbar);
  const result=el('div','corp-activity');result.append(p('Loading recorded corporate events…'));shell.append(result);
  const actions=el('div','actions'),feedback=el('p','muted','');
  const refresh=action('⟳ REFRESH ACTIVITY',()=>{render()});
  const exportButton=action('EXPORT FILTERED EVENTS',()=>{},true);
  actions.append(refresh,exportButton);shell.append(actions,feedback);
  void (async()=>{
    try{
      const response=await corporateRpc('corp_admin_console_activity',{p_limit:200});
      if(!result.isConnected||activeModal!=='logs')return;
      const events=response.items||[];
      const draw=()=>logRows(result,events,search.value,category.value,range.value);
      search.addEventListener('input',draw);category.addEventListener('change',draw);range.addEventListener('change',draw);
      exportButton.disabled=false;
      exportButton.addEventListener('click',()=>{
        const filtered=draw();
        corpDownload('blackcell-admin-activity-'+new Date().toISOString().slice(0,10)+'.json',
          {type:'blackcell-administration-event-export',exported_at:new Date().toISOString(),source:'verified corporate database',events:filtered});
        corpStatus(feedback,filtered.length+' recorded event(s) exported as JSON.');
      });
      draw();
      shell.append(note('Coverage is limited to recorded event sources. This is not a complete log of every HTTP request, network packet, failed login, or action in an independent division.'));
    }catch(err){if(result.isConnected)result.replaceChildren(note('Activity unavailable: '+String(err.message||err)));}
  })();
}
function backups(){
  if(activeTab==='overview'){
    const shell=corporatePanel('Configuration Snapshot Center',
      'Create a checksummed snapshot of owner UI preferences and personnel totals, saved in Supabase. This is NOT a full database, employee credential, or media backup.');
    const stats=el('div');stats.append(p('Loading snapshot status…'));shell.append(stats);
    const label=el('label','field','SNAPSHOT NAME'),input=el('input');input.type='text';input.maxLength=75;input.placeholder='e.g. Before settings changes';
    label.append(input);shell.append(label);
    const feedback=el('p','muted','');
    const actions=el('div','actions');
    const create=action('CREATE VERIFIED CONFIGURATION SNAPSHOT',async()=>{
      if(corporatePreferences.confirm_actions&&!confirm('Save a configuration snapshot to the secured database? This captures only owner interface preferences and aggregate personnel counts.'))return;
      create.disabled=true;corpStatus(feedback,'Creating checksum-verified snapshot…');
      try{
        const v=await corporateRpc('corp_admin_config_snapshot',{p_action:'create',p_title:input.value.trim()||'Manual configuration snapshot'});
        corpStatus(feedback,'Snapshot saved: '+v.title+' · SHA-256 '+v.checksum.slice(0,18)+'…');
        input.value='';
        void drawStats();
      }catch(err){corpStatus(feedback,'Snapshot not saved: '+String(err.message||err),true)}
      finally{create.disabled=false}
    },false,true);
    actions.append(create,action('OPEN SNAPSHOT HISTORY',()=>{activeTab='history';render()}));
    shell.append(actions,feedback,note('Snapshots restore only the owner Administration preferences. They do not restore users, passwords, Supabase database tables, Bunny files, chats or NEXUS records.'));
    async function drawStats(){
      try{
        const r=await corporateRpc('corp_admin_config_snapshot',{p_action:'list'});
        if(!stats.isConnected)return;
        stats.replaceChildren();
        const g=grid();g.append(card('Saved snapshots',String(r.items.length)),card('Most recent',r.items.length?corpDate(r.items[0].created_at):'None yet'));stats.append(g);
      }catch(err){if(stats.isConnected)stats.replaceChildren(note('Snapshot records unavailable: '+String(err.message||err)));}
    }
    void drawStats();
  }else if(activeTab==='history'){
    const shell=corporatePanel('Configuration Snapshot History','Review, download, verify, restore owner preferences, or delete individual snapshots. Every operation is owner-authorized.');
    const result=el('div');result.append(p('Loading saved snapshots…'));shell.append(result);
    const footer=el('p','muted','');shell.append(footer);
    void (async()=>{
      try{
        const r=await corporateRpc('corp_admin_config_snapshot',{p_action:'list'});
        if(!result.isConnected||activeModal!=='backups')return;
        result.replaceChildren();
        if(!r.items.length){result.append(note('No configuration snapshots exist. Create one in Overview.'));return;}
        for(const record of r.items){
          const item=el('div','corp-backup-record'),heading=el('div');
          heading.append(el('strong','',record.title),el('small','',corpDate(record.created_at)+' · SHA-256 '+record.checksum.slice(0,15)+'…'));
          item.append(heading);
          const buttons=el('div','corp-backup-actions');
          const inspect=action('VERIFY & VIEW',async()=>{
            try{
              const v=await corporateRpc('corp_admin_config_snapshot',{p_action:'get',p_id:record.id});
              const pre=el('pre','corp-json-view',JSON.stringify(v.payload,null,2));
              item.querySelector('.corp-json-view')?.remove();item.append(pre);
              corpStatus(footer,'Checksum verified by the secure database for '+v.title+'.');
            }catch(err){corpStatus(footer,'Unable to verify: '+String(err.message||err),true)}
          });
          const download=action('DOWNLOAD',async()=>{
            try{
              const v=await corporateRpc('corp_admin_config_snapshot',{p_action:'get',p_id:record.id});
              corpDownload('blackcell-config-'+record.id.slice(0,8)+'.json',
                {title:v.title,checksum:v.checksum,checksum_verified:v.checksum_verified,payload:v.payload});
              corpStatus(footer,'Verified snapshot exported. Store it securely.');
            }catch(err){corpStatus(footer,'Export failed: '+String(err.message||err),true)}
          });
          const restore=action('RESTORE UI SETTINGS',async()=>{
            if(!confirm('Restore Administration appearance and preference settings from this snapshot? Employee accounts, chat, databases and storage will NOT be restored or modified.'))return;
            try{
              const v=await corporateRpc('corp_admin_config_snapshot',{p_action:'restore_preferences',p_id:record.id});
              applyCorporatePreferences(v.preferences);
              corpStatus(footer,'Owner Administration preferences restored. Other systems were not modified.');
            }catch(err){corpStatus(footer,'Restore rejected: '+String(err.message||err),true)}
          });
          const erase=action('DELETE',async()=>{
            if(!confirm('Permanently delete this single configuration snapshot?'))return;
            try{await corporateRpc('corp_admin_config_snapshot',{p_action:'delete',p_id:record.id});
              item.remove();corpStatus(footer,'Snapshot deleted.');}
            catch(err){corpStatus(footer,'Delete failed: '+String(err.message||err),true)}
          });
          erase.classList.add('delete-employee-button');
          buttons.append(inspect,download,restore,erase);item.append(buttons);result.append(item);
        }
      }catch(err){if(result.isConnected)result.replaceChildren(note('Unable to load saved snapshots: '+String(err.message||err)));}
    })();
  }else{
    const shell=corporatePanel('Recovery Scope & Limitations',
      'Only configuration snapshots are supported here. Full storage/database disaster recovery remains a separate infrastructure project.');
    shell.append(row('Administration preferences','Create, inspect and restore from checksummed snapshots','AVAILABLE'),
      row('Personnel identity recovery','Requires secured Auth and database backups','NOT CONFIGURED'),
      row('NEXUS data recovery','Requires verified full database and storage backups','NOT CONFIGURED'),
      row('Bunny Storage recovery','Requires independent protected file replication','NOT CONFIGURED'),
      note('Scheduled off-site backups, complete restore testing, and point-in-time recovery cannot be activated from this interface until the relevant backend systems are configured.'));
  }
}
function systemResults(container){
  container.replaceChildren();
  const data=systems.filter(x=>[x.name,x.kind,x.provider].join(' ').toLowerCase().includes(searchTerm.toLowerCase()));
  container.append(p(data.length+' configured corporate service entries.'));
  if(!data.length)container.append(el('div','empty-state','No matching services.'));
  const health=window.BLACKCELL_HEALTH?.snapshot?.()||[];
  const map={nexus:'database',maf:'web',gunner:'ai',corporate:'web'};
  data.forEach(item=>{
    const svc=health.find(v=>v.id===map[item.id]),label=svc?.state||'unknown';
    const section=el('div','corp-service-entry'),left=el('div');
    left.append(el('strong','',item.name),el('small','',item.kind+' · '+item.provider));
    const right=el('div','corp-service-actions');
    const stateLabel=el('span','corp-service-status',label==='online'?'● RESPONDING':label==='attention'?'● REVIEW':label==='offline'?'● UNREACHABLE':'● NOT VERIFIED');
    stateLabel.dataset.state=label;right.append(stateLabel);
    if(item.href){const link=el('a','btn outline','OPEN ↗');link.href=item.href;link.rel='noopener noreferrer';link.target='_blank';right.append(link)}
    section.append(left,right);container.append(section);
  });
  container.append(note('A successful network check does not prove that every feature in an application is healthy. Independent service checks have their own coverage.'));
}
function corporateSystems(){
  if(activeTab==='infrastructure'||activeTab==='monitoring'){
    const shell=corporatePanel(activeTab==='monitoring'?'Manual System Diagnostics':'Connected Infrastructure',
      'Manual infrastructure checks now have their own secured full-page workspace.');
    const link=el('a','btn primary full','OPEN DEDICATED DIAGNOSTICS PAGE ↗');
    link.href='corporate-diagnostics.html?v=20261220-omega490';shell.append(link);
    shell.append(note('Run the individual website, database, authentication, Edge Function, and storage checks there. External services without authenticated health endpoints remain unmonitored.'));
    return;
  }
  const shell=corporatePanel('Corporate Application Directory',
    'Launch configured divisions or open the separate diagnostics workspace.');
  const bar=el('label','field','SEARCH SERVICES'),q=el('input');
  q.type='search';q.placeholder='Search connected systems…';q.value=searchTerm;
  bar.append(q);shell.append(bar);
  const list=el('div');shell.append(list);
  q.addEventListener('input',()=>{searchTerm=q.value;systemResults(list)});
  systemResults(list);
  const link=el('a','btn primary full','OPEN SYSTEM DIAGNOSTICS ↗');
  link.href='corporate-diagnostics.html?v=20261220-omega490';
  shell.append(link);
}
function division(){let nexus=activeModal==='nexus',name=names[activeModal];let b=block('Division Overview');b.append(p(nexus?'Private management operations, records, communications and financial systems.':'Photo collections, review workflows, album organization, and AI-related projects.'));let g=grid();(nexus?[['Records','Profiles and activity'],['Communications','Messaging and analysis'],['Financial','Budget and transactions'],['System Health','Not connected']]:[['Uniforms','Photo library and albums'],['Collections','Inmate and media collections'],['Gunner AI','Separate AI project'],['System Health','Not connected']]).forEach(x=>{let c=card(x[0],x[1]);g.append(c)});b.append(g);content.append(b);let a=el('a','btn primary full',`Open ${name} Website ↗`);a.href=nexus?'https://www.blackcellcorp.com':'blackcell-os.html?v=20261220-omega490';a.target='_blank';a.rel='noopener noreferrer';content.append(a,note('This opens the independent website. Existing authentication, permissions, and policies still apply. Corporate preview access does not sign you in.'));}

function notifications(){
  const shell=corporatePanel('Recent Administrative Notifications',
    'Recent recorded security, personnel, and settings events. This is an in-app activity view, not push or email delivery.');
  const body=el('div');body.append(p('Loading activity…'));shell.append(body);
  const refresh=action('REFRESH NOTIFICATIONS',()=>{render()});
  shell.append(refresh);
  void (async()=>{
    try{
      const response=await corporateRpc('corp_admin_console_activity',{p_limit:20});
      if(!body.isConnected||activeModal!=='notifications')return;
      const events=response.items||[];body.replaceChildren();
      if(!events.length){body.append(note('No recorded activity found yet.'));return;}
      for(const item of events.slice(0,15))
        body.append(row(item.description||item.name,item.category?.toUpperCase()||'ACTIVITY',corpDate(item.at)));
      shell.append(action('OPEN ALL ACTIVITY LOGS',()=>{activeModal='logs';activeTab='all';render()}));
    }catch(err){if(body.isConnected)body.replaceChildren(note('Notifications could not be loaded: '+String(err.message||err)));}
  })();
}
function account(){
  const shell=corporatePanel('Verified Administrator Identity','The currently signed-in corporate administrator and authorized session.');
  const body=el('div');body.append(p('Verifying owner identity…'));shell.append(body);
  void (async()=>{
    try{
      const client=corporateApi();
      if(!client)throw new Error('Corporate client unavailable');
      const {data,error}=await client.auth.getUser();
      if(error||!data.user)throw new Error('Your login is not available.');
      const owner=await corporateRpc('corp_admin_security_overview');
      if(!body.isConnected||activeModal!=='account')return;
      body.replaceChildren();
      body.append(row('Account email','Verified Supabase authentication',data.user.email||'Not available'),
        row('Administrative clearance','Protected by database owner verification',owner.owner_verified?'LEVEL 7 / OWNER':'NOT VERIFIED'),
        row('Current corporate session','Verification is required to access Administration',
          owner.owner_sessions?.some(v=>v.current)?'ACTIVE':'NOT VERIFIED'),
        row('Recent owner sessions','Unexpired corporate verification grants',
          String(owner.owner_sessions?.length||0)));
      body.append(action('REVIEW MY SECURITY SESSIONS',()=>{activeModal='security';activeTab='sessions';render()}));
    }catch(err){if(body.isConnected)body.replaceChildren(note('Account could not be verified: '+String(err.message||err)));}
  })();
}
function signout(){
  const shell=corporatePanel('Corporate Portal Sign Out',
    'End this browser’s corporate verification and Supabase session. Other devices and independent applications are not affected.');
  const feedback=el('p','muted','');shell.append(feedback);
  shell.append(action('CANCEL',close));
  const leave=action('SIGN OUT THIS BROWSER',async()=>{
    leave.disabled=true;corpStatus(feedback,'Signing out this corporate session…');
    try{
      const client=corporateApi();
      if(client){
        await client.rpc('corp_end_session');
        await client.auth.signOut({scope:'local'});
      }
      location.replace('login.html?v=20261220-omega490');
    }catch(err){corpStatus(feedback,'Sign out failed. You may need to close this browser: '+String(err.message||err),true);leave.disabled=false;}
  },false,true);
  shell.append(leave);
}
function restricted(){content.append(note('Service identifiers are placeholders. A production operator would require server-side authorization before service details could be unlocked.'),action('Verify & Unlock — Not Connected',null,true));}
const openDrawer=()=>{$('drawer').classList.add('open');$('drawer').setAttribute('aria-hidden','false');$('drawerShade').hidden=false;$('menuButton').setAttribute('aria-expanded','true');};
const closeDrawer=()=>{$('drawer').classList.remove('open');$('drawer').setAttribute('aria-hidden','true');$('drawerShade').hidden=true;$('menuButton').setAttribute('aria-expanded','false');};
$('menuButton').addEventListener('click',openDrawer);$('closeDrawer').addEventListener('click',closeDrawer);$('drawerShade').addEventListener('click',closeDrawer);$('navHome').addEventListener('click',()=>{closeDrawer();scrollTo({top:0,behavior:'smooth'})});$('closeModal').addEventListener('click',close);modal.addEventListener('click',e=>{if(e.target===modal)close()});document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!modal.hidden&&!modal.closest('[hidden]'))close();else closeDrawer()}if(e.key==='Tab'&&!modal.hidden&&!modal.classList.contains('bc-admin-inline-modal')){let controls=[...pane.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href]')].filter(x=>x.getClientRects().length);if(!controls.length)return;let first=controls[0],last=controls[controls.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});document.querySelectorAll('[data-open]').forEach(btn=>btn.addEventListener('click',()=>{if(btn.dataset.open==='chat'){closeDrawer();window.dispatchEvent(new Event('blackcell-open-imessage'));return}open(btn.dataset.open,btn)}));
// Retired fabricated infrastructure IDs. Real, authenticated server checks live in Corporate System Monitor.
// Set only after the navigation, modal, and button event handlers initialize.
window.BLACKCELL_ADMIN_READY=true;
document.documentElement.dataset.adminControls='ready';
void loadCorporatePreferences();
})();

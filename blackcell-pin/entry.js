import {corporateClient,corporateAuthorize} from '../corp-auth.js?v=20261114-transport-classification';
import {createPinApi} from './api.js?v=20261211-pin-fast1';
import {mountPinWorkspace} from './workspace.js?v=20261211-pin-fast1';
const host=document.getElementById('pinHost'),gate=document.getElementById('pinGate'),refresh=document.getElementById('pinRefresh');
let client,userId,dispose=null,closed=true,checking=false,api,boardSignature='',receiver=false,busy=0,workspaceBusy=false;
const embedded=new URLSearchParams(location.search).get('osApp')==='pin'&&window.parent!==window;
const returnToRedline=()=>window.parent.postMessage({type:'blackcell-pin-return-redline'},location.origin);
if(embedded)document.querySelector('#pinNav a')?.addEventListener('click',e=>{e.preventDefault();returnToRedline()});
window.BLACKCELL_OS_CAN_RELOAD=()=>busy===0&&!workspaceBusy;
window.BLACKCELL_OS_BEFORE_CLOSE=()=>busy||workspaceBusy?{ok:false,message:'PIN is finishing a photo operation.'}:{ok:true};
const signature=boards=>JSON.stringify(boards.map(b=>[b.id,b.status,b.incoming]).sort((a,b)=>a[0].localeCompare(b[0])));
function lock(message){
 closed=true;dispose?.();dispose=null;host.hidden=true;host.replaceChildren();gate.hidden=false;gate.textContent=message;refresh.hidden=true;
}
async function verify(){
 const a=await corporateAuthorize(client,{allowLedgerOnly:true});
 if(!a.ok||userId&&a.user.id!==userId)throw Error('Sign in again through BLACKCELL REDLINE.');
 if(!(a.member.role==='owner'&&a.member.clearance_level===7)&&a.member.role!=='employee')throw Error('Private board access denied.');
 const result=await client.rpc(a.member.role==='owner'?'corp_code_status':'corp_employee_code_status');
 if(result.error||result.data?.ok!==true||result.data?.verified!==true)throw Error('Complete REDLINE security verification first.');
 userId=a.user.id;receiver=a.member.role==='owner';
}
async function openRoom(boardId){
 const r=await api.route(boardId);
 if(closed)return;
 if(r.status==='active'&&/^[0-9a-f-]{36}$/i.test(r.roomId)){
  const url=new URL('../private-photo-ledger.html',import.meta.url);url.searchParams.set('room',r.roomId);
  // Use the existing REDLINE room entry; its own permission check runs again.
  if(embedded)returnToRedline();else location.assign(url.href);return;
 }
 if(r.status==='ambiguous')throw Error('Multiple active rooms found. Open REDLINE and select the correct room.');
 if(r.owner){
  // Owner must explicitly use existing room creation/review, never bypass it.
  if(confirm('No active room exists. Open REDLINE to create or manage this participant’s room?')){
   const url=new URL('../private-photo-ledger.html',import.meta.url);url.searchParams.set('rdHome','1');if(embedded)returnToRedline();else location.assign(url.href);
  }return;
 }
 if(r.status==='requested'){alert('Room reactivation requested. Check again after the receiver opens a room.');return}
 if(confirm('Request a new REDLINE session from your receiver?')){
  const next=await api.requestRoom(boardId);
  alert(next.status==='requested'?'Request saved. Your receiver can view it in BLACKCELL PIN.':'Room status changed. Open REDLINE again.');
 }
}
function mount(){
 dispose?.();dispose=mountPinWorkspace(host,{api,onOpenRedline:openRoom,alive:()=>!closed,receiver,onBusyChange:value=>{workspaceBusy=value}});host.hidden=false;gate.hidden=true;refresh.hidden=false;
}
async function recheck(){
 if(closed||checking)return;checking=true;try{await verify();const current=signature(await api.boards());if(!closed&&!busy&&!workspaceBusy&&current!==boardSignature){boardSignature=current;mount()}}catch(e){lock(e.message)}finally{checking=false}
}
try{
 client=corporateClient();await verify();closed=false;
 api=createPinApi({client,userId,alive:()=>!closed});for(const action of ['chooseAndAdd','send']){const run=api[action];api[action]=async(...args)=>{busy++;try{return await run(...args)}finally{busy--}}}boardSignature=signature(await api.boards());if(closed)throw Error('Workspace closed.');mount();
 refresh.addEventListener('click',()=>{if(!closed&&!busy&&!workspaceBusy)void dispose?.refresh?.()});
 client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')lock('Signed out. Return to REDLINE.')});
 setInterval(()=>{if(!document.hidden)void recheck()},30000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void recheck()});
 window.addEventListener('pagehide',()=>lock('Workspace closed.'));
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
}catch(e){lock(e.message||'Private PIN workspace unavailable.')}

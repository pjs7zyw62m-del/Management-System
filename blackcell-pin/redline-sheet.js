// In-place PIN sheet: use the parent REDLINE session and never navigate away.
import {createPinApi} from './api.js?v=20261211-pin-fast1';
import {mountPinWorkspace} from './workspace.js?v=20261211-pin-fast1';
export async function openPinSheet({client,userId,roomId,receiver=false,picker=true,allowed,onSent,onClose}){
 const existing=document.getElementById('bcPinSheet');if(existing)return;
 if(!allowed())return;
 const shell=document.createElement('div');shell.id='bcPinSheet';shell.setAttribute('role','dialog');shell.setAttribute('aria-modal','true');shell.setAttribute('aria-label','BLACKCELL PIN');
 shell.style.cssText='position:fixed;inset:0;z-index:2147483600;background:#000;display:flex;flex-direction:column;color:#fff;overflow:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);box-sizing:border-box';
 const bar=document.createElement('header');bar.style.cssText='display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid #333;flex:none;background:#111';
 const back=document.createElement('button');back.type='button';back.textContent='‹ Back to REDLINE';back.className='bc-pin-button';
 const note=document.createElement('span');note.style.cssText='font:12px system-ui;color:#aaa';note.textContent='Private collection';
 const host=document.createElement('main');host.style.cssText='flex:1;min-height:0;overflow:auto;overscroll-behavior:contain';
 bar.append(back,note);shell.append(bar,host);document.body.append(shell);
 const priorFocus=document.activeElement,priorOverflow=document.body.style.overflow;document.body.style.overflow='hidden';back.focus({preventScroll:true});
 let closed=false,dispose=null,busy=0,timer,workspaceBusy=false;
 const alive=()=>!closed&&allowed();
 const close=(force=false)=>{if(closed||(busy||workspaceBusy)&&!force)return;closed=true;clearInterval(timer);document.removeEventListener('keydown',escape);window.removeEventListener('pagehide',gone);dispose?.();shell.remove();document.body.style.overflow=priorOverflow;priorFocus?.focus?.({preventScroll:true});onClose?.()};
 const escape=e=>{if(e.key==='Escape'&&!shell.querySelector('dialog[open]')){e.preventDefault();close()}};
 const gone=()=>close(true);back.addEventListener('click',()=>close());document.addEventListener('keydown',escape);window.addEventListener('pagehide',gone);
 timer=setInterval(()=>{if(!alive())close(true)},500);
 const track=async run=>{busy++;back.disabled=true;note.textContent='Finishing operation…';try{return await run()}finally{busy--;if(!closed){back.disabled=busy>0||workspaceBusy;note.textContent='Private collection'}}};
 try{
  if(!document.querySelector('link[data-pin-sheet-css]')){const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./workspace.css?v=20261211-pin-fast1',import.meta.url).href;link.dataset.pinSheetCss='1';document.head.append(link)}
  const api=createPinApi({client,userId,alive});
  const baseBoards=api.boards;
  // Only accepted boards that route to the current room appear in sender mode.
  if(picker){
   api.boards=async()=>{const boards=await baseBoards(),matched=[];for(const board of boards){if(!alive())break;if(board.status!=='accepted')continue;const route=await api.route(board.id);if(route.status==='active'&&route.roomId===roomId)matched.push(board)}return matched};
   const send=api.send;api.send=(board,pin,options)=>track(async()=>{const route=await api.route(board);if(!alive()||route.status!=='active'||route.roomId!==roomId)throw Error('This board no longer matches the open REDLINE room.');const result=await send(board,pin,options);if(result.status==='sent')onSent?.(result);return result});
  }
  if(!picker){const send=api.send;api.send=(board,pin,options)=>track(()=>send(board,pin,options))}
  const add=api.chooseAndAdd;api.chooseAndAdd=board=>track(()=>add(board));
  await api.boards();if(!alive()){close(true);return}
  dispose=mountPinWorkspace(host,{api,onOpenRedline:()=>close(),alive,pickerMode:picker,receiver,onBusyChange:value=>{workspaceBusy=value;back.disabled=busy>0||value;note.textContent=value?'Finishing operation…':'Private collection'}});
 }catch(error){
  if(!closed){host.textContent='BLACKCELL PIN unavailable: '+String(error?.message||error).slice(0,150);host.style.padding='20px';}
 }
 return ()=>close(true);
}

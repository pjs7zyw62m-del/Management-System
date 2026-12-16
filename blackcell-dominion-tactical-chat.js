// Native docking surface for the existing authorized BLACKCELL chat client.
export function mountDominionTacticalChat({root,shadow,header,allowed,onResize}){
 const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
 const style=node('style');style.textContent=`
 :host{position:relative}
 .ud-tactical-trigger{display:grid;place-items:center;width:36px;height:36px;flex:none;padding:0;background:#151a20;border:1px solid #464e58;border-radius:8px;color:#e6eaf0}
 .ud-tactical-trigger svg{width:21px;height:21px}
 .ud-tactical-trigger[aria-expanded=true]{border-color:#d84354;color:#ff9ca7;background:#421b25}
 .ud-tactical-trigger[hidden],.ud-tactical-panel[hidden]{display:none!important}
 .ud-tactical-panel{position:absolute;right:0;top:0;bottom:0;width:var(--ud-tactical-width,360px);z-index:65;display:flex;flex-direction:column;min-height:0;min-width:0;background:linear-gradient(150deg,#151a20,#0b0f14);border-left:1px solid #424a53;box-shadow:-12px 0 28px #0005}
 :host([data-tactical-dock=true])>.shell{width:calc(100% - var(--ud-tactical-width,360px))!important;max-width:calc(100% - var(--ud-tactical-width,360px))!important}
 .ud-tactical-head{flex:none;padding:13px 13px 11px;border-bottom:1px solid #303842;background:#14191f}
 .ud-tactical-kicker{font:10px ui-monospace,monospace;letter-spacing:.07em;color:#ff8490}
 .ud-tactical-title{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:6px}
 .ud-tactical-title h2{font-size:17px;margin:0;letter-spacing:.015em;color:#eef0f3}
 .ud-tactical-title button{padding:5px 10px;font-size:18px;background:#171d24;border:1px solid #414a54;border-radius:5px}
 .ud-tactical-sub{display:block;margin-top:6px;color:#aab5bf;font-size:11px}
 .ud-tactical-status{font-size:11px;color:#f4acb4;margin:5px 12px}
 .ud-tactical-status:empty{display:none}
 .ud-tactical-panel iframe{display:block;flex:1 1 0;min-height:0;width:100%;border:0;background:#0c1015}
 :host([data-tactical-dock=false]) .ud-tactical-panel{width:min(100%,390px);box-shadow:-14px 0 55px #000b}
 `;shadow.append(style);
 const trigger=node('button','ud-tactical-trigger');trigger.type='button';trigger.title='Tactical Messaging';trigger.setAttribute('aria-label','Open Tactical Messaging');trigger.setAttribute('aria-controls','udTacticalPanel');trigger.setAttribute('aria-expanded','false');
 const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.7');icon.setAttribute('aria-hidden','true');icon.innerHTML='<path d="M20 11.5a8 8 0 0 1-8 8H5l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M9 11h6m-6 3h4"/>';trigger.append(icon);header.append(trigger);
 const panel=node('aside','ud-tactical-panel');panel.id='udTacticalPanel';panel.hidden=true;panel.setAttribute('aria-label','Tactical Messaging');
 const head=node('header','ud-tactical-head'),title=node('div','ud-tactical-title'),close=node('button',null,'›');close.type='button';close.title='Collapse messaging';close.setAttribute('aria-label','Collapse Tactical Messaging');
 title.append(node('h2',null,'TACTICAL MESSAGING'),close);head.append(node('div','ud-tactical-kicker','// BLACKCELL COMMS · PRIVATE CHANNEL'),title,node('small','ud-tactical-sub','Authorized corporate conversations'));const status=node('p','ud-tactical-status');status.setAttribute('role','status');panel.append(head,status);shadow.append(panel);
 let frame=null;
 function fit(){const w=root.clientWidth;root.style.setProperty('--ud-tactical-width',Math.min(390,Math.max(330,Math.round(w*.25)))+'px');root.dataset.tacticalDock=String(!panel.hidden&&w>=1150);onResize?.()}
 function show(){if(!allowed()||!panel.hidden)return;status.textContent='';frame=node('iframe');frame.title='BLACKCELL Tactical Messaging';frame.referrerPolicy='no-referrer';frame.src=new URL('corporate-chat.html?embed=1&dominionComms=1&v=20261216-tactical1',location.href).href;panel.append(frame);panel.hidden=false;trigger.setAttribute('aria-expanded','true');trigger.setAttribute('aria-label','Collapse Tactical Messaging');fit()}
 function hide(force=false){if(panel.hidden)return;try{if(!force&&frame?.contentWindow?.BLACKCELL_OS_BEFORE_CLOSE?.()?.retain){status.textContent='Finish your active upload or send/clear your draft before closing.';return}}catch{if(!force){status.textContent='Messaging is still loading. Try again.';return}}frame?.remove();frame=null;panel.hidden=true;status.textContent='';trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-label','Open Tactical Messaging');fit()}
 function sync(){trigger.hidden=!allowed();if(!allowed())hide(true)}
 trigger.onclick=()=>panel.hidden?show():hide();close.onclick=()=>hide();
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(fit):null;observer?.observe(root);fit();sync();
 return {sync,open:show,close:hide,dispose(){observer?.disconnect();hide(true);trigger.remove();panel.remove();style.remove();delete root.dataset.tacticalDock;root.style.removeProperty('--ud-tactical-width')}};
}

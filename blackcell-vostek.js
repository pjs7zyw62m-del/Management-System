/* VOSTEK: one modal, two embedded workspaces; no nested modal or duplicated data store. */
export function createVostekWorkspace({shadow,alive,onVisibility=()=>{}}){
 const E=(tag,value)=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;return n};
 const dialog=E('dialog');dialog.className='dialog vostek-shell';dialog.setAttribute('aria-label','BLACKCELL VOSTEK');
 const css=E('style',`
 .dialog.vostek-shell{box-sizing:border-box!important;width:min(1600px,97vw)!important;max-width:97vw!important;height:min(1000px,95dvh)!important;max-height:95dvh!important;padding:0!important;overflow:hidden!important;background:#090a0d!important;border:1px solid #343840!important;border-radius:14px!important;color:#edf0f5!important;box-shadow:0 25px 100px #000d}
 .vostek-shell::backdrop{background:#020305!important;backdrop-filter:none!important}
 .vostek-frame{height:100%;display:flex;flex-direction:column;min-height:0}
 .vostek-header{display:flex;align-items:center;gap:14px;padding:12px 18px;border-bottom:1px solid #333741;background:linear-gradient(110deg,#191b20,#101114);flex:none}
 .vostek-logo{width:42px;height:42px;display:grid;place-items:center;background:#351e29;color:#e99aab;border:1px solid #804052;border-radius:9px;font:800 26px system-ui;flex:none}
 .vostek-name{min-width:0;flex:1}.vostek-name small{display:block;color:#9fa5b0;font:600 9px system-ui;letter-spacing:.16em}.vostek-name strong{font:750 22px system-ui;letter-spacing:.18em;color:#f2f3f5}.vostek-name span{display:block;font:11px system-ui;color:#a8afba}
 .vostek-tabs{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.vostek-shell .vostek-tab,.vostek-shell .vostek-close{border:1px solid #373c46;background:#1b1e24;color:#d7dce4;border-radius:7px;padding:10px 13px;font:600 12px system-ui;cursor:pointer;white-space:nowrap}
 .vostek-shell .vostek-tab[aria-selected=true]{background:#542634;border-color:#a24c62;color:#fff}.vostek-shell .vostek-close{font-size:18px;padding:5px 12px}
 .vostek-notice{font:12px system-ui;color:#f0c1c9;padding:8px 16px;background:#321c24;margin:0}
 .vostek-content{flex:1;min-height:0;min-width:0;overflow:hidden}.vostek-embedded[hidden],.vostek-notice[hidden]{display:none!important}.vostek-content>.vostek-embedded{height:100%!important;width:100%!important;max-width:none!important;max-height:none!important;box-sizing:border-box!important}
 @media(max-width:740px){.dialog.vostek-shell{width:98vw!important;max-width:98vw!important;height:96dvh!important;max-height:96dvh!important}.vostek-header{padding:9px;gap:8px;flex-wrap:wrap}.vostek-name span{font-size:10px}.vostek-logo{width:34px;height:34px;font-size:21px}.vostek-tabs{order:3;width:100%;display:grid;grid-template-columns:1fr 1fr}.vostek-shell .vostek-tab{white-space:normal;padding:8px}.vostek-name strong{font-size:18px}}
 `);
 const frame=E('div');frame.className='vostek-frame';const header=E('header');header.className='vostek-header';
 const logo=E('div','V');logo.className='vostek-logo';logo.setAttribute('aria-hidden','true');const name=E('div');name.className='vostek-name';name.append(E('small','BLACKCELL CORPORATION'),E('strong','VOSTEK'),E('span','Global Intelligence & Learning System'));
 const tabs=E('nav');tabs.className='vostek-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','VOSTEK workspaces');
 const notice=E('p');notice.className='vostek-notice';notice.hidden=true;notice.setAttribute('role','status');const host=E('div');host.className='vostek-content';
 let modules=null,active=null,disposed=false,visible=false;const buttons=new Map();
 function notify(message){notice.textContent=message;notice.hidden=!message}
 function setVisible(value){if(visible===value)return;visible=value;onVisibility(value)}
 function choose(key){if(disposed||!alive()||!modules?.[key])return;if(active===key)return;if(active&&!modules[active].canLeave()){notify('An operation is active. Finish it or stop the scan before switching.');return}if(active)modules[active].leave();active=key;notify('');for(const [id,b] of buttons)b.setAttribute('aria-selected',String(id===key));void modules[key].open()}
 for(const [key,label] of [['scanner','Intelligence Scanner'],['training','AI Training & Validation']]){const b=E('button',label);b.type='button';b.className='vostek-tab';b.setAttribute('role','tab');b.setAttribute('aria-selected','false');b.onclick=()=>choose(key);buttons.set(key,b);tabs.append(b)}
 function release(){if(active){modules[active].leave();active=null}notify('');setVisible(false)}
 function close(){if(active&&!modules[active].canLeave()){notify('An operation is active. Finish it or stop the scan before closing.');return false}release();if(dialog.open)dialog.close();return true}
 const exit=E('button','×');exit.type='button';exit.className='vostek-close';exit.setAttribute('aria-label','Close VOSTEK');exit.onclick=close;header.append(logo,name,tabs,exit);frame.append(header,notice,host);dialog.append(css,frame);shadow.append(dialog);
 dialog.addEventListener('cancel',e=>{e.preventDefault();close()});dialog.addEventListener('close',()=>{if(!dialog.open&&!disposed)release()});
 return {host,attach(scanner,training){modules={scanner,training}},open(key='scanner'){if(disposed||!alive()||!modules)return;try{if(!dialog.open){dialog.showModal();setVisible(true)}choose(key)}catch(e){notify('VOSTEK could not open: '+String(e?.message||e).slice(0,160));if(!dialog.open)setVisible(false)}},close,dispose(){disposed=true;modules?.scanner.dispose();modules?.training.dispose();active=null;visible=false;if(dialog.open)dialog.close();dialog.remove()}};
}

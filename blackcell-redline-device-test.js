/* Live REDLINE test only when explicitly requested and started. */
(()=>{'use strict';
if(new URLSearchParams(location.search).get('bcDeviceTest')!=='1'||!window.BLACKCELL_DEVICE_DIAG)return;
let record=null,lastReport=null,attached=false,tries=0;
const attach=()=>{if(attached)return;const composer=document.querySelector('#redlineMessageComposer');if(!composer||!composer.isConnected||!composer.getClientRects().length)return;
attached=true;clearInterval(wait);const panel=document.createElement('section');panel.dataset.bcDiagControl='1';panel.setAttribute('aria-label','Optional keyboard diagnostics');Object.assign(panel.style,{background:'#1b1b20',border:'1px solid #706042',borderRadius:'10px',padding:'8px',color:'#fff',font:'13px system-ui',margin:'4px 0'});const info=document.createElement('div');info.textContent='Optional device test · no message content recorded.';
const button=(title,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=title;Object.assign(b.style,{fontSize:'13px',padding:'8px',margin:'3px',color:'#fff',background:'#333',border:'1px solid #777',borderRadius:'7px'});b.onclick=fn;panel.append(b);return b};
panel.append(info);const start=button('Start keyboard recording',()=>{if(record?.isActive())return;lastReport=null;record=BLACKCELL_DEVICE_DIAG.create('redline');void record.begin();start.hidden=true;stop.hidden=false;issue.hidden=false;save.hidden=true;info.textContent='Recording now. Use REDLINE normally; finish after reproducing the issue.'});
const issue=button('Mark keyboard issue',()=>record?.mark('manual-keyboard-issue'));issue.hidden=true;
const stop=button('Finish recording',async()=>{if(!record?.isActive())return;record.stop();lastReport=await record.report();start.hidden=false;stop.hidden=true;issue.hidden=true;save.hidden=false;info.textContent='Recording finished. Download and send the report to your administrator.'});stop.hidden=true;
const save=button('Download diagnostic report',()=>lastReport&&BLACKCELL_DEVICE_DIAG.save(lastReport));save.hidden=true;
composer.before(panel);
};const wait=setInterval(()=>{if(++tries>1800){clearInterval(wait);return}attach()},1000);attach();
})();
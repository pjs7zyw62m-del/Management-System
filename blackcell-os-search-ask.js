/* BLACKCELL Search or Ask — desktop-only, permission-scoped launcher. */
(()=>{
'use strict';
const shell=document.getElementById('desktop'),top=shell?.querySelector('.topright');
if(!shell||!top||document.getElementById('bcSearchAskToggle'))return;
const service=()=>window.BLACKCELL_OS_UNIFIED_LAYOUT;
const desktop=()=>!document.documentElement.classList.contains('bc-os-phone')&&(innerWidth>620||document.documentElement.classList.contains('bc-os-tablet'));
const allowed=()=>desktop()&&!shell.hidden&&service()?.searchAllowed?.()===true;
const make=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el};
const svg=(kind)=>{const el=document.createElementNS('http://www.w3.org/2000/svg','svg');el.setAttribute('viewBox','0 0 24 24');el.setAttribute('fill','none');el.setAttribute('stroke','currentColor');el.setAttribute('stroke-width','1.7');el.setAttribute('stroke-linecap','round');el.setAttribute('stroke-linejoin','round');el.setAttribute('aria-hidden','true');const p=document.createElementNS(el.namespaceURI,'path');p.setAttribute('d',kind==='mic'?'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6':'M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM16 16l5 5');el.append(p);return el};
const toggle=make('button','');toggle.id='bcSearchAskToggle';toggle.type='button';toggle.hidden=true;toggle.title='Search or Ask (Ctrl / Command + Space)';toggle.setAttribute('aria-label','Search or Ask');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','bcSearchAsk');toggle.append(svg('search'));top.insertBefore(toggle,top.querySelector('#osLockButton'));
const panel=make('section','');panel.id='bcSearchAsk';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Search or Ask');
const bar=make('div','bc-search-ask-bar'),input=make('input','');input.type='search';input.placeholder='Search or Ask';input.autocomplete='off';input.spellcheck=false;input.maxLength=1000;input.setAttribute('aria-label','Search or Ask');
const mic=make('button','bc-search-ask-mic');mic.type='button';mic.title='Dictate using your browser';mic.setAttribute('aria-label','Dictate using your browser');mic.append(svg('mic'));bar.append(input,mic);
const results=make('div','bc-search-ask-results');results.hidden=true;
const status=make('div','bc-search-ask-status');status.hidden=true;status.setAttribute('role','status');panel.append(bar,results,status);shell.append(panel);
const idle=make('button','bc-search-ask-idle');idle.id='bcSearchAskIdle';idle.type='button';idle.hidden=true;idle.setAttribute('aria-label','Open Search or Ask');idle.append(make('span','','Search or Ask'),svg('mic'));shell.append(idle);
function syncIdle(){idle.hidden=!allowed()||shell.dataset.bcDesktopSearch==='hidden'||!panel.hidden||!!shell.querySelector(':scope > .os-window:not([hidden])')}
let rows=[],selected=0,recognition=null,sessionAccount=null;
function notice(message){status.textContent=message;status.hidden=!message}
function stopVoice(){const r=recognition;recognition=null;mic.removeAttribute('aria-pressed');if(r)try{r.abort()}catch(_){}}
function close(restore=false){stopVoice();panel.hidden=true;toggle.setAttribute('aria-expanded','false');input.value='';results.replaceChildren();results.hidden=true;notice('');rows=[];sessionAccount=null;syncIdle();if(restore&&!toggle.hidden)toggle.focus({preventScroll:true})}
function sync(){const ok=allowed();toggle.hidden=!ok;shell.classList.toggle('bc-search-ask-ready',ok);if(!ok||(!panel.hidden&&sessionAccount!==service()?.account()))close();syncIdle()}
function open(){if(!allowed())return;sessionAccount=service().account();panel.hidden=false;syncIdle();toggle.setAttribute('aria-expanded','true');input.focus({preventScroll:true});render()}
function launch(id){if(!allowed()||sessionAccount!==service()?.account()||!service().available().some(a=>a.id===id)){close();return}close();service().launch(id)}
function ask(){if(!allowed()||sessionAccount!==service()?.account())return;const q=input.value.trim();if(!q)return;/* Explicit external handoff; no private app data or automatic API requests. */
 const link=make('a','');link.href='https://chatgpt.com/';link.target='_blank';link.rel='noopener noreferrer';link.click();
 if(navigator.clipboard?.writeText)navigator.clipboard.writeText(q).then(()=>{if(!panel.hidden)notice('Question copied. Paste it into ChatGPT.')},()=>{if(!panel.hidden)notice('Copy your question manually and paste it into ChatGPT.')});else notice('Copy your question manually and paste it into ChatGPT.')}
function row(label,detail,icon,action){const b=make('button','bc-search-ask-row');b.type='button';const art=make('span','bc-search-ask-art');if(icon)art.append(icon);else art.textContent='↗';const words=make('span','bc-search-ask-words');words.append(make('strong','',label),make('small','',detail));b.append(art,words);b.addEventListener('click',action);rows.push(b);results.append(b)}
function highlight(){rows.forEach((b,i)=>b.classList.toggle('bc-search-selected',i===selected))}
function render(){if(panel.hidden||!allowed())return;const q=input.value.trim().toLowerCase();results.replaceChildren();rows=[];selected=0;results.hidden=!q;if(!q)return;
 const aliases={files:'finder documents folders drive',personalphotos:'photos pictures images gallery',browser:'web internet safari',chat:'messages imessage chat',store:'app store applications',settings:'preferences system settings appearance',photoledger:'redline photo sessions',calendar:'events appointments schedule',mail:'email inbox messages'};
 const normalize=value=>String(value??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const query=normalize(q),terms=query.split(' ').filter(Boolean);
 const rank=a=>{if(!terms.length)return 0;const title=normalize(a.title),id=normalize(a.id),alt=normalize(Object.hasOwn(aliases,a.id)?aliases[a.id]:'');const words=(title+' '+id+' '+alt).split(' ');
  if(title===query||id===query)return 1000;
  if(title.startsWith(query))return 800;
  if(terms.every(t=>title.split(' ').some(w=>w.startsWith(t))))return 650;
  if(title.includes(query))return 500;
  if(terms.every(t=>words.some(w=>w.startsWith(t))))return 350;
  if(terms.every(t=>(title+' '+id+' '+alt).includes(t)))return 200;
  return 0;
 };
 const matches=service().available().map(a=>({a,score:rank(a)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.a.title.localeCompare(b.a.title)).slice(0,7).map(x=>x.a);
 if(matches.length){results.append(make('div','bc-search-ask-label','APPLICATIONS'));for(const a of matches){const tile=Array.from(shell.querySelectorAll('.app[data-app]')).find(t=>t.dataset.app===a.id);row(a.title,'Open application',tile?.querySelector('.app-icon svg')?.cloneNode(true),()=>launch(a.id))}}
 results.append(make('div','bc-search-ask-label','ASK'));row('Ask ChatGPT','Copy question & open ChatGPT in a new tab',null,ask);highlight()}
toggle.addEventListener('click',()=>panel.hidden?open():close());idle.addEventListener('click',open);window.addEventListener('blackcell:search-ask-open',open);
input.addEventListener('input',()=>{notice('');render()});
input.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!rows.length)return;e.preventDefault();selected=(selected+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;highlight()}else if(e.key==='Enter'&&rows.length){e.preventDefault();rows[selected]?.click()}});
mic.addEventListener('click',()=>{if(!allowed()||sessionAccount!==service()?.account())return;if(recognition){stopVoice();notice('');return}const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Speech){notice('Voice dictation is not supported by this browser.');return}try{const r=new Speech();recognition=r;r.lang=navigator.language||'en-US';r.interimResults=false;r.maxAlternatives=1;r.onresult=e=>{if(recognition!==r||panel.hidden||!allowed()||sessionAccount!==service()?.account())return;input.value=String(e.results[0][0].transcript).slice(0,1000);notice('');render();input.focus({preventScroll:true})};r.onerror=()=>{if(recognition===r)notice('Dictation unavailable. Check your microphone permissions.')};r.onend=()=>{if(recognition===r){recognition=null;mic.removeAttribute('aria-pressed')}};r.start();mic.setAttribute('aria-pressed','true');notice('Listening… using browser speech recognition.')}catch(_){stopVoice();notice('Could not start voice dictation.')}});
document.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopImmediatePropagation();close(true)}else if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.code==='Space'&&allowed()&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();panel.hidden?open():close(true)}},true);
document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!toggle.contains(e.target))close()},true);
for(const name of ['blackcell:desktop-ready','blackcell:desktop-layout-updated','blackcell:widget-sync','blackcell:search-preference-updated','blackcell:windows-updated'])window.addEventListener(name,sync);
window.addEventListener('resize',sync);window.addEventListener('blackcell:desktop-layout-updated',()=>{if(!panel.hidden&&allowed())render()});window.addEventListener('blur',stopVoice);
new MutationObserver(records=>{if(records.some(r=>r.target===shell||r.target.classList?.contains('os-window')||(r.type==='childList'&&r.target===shell)))sync()}).observe(shell,{attributes:true,attributeFilter:['hidden','class'],childList:true,subtree:true});
new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
document.addEventListener('visibilitychange',()=>{if(document.hidden)close()});
sync();
})();

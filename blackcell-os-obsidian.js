// Computer and tablet presentation. Never save computed coordinates to the synced layout.
const marks={
 photoledger:'M3 18a10 10 0 1 1 18 0 M5 12h2m5-7v2m5 5h2|M10 16l7-9-4 10z',
 personalphotos:'M12 12C0 6 12-4 12 12S24 18 12 12C6 24-4 12 12 12S18 0 12 12|M12 12C-3 16 0 0 12 12S27 8 12 12C16 27 0 24 12 12S8-3 12 12',
 browser:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M14 14l-8 4 4-8|M10 10l8-4-4 8z',
 community:'M3 20v-5l9-5 9 5v5M9 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0|M7 17h10m-8 3h6',
 chat:'M8 19l-5 2 1-5a8 8 0 0 1-1-4C3 1 21 1 21 12q0 8-13 7|M8 12h.5m3.5 0h.5m3.5 0h.5',
 calendar:'M3 5h18v16H3zM7 3v4m10-4v4|M3 10h18M8 14h2m4 0h2m-8 3h2',
 store:'M9 4l9 16M15 4L6 20|M3 15h18',
 files:'M2 6h8l2 2h10v12H2z|M3 11h18',
 settings:'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0|M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 administration:'M12 2l8 3v6q0 6-8 11-8-5-8-11V5z|M8 12l3 3 5-6',
 mail:'M2 5h20v14H2z|M3 6l9 7 9-7',
 film:'M2 4h20v16H2zM5 4v16M19 4v16|M10 9l5 3-5 3z',
 globaluniform:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18|M12 3q-8 9 0 18 8-9 0-18z',
 showDesktop:'M2 4h20v13H2zM12 17v4|M8 21h8',
 network:'M12 4L4 19h16z|M12 9v5m-4 2 4-2 4 2',
 person:'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 20q0-12 16 0|M8 20h8',
 developerpreview:'M7 7l-5 5 5 5m10-10 5 5-5 5|M14 4l-4 16',
 card:'M2 5h20v14H2zM6 10h3m-3 4h4|M14 10h4m-4 4h4',
 grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z|M14 14h6v6h-6z'
};
const labels={mail:'Mail',browser:'Browser',community:'Community',chat:'iMessage',calendar:'Calendar',store:'App Store',files:'Files',photoledger:'Redline',personalphotos:'Photos',administration:'Admin',globaluniform:'Dominion',settings:'Settings',film:'Cinema'};
const priority=Object.keys(marks);
const css=`
.bc-metal{display:none!important}
#desktop.bc-obsidian#desktop .topright :is(#bcDesktopClock,#clock){display:none!important}
#desktop.bc-obsidian .bc-indicators{display:inline-flex;align-items:center;gap:9px}
.bc-indicators svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.6}
#desktop.bc-obsidian#desktop .bc-unified-home-layer .bc-home-desktop-app{width:88px!important;min-height:0!important;height:var(--cell)!important;padding:3px!important;gap:4px!important;box-sizing:border-box}
#desktop.bc-obsidian#desktop .bc-home-desktop-app .bc-home-desktop-label{white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis;display:block;max-width:80px;line-height:14px;font-size:11px}
#desktop.bc-obsidian#desktop .bc-home-desktop-app .bc-home-app-icon{width:var(--glyph)!important;height:var(--glyph)!important}
#desktop.bc-obsidian#desktop :is(.dock button,.bc-home-desktop-app>.bc-home-app-icon)[data-ink]{position:relative;background:transparent!important;border-color:transparent!important;box-shadow:none!important}
#desktop.bc-obsidian#desktop [data-ink]>:is(svg,img,picture){opacity:0!important}
#desktop.bc-obsidian#desktop [data-ink]>.bc-metal{position:absolute;inset:0;display:grid!important;place-items:center;pointer-events:none;border-radius:26%;border:1px solid #ffffff36;background:linear-gradient(145deg,#414249,#1c1d22 52%,#101115 84%,#30171e);box-shadow:inset 0 1px #ffffff26,inset 0 -2px #0006,0 3px 8px #0006}
#desktop.bc-obsidian#desktop [data-ink]>.bc-metal svg{display:block!important;width:74%!important;height:74%!important;fill:none!important;stroke:#dcdce1!important;stroke-width:1.45;stroke-linecap:round;stroke-linejoin:round;filter:none!important}
#desktop.bc-obsidian#desktop [data-ink]:hover>.bc-metal{border-color:#db697a;filter:brightness(1.2)}
.bc-brain{position:absolute;z-index:5;max-height:calc(100% - 12px);overflow:auto;pointer-events:auto;width:224px;box-sizing:border-box;padding:13px;border:1px solid #ffffff24;border-radius:15px;box-shadow:0 12px 26px #0004,inset 0 1px #fff1;background:linear-gradient(115deg,#292c33b8,#0d0f15cf);backdrop-filter:blur(18px);font:12px/1.5 system-ui;color:#fafafa}
.bc-brain strong{display:flex;align-items:center;gap:10px;font:600 11px system-ui;letter-spacing:1px;margin-bottom:10px}
.bc-brain strong:after{content:'';height:1px;flex:1;background:linear-gradient(90deg,transparent,#ea526c)}
.bc-brain small{display:block;color:#c2c5ce;font-size:11px}
.bc-ram{display:grid;grid-template-columns:repeat(16,1fr);gap:2px;margin:7px 1px 1px;transform:skewX(-16deg)}
.bc-ram i{height:6px;background:#ffffff24;border-radius:1px}
.bc-cpu{display:flex;align-items:center;justify-content:space-between;color:#cad0db;font:10px monospace;margin-top:7px}
.bc-cpu svg{width:82px;height:18px;fill:none;stroke:#ed475a;stroke-width:1.6}
.bc-ram i.lit{background:#dc2626;box-shadow:0 0 6px #eb284844}
.bc-brain button{cursor:pointer;min-height:42px;margin-top:8px;text-align:left;border:1px solid #fff2;border-radius:8px;padding:7px 10px;width:100%;background:#ffffff0d;color:#ececf0;font:12px system-ui}
.bc-brain button:hover{background:#9b314733}
.bc-brain button:after{content:'›';float:right;color:#f47a90}
`;
function paint(node,id){
 if(!node||node.querySelector(':scope > .bc-metal'))return;
 const [line,accent]=(marks[id]||marks.grid).split('|');
 const art=document.createElement('i');
 art.className='bc-metal';art.setAttribute('aria-hidden','true');
 art.innerHTML='<svg viewBox="0 0 24 24"><path d="'+line+'"/><path stroke="#f0647c" d="'+accent+'"/></svg>';
 node.dataset.ink='';node.append(art);
}
export function mountObsidian(shell,identity,ownerView=()=>false,viewer=()=>null){
 const style=document.createElement('style');style.textContent=css;document.head.append(style);
 const hud=document.createElement('aside');
 hud.className='bc-brain';
 hud.innerHTML='<strong>AI BRAIN ASSISTANT</strong><div role="status">Checking Gunner…</div><small></small><button type="button">Ask Gunner</button>';
 const state=hud.querySelector('div'),ram=hud.querySelector('small');
 const gauge=document.createElement('div');gauge.className='bc-ram';ram.after(gauge);
 for(let i=0;i<16;i++)gauge.append(document.createElement('i'));
 function showRam(free,total){
  const known=Number.isFinite(free)&&free>=0;
  const assumed=total==null;
  if(assumed)total=16*1048576;
  const available=known&&Number.isFinite(total)&&total>0&&free<=total;
  const percent=available?100*(1-free/total):0;
  ram.textContent=known?(free/1048576).toFixed(2)+' GiB RAM available':'RAM unavailable';
  gauge.title=available?(assumed?'Estimated ':'')+Math.round(percent)+'% used of '+(total/1048576).toFixed(2)+' GiB':'RAM percentage unavailable';
  if(available&&assumed)ram.textContent+=' · ~'+Math.round(percent)+'% used';
  gauge.setAttribute('role','img');gauge.setAttribute('aria-label',gauge.title);
  Array.from(gauge.children).forEach((segment,i)=>segment.classList.toggle('lit',available&&i<Math.round(percent*16/100)));
 }
 showRam();
 const trend=document.createElement('div'),cpuLabel=document.createElement('span');
 const chart=document.createElementNS('http://www.w3.org/2000/svg','svg'),trace=document.createElementNS(chart.namespaceURI,'polyline');
 trend.className='bc-cpu';chart.setAttribute('viewBox','0 0 96 18');chart.append(trace);trend.append(cpuLabel,chart);gauge.after(trend);
 const cpuSamples=[];
 function showCPU(s){
  const stats=Object.entries(s?.resource_stats||{});
  const service=stats.find(([k])=>/ollama/i.test(k))||stats.find(([k])=>/gunner/i.test(k));
  const raw=service?.[1]?.cpu??s?.cpu_percent;
  const value=typeof raw==='number'?raw:typeof raw==='string'&&/^\d+(\.\d+)?%?$/.test(raw.trim())?parseFloat(raw):NaN;
  if(!Number.isFinite(value)||value<0){
   cpuSamples.length=0;trace.removeAttribute('points');cpuLabel.textContent='CPU unavailable';trend.title='';return;
  }
  const source=service?.[1]?.cpu!=null?service[0]:'Host';
  if(trend.title!==source)cpuSamples.length=0;
  trend.title=source;
  if(cpuSamples.at(-1)?.time!==s.captured_at)cpuSamples.push({time:s.captured_at,value});
  if(cpuSamples.length>18)cpuSamples.shift();
  cpuLabel.textContent=(/ollama/i.test(source)?'Ollama ':'')+'CPU '+value.toFixed(1)+'%';
  const peak=Math.max(10,...cpuSamples.map(x=>x.value));
  trace.setAttribute('points',cpuSamples.map((x,i)=>(94-(cpuSamples.length-1-i)*5)+','+(16-14*x.value/peak)).join(' '));
 }
 showCPU();
 const icons=document.createElement('span');icons.className='bc-indicators';
 icons.innerHTML='<svg viewBox="0 0 24 24"><path d="M2 8q10-9 20 0M5 12q7-6 14 0M9 16q3-3 6 0M11 20h2"/></svg><svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-60 12 12)"/></svg><svg viewBox="0 0 24 24"><rect x="1" y="6" width="19" height="12" rx="3"/><path d="M23 10v4"/><rect x="3" y="8" height="8" width="0" fill="currentColor" stroke="none"/></svg>';
 const [net,link,power]=icons.children;
 function indicator(svg,label,on){
  svg.setAttribute('role','img');svg.setAttribute('aria-label',label);
  svg.style.color=on?'#f2f2f5':'#94959c';
  svg.innerHTML='<title>'+label+'</title>'+svg.innerHTML.replace(/<title>.*?<\/title>/,'');
 }
 function network(){indicator(net,navigator.onLine?'Network connected':'Offline',navigator.onLine)}
 network();addEventListener('online',network);addEventListener('offline',network);
 indicator(link,'Gunner status unavailable',false);indicator(power,'Battery unavailable',false);
 let session,chat,controller,lastCheck=0,layer,frame;
 const desktop=()=>(innerWidth>620||document.documentElement.classList.contains('bc-os-tablet'))&&!document.documentElement.matches('.bc-os-phone')&&shell.classList.contains('bc-macos-desktop');
 const valid=s=>s&&session===s&&desktop()&&identity()?.uid===s.uid;
 function reset(){
  closeCore();mapOnly.remove();
  session=null;controller?.abort();chat?.dispose();chat=null;hud.remove();lastCheck=0;
  state.textContent='Checking Gunner…';showRam();showCPU();hud.title='';
  indicator(link,'Gunner status unavailable',false);
 }
 async function request(s,action,extra={}){
  if(!valid(s))throw Error('Workspace locked');
  const {data,error}=await s.client.auth.getSession(),auth=data?.session;
  if(error||!auth?.access_token||auth.user?.id!==s.uid||!valid(s))throw Error('Verify corporate access');
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(action==='infrastructure_status'||action.startsWith('neural_')?10000:60000)]);
  const response=await fetch('https://api.blackcellcorp.com/gunner-local/v1',{method:'POST',headers:{Authorization:'Bearer '+auth.access_token,'Content-Type':'application/json'},body:JSON.stringify({...extra,action}),cache:'no-store',redirect:'error',signal});
  const result=await response.json();
  if(!valid(s)||!response.ok||result?.ok!==true||result.provider!=='Ollama / Mem0 local pilot')throw Error('Gunner unavailable');
  return result;
 }
 async function refresh(s){
  lastCheck=Date.now();
  try{
   const snap=(await request(s,'infrastructure_status')).status;
   if(!valid(s))return;
   const age=Date.now()-Date.parse(snap?.captured_at);
   if(!snap?.state||!(age>=-60000&&age<300000))throw Error('Missing or stale snapshot');
   const free=snap.memory?.MemAvailable_kib;
   state.textContent='Gunner · '+String(snap.state).slice(0,36);
   showRam(free,snap.memory?.MemTotal_kib??snap.memory?.MemTotal_KiB??snap.memory?.total_kib);showCPU(snap);
   hud.title='Server snapshot · '+new Date(snap.captured_at).toLocaleString();
   indicator(link,'Gunner gateway connected',true);
  }catch{
   if(!valid(s))return;
   state.textContent='Gunner · Status unavailable';showRam();showCPU();hud.title='';
   indicator(link,'Gunner status unavailable',false);
  }
 }
 hud.querySelector('button').onclick=async()=>{
  const s=session;if(!valid(s))return;
  try{
   const {createGunnerPrivateChat}=await import('./blackcell-vostek.js?v=20261220-omega490');
   if(!valid(s))return;
   chat??=createGunnerPrivateChat({shadow:host.shadowRoot,allowed:()=>valid(s),journal:{isAdmin:()=>valid(s),localGunner:(action,extra)=>request(s,action,extra)}});
   chat.open();
  }catch{if(valid(s))state.textContent='Chat unavailable · Try again'}
 };
 const core=document.createElement('button');
 core.type='button';
 core.innerHTML='<svg aria-hidden="true" style="vertical-align:middle;margin-right:8px" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ff7588" stroke-width="1.6"><path d="M12 5C10 1 5 3 5 7Q1 8 3 12Q1 16 5 17C5 22 11 22 12 19C13 22 19 22 19 17Q23 16 21 12Q23 8 19 7C19 3 14 1 12 5V19M5 7L9 10 6 15M19 7L15 10 18 15M9 10H15"/></svg>Gunner Neural Core';
 core.title='Open Neural Core';
 core.style.cssText='border-color:#ee657766;color:#ffb8c0;background:#aa22352b';
 hud.append(core);
 let panel=null,checkPanel=()=>true,cleanup=()=>{};
 function closeCore(){
  if(!panel)return;
  const old=panel;panel=null;
  cleanup();cleanup=()=>{};old.close();old.remove();
 }
 core.onclick=async()=>{
  const s=session;
  const guest=viewer();
  const allowed=()=>s?valid(s):!!guest&&guest===viewer()&&desktop();
  if(!allowed()||panel)return;
  const win=document.createElement('dialog');
  win.setAttribute('aria-label','Gunner Neural Core');
  win.style.cssText='position:fixed;inset:0;margin:auto;width:96vw;height:92dvh;max-width:96vw;max-height:92dvh;background:#0c1014;color:white;border:1px solid #555964;border-radius:14px;padding:0;overflow:hidden;box-shadow:0 18px 90px #000c';
  const bar=document.createElement('div');
  bar.style.cssText='height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;font:600 13px system-ui';
  bar.textContent='Gunner Neural Core';
  const close=document.createElement('button');
  close.type='button';close.textContent='Close ×';
  close.style.cssText='cursor:pointer;border:1px solid #ffffff35;border-radius:7px;background:#292c33;color:white;padding:6px 12px';
  close.onclick=closeCore;
  win.oncancel=e=>{e.preventDefault();closeCore()};
  const content=document.createElement('div');
  content.style.cssText='height:calc(100% - 44px);color:#ddd';
  content.textContent='Loading neural map…';
  bar.append(close);win.append(bar,content);shell.append(win);
  panel=win;checkPanel=allowed;win.showModal();
  try{
   const {default:html}=await import('./blackcell-gunner-core.js?v=runtime11');
   if(panel!==win)return;
   if(!allowed()){closeCore();return}
   const view=document.createElement('iframe');
   view.title='Interactive neural map · Gunner diagnostics';
   view.setAttribute('sandbox','allow-scripts');
   view.referrerPolicy='no-referrer';
   view.style.cssText='display:block;width:100%;height:100%;border:0';
   const {port1,port2}=new MessageChannel();
   let busy=false,timer,lastPoll=0;
   const current=()=>panel===win&&allowed();
   cleanup=()=>{clearInterval(timer);port1.close();port2.close()};
   async function deliver({action,revision,config,id}){
    if(!current()||!s||!valid(s))return;
    if(!['neural_status','neural_save','summary','neural_preview','neural_prune'].includes(action))return;
    if(busy){if(action!=='neural_status')port1.postMessage({action,result:null});return}
    busy=true;
    let result=null;
    try{
     let args={};
     if(action==='neural_prune'){
      if(typeof id!=='string'||!confirm('Permanently remove expired transient Mem0 cache item '+id+'?'))return;
      args={id,confirm:'expire-one'};
     }
     if(action==='neural_save')args={revision,config};
     if(action==='summary'){
      const r=await request(s,'integration_read',{connector:'vostek'});
      const v=r.evidence;
      if(v)result={captured_at:v.captured_at,learned_classes:v.learned_classes,days:v.days?.slice(0,1)};
     }else result=(await request(s,action,args)).neural;
    }catch{}finally{
     busy=false;
     if(current())port1.postMessage({action,result});
    }
   }
   view.onload=()=>{
    if(!current())return;
    view.contentWindow.postMessage('gunner-link','*',[port2]);
    if(!s){port1.postMessage({action:'viewer'});return}
    port1.onmessage=event=>deliver(event.data||{});
    const poll=()=>{
     if(!current()){if(panel===win)closeCore();return}
     if(!document.hidden&&!busy&&Date.now()-lastPoll>4500){
      lastPoll=Date.now();deliver({action:'neural_status'});
     }
    };
    timer=setInterval(poll,1000);poll();
   };
   view.srcdoc=html;
   content.replaceChildren(view);
  }catch{
   if(panel===win)content.textContent='Neural map unavailable. Close and reopen to retry.';
  }
 };
 const mapOnly=document.createElement('button');
 mapOnly.type='button';mapOnly.textContent='Gunner Neural Core · View map';
 mapOnly.style.cssText='position:absolute;left:14px;top:132px;pointer-events:auto;z-index:4;background:#18181fe8;border:1px solid #ac4f66;border-radius:12px;color:white;padding:14px;cursor:pointer';
 mapOnly.onclick=()=>core.click();
 const host=document.createElement('div');host.attachShadow({mode:'open'});shell.append(host);
 // Home rebuilds its nodes inside an animation frame. Reconcile those
 // mutations before paint, including redraws during a menu or app launch.
 function reconcile(){
  if(frame)cancelAnimationFrame(frame);
  layout();
 }
 const observer=new MutationObserver(records=>{
  if(records.some(r=>Array.from(r.addedNodes).some(n=>n!==hud)))reconcile();
 });
 const resize=new ResizeObserver(schedule);
 function schedule(){if(!frame)frame=requestAnimationFrame(layout)}
 function layout(){
  frame=0;
  const enabled=desktop();shell.classList.toggle('bc-obsidian',enabled);
  const next=shell.querySelector('.bc-unified-home-layer');
  if(layer!==next){
   observer.disconnect();resize.disconnect();layer=next;
   if(layer){observer.observe(layer,{childList:true});resize.observe(layer)}
  }
  if(!enabled||!layer||layer.hidden||shell.hidden){icons.remove();if(session||hud.isConnected||mapOnly.isConnected||panel)reset();return}
  const status=shell.querySelector('.topright .status');
  if(status&&!icons.isConnected)status.append(icons);
  for(const button of shell.querySelectorAll('.dock button'))paint(button,button.dataset.open||button.id);
  const key=window.BLACKCELL_OS_UNIFIED_LAYOUT?.account();
  if(key!==ownerKey){moved.clear();ownerKey=key}
  const rank=b=>{const i=priority.indexOf(b.dataset.id);return i<0?99:i};
  const pins=[...layer.querySelectorAll('.bc-home-desktop-app:not([hidden]):not([data-id="desktop-folder"])')].sort((a,b)=>rank(a)-rank(b));
  // Use authorized launch targets only. Never persist generated shortcuts.
  const svc=window.BLACKCELL_OS_UNIFIED_LAYOUT;
  const extra=pins.filter(b=>b.dataset.autoTile);
  const real=pins.filter(b=>!b.dataset.autoTile);
  const choices=real.length===13?(svc?.available?.()||[]).filter(a=>!real.some(b=>b.dataset.id===a.id)):[];
  const fill=['person','network','card','pin','creativestudio','gunner'].map(id=>choices.find(a=>a.id===id)).filter(Boolean).slice(0,2);
  for(const old of extra)if(!fill.some(a=>a.id===old.dataset.id))old.remove();
  pins.splice(0,pins.length,...real);
  for(const app of fill){
   let tile=extra.find(b=>b.dataset.id===app.id);
   if(!tile){
    tile=document.createElement('button');tile.type='button';tile.className='bc-home-desktop-app';
    tile.dataset.id=app.id;tile.dataset.autoTile='true';tile.setAttribute('aria-label','Open '+app.title);
    tile.innerHTML='<span class="bc-home-app-icon"></span><span class="bc-home-desktop-label"></span>';
    tile.lastChild.textContent=app.id==='person'?'Profile':app.title;
    tile.onclick=e=>{if(document.documentElement.classList.contains('bc-os-tablet')||e.detail!==1||e.pointerType==='touch')svc.launch(app.id)};
    layer.append(tile);
   }
   pins.push(tile);
  }
  const step=Math.max(48,Math.min(88,Math.floor((layer.clientHeight-16)/5)));
  layer.style.setProperty('--cell',step+'px');layer.style.setProperty('--glyph',Math.min(51,step-28)+'px');
  pins.forEach((b,i)=>{
   const id=b.dataset.id,label=b.querySelector('.bc-home-desktop-label');
   paint(b.querySelector('.bc-home-app-icon'),id);
   if(label){
    b.title=b.getAttribute('aria-label')||label.textContent;
    label.textContent=labels[id]||label.textContent.replace(/^BLACKCELL /i,'');
   }
   if(b.matches('.bc-home-dragging')||moved.has(id))return;
   let col=i<10?1-i%2:2+Math.floor((i-10)/5),row=i<10?Math.floor(i/2):i%5;
   if(pins.length===15){const slot=[10,0,1,11,2,3,12,13,5,6,14,7,8,4,9].indexOf(i);col=2-slot%3;row=Math.floor(slot/3)}
   b.style.left=Math.max(0,layer.clientWidth-94-col*92)+'px';b.style.top=(6+row*step)+'px';
  });
  const account=identity();
  if(viewer()&&!account){
   if(session)reset();
   hud.remove();
   if(mapOnly.parentNode!==layer)layer.append(mapOnly);
   return;
  }
  if(mapOnly.isConnected){closeCore();mapOnly.remove()}
  if(!account&&ownerView()){
   if(session)reset();
   if(hud.parentNode!==layer)layer.append(hud);
   hud.style.left='14px';hud.style.top='130px';
   state.textContent='Gunner or Dominion is locked. Check your app locks.';
   for(const b of hud.querySelectorAll('button'))b.disabled=true;
   return;
  }
  for(const b of hud.querySelectorAll('button'))b.disabled=false;
  if(!account&&hud.isConnected)hud.remove();
  if(session&&account?.uid!==session.uid)reset();
  if(!account)return;
  if(!session){session=account;controller=new AbortController()}
  if(hud.parentNode!==layer)layer.append(hud);
  const clock=layer.querySelector('.bc-home-widget-clock,.bc-ambient-clock');
  const below=clock&&clock.offsetLeft<260?clock.offsetTop+clock.offsetHeight+12:12;
  hud.style.left='14px';hud.style.top=Math.max(0,Math.min(below,layer.clientHeight-hud.offsetHeight-6))+'px';
  if(!document.hidden&&Date.now()-lastCheck>=30000)refresh(session);
 }
 const moved=new Set();
 let ownerKey;
 shell.addEventListener('pointerup',e=>{
  const pin=e.target.closest('.bc-home-desktop-app.bc-home-dragging');
  if(pin&&desktop())moved.add(pin.dataset.id);
  if(pin)schedule();
 },true);
 const work=shell.querySelector('.workspace');
 if(work)new MutationObserver(records=>{
  if(records.some(r=>Array.from(r.addedNodes).some(n=>n.matches?.('.bc-unified-home-layer'))||Array.from(r.removedNodes).includes(layer)))reconcile();
 }).observe(work,{childList:true});
 const dock=shell.querySelector('.dock');
 if(dock)new MutationObserver(reconcile).observe(dock,{childList:true});
 new MutationObserver(schedule).observe(shell,{attributes:true,attributeFilter:['hidden','class']});
 addEventListener('resize',schedule);addEventListener('blackcell:desktop-ready',schedule);
 document.addEventListener('visibilitychange',schedule);
 addEventListener('pagehide',reset);
 setInterval(()=>{
  if(panel&&!checkPanel())closeCore();
  const next=identity();
  if((!!viewer()!==mapOnly.isConnected)|| (session?.uid||null)!==(next?.uid||null)||(!next&&hud.isConnected!==!!ownerView()))schedule();
 },1000);
 setInterval(schedule,30000);
 if(desktop()&&navigator.getBattery)navigator.getBattery().then(b=>{
  function update(){
   indicator(power,'Battery '+Math.round(b.level*100)+'%'+(b.charging?' · charging':''),true);
   power.lastElementChild.setAttribute('width',15*b.level);
  }
  update();b.addEventListener('levelchange',update);b.addEventListener('chargingchange',update);
 }).catch(()=>{});
 reconcile();return {reset,schedule};
}

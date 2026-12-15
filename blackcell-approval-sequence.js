(()=>{'use strict';
const src='blackcell-access-granted-david.mp3?v=20261125-approved-audio2';
// Presentation recap of checks already completed by the authenticated caller.
const steps=[
 {at:0,title:'Verifying identity',sub:'Confirming corporate identity',count:0,progress:0},
 {at:450,title:'Identity verified',sub:'Corporate identity authenticated',count:1,progress:33},
 {at:1100,title:'Clearance confirmed',sub:'Executive systems authorization active',count:2,progress:66},
 {at:1500,title:'Access granted',sub:'Initializing private workspace…',count:3,progress:100},
 {at:1950,title:'BlackCell Executive Workspace',sub:'Session active · Clearance verified',count:3,progress:100}
];
let context,bufferPromise,osBufferPromise,started=false;
const OS_SRC='blackcell-os-launch-david.mp3?v=20261125-os-launch1',OS_PLAYED='bc.os.launch-audio-played.v1';
const mobile=()=>/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>0&&matchMedia('(pointer: coarse)').matches);
const osBytes=mobile()?fetch(OS_SRC,{credentials:'same-origin'}).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null):Promise.resolve(null);
const bytesPromise=fetch(src,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer()}).catch(()=>null);
const preloaded=new Audio(src);preloaded.preload='auto';preloaded.load();
const muted=()=>{try{return localStorage.getItem('bcLandingMuted')==='1'}catch{return false}};
function prime(){
 if(muted())return;
 try{
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  context ||= new C();if(context.state==='suspended')context.resume().catch(()=>{});
  if(!bufferPromise)bufferPromise=bytesPromise.then(b=>b?context.decodeAudioData(b):null).catch(()=>null);
  if(mobile()&&!osBufferPromise)osBufferPromise=osBytes.then(b=>b?context.decodeAudioData(b):null).catch(()=>null);
 }catch{}
}
function stopEntrance(){
 try{if(window.parent!==window&&window.parent.location.origin===location.origin&&window.parent.document.getElementById('bcGlassLoginFrame')===window.frameElement)window.parent.bcLandingAudio?.cancel()}catch{}
}
function show(screen,index){
 const s=steps[index],title=screen.querySelector('#bcApprovalTitle'),sub=screen.querySelector('#bcApprovalSub');
 screen.classList.toggle('granted',s.count===3);screen.classList.toggle('welcome',index===4);
 screen.querySelector('#bcApprovalLabel').textContent='Corporate access gateway';
 title.textContent=s.title;sub.textContent=s.sub;
 for(const el of [title,sub]){el.classList.remove('bc-approval-reveal');void el.offsetWidth;el.classList.add('bc-approval-reveal')}
 screen.querySelectorAll('.bc-approval-check').forEach((c,i)=>{
  const done=i<s.count,active=i===s.count&&s.count<3;
  c.classList.toggle('done',done);c.classList.toggle('processing',active);
  c.querySelector('b').textContent=done?'✓':'';
 });
 screen.querySelector('#bcApprovalFill').style.width=s.progress+'%';
}
async function continueMobileAudio(screen,previousMedia){
 if(!mobile()||muted())return false;
 // The same verified login document and AudioContext remain alive through
 // both clips; do not navigate until the final announcement has completed.
 // Keep the final authorized workspace screen green through the OS announcement.
 show(screen,4);
 let played=false;
 if(context?.state==='running'&&osBufferPromise){
  const buffer=await Promise.race([osBufferPromise,new Promise(r=>setTimeout(()=>r(null),1200))]);
  if(buffer&&context.state==='running'){
   played=await new Promise(resolve=>{
    let source,guard,done=false;const start=context.currentTime;
    const finish=ok=>{if(done)return;done=true;clearTimeout(guard);try{source?.stop()}catch{}resolve(ok)};
    try{source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);source.onended=()=>finish(context.currentTime-start>=buffer.duration-.3);source.start();guard=setTimeout(()=>finish(false),Math.min(10000,buffer.duration*1000+1600));}catch{finish(false)}
    window.addEventListener('pagehide',()=>finish(false),{once:true});
   });
  }
 }
 if(!played&&previousMedia){
  // WebKit grants playback per media element; reuse the element that
  // successfully played approval, rather than creating another one.
  played=await new Promise(resolve=>{
   let done=false,timer;const finish=ok=>{if(done)return;done=true;clearTimeout(timer);previousMedia.removeEventListener('ended',ended);previousMedia.removeEventListener('error',error);previousMedia.pause();resolve(ok)};
   const ended=()=>finish(true),error=()=>finish(false);
   previousMedia.addEventListener('ended',ended);previousMedia.addEventListener('error',error);
   timer=setTimeout(()=>finish(false),7500);
   try{previousMedia.src=OS_SRC;previousMedia.play().catch(()=>finish(false))}catch{finish(false)}
   window.addEventListener('pagehide',()=>finish(false),{once:true});
  });
 }
 if(!played){
  try{if(window.parent!==window&&window.parent.location.origin===location.origin&&window.parent.document.getElementById('bcGlassLoginFrame')===window.frameElement)played=await window.parent.bcLandingAudio?.playOsLaunch?.()===true}catch{}
 }
 if(played)try{sessionStorage.setItem(OS_PLAYED,String(Date.now()))}catch{}
 return played;
}
async function run(navigate){
 if(started)return;started=true;
 const screen=document.getElementById('launchScreen');if(!screen){navigate();return}
 stopEntrance();document.getElementById('accessMergeScene')?.classList.remove('active','converging','approved');
 document.body.style.overflow='hidden';screen.classList.add('active');screen.setAttribute('aria-hidden','false');
 // Visual milestones use their own clock; audio never accelerates or skips them.
 show(screen,0);
 let visualCancelled=false,visualTimer=null,visualResolve;
 const visualDone=new Promise(resolve=>{visualResolve=resolve});
 const visualStart=performance.now();
 function nextVisual(i){
  if(visualCancelled)return;
  if(i>=steps.length){visualTimer=setTimeout(visualResolve,450);return;}
  visualTimer=setTimeout(()=>{if(!visualCancelled){show(screen,i);nextVisual(i+1)}},Math.max(0,steps[i].at-(performance.now()-visualStart)));
 }
 nextVisual(1);
 let node=null,media=null,clock=()=>performance.now()/1000,origin=clock(),duration=7.392625;
 if(!muted()){
  try{
   if(context?.state==='suspended')await Promise.race([context.resume().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,500))]);
   if(context?.state==='running'&&bufferPromise){
    const buffer=await Promise.race([bufferPromise,new Promise(resolve=>setTimeout(()=>resolve(null),1500))]);
    if(buffer&&context.state==='running'){node=context.createBufferSource();node.buffer=buffer;node.connect(context.destination);origin=context.currentTime;clock=()=>context.currentTime;duration=buffer.duration;node.start()}
   }
  }catch{node=null}
  if(!node){
   try{
    media=preloaded;media.currentTime=0;media.playbackRate=1;media.volume=1;
    const playing=await Promise.race([Promise.resolve(media.play()).then(()=>true).catch(()=>false),new Promise(resolve=>setTimeout(()=>resolve(false),1800))]);
    if(playing){clock=()=>media.currentTime;origin=0;if(Number.isFinite(media.duration))duration=media.duration}
    else{media.pause();media=null}
   }catch{media?.pause();media=null}
  }
 }
 if(!node&&!media){clock=()=>performance.now()/1000;origin=clock()}
 let done=false,raf=0,limit;
 const finish=()=>{if(done)return;done=true;clearTimeout(limit);cancelAnimationFrame(raf);try{node?.stop()}catch{}media?.pause();
  void visualDone.then(()=>{
   if(visualCancelled)return;
   if(mobile()&&!muted())return continueMobileAudio(screen,media).catch(()=>false);
  }).finally(()=>{if(!visualCancelled)navigate()});
 };
 if(node)node.onended=finish;
 if(media)media.addEventListener('ended',finish,{once:true});
 const tick=()=>{if(done)return;const elapsed=Math.max(0,clock()-origin);if(elapsed>=duration){finish();return}raf=requestAnimationFrame(tick)};
 // A failed or stalled media request must never strand an authorized user.
 limit=setTimeout(finish,Math.max(8000,Math.min(11000,(duration+1.2)*1000)));
 if(node||media)raf=requestAnimationFrame(tick);else finish();
 window.addEventListener('pagehide',()=>{visualCancelled=true;clearTimeout(visualTimer);visualResolve();clearTimeout(limit);cancelAnimationFrame(raf);try{node?.stop()}catch{}media?.pause()},{once:true});
}
document.addEventListener('pointerdown',prime,{capture:true,passive:true});
document.addEventListener('pointerup',prime,{capture:true,passive:true});
document.addEventListener('touchend',prime,{capture:true,passive:true});
document.addEventListener('click',prime,{capture:true,passive:true});
document.addEventListener('keydown',prime,{capture:true});
for(const id of ['login','codeForm'])document.getElementById(id)?.addEventListener('submit',prime,true);
document.getElementById('continueVerified')?.addEventListener('click',prime,true);
window.bcAccessApproval={run};
})();
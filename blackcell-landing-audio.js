(()=>{'use strict';
const button=document.getElementById('bcLandingSound');
if(!button)return;
const audio=new Audio();
audio.preload='auto';
const welcome='blackcell-welcome-david2.mp3';
const get=(storage,key)=>{try{return window[storage].getItem(key)}catch{return null}};
const set=(storage,key,value)=>{try{window[storage].setItem(key,value)}catch{}};
let muted=get('localStorage','bcLandingMuted')==='1';
let blocked=false,active=null,entrance=false;
function update(){
 const label=muted?'Enable entrance audio':blocked?'Play welcome announcement':'Mute entrance audio';
 button.setAttribute('aria-label',label);button.title=label;
 button.setAttribute('aria-pressed',String(muted));
 button.classList.toggle('sound-muted',muted||blocked);
}
function stop(){if(active)active.finish(false);audio.pause()}
function clip(src,limit){
 if(muted)return Promise.resolve(false);
 stop();blocked=false;
 return new Promise(resolve=>{
  let done=false,started=false,startTimer,finishTimer;
  const finish=ok=>{
   if(done)return;done=true;
   clearTimeout(startTimer);clearTimeout(finishTimer);
   audio.removeEventListener('playing',playing);audio.removeEventListener('ended',ended);audio.removeEventListener('error',error);
   audio.pause();if(active&&active.finish===finish)active=null;
   update();resolve(ok);
  };
  const playing=()=>{if(started)return;started=true;blocked=false;clearTimeout(startTimer);finishTimer=setTimeout(()=>finish(false),limit);update()};
  const ended=()=>finish(true),error=()=>finish(false);
  active={finish,src};
  audio.addEventListener('playing',playing);audio.addEventListener('ended',ended);audio.addEventListener('error',error);
  audio.src=src;audio.playbackRate=1;audio.volume=1;
  startTimer=setTimeout(()=>finish(false),3000);
  try{Promise.resolve(audio.play()).catch(err=>{if(done)return;blocked=err&&err.name==='NotAllowedError';finish(false)})}catch{finish(false)}
 });
}
function startEntrance(){
 entrance=true;
 // Play directly within the trusted Authorized Access click, not after navigation.
 stop();
 if(muted)return Promise.resolve('muted');
 return clip(welcome,10000).then(ok=>ok?'played':muted?'muted':'retry');
}
function cancel(){entrance=false;stop()}
button.addEventListener('click',()=>{
 if(muted||blocked){muted=false;blocked=false;set('localStorage','bcLandingMuted','0');update();if(entrance)startEntrance();}
 else{muted=true;set('localStorage','bcLandingMuted','1');stop();update()}
});
window.addEventListener('pagehide',cancel);
window.bcLandingAudio={startEntrance,cancel,playOsLaunch:()=>clip('blackcell-os-launch-david.mp3?v=20261125-os-launch1',8500)};
update();
})();

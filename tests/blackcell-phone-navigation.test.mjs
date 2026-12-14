import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyPhoneGesture} from '../blackcell-os-phone-navigation.js';
import {readFileSync} from 'node:fs';
test('Phone gesture thresholds avoid interpreting taps and diagonal movements as gestures',()=>{
 assert.equal(classifyPhoneGesture(0,-8),null);
 assert.equal(classifyPhoneGesture(12,-70),'home');
 assert.equal(classifyPhoneGesture(12,-70,true),'switcher');
 assert.equal(classifyPhoneGesture(-70,8),'next');
 assert.equal(classifyPhoneGesture(70,8),'previous');
 assert.equal(classifyPhoneGesture(70,-70),null);
 assert.equal(classifyPhoneGesture(0,70),null);
});
test('Gesture rail delegates to existing lifecycle and remains phone scoped',()=>{
 const os=readFileSync('blackcell-os.js','utf8'),css=readFileSync('blackcell-os-phone-navigation.css','utf8');
 assert.match(os,/home:\(\)=>\{closeMenu\(\);showDesktop\(\)\}/);
 assert.match(os,/close:id=>requestClose\(windows.get\(id\)\)/);
 assert.match(os,/onLock:\(\)=>\{finishGenieTransitions\(\);phoneNavigation.dismiss\(\)/);
 assert.match(css,/html\.bc-os-phone #desktop>\.os-window\[data-os-app\]:not\(\[hidden\]\)>\.os-window-head>\.traffic\{display:none!important\}/);
 assert.match(css,/safe-area-inset-left/);
 assert.match(css,/safe-area-inset-right/);
});

import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
test('Real Chromium checks phone window geometry and recent-app actions',async()=>{
 const html=readFileSync('blackcell-os.html','utf8');
 const styles=[...html.matchAll(/href="([^"?]+\.css)(?:\?[^"]*)?"/g)].map(m=>m[1]);
 const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/fixture'){
   const mode=url.searchParams.get('mode')||'phone';
   res.writeHead(200,{'content-type':'text/html'});
   res.end('<!doctype html><html class="bc-os-'+mode+'"><head><meta name="viewport" content="width=device-width,initial-scale=1">'+styles.map(p=>'<link rel="stylesheet" href="/'+p+'">').join('')+'<style>body{margin:0}#desktop{position:relative;width:100vw;height:100dvh;--bc-phone-native-inset:54px}</style></head><body><div id="desktop" class="shell"><div class="wallpaper"></div><header class="topbar"><nav class="menubar"><button>File</button></nav></header><main class="workspace"></main><div class="dockwrap"><div class="dock"><button>App</button></div></div><section class="os-window is-max" data-os-app="photoledger"><div class="os-window-head"><div class="traffic"><button class="os-traffic-control">x</button></div><span>REDLINE</span></div><div class="os-window-body"></div></section></div><script type="module">import {mountPhoneNavigation} from "/blackcell-os-phone-navigation.js"; const host=document.querySelector("#desktop"),win=host.querySelector(".os-window"),traffic=host.querySelector(".traffic");let list=[{id:"a",title:"App A"}],home=0,opened="",closed="";const nav=mountPhoneNavigation({host,allowed:()=>'+(mode==='phone')+',apps:()=>list,activeId:()=>"a",home:()=>home++,open:id=>opened=id,close:async id=>{closed=id;list=[]}}); const rail=host.querySelector(".bc-phone-gesture-rail"),dialog=host.querySelector(".bc-phone-switcher");const m=(key,val)=>document.body.dataset[key]=String(val);if("'+mode+'"==="phone"){const r=win.getBoundingClientRect(),q=rail.getBoundingClientRect();m("layout",r.top>=53&&r.bottom<=q.top+1&&r.width<=innerWidth&&r.height>100);m("traffic",getComputedStyle(traffic).display==="none");rail.querySelector(".bc-phone-home-indicator").click();m("home",home===1);rail.querySelector(".bc-phone-recent-button").click();m("switcher",dialog.open);dialog.querySelector(".bc-phone-recent-launch").click();m("open",opened==="a"&&!dialog.open);rail.querySelector(".bc-phone-recent-button").click();dialog.querySelector(".bc-phone-recent-close").click();await new Promise(r=>setTimeout(r,25));m("close",closed==="a"&&!!dialog.querySelector(".bc-phone-switcher-empty"));nav.dismiss();m("dismiss",!dialog.open)}else{m("desktop",getComputedStyle(rail).display==="none"&&getComputedStyle(traffic).display!=="none");if(!document.documentElement.classList.contains("bc-os-tablet")){const bar=host.querySelector(".topbar"),dock=host.querySelector(".dock button"),max=win.getBoundingClientRect();m("glass",Math.abs(host.querySelector(".wallpaper").getBoundingClientRect().top-host.getBoundingClientRect().top)<1&&getComputedStyle(bar).backgroundColor==="rgba(0, 0, 0, 0.26)"&&getComputedStyle(bar).opacity==="1");m("scale",Math.abs(bar.getBoundingClientRect().height-28)<1&&dock.getBoundingClientRect().width<=42&&Math.abs(max.top-28)<1&&Math.abs(max.width-host.clientWidth)<2);win.classList.remove("is-max");const r=win.getBoundingClientRect();m("floating",r.width>=host.clientWidth*.70&&r.width<=host.clientWidth*.82&&r.left>0&&r.top>=28&&r.bottom<host.clientHeight);host.classList.add("os-dock-auto-hide");win.classList.add("is-max");const auto=win.getBoundingClientRect();m("autohide",Math.abs(auto.bottom-host.getBoundingClientRect().bottom)<2)}}</script></body></html>');
   return;
  }
  const p=url.pathname.slice(1);
  if(styles.includes(p)||p==='blackcell-os-phone-navigation.js'){res.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':'text/css'});res.end(readFileSync(p));return}
  res.writeHead(404);res.end();
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 try{
  for(const [mode,w,h] of [['phone',390,844],['phone',844,390],['tablet',820,1180],['desktop',1280,900]]){
   const child=spawn(process.env.CHROME||'google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--window-size='+w+','+h,'--virtual-time-budget=1800','--dump-dom','http://127.0.0.1:'+server.address().port+'/fixture?mode='+mode]);
   let out='',err='';child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>err+=d);
   const exit=await new Promise(ok=>{const timer=setTimeout(()=>{child.kill('SIGKILL');ok(124)},25000);child.once('exit',c=>{clearTimeout(timer);ok(c??1)});child.once('error',()=>{clearTimeout(timer);ok(1)})});
   assert.equal(exit,0,err.slice(-500));for(const key of mode==='phone'?['layout','traffic','home','switcher','open','close','dismiss']:mode==='desktop'?['desktop','glass','scale','floating','autohide']:['desktop'])assert.match(out,new RegExp('data-'+key+'="true"'),mode+' '+key+' '+out.slice(0,1200));
  }
 }finally{await new Promise(ok=>server.close(ok))}
});

test('Compact desktop proportions load last and do not change tablet or phone layout',()=>{const css=readFileSync('blackcell-os-desktop-scale.css','utf8'),html=readFileSync('blackcell-os.html','utf8'),os=readFileSync('blackcell-os.js','utf8');assert.match(css,/html:not\(\.bc-os-phone\):not\(\.bc-os-tablet\) #desktop\.shell/);assert.match(css,/--bc-desktop-menu-height:28px/);assert.match(css,/--bc-desktop-dock-height:62px/);assert.match(html,/blackcell-os-desktop-scale.css\?v=20261129-3/);assert.match(os,/if\(id==='photoledger'\)\{if\(touchOS\(\)\)w.classList.add\('is-max'\)/);assert.match(os,/r.el.classList.toggle\('is-max',saved.maximized===true\)/)});

import {genieFrames,animateGenie} from '../blackcell-os-genie.js';
test('Genie animation targets the dock and reverses without duplicating the window',()=>{
 const from={left:100,top:60,width:800,height:500},to={left:920,top:820,width:40,height:40};
 const frames=genieFrames(from,to),reverse=genieFrames(from,to,true);
 assert.equal(frames.length,17);assert.equal(frames[0].offset,0);assert.equal(frames.at(-1).offset,1);
 assert.match(frames[0].transform,/translate\(0px,0px\) scale\(1,1\)/);
 assert.equal(reverse[0].transform,frames.at(-1).transform);assert.equal(reverse.at(-1).transform,frames[0].transform);
 assert.notEqual(frames[8].clipPath,frames[0].clipPath);
 assert.equal(genieFrames({...from,width:0},to).length,0);
 const el={getBoundingClientRect:()=>from,animate:(frames,opts)=>({frames,opts})};
 assert.equal(animateGenie(el,to).opts.duration,450);
});
test('Desktop Genie preserves the existing window and respects reduced motion and lock',()=>{
 const os=readFileSync('blackcell-os.js','utf8');
 assert.match(os,/desktopPrefs.reduceMotion/);
 assert.match(os,/prefers-reduced-motion: reduce/);
 assert.match(os,/onLock:\(\)=>\{finishGenieTransitions\(\)/);
 assert.match(os,/\['Minimize','−',\(\)=>minimizeWindow\(r\)\]/);
 assert.match(os,/startGenie\(r,target,false,\(\)=>suspend\(r\)\)/);
 assert.match(os,/startGenie\(r,restoreTarget,true\)/);
 assert.match(os,/function suspend\(r\)\{[^}]*cancelGenie\(r\);r\.el\.hidden=true/);
});

// The same final viewport contract covers unknown future app IDs.
test('Full-size phone windows reserve real hardware insets only and share one app contract',()=>{
 const page=readFileSync('blackcell-os.html','utf8');
 const block=page.match(/<style id="bc-universal-mobile-fullscreen-20261211">([\s\S]*?)<\/style>/)?.[1];assert.ok(block);
 assert.match(block,/--bc-phone-app-top:env\(safe-area-inset-top,0px\)/);
 assert.match(block,/--bc-phone-app-bottom:calc\(env\(safe-area-inset-bottom,0px\) \+ var\(--bc-app-gesture-height\)\)/);
 assert.match(block,/\.os-window\[data-os-app\]:not\(\.os-chat-popout\):not\(\[hidden\]\)/);
 assert.match(block,/height:var\(--bc-touch-height,100dvh\)!important/);
 assert.match(block,/\.bc-os-keyboard[\s\S]*bottom:0!important/);
 assert.doesNotMatch(block,/data-os-app="/);
 assert.doesNotMatch(readFileSync('blackcell-os-phone-navigation.css','utf8'),/--bc-phone-app-top:max\(44px/);
});

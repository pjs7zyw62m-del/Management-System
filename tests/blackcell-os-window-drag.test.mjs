import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const os=readFileSync('blackcell-os.js','utf8');
const begin=os.indexOf('// Desktop titlebar drag:');
const end=os.indexOf('\n}\nlet appContext',begin);
assert.ok(begin>=0&&end>begin,'Window drag controller available');
const helpers=os.match(/function desktopWindowLeft\([^\n]+/)[0];

function makeWindow({maximized=true,fullscreen=false,touch=false}={}){
 const local=new Map(),global=new Map(),classes=new Set([...(maximized?['is-max']:[]),...(fullscreen?['bc-os-fullscreen']:[])]);
 const add=(map,name,fn)=>map.set(name,[...(map.get(name)||[]),fn]);
 const remove=(map,name,fn)=>map.set(name,(map.get(name)||[]).filter(x=>x!==fn));
 const emit=(map,name,e)=>{for(const fn of [...(map.get(name)||[])])fn(e)};
 const w={hidden:false,isConnected:true,style:{},classList:{contains:x=>classes.has(x),add:(...keys)=>keys.forEach(k=>classes.add(k)),remove:(...keys)=>keys.forEach(k=>classes.delete(k))},
  getBoundingClientRect(){return {left:parseFloat(this.style.left)||0,top:parseFloat(this.style.top)||34,width:this.offsetWidth,height:this.offsetHeight}},
  get offsetWidth(){return parseFloat(this.style.width)||1280},get offsetHeight(){return parseFloat(this.style.height)||770}};
 const bar={title:'',addEventListener:(name,fn)=>add(local,name,fn),setPointerCapture(){},hasPointerCapture:()=>false};
 const shell={getBoundingClientRect:()=>({left:0,top:0,width:1280,height:900}),querySelector:()=>({getBoundingClientRect:()=>({height:34})})};
 const win={addEventListener:(name,fn)=>add(global,name,fn),removeEventListener:(name,fn)=>remove(global,name,fn)};
 let shellSync=0,saves=0,prevented=0;
 new Function('bar','w','touchOS','tabletWindows','innerWidth','$','window','workspaceLock','syncFullscreenShell','dockReveal','saveWorkspace',helpers+';'+os.slice(begin,end))(bar,w,()=>touch,()=>false,1280,()=>shell,win,null,()=>shellSync++,()=>{},()=>saves++);
 const evt=(x,y,button=0,target='span')=>({pointerId:7,pointerType:'mouse',buttons:1,button,clientX:x,clientY:y,target:{closest:()=>target==='button'?{}:null},preventDefault:()=>prevented++});
 return {w,classes,evt,down:e=>emit(local,'pointerdown',e),move:e=>emit(global,'pointermove',e),up:e=>emit(global,'pointerup',e),cancel:e=>emit(global,'pointercancel',e),get shellSync(){return shellSync},get saves(){return saves},get prevented(){return prevented}};
}
test('A maximized window stays maximized on click, restores after drag threshold and moves freely',()=>{
 const x=makeWindow();x.down(x.evt(530,58));assert.ok(x.classes.has('is-max'));x.move(x.evt(532,59));assert.ok(x.classes.has('is-max'));
 x.move(x.evt(650,120));assert.ok(!x.classes.has('is-max'));assert.ok(parseInt(x.w.style.width)>300);assert.ok(parseInt(x.w.style.height)>260);assert.equal(x.prevented,1);
 const left=x.w.style.left,top=x.w.style.top;x.move(x.evt(850,320));assert.notEqual(x.w.style.left,left);assert.notEqual(x.w.style.top,top);
 x.up(x.evt(850,320));assert.equal(x.saves,1);assert.equal(x.shellSync,1);assert.ok(!x.classes.has('bc-window-dragging'));
});
test('True fullscreen exits fullscreen after deliberate dragging',()=>{
 const x=makeWindow({fullscreen:true});x.down(x.evt(380,52));assert.ok(x.classes.has('bc-os-fullscreen'));x.move(x.evt(500,120));assert.ok(!x.classes.has('bc-os-fullscreen'));assert.ok(parseInt(x.w.style.width)>0);assert.equal(x.shellSync,1);
});
test('Ordinary windows can pass side edges but retain a reachable titlebar grip',()=>{
 const x=makeWindow({maximized:false});x.down(x.evt(390,60));x.move(x.evt(-9999,9999));assert.ok(parseInt(x.w.style.left)<0);assert.ok(parseInt(x.w.style.left)+x.w.offsetWidth>=260);assert.ok(parseInt(x.w.style.top)>=34);
 x.move(x.evt(9999,9999));assert.ok(parseInt(x.w.style.left)<=1280-260);assert.ok(parseInt(x.w.style.top)<=900-44);x.cancel(x.evt(9999,9999));assert.equal(x.saves,1);assert.ok(!x.classes.has('bc-window-dragging'));
});
test('Buttons, right-clicks and phone controls do not start window dragging',()=>{
 for(const [x,e] of [[makeWindow(),[530,58,0,'button']],[makeWindow(),[530,58,2]],[makeWindow({touch:true}),[530,58]]]){x.down(x.evt(...e));x.move(x.evt(850,320));assert.ok(x.classes.has('is-max'));assert.equal(x.prevented,0)}
});

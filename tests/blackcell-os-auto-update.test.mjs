import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const updater=readFileSync('blackcell-live-update.js','utf8');
const os=readFileSync('blackcell-os.js','utf8');
const settings=readFileSync('blackcell-os-settings.js','utf8');
const html=readFileSync('blackcell-os.html','utf8');

const extract=(from,to)=>{
 const a=updater.indexOf(from),b=updater.indexOf(to,a);
 assert.ok(a>=0&&b>a,'Missing update helper '+from);
 return updater.slice(a,b);
};

const visibility=new Function(extract('function visible(el){','function busy(){')+';return {visible,activityDoc};')();
const el=({hidden=false,display='block',visibility='visible',opacity='1',playing=false,src='',withinWindow=false}={})=>({
 isConnected:true,
 closest:(selector)=>selector.includes('[hidden]')&&hidden?{}:selector==='.os-window'&&withinWindow?{}:null,
 getClientRects:()=>[{}],
 ownerDocument:{defaultView:{getComputedStyle:()=>({display,visibility,opacity})}},
 paused:!playing,ended:false,currentSrc:src,getAttribute:()=>src,
 id:withinWindow?'bcCinemaStreamPlayer':'',
 dataset:{},
 contentDocument:null
});
const doc=({busyItems=[],media=[],frames=[]}={})=>({
 querySelector:()=>null,
 querySelectorAll:selector=>selector.includes('[aria-busy=')?busyItems:selector==='video,audio'?media:selector==='iframe'?frames:[]
});

test('Background and hidden UI are not false-positive auto-update blockers',()=>{
 const hiddenBusy=el({hidden:true});
 const visibleBusy=el();
 assert.equal(visibility.visible(hiddenBusy),false);
 assert.equal(visibility.visible(el({opacity:'0'})),false);
 assert.equal(visibility.visible(el({display:'none'})),false);
 assert.equal(visibility.visible(visibleBusy),true);
 assert.equal(visibility.activityDoc(doc({busyItems:[hiddenBusy]})),false);
 assert.equal(visibility.activityDoc(doc({busyItems:[visibleBusy]})),true);
 assert.equal(visibility.activityDoc(doc({media:[el({hidden:true,playing:true,src:'demo.mp4'})]})),false);
 assert.equal(visibility.activityDoc(doc({media:[el({playing:true,src:'demo.mp4'})]})),true);
 assert.equal(visibility.activityDoc(doc({frames:[el({hidden:true,src:'video',withinWindow:true})]})),false);
 assert.equal(visibility.activityDoc(doc({frames:[el({src:'video',withinWindow:true})]})),true);
});

test('All production updates are explicitly manual, including old on preferences',()=>{
 const body=extract('function autoEnabled(){','setAutoEnabled();');
 const factory=new Function('localStorage','OS_AUTO',body+';return {autoEnabled,setAutoEnabled};');
 for(const val of [null,'on','off']){
  const api=factory({getItem:()=>val,setItem:()=>{}},'bc.os.auto-updates.v1');
  assert.equal(api.autoEnabled(),false);assert.equal(api.setAutoEnabled(true),false);
 }
 assert.match(settings,/\['Automatic Updates','Off'\]/);
 assert.match(settings,/\.install\?\.\(expected\)/);
 assert.match(updater,/if\(!policyAllowsReload\(\)\|\|\(!testing&&!osRequested\)\|\|guardReason\(pending\)\)return/);
 assert.doesNotMatch(updater,/setInterval\(/);
 assert.doesNotMatch(updater,/function showOSNotice\(/);
 assert.doesNotMatch(updater,/<h2>SITE UPDATING<\/h2>/);
 assert.match(os,/checkRelease:\(\)=>\{if\(!r\.storeBusy\)showApp\('settings',\{section:'updates'\}\)\}/);
});

test('Workspace is saved before updating and sensitive arbitrary drafts are not copied',()=>{
 assert.match(os,/window\.BLACKCELL_OS_AUTOSAVE_WORKSPACE=async/);
 assert.match(os,/sessionStorage\.getItem\(workspaceKey\(\)\)/);
 assert.match(updater,/await window\.BLACKCELL_OS_AUTOSAVE_WORKSPACE\(\)/);
 assert.match(updater,/function blockingReason\(/);
 assert.match(updater,/function modified\(/);
 assert.match(updater,/function openModal\(/);
 assert.match(updater,/holds\.size>0\|\|activityDoc\(document\)/);
 for(const str of ['localStorage.clear(', 'sessionStorage.clear(', 'indexedDB.deleteDatabase(', 'caches.delete(']){
  assert.ok(!updater.includes(str),'Destructive data-clearing operation: '+str);
 }
});

test('New verified build and update release assets are consistent',()=>{
 const build=html.match(/blackcell-os-client-build" content="([^"]+)"/)?.[1];assert.ok(build);
 assert.match(html,/blackcell-live-update\.js\?v=[^"]+" defer data-mode="manual"/);
 assert.match(html,/blackcell-os\.js\?v=/);
 const raw=readFileSync('blackcell-site-version.json','utf8');assert.ok(raw.includes(build));
 assert.match(html,/localStorage\.setItem\("bc\.os\.auto-updates\.v1","off"\)/);
});

test('Release checks distinguish a partial deployment and reserve reload only after safety checks',()=>{
 assert.match(updater,/release\.build!==deployedBuild/);
 const refresh=extract('async function refresh(){','async function releaseManifest(){');
 assert.ok(refresh.indexOf('!safe(true)')<refresh.indexOf('!reserveReload(pending)'));
 assert.equal((refresh.match(/reserveReload\(pending\)/g)||[]).length,1);
 assert.match(refresh,/_bc_install/);
 assert.match(readFileSync('blackcell-site-version.json','utf8'),/"os_build":"/);
});

test('Idle retained REDLINE frames never veto a user-approved software update',()=>{
 assert.doesNotMatch(updater,/function activeRedline\(/);
 assert.doesNotMatch(updater,/REDLINE is open\. Close it/);
 assert.match(updater,/await prepare\(\)/);
 assert.match(os,/window\.BLACKCELL_OS_PREPARE_UPDATE=async/);
 assert.match(os,/result\?\.active\?\.running/);
 assert.match(os,/const needed=!!r\.storeBusy/);
 assert.match(os,/await window\.BLACKCELL_OS_AUTOSAVE_WORKSPACE\(\)/);
});

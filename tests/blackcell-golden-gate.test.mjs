import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const os=read('blackcell-os.js'),shell=read('blackcell-os.html'),settings=read('blackcell-os-settings.js'),search=read('blackcell-os-search-ask.js'),work=read('blackcell-os-macos-workspaces.js'),browser=read('blackcell-browser.js');
test('Golden Gate appearance preference is bounded and defaults safely',()=>{
 const defaults=os.slice(os.indexOf('const BASE_OS_PREFS='),os.indexOf('let settingsModule'));
 const reader=os.slice(os.indexOf('function readDesktopPrefs(){'),os.indexOf('let desktopPrefsSavedAt'));
 const readTint=new Function('raw',defaults+"\nconst preferenceStores=()=>[{name:'localStorage',store:{getItem:()=>JSON.stringify(raw)}}];const prefKey=()=>'';\n"+reader+"\nreturn readDesktopPrefs().prefs.glassTint;");
 for(const [value,expected] of [[0,0],[60,60],[100,100],[-1,60],[101,60],[1.5,60],['80',60],[undefined,60]]) assert.equal(readTint({glassTint:value}),expected);
 assert.match(os,/glassTint:100/);
 assert.match(settings,/api\.setPreference\('glassTint',Number\(glass\.value\)\)/);
 assert.match(work,/setPreference\('glassTint',Number\(tint\.value\)\)/);
});
test('Search ranks only available applications, including aliases',()=>{
 const start=search.indexOf('const aliases='),end=search.indexOf('if(matches.length)',start);
 assert.ok(start>=0&&end>start);
 const rank=new Function('q','service',search.slice(start,end)+'\nreturn matches;');
 const apps=[{id:'files',title:'BLACKCELL Files'},{id:'personalphotos',title:'BLACKCELL Photos'},{id:'browser',title:'BLACKCELL Browser'},{id:'settings',title:'Settings'},{id:'store',title:'App Store'}];
 for(const [query,expected] of [['finder','files'],['blackcell photos','personalphotos'],['web','browser'],['preferences','settings'],['app store','store'],['!!!',undefined],['administration',undefined]])assert.equal(rank(query,()=>({available:()=>apps}))[0]?.id,expected);
});
test('Workspace panels use existing authorization and preferences, and have dismissal controls',()=>{
 assert.match(work,/function showControl\(\)\{\s*if\(!allowed\(\)\)return/);
 assert.match(work,/function showNotifications\(focus=true\)\{\s*if\(!allowed\(\)\)return/);
 assert.match(work,/closeNotifications\(true\);bridge\(\)\?\.clearNotifications/);
 assert.match(work,/e\.key==='Escape'&&control/);
 assert.match(work,/attributeFilter:\['hidden'\]/);
 assert.match(os,/glassTint:desktopPrefs\.glassTint,reduceMotion:desktopPrefs\.reduceMotion/);
 assert.match(work,/bc-gg-space-count/);
 assert.match(work,/data-gg-focus/);
 assert.match(os,/classList\.toggle\('bc-gg-active-window',item===r\)/);
});
test('Browser keeps embedding restrictions and gains keyboard navigation',()=>{
 assert.match(browser,/frame\.setAttribute\('sandbox','allow-scripts allow-forms'\)/);
 assert.match(browser,/parsed\.protocol!=='https:'\|\|parsed\.username\|\|parsed\.password/);
 assert.match(browser,/ArrowLeft.*ArrowRight.*Home.*End/);
 assert.match(browser,/aria-pressed/);
});
test('Release references updated scripts and preserves accessibility overrides',()=>{
 assert.match(shell,/goldenGate=dev2/);
 assert.match(shell,/blackcell-os-macos-workspaces\.js\?v=golden-gate-dev2/);
 assert.match(shell,/prefers-reduced-transparency:reduce/);
 assert.match(shell,/prefers-contrast:more/);
 assert.match(shell,/bc-golden-gate-workspace-v2/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const dash=readFileSync('blackcell-global-uniform-dashboard.js','utf8');
test('Global Force category artwork uses existing HD portraits and safe top framing',()=>{
 const art=JSON.parse(dash.match(/^const ART=(.*);$/m)[1]);
 assert.equal(Object.keys(art).length,6);
 for(const path of Object.values(art)){
  assert.ok(existsSync('assets/maf/'+path));
  const b=readFileSync('assets/maf/'+path);
  assert.ok(b.readUInt32BE(16)>=1024 && b.readUInt32BE(20)>=1024);
 }
 assert.match(dash,/background-position:50% 0%/);
 assert.doesNotMatch(dash,/queueCategoryCovers|clearCategoryCovers/);
 assert.match(readFileSync('blackcell-os.js','utf8'),/global-uniform-dashboard\.js\?v=20261214-warroom-dominion34/);
});

test('Home banner uses one shared scene and a permanent responsive composition',()=>{
 assert.match(dash,/welcome\.append\(scene\)/);
 assert.match(dash,/assets\/war-room\/hero-hd\.webp/);
 assert.ok(existsSync('assets/war-room/hero-hd.webp'));
 assert.match(dash,/aspect-ratio:1722 \/ 584/);
 assert.match(dash,/minmax\(242px,23%\)/);
 assert.match(dash,/align-self:start;margin:20px/);
 assert.doesNotMatch(dash,/installDominionBannerLayout|ud2-layout-controls|ud2-resize|--ud-banner-height|--ud-desk-width|data-cinematic=true/);
 assert.doesNotMatch(dash,/bc\.uniform-dominion\.banner-layout/);
 assert.match(dash,/backdrop-filter:blur\(10px\)/);
});

test('Compact cinematic overlays retain live metrics and use approved asset slot',()=>{
 assert.match(dash,/7719087d-d011-4628-9431-c3a159fecab5\.png/);
 assert.ok(existsSync('7719087d-d011-4628-9431-c3a159fecab5.png'));
 assert.match(dash,/margin:20px 12px 12px 6px/);
 assert.match(dash,/font-size:clamp\(28px,2\.85cqw,46px\)/);
 assert.match(dash,/min-height:48px;min-width:0/);
 assert.match(dash,/catalogComplete\?totals\[node\.dataset\.ud2Metric\]/);
});

test('Home editorial block anchors to the upper left',()=>{
 assert.match(dash,/\.ud2-feature\{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start\}/);
 assert.match(dash,/\.ud2-copy\{align-self:flex-start;margin:0 auto 0 0;/);
});


test('Compact import sheet retains all import methods and touch-friendly actions',()=>{
 assert.match(dash,/#importDialog\{width:min\(570px,calc\(100vw - 28px\)\)/);
 assert.match(dash,/\.ud-drop-zone\{min-height:132px/);
 assert.match(dash,/\.ud-import-surface\{gap:9px/);
 assert.match(dash,/Drag & Drop Files Here/);
 assert.match(dash,/Import a folder/);
 assert.match(dash,/Originals only/);
 assert.match(dash,/@media\(pointer:coarse\)\{#importDialog/);
 assert.match(readFileSync('blackcell-os.html','utf8'),/dominion=20261214-warroom-dominion34/);
});


test('Banner uses a single-line heading and subtitle with a concise description',()=>{
 assert.match(dash,/headline\.append\(el\('span','Uniform Dominion'\)\)/);
 assert.match(dash,/Explore global forces, organizations, and uniform history\./);
 assert.doesNotMatch(dash,/A comprehensive military and service uniform archive/);
 assert.match(dash,/font-size:clamp\(13px,9cqw,31px\);font-weight:800;letter-spacing:-\.015em;white-space:nowrap/);
 assert.match(dash,/align-items:center;gap:7px;font-family:Arial/);
 assert.match(dash,/h2 span:first-child:before\{content:none;display:none\}/);
 assert.match(dash,/\.ud-ref-subtitle\{width:max-content;max-width:100%;white-space:nowrap/);
 assert.match(dash,/-webkit-line-clamp:2;overflow:hidden/);
});


test('Shared battlefield has no directional darkening overlay',()=>{
 const overlays=[...dash.matchAll(/#dominionWelcome\.ud2-home:before\{([^}]+)\}/g)].map(m=>m[1]);
 assert.deepEqual(overlays,['content:none;display:none;background:none']);
 assert.match(dash,/text-shadow:0 1px 3px #000d,0 2px 8px #0009/);
});

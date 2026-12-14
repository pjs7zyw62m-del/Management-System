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
 assert.match(readFileSync('blackcell-os.js','utf8'),/global-uniform-dashboard\.js\?v=20261214-warroom-dominion27/);
});

test('Home banner uses one shared scene and independent saved resize controls',()=>{
 assert.match(dash,/welcome\.append\(scene\)/);
 assert.match(dash,/assets\/war-room\/hero-hd\.webp/);
 assert.ok(existsSync('assets/war-room/hero-hd.webp'));
 assert.match(dash,/--ud-desk-width/);
 assert.match(dash,/--ud-banner-height/);
 assert.match(dash,/installDominionBannerLayout\(welcome,desk\)/);
 assert.match(dash,/bc\.uniform-dominion\.banner-layout\.v2\./);
 assert.match(dash,/data-cinematic=true/);
 assert.match(dash,/pointermove/);
 assert.match(dash,/backdrop-filter:blur\(10px\)/);
});

test('Compact cinematic overlays retain live metrics and use approved asset slot',()=>{
 assert.match(dash,/7719087d-d011-4628-9431-c3a159fecab5\.png/);
 assert.ok(existsSync('7719087d-d011-4628-9431-c3a159fecab5.png'));
 assert.match(dash,/width:23,height:null,cinematic:false/);
 assert.match(dash,/font-size:clamp\(28px,2\.85cqw,46px\)/);
 assert.match(dash,/min-height:48px;min-width:0/);
 assert.match(dash,/catalogComplete\?totals\[node\.dataset\.ud2Metric\]/);
});

test('Home editorial block anchors to the upper left',()=>{
 assert.match(dash,/\.ud2-feature\{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start\}/);
 assert.match(dash,/\.ud2-copy\{align-self:flex-start;margin:0 auto 0 0;/);
});

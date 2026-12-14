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
 assert.match(readFileSync('blackcell-os.js','utf8'),/global-uniform-dashboard\.js\?v=20261213-warroom-dominion11a/);
});

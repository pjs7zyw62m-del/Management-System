import assert from 'node:assert/strict';
import {eligibleStudioPhoto,validStudioRegion,blankStudioLabel,studioCandidate} from '../blackcell-gunner-intelligence-studio.js';
const photo={id:'00000000-0000-0000-0000-000000000001',hash:'a'.repeat(64),type:'image/jpeg'};
const countries=[['US','United States'],['GB','United Kingdom']],categories=['Military'],branches=(c)=>c==='US'?['Marine Corps']:['British Army'],styles={Military:['Utility']};
const good={country:'US',category:'Military',branch:'Marine Corps',style:'Utility',pattern:'Woodland MARPAT'};
const tests=[
['eligible private photo',()=>assert(eligibleStudioPhoto(photo))],
['explicit photo excluded',()=>assert(!eligibleStudioPhoto({...photo,adult:true}))],
['video excluded',()=>assert(!eligibleStudioPhoto({...photo,type:'video/mp4'}))],
['malformed photo identity rejected',()=>assert(!eligibleStudioPhoto({...photo,hash:'invalid'}))],
['valid region',()=>assert(validStudioRegion({x:.1,y:.1,w:.5,h:.5}))],
['negative region rejected',()=>assert(!validStudioRegion({x:-.1,y:.1,w:.5,h:.5}))],
['overflowing region rejected',()=>assert(!validStudioRegion({x:.8,y:.1,w:.5,h:.5}))],
['non-finite region rejected',()=>assert(!validStudioRegion({x:NaN,y:.1,w:.5,h:.5}))],
['zero area rejected',()=>assert(!validStudioRegion({x:.1,y:.1,w:0,h:.5}))],
['valid candidate mapped',()=>assert.deepEqual(studioCandidate(good,countries,categories,branches,styles),{...blankStudioLabel(),...good})],
['country and branch validated independently',()=>assert.equal(studioCandidate({...good,country:'GB'},countries,categories,branches,styles).branch,'Unassigned')],
['unknown country remains unassigned',()=>assert.equal(studioCandidate({...good,country:'ZZ'},countries,categories,branches,styles).country,'')],
['unknown service category rejected',()=>assert.equal(studioCandidate({...good,category:'unknown'},countries,categories,branches,styles).category,'')],
['unknown uniform style rejected',()=>assert.equal(studioCandidate({...good,style:'unknown'},countries,categories,branches,styles).style,'Unclassified')],
['mixed photo independent records',()=>{const a=studioCandidate(good,countries,categories,branches,styles);const b=studioCandidate({...good,country:'GB',branch:'British Army',pattern:'MTP'},countries,categories,branches,styles);assert.equal(a.country,'US');assert.equal(b.country,'GB');assert.equal(a.branch,'Marine Corps');assert.equal(b.branch,'British Army');assert.notEqual(a,b)}]
];for(const [n,fn] of tests){fn();console.log('PASS',n)}console.log(tests.length+' tests passed');

import {readFileSync} from 'node:fs';
const source = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
assert.match(source('blackcell-os.html'), /blackcell-os\.js\?[^'"]*vostekStudio=20261218-pages1/);
assert.match(source('blackcell-os.js'), /blackcell-global-uniform-dashboard\.js\?[^'"]*vostekStudio=20261218-pages1/);
assert.match(source('blackcell-global-uniform-dashboard.js'), /createGunnerIntelligenceStudio\(/);
assert.doesNotMatch(source('blackcell-global-uniform-dashboard.js'), /createVostekWorkspace\(|vostek\.attach\(/);
console.log('PASS: public publishing loader chain targets VOSTEK 4.0, with no legacy mount');

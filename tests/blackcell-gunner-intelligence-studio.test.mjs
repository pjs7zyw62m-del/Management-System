import assert from 'node:assert/strict';
import {eligibleStudioPhoto,validStudioRegion,blankStudioLabel,studioCandidate,photoQuestion,proposedVisionRegions} from '../blackcell-gunner-intelligence-studio.js';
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
assert.match(source('blackcell-os.html'), /blackcell-os\.js\?[^'"]*vostekStudio=20261218-registry1/);
assert.match(source('blackcell-os.js'), /blackcell-global-uniform-dashboard\.js\?[^'"]*vostekStudio=20261218-registry1/);
assert.match(source('blackcell-global-uniform-dashboard.js'), /createGunnerIntelligenceStudio\(/);
assert.doesNotMatch(source('blackcell-global-uniform-dashboard.js'), /createVostekWorkspace\(|vostek\.attach\(/);
console.log('PASS: public publishing loader chain targets VOSTEK 4.3.1, with no legacy mount');

assert(photoQuestion('How many men do you see?'));
assert(photoQuestion('Do you see the photo?'));
assert(photoQuestion('What color is the uniform?'));
assert(!photoQuestion('Hello Gunner'));
const proposals=proposedVisionRegions({complete:true,regions:[{...good,x:.1,y:.1,w:.2,h:.3,observation:'Fabric visibly green'},{...good,x:.9,y:.2,w:.3,h:.4}]},countries,categories,branches,styles);
assert.equal(proposals.length,1);
assert.equal(proposals[0].state,'draft');
assert.equal(proposals[0].label.notes,'Fabric visibly green');
assert.equal(proposedVisionRegions({complete:false,regions:[{...good,x:.1,y:.1,w:.2,h:.3}]},countries,categories,branches,styles).length,0);
console.log('PASS: visual question routing; invalid/incomplete boxes rejected; proposals never approved');

import {cueReceipt,cueSignal,independentCueSummary,rankedComparisonReceipt} from '../blackcell-gunner-intelligence-studio.js';
const cueHash='a'.repeat(64),unseen={status:'not_visible',observation:'',box:null};
const observed={status:'visible',observation:'Flag patch',box:{x:.1,y:.1,w:.1,h:.1},country_code:'US'};
const cueResult={state:'completed',complete:true,verified:false,regions:[],cues:{schema:'vostek-cues-v1',review_only:true,calibrated:false,image_sha256:cueHash,observations:{flag_trf:observed,pocket_collar:unseen,rank_slide:unseen,service_tape:{...unseen,service_text:''}}}};
assert(cueReceipt(cueResult,cueHash));
assert(!cueReceipt(cueResult,'b'.repeat(64)));
assert(!cueReceipt({...cueResult,complete:false},cueHash));
assert(!cueReceipt({...cueResult,cues:{...cueResult.cues,calibrated:true}},cueHash));
assert.equal(cueSignal('flag_trf',observed,{label:{country:'US'}}),'suggested_match');
assert.equal(cueSignal('flag_trf',observed,{label:{country:'GB'}}),'suggested_conflict');
assert.equal(cueSignal('pocket_collar',observed,{label:{country:'US'}}),'unassessed');
assert.deepEqual(independentCueSummary({flag_trf:'match',rank_slide:'conflict'}),{match:1,conflict:1,unassessed:2});
const label={country:'US',category:'Military',branch:'Marine Corps',style:'Utility',era:'',pattern:'Woodland MARPAT'};
const pred={...label,score:.90,margin:.03,mode:'multi_class'};
const actual={schema:'vostek-comparison-v1',review_only:true,calibrated:false,candidates:[{label,score:.90,swatch:null},{label:{...label,country:'GB',branch:'British Army',pattern:'MTP'},score:.87,swatch:null}]};
assert(await rankedComparisonReceipt(actual,pred,countries,categories,branches,styles));
assert.equal(await rankedComparisonReceipt({...actual,candidates:[actual.candidates[0]]},pred,countries,categories,branches,styles),null);
assert.equal(await rankedComparisonReceipt({...actual,candidates:[actual.candidates[0],{...actual.candidates[1],score:.81}]},pred,countries,categories,branches,styles),null);
console.log('PASS: multi-cue digest binding, abstention, independent review counts and ranked receipt consistency');

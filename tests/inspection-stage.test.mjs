import assert from 'node:assert/strict';
import {INSPECTION_STAGES,inspectionReceipt,marginInspection} from '../blackcell-gunner-intelligence-studio.js';
assert.equal(INSPECTION_STAGES.length,12);
assert.equal(new Set(INSPECTION_STAGES).size,12);
const receipt={state:'completed',complete:true,verified:false,regions:[{x:.2,y:.2,w:.1,h:.2},{x:.5,y:.5,w:.1,h:.12}],perception:{person_proposals:2,persons_with_regions:2,displayed_regions:2,review_only:true}};
assert.deepEqual(inspectionReceipt(receipt),{person_proposals:2,persons_with_regions:2,displayed_regions:2});
for(const bad of [
 {...receipt,complete:false},{...receipt,verified:true},{...receipt,state:'running'},
 {...receipt,perception:undefined},{...receipt,perception:{...receipt.perception,person_proposals:1}},
 {...receipt,perception:{...receipt.perception,displayed_regions:3}},
 {...receipt,regions:[{},{}]},
 {...receipt,perception:{...receipt.perception,review_only:false}},
 {...receipt,perception:{...receipt.perception,person_proposals:'2'}}
])assert.equal(inspectionReceipt(bad),null);
assert.deepEqual(inspectionReceipt({...receipt,regions:[],perception:{person_proposals:0,persons_with_regions:0,displayed_regions:0,review_only:true}}),{person_proposals:0,persons_with_regions:0,displayed_regions:0});
assert.deepEqual(marginInspection(null),{status:'Not measured',margin:null});
assert.deepEqual(marginInspection({score:.9,mode:'reference_similarity',margin:1}),{status:'Similarity only',margin:null});
assert.deepEqual(marginInspection({score:.9,margin:.03}),{status:'Ambiguous · review required',margin:.03});
assert.deepEqual(marginInspection({score:.9,margin:.08}),{status:'Candidate · review required',margin:.08});
assert.deepEqual(marginInspection({score:.9,margin:NaN}),{status:'Similarity only',margin:null});
console.log('PASS: all 12 stages, valid/invalid/empty receipts, single class abstention and margin review gates');

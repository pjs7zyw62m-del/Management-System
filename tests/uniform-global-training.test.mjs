import test from 'node:test';
import assert from 'node:assert/strict';
import {MODEL,DIM,normalizeVector,matchReferences,coverage,validateReference} from '../blackcell-uniform-training-index.js';
const v=(i=0)=>Array.from({length:DIM},(_,j)=>j===i?1:0);
const ref=(id,country='US',role='train',vector=v())=>({hash:id.toString(16).padStart(64,'0'),country,category:'Military',branch:'Army',style:'BDU',era:'',pattern:'',role,verified:true,model:MODEL,vector,source:'archive',name:'reference',notes:'',sourceUrl:'',license:'Owner verified archive'});
test('normalize only valid model dimensions and reject invalid numeric values',()=>{assert.equal(normalizeVector([1,2]),null);assert.equal(normalizeVector(Array(DIM).fill(0)),null);assert.equal(normalizeVector([...v().slice(0,-1),Infinity]),null);assert.deepEqual(normalizeVector(v()),v())});
test('coverage includes nations with zero training data and separates held-out examples',()=>{const result=coverage([['US','United States'],['GB','United Kingdom'] ],['Military','EMS'],[ref(1),ref(2,'US','holdout')]);assert.deepEqual(result[0].services[0],{category:'Military',train:1,holdout:1,indexed:1});assert.deepEqual(result[1].services[0],{category:'Military',train:0,holdout:0,indexed:0})});
test('distinct verified references and a competing class support review-only matching',()=>{const r=matchReferences(v(),[ref(1),ref(2),ref(3),ref(4,'GB','train',v(1))]);assert.equal(r.country,'US');assert.equal(r.examples,3);assert.equal(r.supported,true);assert.equal(r.reviewOnly,true)});
test('holdout, duplicates, unverified and exact original are excluded',()=>{const r=matchReferences(v(),[ref(1),ref(1),ref(2),ref(3,'GB','holdout'),{...ref(4),verified:false},ref(5,'GB','train',v(1))],{excludeHash:ref(2).hash});assert.equal(r.examples,1);assert.equal(r.supported,false);assert.equal(matchReferences(v(),[ref(1,'US','holdout')]),null)});
test('external image provenance and actual country/service are required',()=>{const r=ref(1);assert.equal(validateReference(r,['US'],['Military']),true);assert.equal(validateReference({...r,country:'XX'},['US'],['Military']),false);assert.equal(validateReference({...r,source:'licensed',sourceUrl:'',license:''},['US'],['Military']),false);assert.equal(validateReference({...r,source:'licensed',sourceUrl:'https://example.org/reference',license:'CC BY 4.0'},['US'],['Military']),true)});

import {readFileSync} from 'node:fs';
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Intelligence entry points remain usable even with a blocked catalog',()=>{
 const s=source('blackcell-global-uniform-dashboard.js');
 assert.match(s,/loading=false;render\(true,currentScroll\)/);
 assert.doesNotMatch(s,/scanButton\.disabled=busy\|\|loading/);
 assert.match(s,/item\('◇','Uniform Intelligence'/);
 const i=source('blackcell-uniform-inbox-intelligence.js');
 assert.match(i,/open\(\)\{if\(!enabled\(\)\)return;try\{if\(!dialog\.open\)dialog\.showModal\(\);render\(\)/);
 assert.match(i,/scan\.disabled=scanning\|\|applying\|\|!rows\.length\|\|!canStart\(\)/);
 assert.match(i,/apply\.disabled=scanning\|\|applying\|\|!chosen\.size\|\|!canStart\(\)/);
 const t=source('blackcell-uniform-training-center.js');
 assert.match(t,/open\(\)\{if\(!active\(\)\|\|busy\)return;try\{if\(!dialog\.open\)dialog\.showModal\(\)/);
});

test('BLACKCELL command center uses bounded private previews and real classification evidence',()=>{
 const s=source('blackcell-uniform-inbox-intelligence.js');
 assert.match(s,/BLACKCELL CORPORATION/);
 assert.match(s,/uic-layout/);
 assert.match(s,/PAGE_SIZE=24/);
 assert.match(s,/previewRunning<3/);
 assert.match(s,/if\(!r\.adult\)/);
 assert.match(s,/Not calibrated/);
 assert.match(s,/VPS telemetry unavailable/);
 assert.match(s,/Approve & sort/);
 assert.match(s,/dialog\.addEventListener\('close',clearPreviews\)/);
});

test('live Global Training Center exclusively uses the authenticated server library',()=>{
 const s=source('blackcell-uniform-server-training-center.js');
 assert.match(s,/https:\/\/api\.blackcellcorp\.com\/uniform-ai\/v1/);
 assert.match(s,/client\.auth\.getSession\(\)/);
 assert.match(s,/await api\('status'\)/);
 assert.match(s,/await api\('list'\)/);
 assert.match(s,/LIVE OWNER SESSION VERIFIED/);
 assert.match(s,/if\(!dialog\.open\)dialog\.showModal\(\)/);
 assert.doesNotMatch(s,/indexedDB|new Worker|openReferenceStore|matchReferences/);
 const d=source('blackcell-global-uniform-dashboard.js');
 assert.match(d,/const trainingCenter=mountUniformServerTrainingCenter\(\{shadow:sh,userId,client,drive,/);
});

import {mountUniformServerTrainingCenter} from '../blackcell-uniform-server-training-center.js';
test('Training workspace overrides narrow inherited dialog and preserves server-only workflow',()=>{
 const s=source('blackcell-uniform-server-training-center.js');
 assert.equal(typeof mountUniformServerTrainingCenter,'function');
 assert.match(s,/max-width:96vw!important/);
 assert.match(s,/bc-training-editor/);
 assert.match(s,/bc-training-metrics/);
 assert.match(s,/Add first reference/);
 assert.match(s,/await api\('add',\{reference:r,crop:pixels\}\)/);
 assert.match(s,/await api\('train'\)/);
 assert.match(s,/await api\('validate'\)/);
 assert.doesNotMatch(s,/indexedDB|new Worker|openReferenceStore|matchReferences/);
});

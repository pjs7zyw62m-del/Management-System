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
 assert.match(s,/item\('◇','VOSTEK 4\.0 · Gunner Intelligence Studio'/);
 const i=source('blackcell-uniform-inbox-intelligence.js');
 assert.match(i,/if\(embeddedHost\)dialog\.hidden=false;else dialog\.showModal\(\);render\(\)/);
 assert.match(i,/scan\.disabled=scanning\|\|applying\|\|!rows\.length\|\|!canStart\(\)/);
 assert.match(i,/apply\.disabled=scanning\|\|applying\|\|!chosen\.size\|\|!canStart\(\)/);
 const t=source('blackcell-uniform-training-center.js');
 assert.match(t,/open\(\)\{if\(!active\(\)\|\|busy\)return;try\{if\(!dialog\.open\)dialog\.showModal\(\)/);
});

test('BLACKCELL command center uses bounded private previews and real classification evidence',()=>{
 const s=source('blackcell-uniform-inbox-intelligence.js');
 assert.match(s,/BLACKCELL CORPORATION/);
 assert.match(s,/uic-layout/);
 assert.match(s,/PAGE_SIZE=12/);
 assert.match(s,/previewRunning<1/);
 assert.match(s,/if\(previewsEnabled&&!r\.adult&&!scanning&&!applying\)/);
 assert.match(s,/Not calibrated/);
 assert.match(s,/VPS telemetry unavailable/);
 assert.match(s,/Approve & sort/);
 assert.match(s,/function releasePanel\(\)\{previewsEnabled=false;list\.replaceChildren\(\);inspector\.replaceChildren\(\);clearPreviews\(\)/);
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
 assert.match(d,/const vostek=createGunnerIntelligenceStudio\(\{shadow:sh,alive:usable,allowed:\(\)=>usable\(\)&&!userPreview\(\)/);assert.doesNotMatch(d,/const trainingCenter=mountUniformServerTrainingCenter\(/);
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

import {createVostekWorkspace} from '../blackcell-vostek.js';
import {safePreviewDimensions} from '../blackcell-uniform-inbox-intelligence.js';
test('reject malformed and oversize JPEGs before decoding',()=>{
 const jpeg=(w,h)=>Uint8Array.from([255,216,255,192,0,11,8,h>>8,h&255,w>>8,w&255,1,1,17,0]);
 assert.equal(safePreviewDimensions(jpeg(960,960)),true);
 assert.equal(safePreviewDimensions(jpeg(4000,3000)),false);
 assert.equal(safePreviewDimensions(jpeg(1280,1280)),false);
 assert.equal(safePreviewDimensions(Uint8Array.from([255,216,255,192,0,0])),false);
});
test('VOSTEK shares one dialog and blocks switching during operations',()=>{
 const original=globalThis.document;
 class Node {constructor(tag){this.tag=tag;this.children=[];this.open=false;this.listeners={};this.attributes={}}append(...nodes){this.children.push(...nodes)}replaceChildren(...nodes){this.children=[...nodes]}setAttribute(k,v){this.attributes[k]=v}addEventListener(k,f){this.listeners[k]=f}showModal(){this.open=true}close(){this.open=false;this.listeners.close?.()}remove(){this.removed=true}}
 try{
  globalThis.document={createElement:tag=>new Node(tag)};
  const shadow=new Node('shadow'),events=[],visibility=[];let busy=false;
  const make=key=>({open(){events.push('open '+key)},leave(){events.push('leave '+key);return true},canLeave:()=>!busy,dispose(){events.push('dispose '+key)}});
  const app=createVostekWorkspace({shadow,alive:()=>true,onVisibility:v=>visibility.push(v)});
  app.attach(make('scanner'),make('training'));app.open('overview');assert.deepEqual(events,[]);
  const all=n=>[n,...n.children.flatMap(all)];
  const findButton=label=>all(shadow).find(n=>n.tag==='button'&&n.textContent===label);
  app.open('stage5');findButton('Next stage →').onclick();assert.ok(all(shadow).some(n=>n.textContent==='VOSTEK V2 / STEP 06'));assert.ok(all(shadow).some(n=>n.textContent==='Status: proposed · not deployed or validated.'));
  app.open('stage13');assert.ok(all(shadow).some(n=>n.textContent==='VOSTEK V2 / STEP 13'));findButton('Next stage →').onclick();assert.ok(all(shadow).some(n=>n.textContent==='VOSTEK V2 / STEP 14'));assert.ok(all(shadow).some(n=>n.textContent==='Status: proposed · not deployed or validated.'));findButton('Next stage →').onclick();assert.ok(all(shadow).some(n=>n.textContent==='VOSTEK V2 / STEP 15'));assert.equal(findButton('Next stage →'),undefined);assert.ok(findButton('← Previous stage'));assert.deepEqual(events,[]);app.open('scanner');assert.equal(shadow.children.length,1);assert.equal(shadow.children[0].tag,'dialog');assert.deepEqual(events,['open scanner']);
  busy=true;app.open('training');assert.equal(app.close(),false);assert.deepEqual(events,['open scanner']);
  busy=false;app.open('training');assert.deepEqual(events,['open scanner','leave scanner','open training']);assert.equal(app.close(),true);assert.deepEqual(visibility,[true,false]);assert.deepEqual(events,['open scanner','leave scanner','open training','leave training']);app.dispose();
 }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original}
});
test('VOSTEK uses one archive entry and suspends background previews',()=>{
 const s=source('blackcell-global-uniform-dashboard.js');assert.match(s,/const vostek=createGunnerIntelligenceStudio\(/);assert.doesNotMatch(s,/vostek\.attach\(|createVostekWorkspace\(/);
 assert.doesNotMatch(s,/item\('◇','Uniform Intelligence'|item\('◎','Global Training Center'/);
 assert.match(s,/while\(usable\(\)&&!vostekVisible&&running<4/);
 assert.match(s,/if\(vostekVisible\)\{warRoom\.stop\(\);return\}/);
});

test('Retained archival VOSTEK 3.0 source is not mounted by the new dashboard',()=>{const s=source('blackcell-vostek.js');assert.match(s,/VOSTEK 3\.0/);assert.match(s,/V3 INTEGRATION PENDING/);assert.match(s,/No live service, metrics or operations/);assert.match(s,/modules\[s\[4\]\]\.open\(s\[5\]\)/);assert.match(s,/previous&&!previous\.canLeave\(\)/);const d=source('blackcell-global-uniform-dashboard.js');assert.match(d,/vostek\.open\('overview'\)/);assert.doesNotMatch(d,/createVostekWorkspace\(/);const t=source('blackcell-uniform-server-training-center.js');assert.match(t,/tab=buttons\.some\(\(\[id\]\)=>id===initialTab\)/);});

test('Organize Media retains a bounded private preview while classification fields scroll',()=>{
 const s=source('blackcell-global-uniform-dashboard.js');
 assert.match(s,/sort-editor-layout/);
 assert.match(s,/sort-preview-panel/);
 assert.match(s,/sort-editor-fields\{[^}]*overflow:auto/);
 assert.match(s,/sortPreviewIndex=0;\$\('sortDialog'\)\.showModal\(\);renderSortPreview\(\)/);
 assert.match(s,/sortPreviewFlight\|\|!sortPreviewPending/);
 assert.match(s,/safePreviewDimensions\(new Uint8Array\(await blob\.arrayBuffer\(\)\)\)/);
 assert.match(s,/if\(r\.adult\|\|ratingFor\(r\)\)/);
 assert.match(s,/URL\.revokeObjectURL\(sortPreviewUrl\)/);
 assert.match(s,/if\(\$\('sortDialog'\)\.open\)renderSortPreview\(\)/);
 assert.match(s,/\$\('sortDialog'\)\.addEventListener\('close',\(\)=>\{releaseSortPreview\(\)/);
});

import {referenceRegionLayout,MAX_REFERENCE_REGIONS,MAX_ANNOTATION_REGIONS,uniformRegionLabelsAgree,groupUniformRegions,groupedRegionLayout} from '../blackcell-uniform-server-training-center.js';
test('VOSTEK packs only selected garment regions into a single bounded reference',()=>{
 const shirt={x:10,y:20,w:80,h:50},shorts={x:20,y:110,w:60,h:40};
 assert.equal(MAX_REFERENCE_REGIONS,4);
 assert.deepEqual(referenceRegionLayout([shirt],200,200),[{...shirt,dx:0,dy:0,dw:96,dh:96}]);
 assert.deepEqual(referenceRegionLayout([shorts,shirt],200,200),[
  {...shirt,dx:0,dy:0,dw:96,dh:48},{...shorts,dx:0,dy:48,dw:96,dh:48}
 ]);
 assert.throws(()=>referenceRegionLayout([],200,200));
 assert.throws(()=>referenceRegionLayout(Array(5).fill(shirt),200,200));
 assert.throws(()=>referenceRegionLayout([{...shirt,x:-1}],200,200));
 assert.throws(()=>referenceRegionLayout([{...shirt,w:19}],200,200));
 assert.throws(()=>referenceRegionLayout([{...shirt,y:180}],200,200));
 const s=source('blackcell-uniform-server-training-center.js');
 assert.match(s,/crops\.push\(draft\);if\(!compare\)selectRegion\(crops\.length-1\);invalidate\(\)/);
 assert.match(s,/pixels\.x\.checked=false;modelConsent\.x\.checked=false/);
 assert.match(s,/Undo last region/);
 assert.match(s,/Clear all regions/);
 assert.match(s,/ctx\.drawImage\(bitmap,r\.x\*sx,r\.y\*sy,r\.w\*sx,r\.h\*sy,r\.dx,r\.dy,r\.dw,r\.dh\)/);
 assert.match(s,/refs\.some\(x=>x\.hash===r\.hash\)/);
 assert.match(s,/await api\('add',\{reference:r,crop:pixels\}\)/);
});

 test('Mixed region labels cannot contaminate the V1 single-source training library',()=>{
 const marine={country:'US',category:'Military',branch:'Marine Corps',style:'PT',era:'',pattern:'',notes:''};
 const navy={...marine,branch:'Navy'};
 const region=label=>({x:10,y:20,w:80,h:50,label});
 assert.equal(uniformRegionLabelsAgree([region(marine),region({...marine})]),true);
 assert.equal(uniformRegionLabelsAgree([region(marine),region(navy)]),false);
 assert.equal(uniformRegionLabelsAgree([region(marine),region({...marine,style:'BDU'})]),false);
 assert.equal(uniformRegionLabelsAgree([region(marine),region({...marine,country:'GB'})]),false);
 assert.equal(uniformRegionLabelsAgree([region({country:'',category:'Military'})]),false);
 assert.equal(uniformRegionLabelsAgree([]),false);
 const s=source('blackcell-uniform-server-training-center.js');
 assert.match(s,/function selectRegion\(i\)/);
 assert.match(s,/if\(!compare&&!serverStatus\?\.groupedReferences&&!uniformRegionLabelsAgree\(crops\)\)/);
 assert.ok(s.indexOf('if(!compare&&!serverStatus?.groupedReferences&&!uniformRegionLabelsAgree(crops))')<s.indexOf("await api('add',{reference:r,crop:pixels})"));
 });

 test('Annotation editor allows 24 numbered regions but keeps V1 crop bounds',()=>{
 assert.equal(MAX_ANNOTATION_REGIONS,24);
 assert.equal(MAX_REFERENCE_REGIONS,4);
 const s=source('blackcell-uniform-server-training-center.js');
 assert.match(s,/regionLimit=compare\?MAX_REFERENCE_REGIONS:MAX_ANNOTATION_REGIONS/);
 assert.match(s,/Remove selected region/);
 assert.match(s,/crops\.splice\(i,1\)/);
 assert.match(s,/crops\.length<=MAX_REFERENCE_REGIONS&&compatible/);
 assert.ok(s.indexOf('if(!serverStatus?.groupedReferences&&crops.length>MAX_REFERENCE_REGIONS)')<s.indexOf("await api('add',{reference:r,crop:pixels})"));
 });

test('mixed branches and styles stay separate, identical labels share a group',()=>{
 const a={x:10,y:10,w:25,h:25,label:{country:'US',category:'Military',branch:'Marine Corps',style:'PT'}};
 const b={...a,label:{...a.label,branch:'Navy'}};
 const c={...a,label:{...a.label,style:'BDU'}};
 const groups=groupUniformRegions([a,b,a,c]);
 assert.equal(groups.length,3);assert.equal(groups[0].regions.length,2);assert.equal(groups[1].label.branch,'Navy');
 assert.equal(groupedRegionLayout(Array(24).fill(a),100,100).length,24);
 assert.throws(()=>groupUniformRegions([{...a,label:{}}]));
});

import {ANNOTATION_BUILD,annotationCapabilities} from '../blackcell-uniform-server-training-center.js';
test('Annotation Studio shows actual frontend build and verified server capability',()=>{
 assert.equal(ANNOTATION_BUILD,'3.0.4+20261214-unsortedreferences');
 assert.equal(annotationCapabilities(null).grouped,'Not verified');
 const old={storage:'server',version:'blackcell-uniform-core-v1'};
 assert.equal(annotationCapabilities(old).grouped,'Server upgrade required');
 assert.equal(annotationCapabilities({...old,groupedReferences:true}).grouped,'Enabled');
 assert.equal(annotationCapabilities({...old,groupedReferences:'true'}).grouped,'Server upgrade required');
 assert.equal(annotationCapabilities({...old,version:'wrong',groupedReferences:true}).grouped,'Not verified');
 assert.equal(annotationCapabilities(old).regionLimit,24);
});

import {trainingReadiness} from '../blackcell-uniform-server-training-center.js';
test('Training readiness uses unique original sources and exact uniform class labels',()=>{
 const r={role:'train',hash:'a',country:'US',category:'Military',branch:'U.S. Marine Corps',style:'Combat Utility Uniform',era:'2002–Present',pattern:'Desert MARPAT'};
 const result=trainingReadiness([r,{...r,hash:'b'},{...r,hash:'c',originalHash:'b'},{...r,hash:'d',pattern:'Woodland MARPAT'},{...r,hash:'e',role:'holdout'}]);
 assert.equal(result.length,2);assert.equal(result[0].count,2);assert.equal(result[1].count,1);
 assert.match(source('blackcell-uniform-server-training-center.js'),/Checking current training references on the server/);
 assert.match(source('blackcell-global-uniform-dashboard.js'),/allowed:\(\)=>usable\(\)&&!userPreview\(\)/);
});

test('Single-class testing remains capability-gated and similarity-only',()=>{const s=source('blackcell-uniform-server-training-center.js');assert.match(s,/serverStatus\?\.singleClassTraining===true/);assert.match(s,/reference_similarity/);assert.match(s,/Similarity test only/);});

test('Unsorted reset is restricted to canonical owner inbox media',()=>{
 const s=source('blackcell-global-uniform-dashboard.js');
 const helper=s.slice(s.indexOf('export function unsortedResetTargets'),s.indexOf('export function mountGlobalUniform'));
 const select=new Function(helper.replace(/^export /gm,'')+';return unsortedResetTargets;')();
 const row=(path,inbox=true,type='image/jpeg')=>({path,inbox,type});
 assert.deepEqual(select([row('owner/root/@inbox/a.jpg'),row('owner/root/@inbox/b.mp4',true,'video/mp4'),row('owner/root/Military/a.jpg'),row('other/root/@inbox/a.jpg'),row('owner/root/@inbox/../a.jpg'),row('owner/root/@inbox/c.jpg',false),row('owner/root/@inbox/file.txt',true,'text/plain')],'owner','root').map(r=>r.path),['owner/root/@inbox/a.jpg','owner/root/@inbox/b.mp4']);
 assert.match(s,/if\(window\.prompt\(/);
 assert.match(s,/drive\.remove\(\[r\.path\]\)/);
});

test('Video deletion is confined to the exact selected owner video',()=>{
 const s=source('blackcell-global-uniform-dashboard.js');
 const helper=s.slice(s.indexOf('export function videoDeleteTarget'),s.indexOf('export function mountGlobalUniform'));
 const select=new Function(helper.replace(/^export /gm,'')+';return videoDeleteTarget;')();
 const r={id:'video1',path:'owner/root/Military/a.mp4',type:'video/mp4'};
 assert.equal(select([r],r,'owner','root'),r);
 assert.equal(select([r],{...r,id:'other'},'owner','root'),null);
 assert.equal(select([r],{...r,path:'owner/root/Military/b.mp4'},'owner','root'),null);
 assert.equal(select([r],r,'other','root'),null);
 assert.equal(select([{...r,type:'image/jpeg'}],r,'owner','root'),null);
 const bad={...r,path:'owner/root/../a.mp4'};assert.equal(select([bad],bad,'owner','root'),null);
 assert.match(s,/videoDeleteButton\(active\)/);assert.match(s,/card\.append\(play,body\);if\(!userPreview\(\)&&videoManage\)card\.append\(videoDeleteButton\(r\)\)/);
 assert.match(s,/window\.confirm\('Permanently delete this video/);
});

import {VOSTEK_STAGES,normalizeKnowledgeDraft} from '../blackcell-vostek.js';
test('Fifteen-stage roadmap retains the foundation and distinguishes proposed services',()=>{
 assert.deepEqual(VOSTEK_STAGES.map(s=>s.id),Array.from({length:15},(_,i)=>'stage'+(i+1)));
 assert.equal(VOSTEK_STAGES.flatMap(s=>s.panels).length,90);
 assert.equal(VOSTEK_STAGES[13].title,'Military Uniform Classification & False-Positive Prevention');
 assert.equal(VOSTEK_STAGES[14].title,'Global Taxonomy Certification & Production Approval');
 assert.ok(VOSTEK_STAGES.every(s=>s.panels.length===6));
 assert.ok(VOSTEK_STAGES.slice(0,5).every(s=>!s.roadmap&&s.panels.some(p=>p[3].includes('V1')||p[3].includes('Not'))));
 assert.ok(VOSTEK_STAGES.slice(5).every(s=>s.roadmap&&s.validation&&s.panels.every(p=>p[2]===''&&p[3]==='Proposed · not validated')));
 assert.match(source('blackcell-vostek.js'),/i<VOSTEK_STAGES.length-1/);
 const s=source('blackcell-vostek.js');assert.match(s,/stagePage\(stage\)/);assert.match(s,/Military Knowledge Foundation/);assert.match(s,/not verified server training records/);assert.match(s,/V2 SERVICE REQUIRED/);
 const d=source('blackcell-global-uniform-dashboard.js');assert.match(d,/archiveReady:\(\)=>connected&&catalogComplete/);assert.doesNotMatch(d,/createVostekWorkspace\(/);
});
test('Knowledge drafts permit missing evidence but reject malformed URLs',()=>{
 const r={country:' United States ',branch:'U.S. Army',uniform:'ACU',source:'https://example.org/reference'};
 assert.equal(normalizeKnowledgeDraft(r).country,'United States');assert.equal(normalizeKnowledgeDraft({...r,source:''}).source,'');assert.equal(normalizeKnowledgeDraft({...r,source:'javascript:alert(1)'}),null);assert.equal(normalizeKnowledgeDraft({...r,branch:''}),null);assert.equal(normalizeKnowledgeDraft({...r,source:'https://user:secret@example.org/'}),null);
});

test('URL photo import checks HTTPS, bytes, and media types before private upload',async()=>{
 const s=source('blackcell-global-uniform-dashboard.js');
 const helper=s.slice(s.indexOf('export const UNIFORM_URL_PHOTO_LIMIT'),s.indexOf('export function mountGlobalUniform'));
 const {uniformPhotoURL,uniformPhotoFormat,fetchUniformURLPhoto}=new Function(helper.replace(/^export /gm,'')+';return {uniformPhotoURL,uniformPhotoFormat,fetchUniformURLPhoto};')();
 assert.equal(uniformPhotoURL('https://example.org/photo.jpg'),'https://example.org/photo.jpg');
 assert.throws(()=>uniformPhotoURL('http://example.org/photo.jpg'));assert.throws(()=>uniformPhotoURL('https://user:pass@example.org/photo.jpg'));assert.throws(()=>uniformPhotoURL('javascript:alert(1)'));
 assert.deepEqual(uniformPhotoFormat(Uint8Array.from([255,216,255,0])),['image/jpeg','jpg']);assert.equal(uniformPhotoFormat(new TextEncoder().encode('<html>')),null);
 const jpeg=Uint8Array.from([255,216,255,0,255,217]);
 const f=await fetchUniformURLPhoto('https://example.org/photo.jpg',{fetcher:async(u,opts)=>{assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');return new Response(jpeg,{headers:{'content-type':'image/jpeg'}})}});
 assert.equal(f.name,'photo.jpg');assert.equal(f.type,'image/jpeg');assert.equal(f.size,jpeg.length);
 await assert.rejects(fetchUniformURLPhoto('https://example.org/photo.jpg',{limit:4,fetcher:async()=>new Response(jpeg,{headers:{'content-type':'image/jpeg'}})}),/download limit/);
 await assert.rejects(fetchUniformURLPhoto('https://example.org/photo.jpg',{fetcher:async()=>new Response('<html>bad</html>',{headers:{'content-type':'image/jpeg'}})}),/does not match/);
 assert.match(s,/dropZone\.addEventListener\('drop'/);assert.match(s,/\.\.\.importQueue/);assert.match(s,/hashes\.has\(hash\)/);assert.match(s,/\[userId,ROOT,'@inbox'/);
});

import {knowledgeGroups} from '../blackcell-vostek.js';
test('Knowledge library groups camouflage variants independently and keeps country and branch scoped',()=>{
 const base={country:'United States',branch:'U.S. Army',uniform:'Army Combat Uniform (ACU)',source:'https://example.org/source'};
 const old=normalizeKnowledgeDraft({...base,pattern:'UCP'});assert.equal(old.lifecycle,'Unknown');
 const rows=[normalizeKnowledgeDraft({...base,pattern:'UCP',aliases:'Army Digital',lifecycle:'Historical'}),normalizeKnowledgeDraft({...base,pattern:'OCP',lifecycle:'Current'}),normalizeKnowledgeDraft({...base,branch:'U.S. Air Force',pattern:'OCP'})];
 const all=knowledgeGroups(rows,'United States','U.S. Army');assert.equal(all.length,1);assert.equal(all[0].records.length,2);
 assert.equal(knowledgeGroups(rows,'United States','U.S. Army','digital')[0].records[0].index,0);
 assert.equal(knowledgeGroups(rows,'United States','U.S. Army','','Current')[0].records[0].index,1);
 assert.equal(knowledgeGroups(rows,'France','U.S. Army').length,0);
});

import {normalizeKnowledgePhotos,KNOWLEDGE_PHOTO_KINDS} from '../blackcell-vostek.js';
test('Knowledge photo references keep three categories, deduplicate and preserve original links through normalization',()=>{
 const a={hash:'a'.repeat(64),name:'fabric.jpg',kind:'Camouflage only',rights:true};
 const b={hash:'b'.repeat(64),name:'uniform.jpg',kind:'Complete uniform',rights:true};
 const c={hash:'c'.repeat(64),name:'detail.jpg',kind:'Partial uniform',rights:true};
 assert.equal(KNOWLEDGE_PHOTO_KINDS.length,3);
 assert.deepEqual(normalizeKnowledgePhotos([a,a,b,c,{...a,hash:'bad'},{...b,hash:'d'.repeat(64),kind:'Other'}]),[a,b,c]);
 const record=normalizeKnowledgeDraft({country:'United States',branch:'U.S. Army',uniform:'ACU',source:'https://example.org/source',photos:[a,b,c]});
 assert.deepEqual(record.photos,[a,b,c]);assert.deepEqual(normalizeKnowledgeDraft({...record,photos:undefined}).photos,[]);
 const s=source('blackcell-vostek.js');assert.match(s,/photos:ke\.record\.photos/);assert.match(s,/Camouflage Reference Library/);assert.match(s,/Removing a link does not delete the original/);assert.match(s,/if\(!rights\.checked\)/);
 const d=source('blackcell-global-uniform-dashboard.js');assert.match(d,/async function saveKnowledgePhoto/);assert.match(d,/r\.hash===hash&&r\.type\.startsWith\('image\/'\)/);assert.match(d,/const vostek=createGunnerIntelligenceStudio\(/);assert.doesNotMatch(d,/createVostekWorkspace\(/);
});

test('Knowledge desktop inspector selects saved pattern records and opens reference uploads',()=>{const s=source('blackcell-vostek.js');assert.match(s,/BUILD 20261214-SERVER-RECOVERY1/);assert.match(s,/inspector\.append\(referenceHub\)/);assert.match(s,/photoPanel\(selected,photoRecord/);assert.match(s,/No saved camouflage records in this branch/);assert.match(s,/photoRecord=index<0\?knowledgeDrafts\.length-1:index/);});

test('Knowledge originals use isolated folder and are excluded from ordinary gallery and bulk inbox deletion',()=>{const d=source('blackcell-global-uniform-dashboard.js');const k=source('blackcell-vostek.js');assert.match(d,/knowledge=parts\[1\]==='@knowledge'/);assert.match(d,/if\(knowledgeOnly!==knowledge\)continue/);assert.match(d,/ownerCatalog=parseCatalog\(raw\);records=userPreview\(\)\?previewCatalog\(ownerCatalog\):ownerCatalog;knowledgePhotos=parseCatalog\(raw,true\)/);assert.match(d,/ROOT,'@knowledge',hash/);assert.match(d,/async function isolateKnowledgePhoto/);assert.match(d,/drive\.move\(old\.path,dest\)/);assert.match(k,/Move out of Unsorted/);assert.match(k,/Private reference folder/);});

import {knowledgeBranch,normalizeSharedBranches} from '../blackcell-vostek.js';
test('Shared-service draft uses one pattern with independent branch dates, sources and status',()=>{
 const r=normalizeKnowledgeDraft({country:'United States',branch:'U.S. Army',uniform:'DCU',pattern:'Three-Color Desert',era:'1991–2008',lifecycle:'Historical',source:'',sharedBranches:[{branch:'U.S. Navy',era:'1992–2012',lifecycle:'Historical',source:'https://example.org/navy'},{branch:'U.S. Army'},{branch:'U.S. Air Force',source:'javascript:alert(1)'}]});
 assert.equal(r.sharedBranches.length,1);assert.equal(knowledgeBranch(r,'U.S. Army').era,'1991–2008');assert.equal(knowledgeBranch(r,'U.S. Navy').era,'1992–2012');assert.equal(knowledgeBranch(r,'U.S. Air Force'),null);assert.equal(knowledgeGroups([r],'United States','U.S. Navy','','Historical')[0].records[0].index,0);assert.equal(knowledgeGroups([r],'United States','U.S. Navy','','Current').length,0);assert.deepEqual(normalizeSharedBranches(undefined,'U.S. Army'),[]);
 const s=source('blackcell-vostek.js');assert.match(s,/vk-record-card/);assert.match(s,/vk-inspector/);assert.match(s,/previewActive<3/);assert.match(s,/Shared-service usage/);
});


test('User preview excludes unreviewed and restricted items without changing owner catalog',()=>{
 const d=source('blackcell-global-uniform-dashboard.js');
 const line=d.split('\n').find(x=>x.startsWith('const previewCatalog='));
 const preview=new Function(line+';return previewCatalog;')();
 const rows=[{id:'approved',inbox:false,adult:false},{id:'pending',inbox:true,adult:false},{id:'restricted',inbox:false,adult:true}];
 assert.deepEqual(preview(rows).map(r=>r.id),['approved']);assert.equal(rows.length,3);
 assert.match(d,/Owner-only visual preview/);assert.match(d,/userPreview\(\)\|\|busy/);assert.match(d,/if\(closed\|\|pendingBrowseRestore\|\|userPreview\(\)\)return/);
 assert.match(d,/no automatic learning or verified classification/);
 assert.match(d,/ud-justified/);assert.match(d,/img\.naturalWidth\/img\.naturalHeight/);
 const os=source('blackcell-os.js');assert.match(os,/function trainingAccess\(id\)\{return id==='globaluniform'&&!preview&&active&&owner&&!leaving\}/);
});


test('macOS photo rows fit the available width, retain proportions and support bigger targets',()=>{
 const d=source('blackcell-global-uniform-dashboard.js');const helper=d.slice(d.indexOf('export function uniformGalleryRows'),d.indexOf('export function mountGlobalUniform'));
 const rows=new Function(helper.replace(/^export /gm,'')+';return uniformGalleryRows;')();
 for(const width of [280,390,700,1080,1500])for(const target of [140,260,420,620]){
  const ratios=[.66,1.5,1,2,.75,.66,1.33,1.5,3,.45,1];const result=rows(ratios,width,target,6);assert.equal(result.flatMap(r=>r.widths).length,ratios.length);let i=0;
  for(const row of result){assert.ok(row.height>0);assert.ok(row.widths.reduce((a,b)=>a+b,0)+6*(row.widths.length-1)<=width);for(const w of row.widths){assert.ok(Math.abs(w-row.height*ratios[i++])<12);}}
 }
 assert.ok(rows([1,1,1,1,1,1],1200,520)[0].height>rows([1,1,1,1,1,1],1200,220)[0].height);
 assert.match(d,/let photoSize=3/);assert.match(d,/photoResize\?\.disconnect\(\)/);assert.match(d,/range\.oninput/);assert.match(d,/wrap\.append\(controls,box\)/);assert.match(d,/photoDensity/);assert.doesNotMatch(d,/photoLabels/);assert.match(d,/Build WARROOM-DOMINION\d+/);
});

test('Photos has compact gallery controls for both views and no filename toggle',()=>{
 const source=readFileSync('blackcell-global-uniform-dashboard.js','utf8');
 assert.match(source,/function photoBrowseToolbar/);
 assert.match(source,/Gallery density/);
 assert.match(source,/Gallery view size/);
 assert.match(source,/Filter photos by country/);
 assert.match(source,/Filter photos by service/);
 assert.doesNotMatch(source,/ud-photo-admin|el\('label','Names '\)/);
 assert.match(source,/if\(\['photos','all','inbox'\]\.includes\(mode\)&&!userPreview\(\)\)controls\.append\(sortToolbar\(rs\)\);if\(mode==='photos'\)controls=photoBrowseToolbar\(controls\)/);
});

test('Knowledge uses server receipts and preserves the old device key',()=>{
 const s=source('blackcell-vostek.js');assert.match(s,/await journal\.save\('knowledge'/);assert.match(s,/localStorage\.getItem\(knowledgeKey\)/);assert.doesNotMatch(s,/localStorage\.(setItem|removeItem)\(knowledgeKey/);
});

import {US_KNOWLEDGE_BRANCH_FLAGS,knowledgeBranchFlag} from '../blackcell-vostek.js';
test('Knowledge Core uses six identified service flags without inventing others',()=>{
 assert.equal(Object.keys(US_KNOWLEDGE_BRANCH_FLAGS).length,6);
 for(const branch of Object.keys(US_KNOWLEDGE_BRANCH_FLAGS)){assert.match(knowledgeBranchFlag('United States',branch).url,/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//);}
 assert.equal(knowledgeBranchFlag('United States','Shared-service / Unknown'),null);
 assert.equal(knowledgeBranchFlag('France','Army'),null);
 assert.equal(knowledgeBranchFlag('US','United States Marine Corps').name,'U.S. Marine Corps');
});

test('Reference editor renders accessible inline feedback without changing request eligibility',()=>{
 const s=source('blackcell-uniform-server-training-center.js');
 assert.match(s,/feedback\.setAttribute\('role','status'\)/);
 assert.match(s,/formpane\.append\(feedback,result\)/);
 assert.match(s,/function editorStatus\(message\)\{if\(active\(\)\)\{feedback\.textContent=message;show\(message\)\}\}/);
 const body=s.slice(s.indexOf('async function save(gunner=false){'),s.indexOf('\n function renderValidation(){'));
 assert.match(body,/if\(!canStart\(\)\)\{editorStatus\([^}]+return\}/);
 assert.match(body,/if\(compare&&!serverStatus\?\.model\)\{editorStatus\([^}]+return\}/);
 assert.match(body,/catch\(e\)[\s\S]+else editorStatus\(String\(e\?\.message\|\|e\)\)/);
});

import {referenceSourceStates,referenceSourceMatches} from '../blackcell-uniform-server-training-center.js';
test('reference picker distinguishes unused originals, grouped training and holdout sources',()=>{
 const states=referenceSourceStates([{originalHash:'a',hash:'group1',role:'train'},{originalHash:'a',hash:'group2',role:'train'},{hash:'b',role:'holdout'},{hash:'c',role:'train'},{hash:'d',role:'train'},{hash:'d',role:'holdout'}]);
 assert.equal(states.size,4);assert.equal(states.get('a'),'trained');assert.equal(states.get('d'),'used');
 assert.equal(referenceSourceMatches(states,'new','unused'),true);assert.equal(referenceSourceMatches(states,'a','unused'),false);assert.equal(referenceSourceMatches(states,'b','unused'),false);
 assert.equal(referenceSourceMatches(states,'b','validation'),true);assert.equal(referenceSourceMatches(states,'c','trained'),true);assert.equal(referenceSourceMatches(states,'d','all'),true);
 const s=source('blackcell-uniform-server-training-center.js');assert.match(s,/referenceFilter=sel\(\[\['unused'/);assert.match(s,/refs=data.references;serverStatus=next;if\(!active\(\)\)return;refreshReferencePicker\(\)/);
});

import {eligibleArchiveReference} from '../blackcell-uniform-server-training-center.js';
test('unsorted archive images are available for verified references without weakening content eligibility',()=>{
 const r={hash:'original',type:'image/jpeg',inbox:true,country:'ZZ',category:''},categories=['Military'];
 assert.equal(eligibleArchiveReference(r,false,categories),true);
 assert.equal(eligibleArchiveReference({...r,inbox:false},false,categories),true);
 assert.equal(eligibleArchiveReference({...r,inbox:false,country:'US',category:'Military'},false,categories),true);
 assert.equal(eligibleArchiveReference({...r,adult:true},false,categories),false);
 assert.equal(eligibleArchiveReference({...r,hash:''},false,categories),false);
 assert.equal(eligibleArchiveReference({...r,type:'application/pdf'},false,categories),false);
 assert.equal(eligibleArchiveReference({...r,inbox:false,country:'US',category:'Military'},true,categories),false);
 const s=source('blackcell-uniform-server-training-center.js');assert.match(s,/if\(r&&!compare&&!r.inbox&&r.country!=='ZZ'/);
});

import {normalizeVisualV2Report} from '../blackcell-vostek.js';
test('Visual V2 report import accepts only bounded synthetic metrics and strips unrelated fields',()=>{
 const r={framework:'vostek-visual-v2-evaluation-0.1',scope:'synthetic-textile-swatches',engine:'dinov2-small-cpu',run_id:'ae8998f4-1ac9-4f8f-9ccc-21c509aaea4d',artifact_sha256:'a'.repeat(64),input_sha256:'b'.repeat(64),recorded_at:'2026-12-14T16:29:37Z',queries:6,hits_at_1:6,hits_at_5:6,mean_reciprocal_rank:1,private_photo:'discard'};
 const out=normalizeVisualV2Report(r);assert.equal(out.hit_rate_at_1,1);assert.equal(out.private_photo,undefined);
 assert.equal(normalizeVisualV2Report({...r,scope:'other'}),null);assert.equal(normalizeVisualV2Report({...r,hits_at_5:7}),null);assert.equal(normalizeVisualV2Report({...r,engine:'other'}),null);
});

async function checkVisualV2Page(createWorkspace, setDocument){
 class Node {
  constructor(tag){this.tag=tag;this.children=[];this.open=false;this.listeners={};this.attributes={};this.style={};this.isConnected=true;this.value=""}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=[...nodes]}
  setAttribute(k,v){this.attributes[k]=v}
  addEventListener(k,f){this.listeners[k]=f}
  showModal(){this.open=true}
  close(){this.open=false;this.listeners.close?.()}
  remove(){this.isConnected=false}
 }
 setDocument({createElement:tag=>new Node(tag)});
 const shadow=new Node("shadow"),calls=[];
 const journal={async list(scope){calls.push(scope);return []}};
 const m={open(){},leave(){return true},canLeave(){return true},dispose(){}};
 const app=createWorkspace({shadow,alive:()=>true,journal});
 app.attach(m,m);
 app.open("overview");
 const all=n=>[n,...n.children.flatMap(all)];
 const tab=all(shadow).find(n=>n.tag==="button"&&n.children.some(c=>c.textContent==="Visual V2 Evaluation Lab")&&n.className==="vostek-tab");
 if(!tab)throw Error("Missing lab tab");
 tab.onclick();
 await Promise.resolve();await Promise.resolve();
 const nodes=all(shadow);
 for(const label of ["Visual V2 Evaluation Lab","Refresh server history","Save report to private server","0 evaluation report(s) retrieved from private server.","No imported Visual V2 reports yet."]){if(!nodes.some(n=>n.textContent===label))throw Error("Missing rendered element: "+label)}
 if(calls.length!==1||calls[0]!=="validation")throw Error("Expected authenticated journal request");
 app.dispose();
}
test('Visual V2 lab opens from its navigation tab and loads private history',async()=>{const original=globalThis.document;try{await checkVisualV2Page(createVostekWorkspace,d=>{globalThis.document=d})}finally{if(original===undefined)delete globalThis.document;else globalThis.document=original}});

test('Scanner links to the isolated report lab without changing scan inference',()=>{const s=source('blackcell-uniform-inbox-intelligence.js'),d=source('blackcell-global-uniform-dashboard.js');assert.match(s,/Open Visual V2 Evaluation Lab/);assert.match(s,/visualLabLink\.disabled=scanning\|\|applying\|\|!openVisualEvaluation/);assert.match(s,/if\(scanning\|\|applying\|\|!alive\(\)\|\|!openVisualEvaluation\)return/);assert.doesNotMatch(d,/openVisualEvaluation:\(\)=>vostek\.open\('visualv2'\)/);assert.match(d,/createGunnerIntelligenceStudio\(/);assert.match(s,/no live inference here/);});

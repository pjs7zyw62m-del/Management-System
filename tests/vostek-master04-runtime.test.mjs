import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createGunnerIntelligenceStudio} from '../blackcell-gunner-intelligence-studio.js';
class Element extends EventTarget {
 constructor(tag){super();this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attributes={};this.value='';this.disabled=false;this.open=false;this.textContent='';this.hidden=false;}
 append(...items){this.children.push(...items)}
 replaceChildren(...items){this.children=items}
 setAttribute(k,v){this.attributes[k]=v}
 showModal(){this.open=true}
 close(){this.open=false;this.dispatchEvent(new Event('close'))}
 remove(){}
 getBoundingClientRect(){return {left:0,top:0,width:640,height:480}}
 getContext(){return {save(){},restore(){},beginPath(){},rect(){},clip(){},arc(){},fill(){},moveTo(){},lineTo(){},stroke(){},drawImage(){},strokeRect(){},fillRect(){},fillText(){},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){},getImageData(x,y,w,h){return {data:new Uint8Array(w*h*4).fill(255)}}}}
 toBlob(fn){fn(new Blob([new Uint8Array([255,216,255,1,255,217])],{type:'image/jpeg'}))}
}
globalThis.document={createElement:t=>new Element(t)};
globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=fn=>fn();
globalThis.createImageBitmap=async()=>({width:640,height:480,close(){}});
globalThis.confirm=()=>true;
const root=new Element('shadow'),blob=new Blob([new Uint8Array([255,216,255,1,255,217])],{type:'image/jpeg'}),calls=[];
let modelResponse={state:'completed',answer:'Simulated detector result',complete:true,verified:false,regions:[{x:.1,y:.2,w:.15,h:.2,observation:'P01 — predicted fabric'},{x:.5,y:.2,w:.15,h:.2,observation:'P02 — predicted fabric'}],perception:{person_proposals:2,displayed_regions:2,persons_with_regions:2,review_only:true}};
modelResponse.regions.push({x:.1,y:.6,w:.05,h:32/480,observation:'P01 — predicted fabric'},{x:.5,y:.6,w:.05,h:32/480,observation:'P02 — predicted fabric'});
modelResponse.perception.displayed_regions=4;
modelResponse.inspection={schema:'vostek-inspection-mask-v1',width:640,height:480,mask_width:8,mask_height:8,mask_bits:btoa(String.fromCharCode(...Array(8).fill(0xff))),mask_pixels:20480,review_only:true,strict_exclusion_verified:false,persons:[{id:'P01',box:{x:0,y:0,w:.5,h:1},clothing_pixels:10240,overlap_excluded_pixels:0},{id:'P02',box:{x:.5,y:0,w:.5,h:1},clothing_pixels:10240,overlap_excluded_pixels:0}],region_checks:modelResponse.regions.map((r,i)=>({person_id:'P0'+(i%2+1),x:r.x,y:r.y,w:r.w,h:r.h,pixels:[i%2?320:64,i<2?96:288,(i%2?320:64)+(i<2?96:32),i<2?192:320],inside_predicted_mask:true}))};
modelResponse.inspection.quality={schema:'vostek-quality-v1',review_only:true,semantic_gear_verified:false,
 layer_bytes:btoa(String.fromCharCode(...Array.from({length:64},(_,i)=>i%8<4?33:34))),
 persons:modelResponse.inspection.persons.map(p=>({person_id:p.id,initial:10250,overlap:0,semantic:10,boundary:10,shadow:0,bright:0,outlier:0,usable:10240,risk:0,other:0,delta_e_threshold:24})),
 region_checks:modelResponse.inspection.region_checks.map(r=>({person_id:r.person_id,pixels:r.pixels,risk_pixels:0,reference_size:r.pixels[2]-r.pixels[0]===96}))};

let multicue=false,cueJob=null;const archived=[];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const testSwatch=n=>{const rgb=Buffer.alloc(96*96*3,n);return {width:96,height:96,rgb:rgb.toString('base64'),sha256:digest(rgb),source:'verified_training_crop'}};
const prediction={country:'US',category:'Military',branch:'Marine Corps',style:'Utility',pattern:'Desert MARPAT',reviewOnly:true,score:.89,margin:.03,mode:'multi_class',supported:false,era:''};
const candidateLabel=(p)=>Object.fromEntries(['country','category','branch','style','era','pattern'].map(k=>[k,p[k]]));
globalThis.fetch=async(url,opt)=>{
 const p=JSON.parse(opt.body);calls.push([url,p.action,p.mode]);
 if(url.includes('/uniform-ai/')&&p.action==='validate')return new Response(JSON.stringify({ok:true,report:{total:4,covered:3,correct:2}}));
 if(url.includes('/uniform-ai/'))return new Response(JSON.stringify({ok:true,prediction,...(multicue?{comparison:{schema:'vostek-comparison-v1',review_only:true,calibrated:false,candidates:[{label:candidateLabel(prediction),score:.89,swatch:testSwatch(20)},{label:candidateLabel({...prediction,country:'GB',branch:'British Army',pattern:'MTP'}),score:.86,swatch:testSwatch(50)}]}}:{})}));
 if(p.action==='scan'&&p.mode==='cues'){cueJob=digest(Buffer.from(p.image,'base64'));return new Response(JSON.stringify({ok:true,provider:'Gunner Vision / qwen3-vl:2b',id:'cue-job',state:'running'}))}
 if(p.action==='result'&&p.id==='cue-job'){
  const visible={status:'visible',observation:'Rectangular flag-like patch',box:{x:.1,y:.2,w:.2,h:.1}},unknown={status:'not_visible',observation:'',box:null};
  return new Response(JSON.stringify({ok:true,provider:'Gunner Vision / qwen3-vl:2b',state:'completed',complete:true,verified:false,answer:'Review-only visual cues',regions:[],cues:{schema:'vostek-cues-v1',review_only:true,calibrated:false,image_sha256:cueJob,observations:{flag_trf:{...visible,country_code:'US'},pocket_collar:{...visible,observation:'Slanted pockets'},rank_slide:unknown,service_tape:{...unknown,service_text:''}}}}))
 }
 return new Response(JSON.stringify({ok:true,provider:'Gunner Vision / qwen3-vl:2b',...(p.action==='scan'?{id:'test-job',state:'running'}:modelResponse)}));
};
const rows=[1,2].map(n=>({id:'00000000-0000-0000-0000-00000000000'+n,hash:String(n).repeat(64),type:'image/jpeg',name:'Fixture '+n,path:'test',size:blob.size}));
const studio=createGunnerIntelligenceStudio({shadow:root,alive:()=>true,allowed:()=>true,archiveReady:()=>true,userId:'owner',client:{auth:{getSession:async()=>({data:{session:{user:{id:'owner'},access_token:'mock'}}})}},drive:{download:async()=>({data:blob}),readPreview:async()=>new Blob([new Uint8Array(16),blob])},getRecords:()=>rows,journal:{list:async scope=>scope==='comparison'?archived.map(({id,payload})=>({id,revision:1,payload})):[],localGunner:async()=>({jobs:[]}),save:async(scope,id,rev,payload)=>{archived.push({scope,id,rev,payload});return {id,revision:1,payload}}},countries:[['US','United States'],['GB','United Kingdom']],categories:['Military'],branches:c=>c==='GB'?['British Army']:['Marine Corps'],styles:{Military:['Utility']}});
const all=n=>[n,...n.children.filter(x=>x instanceof Element).flatMap(all)],find=f=>all(root).find(f),btn=t=>find(n=>n.tagName==='button'&&n.textContent===t);
const stage=i=>all(root).filter(n=>n.className==='gsi-stage')[i],panel=()=>find(n=>n.className==='gsi-inspect-body'),text=n=>all(n).map(x=>x.textContent).join(' '),click=n=>{assert(n&&!n.disabled);n.dispatchEvent(new Event('click'))};
const wait=async f=>{for(let i=0;i<400;i++){if(f())return;await new Promise(r=>setTimeout(r,10))}throw Error('Timeout: '+text(panel()))};
await studio.open();
await wait(()=>text(panel()).includes('640 × 480'));
assert.equal(all(root).filter(n=>n.className==='gsi-stage').length,12);
click(btn('Analyze photograph'));
await wait(()=>text(panel()).includes('Person proposals 2'));
assert(calls.some(x=>x[2]==='regions'));
await wait(()=>!btn('Compare selected').disabled);
for(let i=0;i<12;i++){click(stage(i));assert.equal(stage(i).attributes['aria-pressed'],'true');assert(text(panel()).length>10)}
click(stage(3));assert(text(panel()).includes('Not included in mask'));assert(text(panel()).includes('Subject P01 · usable clean area'));click(btn('Clean textile only'));assert.equal(stage(2).attributes['aria-pressed'],'true');
const sample=id=>find(n=>n.className==='gsi-sample'&&n.attributes['aria-label']?.startsWith(id+' ·'));
assert.equal(all(panel()).filter(n=>n.className==='gsi-sample').length,4);
assert(sample('P01-S1'));assert(sample('P02-S1'));assert(sample('P01-S2'));assert(sample('P02-S2'));
click(sample('P02-S2'));assert.equal(sample('P02-S2').attributes['aria-pressed'],'true');click(stage(4));assert(text(panel()).includes('Not eligible'));click(sample('P01-S1'));assert.equal(sample('P01-S1').attributes['aria-pressed'],'true');

click(stage(6));assert(text(panel()).includes('No histogram generated'));click(stage(4));click(btn('Confirm clean fabric & measure'));await wait(()=>text(panel()).includes('Reviewed scan pixels'));click(stage(7));assert(text(panel()).includes('Mean adjacent luma difference'));
click(btn('Compare selected'));await wait(()=>text(panel()).includes('0.890'));
const disamb=()=>find(n=>n.className==='gsi-disambiguation');
click(btn('Global disambiguation'));
assert.equal(disamb().hidden,false);
assert(text(disamb()).includes('STAGE 1: MACRO TEXTILE SIMILARITY'));
assert(text(disamb()).includes('STAGE 2: SECONDARY ANCHOR & CUT DISAMBIGUATION'));
assert(text(disamb()).includes('STAGE 3: FINAL CLASSIFICATION & REVIEW'));
assert(text(disamb()).includes('Ambiguous pattern match'));
assert(text(disamb()).includes('0.890'));
assert(text(disamb()).includes('≈ 0.860'));
assert(text(disamb()).includes('Runner-up identity unavailable'));
assert(text(disamb()).includes('Calibration: not validated'));
assert(text(disamb()).includes('No confirmed saved approval'));
assert(text(disamb()).includes('No reference anchor crop or independent match score returned.'));
assert.equal(all(disamb()).filter(n=>n.dataset.reviewed==='true').length,0);
const chooser=()=>find(n=>n.attributes['aria-label']==='Disambiguation garment region');
chooser().value='1';chooser().dispatchEvent(new Event('change'));
assert(text(disamb()).includes('Awaiting textile comparison'));
assert(!text(disamb()).includes('0.890'));
chooser().value='0';chooser().dispatchEvent(new Event('change'));
assert(text(disamb()).includes('Ambiguous pattern match'));
click(btn('Back to inspection'));
assert.equal(disamb().hidden,true);
assert.equal(disamb().children.length,0);
const dlg=find(n=>n.tagName==='dialog'),key=k=>{const e=new Event('keydown',{cancelable:true});Object.assign(e,{key:k});dlg.dispatchEvent(e)};key('h');assert.equal(btn('Mark headgear').attributes['aria-pressed'],'true');key('g');assert.equal(btn('Mark gear').attributes['aria-pressed'],'true');key('e');assert.equal(btn('Erase / exclude').attributes['aria-pressed'],'true');
const slider=find(n=>n.className==='gsi-radius-range');slider.value='24';slider.dispatchEvent(new Event('input'));assert(text(root).includes('Radius 24 px'));const mainCanvas=find(n=>n.className==='gsi-canvas-wrap').children.find(n=>n.tagName==='canvas');
const pointer=(name,x,y)=>{const e=new Event(name);Object.assign(e,{clientX:x,clientY:y,pointerId:1});mainCanvas.dispatchEvent(e)};
pointer('pointermove',90,125);assert.equal(find(n=>n.className==='gsi-brush-cursor').hidden,false);pointer('pointerdown',90,125);pointer('pointermove',100,125);pointer('pointerup',100,125);
click(btn('Compare selected'));assert(text(panel()).includes('Not eligible'));assert.equal(calls.filter(x=>x[1]==='compare').length,1);key('z');click(btn('Confirm clean fabric & measure'));await wait(()=>text(panel()).includes('Reviewed scan pixels'));click(btn('Compare selected'));await wait(()=>text(panel()).includes('0.890'));

click(stage(10));assert(text(panel()).includes('Ambiguous · review required'));assert(text(panel()).includes('Not validated'));click(btn('Evaluate saved holdouts'));await wait(()=>text(panel()).includes('Holdout records'));
multicue=true;click(btn('Compare selected'));
await wait(()=>!disamb().hidden&&text(disamb()).includes('GB / British Army / MTP'));
assert(text(disamb()).includes('0.860'));assert(!text(disamb()).includes('Runner-up identity unavailable'));
assert.equal(all(disamb()).filter(x=>x.attributes['aria-label']?.includes('verified training swatch')).length,2);
click(btn('Scan independent cues'));
await wait(()=>text(disamb()).includes('Proposed flag country: US'));
await wait(()=>!btn('Archive multi-cue evidence').disabled);
assert(text(disamb()).includes('Model-proposed agreement'));assert(text(disamb()).includes('Model-proposed disagreement'));
assert(text(disamb()).includes('Independent verified anchor comparison unavailable'));
const assessment=find(n=>n.attributes['aria-label']==='01 · UPPER-SLEEVE NATIONAL FLAG / TRF · top candidate assessment');
assert(assessment&&!assessment.disabled);assessment.value='match';assessment.dispatchEvent(new Event('change'));
assert(text(disamb()).includes('1 agree · 0 conflict · 3 unassessed (Director)'));
click(btn('Archive multi-cue evidence'));await wait(()=>!!btn('Evidence archived'));
assert.equal(archived.length,1);assert.equal(archived[0].scope,'comparison');assert(archived[0].payload.review_only);assert.equal(archived[0].payload.calibrated,false);
assert.equal(archived[0].payload.reviewedCues[0].flag_trf,'match');assert(!('swatch' in archived[0].payload.comparison.candidates[0]));
assert.equal(all(disamb()).filter(n=>n.dataset.reviewed==='true').length,0);
click(btn('Load archived comparisons'));await wait(()=>text(disamb()).includes('Historical review-only evidence.')&&!btn('Next').disabled);
click(btn('Next'));await wait(()=>text(disamb()).includes('Fixture 2'));assert(!text(disamb()).includes('Proposed flag country: US'));assert(text(disamb()).includes('Awaiting textile comparison'));assert(!text(disamb()).includes('0.890'));click(btn('Back to inspection'));await wait(()=>text(panel()).includes('Fixture 2'));click(stage(1));
assert(!text(panel()).includes('Person proposals 2'));
modelResponse={state:'completed',answer:'Unvalidated fallback',complete:false,verified:false,regions:[]};
click(btn('Analyze photograph'));await wait(()=>text(panel()).includes('No validated perception receipt'));
assert(!text(panel()).includes('Person proposals 2'));
studio.dispose();
console.log('PASS: mock live diagnostics through all 12 stages, reviewed crop measurements, holdout evaluation, photo isolation and fallback');

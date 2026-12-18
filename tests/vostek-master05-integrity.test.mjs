import assert from 'node:assert/strict';
import {createGunnerIntelligenceStudio} from '../blackcell-gunner-intelligence-studio.js';
class Element extends EventTarget {
 constructor(tag){super();this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attributes={};this.value='';this.disabled=false;this.open=false;this.textContent='';this.hidden=false;}
 append(...items){this.children.push(...items)}
 replaceChildren(...items){this.children=items}
 setAttribute(k,v){this.attributes[k]=v}
 showModal(){this.open=true}
 close(){this.open=false;this.dispatchEvent(new Event('close'))}
 remove(){}
 getContext(){return {drawImage(){},strokeRect(){},fillRect(){},fillText(){},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){},getImageData(x,y,w,h){return {data:new Uint8Array(w*h*4).fill(255)}}}}
 toBlob(fn){fn(new Blob([new Uint8Array([255,216,255,1,255,217])],{type:'image/jpeg'}))}
}
globalThis.document={createElement:t=>new Element(t)};
globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=fn=>fn();
globalThis.createImageBitmap=async()=>({width:640,height:480,close(){}});
globalThis.confirm=()=>true;
const root=new Element('shadow'),blob=new Blob([new Uint8Array([255,216,255,1,255,217])],{type:'image/jpeg'}),calls=[];
let modelResponse={state:'completed',answer:'Simulated detector result',complete:true,verified:false,regions:[{x:.1,y:.2,w:.15,h:.2,observation:'P01 — predicted fabric'},{x:.5,y:.2,w:.15,h:.2,observation:'P02 — predicted fabric'}],perception:{person_proposals:2,displayed_regions:2,persons_with_regions:2,review_only:true}};
modelResponse.inspection={schema:'vostek-inspection-mask-v1',width:640,height:480,mask_width:8,mask_height:8,mask_bits:btoa(String.fromCharCode(...Array(8).fill(0xff))),mask_pixels:18432,review_only:true,strict_exclusion_verified:false,persons:[{id:'P01',box:{x:0,y:0,w:.5,h:1},clothing_pixels:9216,overlap_excluded_pixels:0},{id:'P02',box:{x:.5,y:0,w:.5,h:1},clothing_pixels:9216,overlap_excluded_pixels:0}],region_checks:modelResponse.regions.map((r,i)=>({person_id:'P0'+(i+1),x:r.x,y:r.y,w:r.w,h:r.h,pixels:[i?320:64,96,i?416:160,192],inside_predicted_mask:true}))};
modelResponse.inspection.quality={schema:'vostek-quality-v1',review_only:true,semantic_gear_verified:false,
 layer_bytes:btoa(String.fromCharCode(...Array.from({length:64},(_,i)=>i%8<4?33:34))),
 persons:modelResponse.inspection.persons.map(p=>({person_id:p.id,initial:9216,overlap:0,semantic:0,shadow:0,bright:0,outlier:0,usable:9216,risk:0,other:0,delta_e_threshold:24})),
 region_checks:modelResponse.inspection.region_checks.map(r=>({person_id:r.person_id,pixels:r.pixels,risk_pixels:0,reference_size:true}))};

let pred={country:'US',category:'Military',branch:'Marine Corps',style:'Utility',pattern:'Woodland MARPAT',reviewOnly:true,score:.613,margin:0,mode:'reference_similarity',supported:false};
globalThis.fetch=async(url,opt)=>{
 const p=JSON.parse(opt.body);calls.push([url,p.action,p.mode]);
 if(url.includes('/uniform-ai/')&&p.action==='status')return new Response(JSON.stringify({ok:true,model:{classes:1}}));
 if(url.includes('/uniform-ai/')&&p.action==='list')return new Response(JSON.stringify({ok:true,references:[{...oldLabel,verified:true,role:'train',hash:'a'.repeat(64)}]}));
 if(url.includes('/uniform-ai/')&&p.action==='validate')return new Response(JSON.stringify({ok:true,report:{total:4,covered:3,correct:2}}));
 if(url.includes('/uniform-ai/'))return new Response(JSON.stringify({ok:true,prediction:pred}));
 return new Response(JSON.stringify({ok:true,provider:'Gunner Vision / qwen3-vl:2b',...(p.action==='scan'?{id:'test-job',state:'running'}:modelResponse)}));
};
const rows=[1,2].map(n=>({id:'00000000-0000-0000-0000-00000000000'+n,hash:String(n).repeat(64),type:'image/jpeg',name:'Fixture '+n,path:'test',size:blob.size}));
const oldLabel={country:'US',category:'Military',branch:'Marine Corps',style:'Utility',pattern:'Desert MARPAT',era:'',notes:'Director-approved historical fabric'};
let records=[{id:'gunner4-'+rows[0].hash,revision:4,payload:{schema:'gunner-studio-v4',photoHash:rows[0].hash,photoId:rows[0].id,regions:modelResponse.regions.map((r,i)=>({x:r.x,y:r.y,w:r.w,h:r.h,id:'r'+i,label:{...oldLabel},state:i===0?'approved':'draft'})),allReviewed:false}}], writes=[];
const studio=createGunnerIntelligenceStudio({shadow:root,alive:()=>true,allowed:()=>true,archiveReady:()=>true,userId:'owner',client:{auth:{getSession:async()=>({data:{session:{user:{id:'owner'},access_token:'mock'}}})}},drive:{download:async()=>({data:blob}),readPreview:async()=>new Blob([new Uint8Array(16),blob])},getRecords:()=>rows,journal:{list:async()=>records,save:async(scope,id,rev,payload)=>{writes.push(structuredClone(payload));const record={id,revision:rev+1,payload:structuredClone(payload)};records=[record];return record},localGunner:async()=>({jobs:[]})},countries:[['US','United States']],categories:['Military'],branches:()=>['Marine Corps'],styles:{Military:['Utility']}});
const all=n=>[n,...n.children.filter(x=>x instanceof Element).flatMap(all)],find=f=>all(root).find(f),btn=t=>find(n=>n.tagName==='button'&&n.textContent===t);
const stage=i=>all(root).filter(n=>n.className==='gsi-stage')[i],panel=()=>find(n=>n.className==='gsi-inspect-body'),text=n=>all(n).map(x=>x.textContent).join(' '),click=n=>{assert(n&&!n.disabled);n.dispatchEvent(new Event('click'))};
const wait=async f=>{for(let i=0;i<400;i++){if(f())return;await new Promise(r=>setTimeout(r,10))}throw Error('Timeout: '+text(panel()))};
await studio.open();await wait(()=>text(panel()).includes('640 × 480'));
click(btn('Analyze photograph'));await wait(()=>text(panel()).includes('Person proposals 2'));await wait(()=>!btn('Compare selected').disabled);click(stage(4));click(btn('Confirm clean fabric & measure'));await wait(()=>text(panel()).includes('Reviewed scan pixels'));click(stage(11));assert(text(panel()).includes('Desert MARPAT · approved'));
click(btn('Compare selected'));await wait(()=>text(panel()).includes('0.613'));assert(text(panel()).includes('Existing label retained'));assert.equal(writes.length,0);
click(stage(11));assert(text(panel()).includes('Region 1 · US / Marine Corps / Desert MARPAT · approved'));assert(!text(panel()).includes('Woodland MARPAT · draft'));
click(stage(10));assert(text(panel()).includes('Similarity only'));click(btn('Inspect reference coverage'));await wait(()=>text(panel()).includes('Currently learned classes'));assert(text(panel()).includes('insufficient training references'));
click(stage(11));click(btn('Region 2 · US / Marine Corps / Desert MARPAT · draft'));
click(stage(4));click(btn('Confirm clean fabric & measure'));await wait(()=>text(panel()).includes('Reviewed scan pixels'));click(btn('Compare selected'));await wait(()=>text(panel()).includes('0.613'));assert(!btn('Apply candidate to draft'));click(stage(11));assert(text(panel()).includes('Region 2 · US / Marine Corps / Desert MARPAT · draft'));
pred={...pred,mode:'multi_class',margin:.09,score:.91,supported:true};click(btn('Compare selected'));await wait(()=>text(panel()).includes('0.910'));assert(btn('Apply candidate to draft'));click(stage(11));assert(text(panel()).includes('Region 2 · US / Marine Corps / Desert MARPAT · draft'));
click(stage(9));click(btn('Apply candidate to draft'));click(stage(11));assert(text(panel()).includes('Region 2 · US / Marine Corps / Woodland MARPAT · draft'));assert(text(panel()).includes('Region 1 · US / Marine Corps / Desert MARPAT · approved'));assert.equal(writes.length,0);
click(btn('Approve region'));await wait(()=>writes.length===1);assert.equal(writes[0].regions[0].label.pattern,'Desert MARPAT');assert.equal(writes[0].regions[0].state,'approved');
await wait(()=>!btn('Compare selected').disabled);
click(stage(11));click(btn('Region 1 · US / Marine Corps / Desert MARPAT · approved'));assert(btn('Reopen reviewed region'));assert(btn('Approve region').disabled);
click(btn('Analyze photograph'));await wait(()=>text(panel()).includes('Person proposals 2'));
click(stage(4));assert(text(panel()).includes('exact scan pixels'));click(btn('Confirm clean fabric & measure'));await wait(()=>text(panel()).includes('Reviewed scan pixels'));click(stage(7));assert(text(panel()).includes('Mean luma difference at 8 px'));
studio.dispose();console.log('PASS: saved approvals protected, unsupported candidates read-only, supported copy explicit, read-only coverage, exact reviewed scan crop and multi-scale measurements');

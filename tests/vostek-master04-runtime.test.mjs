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
let modelResponse={state:'completed',answer:'Simulated detector result',complete:true,verified:false,regions:[{x:.1,y:.2,w:.2,h:.2,observation:'P01 — predicted fabric'},{x:.5,y:.2,w:.2,h:.2,observation:'P02 — predicted fabric'}],perception:{person_proposals:2,displayed_regions:2,persons_with_regions:2,review_only:true}};
modelResponse.inspection={schema:'vostek-inspection-mask-v1',width:640,height:480,mask_width:8,mask_height:8,mask_bits:btoa('abcdefgh'),mask_pixels:24576,review_only:true,strict_exclusion_verified:false,persons:[{id:'P01',box:{x:0,y:0,w:.5,h:1},clothing_pixels:12288,overlap_excluded_pixels:0},{id:'P02',box:{x:.5,y:0,w:.5,h:1},clothing_pixels:12288,overlap_excluded_pixels:0}],region_checks:modelResponse.regions.map((r,i)=>({person_id:'P0'+(i+1),x:r.x,y:r.y,w:r.w,h:r.h,pixels:[i?320:64,96,i?448:192,192],inside_predicted_mask:true}))};
globalThis.fetch=async(url,opt)=>{
 const p=JSON.parse(opt.body);calls.push([url,p.action,p.mode]);
 if(url.includes('/uniform-ai/')&&p.action==='validate')return new Response(JSON.stringify({ok:true,report:{total:4,covered:3,correct:2}}));
 if(url.includes('/uniform-ai/'))return new Response(JSON.stringify({ok:true,prediction:{country:'US',category:'Military',branch:'Marine Corps',style:'Utility',pattern:'Desert MARPAT',reviewOnly:true,score:.89,margin:.03,mode:'multi_class',supported:false}}));
 return new Response(JSON.stringify({ok:true,provider:'Gunner Vision / qwen3-vl:2b',...(p.action==='scan'?{id:'test-job',state:'running'}:modelResponse)}));
};
const rows=[1,2].map(n=>({id:'00000000-0000-0000-0000-00000000000'+n,hash:String(n).repeat(64),type:'image/jpeg',name:'Fixture '+n,path:'test',size:blob.size}));
const studio=createGunnerIntelligenceStudio({shadow:root,alive:()=>true,allowed:()=>true,archiveReady:()=>true,userId:'owner',client:{auth:{getSession:async()=>({data:{session:{user:{id:'owner'},access_token:'mock'}}})}},drive:{download:async()=>({data:blob}),readPreview:async()=>new Blob([new Uint8Array(16),blob])},getRecords:()=>rows,journal:{list:async()=>[],localGunner:async()=>({jobs:[]})},countries:[['US','United States']],categories:['Military'],branches:()=>['Marine Corps'],styles:{Military:['Utility']}});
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
click(stage(3));assert(text(panel()).includes('Not included in mask'));
click(stage(6));assert(text(panel()).includes('No histogram generated'));click(stage(4));click(btn('Confirm clean fabric & measure'));await wait(()=>text(panel()).includes('Reviewed scan pixels'));click(stage(7));assert(text(panel()).includes('Mean adjacent luma difference'));
click(btn('Compare selected'));await wait(()=>text(panel()).includes('0.890'));
click(stage(10));assert(text(panel()).includes('Ambiguous · review required'));assert(text(panel()).includes('Not validated'));click(btn('Evaluate saved holdouts'));await wait(()=>text(panel()).includes('Holdout records'));
click(btn('Next'));await wait(()=>text(panel()).includes('Fixture 2'));click(stage(1));
assert(!text(panel()).includes('Person proposals 2'));
modelResponse={state:'completed',answer:'Unvalidated fallback',complete:false,verified:false,regions:[]};
click(btn('Analyze photograph'));await wait(()=>text(panel()).includes('No validated perception receipt'));
assert(!text(panel()).includes('Person proposals 2'));
studio.dispose();
console.log('PASS: mock live diagnostics through all 12 stages, reviewed crop measurements, holdout evaluation, photo isolation and fallback');

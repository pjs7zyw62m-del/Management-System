import assert from 'node:assert/strict';
import {createGunnerIntelligenceStudio} from '../blackcell-gunner-intelligence-studio.js';
class Element extends EventTarget{
 constructor(tag){super();this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attributes={};this.value='';this.disabled=false;this.open=false;this.textContent='';}
 append(...items){this.children.push(...items)}
 replaceChildren(...items){this.children=items}
 setAttribute(k,v){this.attributes[k]=v}
 showModal(){this.open=true}
 close(){this.open=false;this.dispatchEvent(new Event('close'))}
 remove(){}
}
globalThis.document={createElement:t=>new Element(t)};
globalThis.ResizeObserver=class{observe(){}disconnect(){}};
const shadow=new Element('shadow'),mock={jobs:[],calls:[],mode:'normal',n:0,failList:false};
const journal={list:async()=>[],localGunner:async(action,data,signal)=>{
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');mock.calls.push({action,data});
 if(action==='list'){if(mock.failList)throw Error('Private service unavailable');return {jobs:mock.jobs.map(x=>({...x}))}}
 if(action==='start'){assert(!mock.jobs.some(j=>['queued','running'].includes(j.state)));const j={id:'job-'+(++mock.n),question:data.question,state:'queued',answer:null};mock.jobs.unshift(j);if(mock.mode==='lost')throw Error('Connection interrupted after acceptance');return {job:{...j}}}
 if(action==='status'){const j=mock.jobs.find(j=>j.id===data.id);assert(j);if(mock.mode==='slow'){j.state='running';j.partial_answer='Partial reply';return {job:{...j}}}j.state='completed';j.answer='Verified simulated answer: '+j.question;return {job:{...j}}}
 throw Error('Unexpected operation');
}};
const studio=createGunnerIntelligenceStudio({shadow,alive:()=>true,allowed:()=>true,archiveReady:()=>true,userId:'test',client:{},drive:{},getRecords:()=>[],journal,countries:[['US','United States']],categories:['Military'],branches:()=>['Marine Corps'],styles:{Military:['Utility']}});
const all=(n)=>[n,...n.children.filter(x=>x instanceof Element).flatMap(all)];
const find=(fn)=>all(shadow).find(fn);
const input=find(n=>n.tagName==='textarea'),btn=(text)=>find(n=>n.tagName==='button'&&n.textContent===text),set=(text)=>{input.value=text;input.dispatchEvent(new Event('input'))},click=(text)=>{assert(!btn(text).disabled,text+' was disabled');btn(text).dispatchEvent(new Event('click'))},status=find(n=>n.textContent==='Connecting to private Gunner…');
async function wait(fn,message){for(let i=0;i<700;i++){if(fn())return;await new Promise(r=>setTimeout(r,10))}throw Error(message+' · '+status.textContent)}
const check=async(text)=>wait(()=>status.textContent.includes(text),text);
const answer=async(text)=>wait(()=>all(shadow).some(n=>n.textContent===text),text);
await studio.open();await check('Ready to chat');set('Hello Gunner');click('Send');await check('Gunner response received');await answer('Verified simulated answer: Hello Gunner');console.log('PASS: button without selected photo; server-contract reply displayed');
mock.mode='slow';mock.jobs.unshift({id:'old-job',question:'Earlier request',state:'running'});set('My next message');click('Send');await answer('Partial reply');assert.equal(input.value,'My next message');assert.equal(mock.calls.filter(x=>x.action==='start').length,1);console.log('PASS: pre-existing job recovered; draft retained and duplicate start blocked');
click('Stop waiting');await check('Stopped waiting');await wait(()=>!btn('Refresh response').disabled,'stop settled');mock.mode='normal';click('Refresh response');await check('Gunner response received');await answer('Verified simulated answer: Earlier request');console.log('PASS: stop and recover response');
await wait(()=>!btn('Send').disabled,'send enabled');click('Send');await check('Gunner response received');await answer('Verified simulated answer: My next message');
mock.mode='lost';set('Lost acknowledgement');await wait(()=>!btn('Send').disabled,'send enabled');click('Send');await check('Connection interrupted');assert.equal(input.value,'Lost acknowledgement');assert(btn('Send').disabled);mock.mode='normal';await wait(()=>!btn('Refresh response').disabled,'refresh enabled');click('Refresh response');await check('Gunner response received');await answer('Verified simulated answer: Lost acknowledgement');assert.equal(mock.calls.filter(x=>x.action==='start'&&x.data.question==='Lost acknowledgement').length,1);console.log('PASS: lost acknowledgement recovered without duplicate submission');
mock.failList=true;set('Server error test');await wait(()=>!btn('Send').disabled,'send enabled');click('Send');await check('Private service unavailable');assert.equal(input.value,'Server error test');mock.failList=false;await wait(()=>!btn('Refresh response').disabled,'refresh enabled');click('Refresh response');await check('Ready to chat');await wait(()=>!btn('Send').disabled,'send enabled');input.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'Enter'}));await check('Gunner response received');console.log('PASS: inline failure, draft preserved, refresh and Enter');
await wait(()=>!btn('Send').disabled || input.value==='', 'previous request settled');
set('How many men do you see?');await wait(()=>!btn('Send').disabled,'visual question enabled');
const before=mock.calls.filter(x=>x.action==='start').length;click('Send');await check('Select and load a photograph');
assert.equal(mock.calls.filter(x=>x.action==='start').length,before);console.log('PASS: no photo means no fabricated visual response from text chat');
studio.dispose();console.log('ALL MOCK CHAT INTEGRATION CHECKS PASSED');
// A synthetic image selected in the workspace: exercise actual photo-question routing.
Element.prototype.getContext=function(){return {drawImage(){},strokeRect(){},fillRect(){},fillText(){}}};
Element.prototype.toBlob=function(fn){fn(new Blob([new Uint8Array([255,216,255,1,255,217])],{type:'image/jpeg'}))};
globalThis.createImageBitmap=async()=>({width:640,height:480,close(){}});
globalThis.confirm=()=>true;
const stage=new Element('shadow'),image=new Blob([new Uint8Array([255,216,255,1,255,217])],{type:'image/jpeg'});
const requests=[];globalThis.fetch=async(url,opt)=>{
 const payload=JSON.parse(opt.body);requests.push({url,payload});
 assert.equal(url,'https://api.blackcellcorp.com/gunner-vision/v1');
 const result=payload.action==='scan'?{id:'mock-vision-id',state:'running'}:{state:'completed',answer:'Three visible people; green clothing, uncertain branch.',complete:true,verified:false,regions:[]};
 return new Response(JSON.stringify({ok:true,provider:'Gunner Vision / qwen3-vl:2b',...result}),{status:200});
};
const photoStudio=createGunnerIntelligenceStudio({shadow:stage,alive:()=>true,allowed:()=>true,archiveReady:()=>true,userId:'owner',client:{auth:{getSession:async()=>({data:{session:{user:{id:'owner'},access_token:'simulated'}}})}},drive:{download:async()=>({data:image}),readPreview:async()=>new Blob([new Uint8Array(16),image])},getRecords:()=>[{id:'00000000-0000-0000-0000-000000000001',hash:'a'.repeat(64),name:'Synthetic test',type:'image/jpeg',size:image.size,path:'test'}],journal:{list:async()=>[],localGunner:async(action)=>{assert.equal(action,'list');return {jobs:[]}}},countries:[['US','United States']],categories:['Military'],branches:()=>['Marine Corps'],styles:{Military:['Utility']}});
await photoStudio.open();
const photoInput=all(stage).find(n=>n.tagName==='textarea'),photoSend=all(stage).find(n=>n.tagName==='button'&&n.textContent==='Send');photoInput.value='How many men do you see?';photoInput.dispatchEvent(new Event('input'));assert(!photoSend.disabled);photoSend.dispatchEvent(new Event('click'));
await wait(()=>all(stage).some(n=>n.textContent==='Three visible people; green clothing, uncertain branch.'),'vision reply');
assert.equal(requests[0].payload.question,'How many men do you see?');
assert.equal(requests[0].payload.image,Buffer.from(await image.arrayBuffer()).toString('base64'));
assert.equal(requests[0].payload.mode,'question');
assert.equal(requests[1].payload.action,'result');
photoStudio.dispose();console.log('PASS: photo question transmits actual encoded image to distinct vision endpoint, never text start');

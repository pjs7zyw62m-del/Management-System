import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {registryMatch,registryProgress,validRegistryRecord,verifiedRegistrySwatch} from '../blackcell-vostek-registry.js';
const labels={country:'US',category:'Military',branch:'Marine Corps',style:'Utility',era:'2002–present',pattern:'Desert MARPAT'};
const row={id:'registry-'+'a'.repeat(64),labels,revision:0,training:18,holdout:2,swatches:18,target:30,calibrated:false,anchors:['Pocket cut: slanted'],notes:''};
test('registry uses exact class identity, actual evidence counts and no calibrated badge',()=>{
 assert.equal(registryMatch(labels,{...labels,notes:'review'}),true);
 assert.equal(registryMatch(labels,{...labels,pattern:'Woodland MARPAT'}),false);
 assert.deepEqual(registryProgress(row),{count:18,target:30,percent:60,remaining:12});
 assert.deepEqual(registryProgress({...row,training:35}),{count:35,target:30,percent:100,remaining:0});
 assert(validRegistryRecord(row));assert(!validRegistryRecord({...row,calibrated:true}));assert(!validRegistryRecord({...row,training:-1}));
});
test('actual swatch requires correct pixel dimension, verified role, digest and measured RGB',async()=>{
 const bytes=Buffer.alloc(96*96*3);for(let i=0;i<bytes.length;i+=3){bytes[i]=50;bytes[i+1]=100;bytes[i+2]=150}
 const w={hash:'b'.repeat(64),sha256:createHash('sha256').update(bytes).digest('hex'),rgb:bytes.toString('base64'),width:96,height:96,source:'verified_training_crop',role:'train'};
 const good=await verifiedRegistrySwatch(w);assert(good);assert(good.meanRgb.every((n,i)=>Math.abs(n-[50,100,150][i])<.0001));
 assert.equal(await verifiedRegistrySwatch({...w,role:'holdout'}),null);
 assert.equal(await verifiedRegistrySwatch({...w,sha256:'c'.repeat(64)}),null);
 assert.equal(await verifiedRegistrySwatch({...w,width:32}),null);
});
test('dedicated registry stays owner-gated, explicit and separate from photo review',()=>{
 const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),s=read('blackcell-vostek-registry.js'),studio=read('blackcell-gunner-intelligence-studio.js');
 assert.match(studio,/registryToggle=B\('Taxonomy registry'/);
 assert.match(studio,/allowed:activeSession,request:/);assert.match(s,/if\(!allowed\(\)\)return/);
 assert.match(s,/registry_save/);assert.match(s,/expectedRevision:expected/);
 assert.match(s,/existing trained model will be invalidated/);assert.match(studio,/r\.state!=='approved'\|\|!scoreGate\(r\)/);
 assert.doesNotMatch(s,/PostgreSQL|pgvector|1,482|24,190/);
 assert.match(s,/calibration still required/);
 assert.match(read('blackcell-global-uniform-dashboard.js'),/blackcell-gunner-intelligence-studio\.js\?v=20261218-registry1/);
});

import {createRegistryWorkspace} from '../blackcell-vostek-registry.js';
test('registry workspace loads, saves revisioned anchors, searches and recovers server errors',async()=>{
 class Element extends EventTarget{
  constructor(tag){super();this.tagName=tag;this.children=[];this.style={};this.dataset={};this.attributes={};this.value='';this.textContent='';this.disabled=false;this.open=false}
  append(...nodes){this.children.push(...nodes)} replaceChildren(...nodes){this.children=nodes}
  setAttribute(k,v){this.attributes[k]=v} showModal(){this.open=true} close(){this.open=false} remove(){}
 }
 const oldDoc=globalThis.document,oldConfirm=globalThis.confirm;
 const shadow=new Element('shadow'),calls=[];let entry={...row,anchors:[...row.anchors]},unavailable=true;
 const descendants=(e)=>[e,...e.children.flatMap(descendants)];
 const byText=t=>descendants(shadow).find(e=>e.textContent===t);
 const byLabel=t=>descendants(shadow).find(e=>e.attributes['aria-label']===t);
 const click=e=>{assert(e&&!e.disabled);e.dispatchEvent(new Event('click'))};
 const tick=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r))};
 try{
  globalThis.document={createElement:t=>new Element(t)};
  globalThis.confirm=()=>true;
  const ui=createRegistryWorkspace({shadow,allowed:()=>true,countries:[['US','United States'],['GB','United Kingdom']],branches:()=>['Marine Corps'],styles:{Military:['Utility']},getSample:()=>null,request:async(action,data)=>{
    calls.push([action,data]);if(action==='registry_list'){if(unavailable)throw Error('Test server unavailable');return {schema:'vostek-registry-v1',storage:'server-sqlite',classes:[entry],referenceCount:18}}
    if(action==='registry_swatches')return {schema:'vostek-registry-v1',classId:entry.id,page:data.page,total:0,swatches:[]};
    if(action==='registry_save'){assert.equal(data.expectedRevision,0);assert.deepEqual(data.definition.anchors,['Pocket cut: slanted','Rank: center chest']);entry={...entry,anchors:data.definition.anchors,revision:1};return{record:{id:entry.id,revision:1}}}throw Error('Unexpected action');
  }});
  ui.open();await tick();assert(byText('Test server unavailable'));
  unavailable=false;click(byText('Refresh'));await tick();assert(byText('● Server connected'));
  const input=byLabel('New anchor description');input.value='Rank: center chest';click(byText('+ Add anchor'));click(byText('Save uniform definition'));await tick();assert(byText('Uniform definition saved · server revision 1 · model and classifications unchanged.'));
  const search=byLabel('Search registry');search.value='United Kingdom';search.dispatchEvent(new Event('input'));assert(byText('GB · United Kingdom (0)'));assert(!byText('US · United States (1)'));
  assert.equal(byText('Approve selected studio swatch').disabled,true);assert(calls.some(x=>x[0]==='registry_save'));
  ui.close();assert.equal(shadow.children[0].open,false);
 }finally{globalThis.document=oldDoc;globalThis.confirm=oldConfirm}
});

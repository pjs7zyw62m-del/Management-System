import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestUniform,descriptiveMetadata} from '../blackcell-uniform-inbox-recognition.js';
const countries=[['US','United States'],['GB','United Kingdom'],['CA','Canada'],['KR','South Korea'],['KP','North Korea'],['AU','Australia'],['DE','Germany'],['GN','Guinea'],['GW','Guinea-Bissau']];
const ctx={countries,allowedBranches:()=>['U.S. Army','Royal Canadian Navy','British Army'],styles:{Military:['BDU','Formal']}};
const classify=x=>suggestUniform({...ctx,...x});
test('explicit organization identifies country, category and canonical branch',()=>{const x=classify({filename:'U.S. Army BDU.jpg'});assert.equal(x.country,'US');assert.equal(x.category,'Military');assert.equal(x.branch,'U.S. Army');assert.equal(x.style,'BDU');assert.equal(x.strong,true)});
test('metadata and filenames agree; conflicting locations require review',()=>{const x=classify({filename:'USA military.jpg',metadata:['British Army']});assert.equal(x.country,null);assert.equal(x.conflict,true);assert.equal(x.strong,false)});
test('unknown filenames and unlabelled uniform are not invented countries',()=>{assert.equal(classify({filename:'7f1a.jpg'}).status,'unknown');const x=classify({visual:{category:'Military',score:.8,margin:.3}});assert.equal(x.country,null);assert.equal(x.category,'Military');assert.equal(x.strong,false)});
test('OCR and image-only suggestions cannot be strong',()=>{const x=classify({ocr:'U.S. Army'});assert.equal(x.country,'US');assert.equal(x.category,'Military');assert.equal(x.strong,false);const y=classify({filename:'U.S. Army.jpg',visual:{category:'Law Enforcement',score:.8,margin:.3}});assert.equal(y.conflict,true);assert.equal(y.strong,false)});
test('long country names do not conflict with contained country labels',()=>{const x=classify({filename:'Guinea-Bissau military.jpg'});assert.equal(x.country,'GW');assert.equal(x.strong,true)});
function segment(marker,payload){const b=Buffer.alloc(4);b[0]=255;b[1]=marker;b.writeUInt16BE(payload.length+2,2);return Buffer.concat([b,payload])}
test('JPEG XMP descriptive metadata only',()=>{const bytes=Buffer.concat([Buffer.from([255,216]),segment(0xe1,Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><dc:description><rdf:Alt><rdf:li>British Army</rdf:li></rdf:Alt></dc:description><exif:GPSLatitude>London</exif:GPSLatitude></x:xmpmeta>')),Buffer.from([255,217])]);assert.deepEqual(descriptiveMetadata(bytes,'image/jpeg'),['British Army']);assert.equal(classify({metadata:descriptiveMetadata(bytes,'image/jpeg')}).country,'GB')});
test('EXIF ImageDescription is read with valid offsets',()=>{const t=Buffer.alloc(50);t.write('II');t.writeUInt16LE(42,2);t.writeUInt32LE(8,4);t.writeUInt16LE(1,8);t.writeUInt16LE(0x010e,10);t.writeUInt16LE(2,12);t.writeUInt32LE(13,14);t.writeUInt32LE(26,18);t.write('British Army\0',26);const bytes=Buffer.concat([Buffer.from([255,216]),segment(0xe1,Buffer.concat([Buffer.from('Exif\0\0'),t])),Buffer.from([255,217])]);assert.deepEqual(descriptiveMetadata(bytes,'image/jpeg'),['British Army'])});
function atom(type,body){const h=Buffer.alloc(8);h.writeUInt32BE(body.length+8,0);h.write(type,4,4,'latin1');return Buffer.concat([h,body])}
test('MP4 explicit title inside moov/udta/meta/ilst',()=>{const data=Buffer.concat([Buffer.from([0,0,0,1,0,0,0,0]),Buffer.from('U.S. Army')]);const bytes=atom('moov',atom('udta',atom('meta',Buffer.concat([Buffer.alloc(4),atom('ilst',atom('©nam',atom('data',data)))]))));assert.deepEqual(descriptiveMetadata(bytes,'video/mp4'),['U.S. Army'])});
test('malformed or unsupported metadata produces no match',()=>{for(const type of ['image/jpeg','image/png','video/mp4','image/heic'])assert.deepEqual(descriptiveMetadata(Buffer.from([255,216,255,225,255,255]),type),[]);assert.deepEqual(descriptiveMetadata(Buffer.alloc(4194305),'image/jpeg'),[])});

import {readFileSync} from 'node:fs';
const importSource=readFileSync(new URL('../blackcell-global-uniform-dashboard.js',import.meta.url),'utf8').split('async function runUniformImport(')[1].split("$('confirmImport').onclick=")[0];
function importHarness({originalsOnly=true,raw=[],fail=false,holdFails=false}={}){
 const nodes=new Map(), state={uploads:0,previews:0,holds:[],refreshes:0,reports:0};
 const $=id=>{if(!nodes.has(id))nodes.set(id,{parentElement:{hidden:true}});return nodes.get(id)};
 const drive={uploadTransportBuild:'UD-20261212-B2',listBunnyCatalog:async()=>({data:raw}),upload:async()=>{state.uploads++;return fail?{error:{message:'Mock storage failure'}}:{data:{id:'media'+state.uploads}}},writePreview:async()=>true};
 const env={busy:false,uploadActive:false,usable:()=>true,connected:true,catalogComplete:true,$,safeImport:{checked:originalsOnly},failedUploads:[],uploadSummary:'',onBusy:v=>{state.holds.push(v);if(v&&holdFails)throw Error('mock busy callback')},checked:r=>{if(r.error)throw Error(r.error.message);return r.data},drive,parseCatalog:x=>x,digest:async f=>f.name,mime:()=> 'image/jpeg',uploadLimitFor:()=>1000,uploadLimitLabel:()=> '1KB',clean:x=>x,userId:'mock',ROOT:'archive',makeThumb:async()=>{state.previews++;return {blob:{}}},rememberVideoRatio:()=>{},rememberVideoDuration:()=>{},cacheSet:()=>{},renderFailedUploads:()=>{state.reports++},renderImportQueue:()=>{},refreshCatalog:async()=>{state.refreshes++},renderDirectory:()=>{},showUpload:()=>{},page:0};
 const names=Object.keys(env);const run=new Function(...names,'return {run:async function runUniformImport('+importSource+',get:()=>({busy,uploadActive,failedUploads,uploadSummary})}')(...names.map(k=>env[k]));
 return {run,state,get:run.get,nodes};
}
const file=n=>({name:n,size:100});
test('safe import saves originals, skips previews, and releases busy state',async()=>{const h=importHarness();await h.run.run([file('a'),file('b')]);assert.equal(h.state.uploads,2);assert.equal(h.state.previews,0);assert.deepEqual(h.state.holds,[true,false]);assert.equal(h.get().busy,false);assert.match(h.get().uploadSummary,/2 saved/);assert.match(h.get().uploadSummary,/2 thumbnails skipped/)});
test('normal import keeps thumbnails and skips duplicates',async()=>{const h=importHarness({originalsOnly:false,raw:[{hash:'a'}]});await h.run.run([file('a'),file('b')]);assert.equal(h.state.uploads,1);assert.equal(h.state.previews,1);assert.match(h.get().uploadSummary,/1 duplicates/)});
test('large failing batch retains all retry records without rebuilding the report per file',async()=>{const h=importHarness({fail:true});await h.run.run(Array.from({length:101},(_,i)=>file('f'+i)));assert.equal(h.get().failedUploads.length,101);assert.ok(h.state.reports<10);assert.match(h.get().failedUploads[0].reason,/Uploading original \[UD-20261212-B2\]: Mock storage failure/);assert.equal(h.get().busy,false)});
test('busy callback failure is caught and upload state is released',async()=>{const h=importHarness({holdFails:true});await h.run.run([file('a')]);assert.equal(h.state.uploads,0);assert.equal(h.get().failedUploads.length,1);assert.equal(h.get().busy,false);assert.deepEqual(h.state.holds,[true,false])});
test('import cannot exceed the existing catalog safety limit',async()=>{const h=importHarness({raw:Array.from({length:4998},(_,i)=>({hash:'old'+i}))});await h.run.run([file('a'),file('b')]);assert.equal(h.state.uploads,1);assert.match(h.get().failedUploads[0].reason,/Catalog capacity reached/)});

import {createPrivateDrive} from '../blackcell-private-drive.js';
test('Uniform transport sends bounded ArrayBuffers and identifies network failure stages',async()=>{
 const oldWindow=globalThis.window,oldFetch=globalThis.fetch;
 const uid='test-user',seen=[];let failStart=false;
 try{
  globalThis.window={BLACKCELL_CORP_CONFIG:{url:'https://api.example.test',publishableKey:'mock-public'}};
  globalThis.fetch=async(url,init)=>{
   const action=new URL(url).searchParams.get('action');seen.push({action,body:init.body});
   if(action==='start'&&failStart)throw TypeError('Load failed');
   const data=action==='start'?{ok:true,id:'mock-id',chunkBytes:4194304}:{ok:true};
   return new Response(JSON.stringify(data),{status:200});
  };
  const client={storage:{from:()=>({})},auth:{getSession:async()=>({data:{session:{access_token:'mock-token',user:{id:uid}}}})}};
  const drive=createPrivateDrive(client,uid,{cloudflarePilot:false,uniformUploadTransport:true});
  const file=new Blob([new Uint8Array(4194304+17)]);
  const result=await drive.upload(uid+'/Global Force of Uniform/@inbox/test.jpg',file);
  assert.equal(result.error,null);assert.equal(drive.uploadTransportBuild,'UD-20261212-B2');
  const chunks=seen.filter(x=>x.action==='chunk');
  assert.deepEqual(chunks.map(x=>x.body.byteLength),[4194304,17]);
  assert.ok(chunks.every(x=>x.body instanceof ArrayBuffer));
  failStart=true;
  const failed=await drive.upload(uid+'/Global Force of Uniform/@inbox/test2.jpg',file);
  assert.match(failed.error.message,/VPS gateway \/ start: Load failed/);
  client.auth.getSession=async()=>{throw TypeError('Load failed')};
  const authFailed=await drive.upload(uid+'/Global Force of Uniform/@inbox/test3.jpg',file);
  assert.match(authFailed.error.message,/Session verification \/ start: Load failed/);
 }finally{if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;globalThis.fetch=oldFetch}
});

test('Scanner discloses separate server reference workspace and reports actual archive progress',()=>{
 const s=readFileSync(new URL('../blackcell-uniform-inbox-intelligence.js',import.meta.url),'utf8');
 const d=readFileSync(new URL('../blackcell-global-uniform-dashboard.js',import.meta.url),'utf8');
 assert.match(s,/Core V1: manual reference comparison only · not used by batch scanner/);
 assert.match(s,/does not run the trained server model/);
 assert.match(s,/trainingLink.disabled=scanning\|\|applying/);
 assert.doesNotMatch(d,/openTraining:\(\)=>vostek.open\('training'\)/);assert.match(d,/createGunnerIntelligenceStudio\(/);
 assert.match(s,/scanDone=i\+1;scanReadErrors=readFailures;scanToolErrors=modelFailures/);
 assert.match(s,/catch\(e\)\{scanError=/);
 assert.match(s,/dispose\(\)\{disposed=true;cancelled=true;stopScanTimer\(\)/);
});

test('Scanner offers manual reference workspace navigation and accurately scopes CSV reports',()=>{
 const s=readFileSync(new URL('../blackcell-uniform-inbox-intelligence.js',import.meta.url),'utf8');
 const d=readFileSync(new URL('../blackcell-global-uniform-dashboard.js',import.meta.url),'utf8');
 assert.match(s,/Open Reference Comparison/);
 assert.match(s,/comparisonLink\.disabled=scanning\|\|applying\|\|!openReferenceComparison/);
 assert.doesNotMatch(d,/openReferenceComparison:\(\)=>vostek.open\('compare'\)/);assert.match(d,/createGunnerIntelligenceStudio\(/);
 assert.match(s,/'engine_scope','server_model_used','scan_started_utc','scan_state','processing_notes'/);
 assert.match(s,/'Metadata and enabled optional local tools','No'/);
 assert.match(s,/Strong text match; not verified/);
 assert.match(s,/In progress \(partial report\)/);
});

test('Server inventory panel is separate from scanner inference and uses authenticated persistent jobs',()=>{
 const s=readFileSync(new URL('../blackcell-uniform-inbox-intelligence.js',import.meta.url),'utf8');
 const d=readFileSync(new URL('../blackcell-global-uniform-dashboard.js',import.meta.url),'utf8');
 assert.match(s,/Server inventory audit · separate from AI scanning/);
 assert.match(s,/archiveJobs\.submit\(auditPending\.id,auditPending\.items\)/);
 assert.match(s,/inbox\(\)\.map\(r=>\[r\.hash\|\|'',r\.size\]\)/);
 assert.match(s,/Original content not verified/);
 assert.match(d,/request\('archive_job_list','scanner'\)/);
 assert.match(d,/request\('archive_job_submit','scanner',\{id,items\}\)/);
});

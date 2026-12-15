import test from 'node:test';
import assert from 'node:assert/strict';
import {adjustBox,validBox,serialize,totals,isPhoto} from '../blackcell-garment-review.js';
test('move and resize stay within the photo, including all four corners',()=>{
 const box=[1500,1600,3000,2800];
 for(const mode of ['nw','ne','se','sw','move']){
  for(const dx of [-20000,0,20000])for(const dy of [-20000,0,20000])
    assert.ok(validBox(adjustBox(box,mode,dx,dy)));
 }
 assert.deepEqual(adjustBox(box,'move',10000,10000),[7000,7200,3000,2800]);
 assert.deepEqual(adjustBox(box,'nw',100,200),[1600,1800,2900,2600]);
});
test('no images, locations, names or arbitrary fields in textile measurements',()=>{
 const bytes=new Uint8ClampedArray(4096*4).fill(100);
 assert.deepEqual(totals(bytes),{red:409600,green:409600,blue:409600,light:409600,squared:40960000,edges:0});
 assert.throws(()=>totals(bytes.slice(100)));
 const row={id:'a',box:[0,0,2000,1500],verified:true,textileOnly:true,country:'CA',branch:'A',
  organization:'B',uniformType:'Coat',fabric:'',color:'',pattern:'',characteristics:'',filename:'private',data:'hidden'};
 const make=rows=>serialize(rows,[3000,2500],4,()=>totals(bytes));
 const doc=make([row,{...row,id:'b',verified:false,branch:''}]);
 assert.deepEqual(doc.confirmVerified,['a']);assert.equal(doc.expectedRevision,4);
 assert.doesNotMatch(JSON.stringify(doc),/private|hidden|confidence/);
 assert.throws(()=>make([{...row,textileOnly:false}]));
 assert.throws(()=>make([{...row,branch:''}]));
});
test('restricted, unlinked and non-photo records cannot enter review',()=>{
 const row={hash:'a'.repeat(64),type:'image/jpeg',adult:false};
 assert.ok(isPhoto(row));
 for(const change of [{adult:true},{hash:''},{type:'video/mp4'},{type:'image/svg+xml'}])
   assert.equal(isPhoto({...row,...change}),false);
});

import {verifySaved} from '../blackcell-garment-review.js';
test('read-back must match exact revision, labels and geometry',()=>{
 const row={id:'x',box:[10,10,1000,2000],textileOnly:true,verified:false,country:'',organization:'',
   branch:'',uniformType:'',fabric:'cotton',color:'blue',pattern:'',characteristics:''};
 const data={dimensions:[6000,4000],expectedRevision:1,regions:[row]};
 const record={photo:'p',revision:2,dimensions:data.dimensions,regions:[{...row,
    evaluation:{averageColor:'#010203',lumaDeviation:0,neighborDifference:0}}]};
 assert.equal(verifySaved(record,data,'p'),record);
 for(const patch of [{revision:3},{photo:'q'},{regions:[]},{dimensions:[4000,6000]}])
   assert.throws(()=>verifySaved({...record,...patch},data,'p'));
 for(const patch of [{id:'z'},{verified:true},{fabric:'wool'},{box:[20,10,1000,2000]}])
   assert.throws(()=>verifySaved({...record,regions:[{...record.regions[0],...patch}]},data,'p'));
});

/* Global training reference index. Explicitly verified, non-adult uniform-only examples.
 * Device-local records, no facial recognition, no person identity labels.
 */
export const MODEL='dinov2-small-c2bb04a-q8-cls-v1';
export const DIM=384;
export function normalizeVector(values){if(!values||values.length!==DIM)return null;const v=Array.from(values,Number);if(v.some(x=>!Number.isFinite(x)))return null;const n=Math.hypot(...v);return n>0?v.map(x=>x/n):null}
export function referenceKey(r){return [r.country,r.category,r.branch,r.style,r.era,r.pattern].join('|')}
export function matchReferences(vector,references,{excludeHash='',min=.72,margin=.06}={}){
 const query=normalizeVector(vector);if(!query)return null;
 const unique=new Map();
 for(const r of references){if(r.model!==MODEL||r.role!=='train'||r.verified!==true||!r.hash||r.hash===excludeHash)continue;const v=normalizeVector(r.vector);if(!v)continue;let score=0;for(let i=0;i<DIM;i++)score+=query[i]*v[i];const prior=unique.get(r.hash);if(!prior||score>prior.score)unique.set(r.hash,{r,score})}
 const groups=new Map();for(const hit of unique.values()){const key=referenceKey(hit.r);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(hit)}
 const ranked=[...groups.values()].map(hits=>{hits.sort((a,b)=>b.score-a.score);return {hits,score:hits.slice(0,3).reduce((s,x)=>s+x.score,0)/Math.min(3,hits.length)}}).sort((a,b)=>b.score-a.score);
 const best=ranked[0];if(!best)return null;const second=ranked[1];const r=best.hits[0].r;
 return {country:r.country,category:r.category,branch:r.branch,style:r.style,era:r.era,pattern:r.pattern,score:best.score,examples:best.hits.length,margin:second?best.score-second.score:null,reviewOnly:true,supported:best.hits.length>=3&&best.score>=min&&!!second&&best.score-second.score>=margin};
}
export function coverage(countries,categories,refs){
 const by=new Map();for(const r of refs){if(r.verified!==true)continue;const k=r.country+'|'+r.category;if(!by.has(k))by.set(k,{train:0,holdout:0,indexed:0});const x=by.get(k);if(r.role==='holdout')x.holdout++;else{x.train++;if(r.model===MODEL&&normalizeVector(r.vector))x.indexed++}}
 return countries.map(([code,name])=>({code,name,services:categories.map(category=>({category,...(by.get(code+'|'+category)||{train:0,holdout:0,indexed:0})}))}));
}
export function validateReference(r,countries,categories){
 if(!r||r.verified!==true||!countries.includes(r.country)||!categories.includes(r.category)||!['train','holdout'].includes(r.role)||!['archive','licensed'].includes(r.source)||!(/^[a-f0-9]{64}$/i.test(r.hash||'')))return false;
 if(r.source==='licensed'&&(!r.sourceUrl||!/^https:\/\//i.test(r.sourceUrl)||!r.license))return false;
 return ['branch','style','era','pattern','notes','sourceUrl','license','name'].every(k=>typeof r[k]==='string'&&r[k].length<=1000)&&(!r.vector||(r.model===MODEL&&!!normalizeVector(r.vector)));
}
export function openReferenceStore(owner){
 if(!owner)throw Error('Owner session required');
 const name='bc-uniform-training-v1-'+owner;
 let connection=null;
 async function db(){if(connection)return connection;connection=await new Promise((resolve,reject)=>{const q=indexedDB.open(name,1);q.onupgradeneeded=()=>q.result.createObjectStore('references',{keyPath:'hash'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});return connection}
 async function run(mode,fn){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('references',mode);let value;const req=fn(t.objectStore('references'));req.onsuccess=()=>{value=req.result};t.oncomplete=()=>resolve(value);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Reference storage interrupted'))})}
 return {all:()=>run('readonly',s=>s.getAll()),save:r=>run('readwrite',s=>s.put(r)),remove:hash=>run('readwrite',s=>s.delete(hash)),close(){connection?.close();connection=null}};
}

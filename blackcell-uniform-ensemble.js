// V2 research dataset format. Does not modify V1 reference storage.
export const ENSEMBLE_SCHEMA='blackcell.uniform.ensemble.v2';
export const VISIBILITY=['full','upper','lower','partial'];
export function createEnsembleManifest({source,width,height,previewWidth,previewHeight,regions,split,license,sourceUrl='',verified}){
 if(!verified||!source||!['original photo','imported photo'].includes(source.kind)||!/^[a-f0-9]{64}$/i.test(source.hash||''))throw Error('A verified original still photograph is required (not a thumbnail or video frame).');
 if(![width,height,previewWidth,previewHeight].every(n=>Number.isFinite(n)&&n>0)||!['train','holdout'].includes(split)||!license?.trim())throw Error('Invalid source dimensions, split or usage rights.');
 if(source.source==='licensed'&&!/^https:\/\//.test(sourceUrl))throw Error('Imported references require a source URL.');
 if(!Array.isArray(regions)||!regions.length)throw Error('Draw one uniform box per visible outfit.');
 const annotations=regions.map((r,i)=>{
  if(!['x','y','w','h'].every(k=>Number.isFinite(r[k]))||r.x<0||r.y<0||r.w<20||r.h<20||r.x+r.w>previewWidth+1e-6||r.y+r.h>previewHeight+1e-6)throw Error('Invalid box '+(i+1));
  const l=r.label||{};
  if(!/^[A-Z]{2}$/.test(l.country||'')||!l.category||!VISIBILITY.includes(l.visibility))throw Error('Complete country, service and visibility for every outfit.');
  const attributes=Object.fromEntries(['country','category','branch','style','era','pattern','notes'].map(k=>[k,String(l[k]||'').trim()]));
  return {id:i+1,box:[r.x/previewWidth,r.y/previewHeight,(r.x+r.w)/previewWidth,(r.y+r.h)/previewHeight].map(n=>Math.max(0,Math.min(1,n))),visibility:l.visibility,attributes};
 });
 return {schema:ENSEMBLE_SCHEMA,originalHash:source.hash.toLowerCase(),filename:source.name,width,height,split,license:license.trim(),sourceUrl,annotations};
}

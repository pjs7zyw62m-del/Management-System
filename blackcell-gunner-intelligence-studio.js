/* VOSTEK 4.0 — owner-only visual evidence and verified annotation workspace.
 * No automatic archive moves, deletes, training, or model promotion.
 * Existing VOSTEK APIs remain the source of truth. */
import {createRegistryWorkspace} from './blackcell-vostek-registry.js?v=20261218-registry1';
const BUILD='4.3.1 · Global Taxonomy & Multi-Cue Intelligence';
const UNIFORM='https://api.blackcellcorp.com/uniform-ai/v1';
const GUNNER='https://api.blackcellcorp.com/gunner-local/v1';
const VISION='https://api.blackcellcorp.com/gunner-vision/v1';
const MAX_REGIONS=24;
export const INSPECTION_STAGES=Object.freeze([
 'Ingestion','Person detection','Garment segmentation','Exclusion mask','Fabric samples','Illuminant normalization','RGB / CIELAB histogram','Texture & cut','Auxiliary evidence','Reference similarity','Margin & calibration','Classification dossier'
]);
export function inspectionReceipt(result){
 const p=result?.perception;
 if(result?.state!=='completed'||result.complete!==true||result.verified!==false||p?.review_only!==true)return null;
 const fields=['person_proposals','displayed_regions','persons_with_regions'];
 if(!fields.every(k=>Number.isInteger(p[k])&&p[k]>=0&&p[k]<=24)||p.persons_with_regions>p.person_proposals||p.persons_with_regions>p.displayed_regions||!Array.isArray(result.regions)||result.regions.length!==p.displayed_regions||!result.regions.every(r=>validStudioRegion(r)&&r.w*r.h>=.002))return null;
 if(p.displayed_regions&&p.persons_with_regions===0)return null;
 return Object.fromEntries(fields.map(k=>[k,p[k]]));
}
export function inspectionDiagnostics(result){
 const d=result?.inspection,p=inspectionReceipt(result);
 if(!p||d?.schema!=='vostek-inspection-mask-v1'||d.review_only!==true||d.strict_exclusion_verified!==false)return null;
 const {width:w,height:h,mask_width:mw,mask_height:mh,mask_pixels:n}=d;
 if(![w,h,mw,mh,n].every(Number.isInteger)||w<1||h<1||w>1200||h>1200||mw<1||mh<1||mw>Math.min(256,w)||mh>Math.min(256,h)||n<0||n>w*h||typeof d.mask_bits!=='string'||d.mask_bits.length>11000)return null;
 let raw;try{raw=atob(d.mask_bits)}catch{return null}
 if(raw.length!==Math.ceil(mw*mh/8)||!Array.isArray(d.persons)||d.persons.length!==p.person_proposals||!Array.isArray(d.region_checks)||d.region_checks.length!==result.regions.length)return null;
 const ids=new Set();
 for(const q of d.persons){if(!/^P[0-9]{2}$/.test(q?.id||'')||ids.has(q.id)||!validStudioRegion(q.box)||![q.clothing_pixels,q.overlap_excluded_pixels].every(v=>Number.isInteger(v)&&v>=0&&v<=w*h))return null;ids.add(q.id)}
 for(const [i,r] of d.region_checks.entries()){const q=result.regions[i],px=[Math.round(q.x*w),Math.round(q.y*h),Math.round((q.x+q.w)*w),Math.round((q.y+q.h)*h)];if(!ids.has(r?.person_id)||typeof r.inside_predicted_mask!=='boolean'||!['x','y','w','h'].every(k=>r[k]===q[k])||!Array.isArray(r.pixels)||r.pixels.length!==4||!px.every((v,j)=>v===r.pixels[j])||px[0]<0||px[1]<0||px[2]>w||px[3]>h||px[0]>=px[2]||px[1]>=px[3])return null}
 if(d.quality!==undefined&&!qualityReceipt(d,raw))return null;
 return d;
}
export function qualityReceipt(d,bits=atob(d.mask_bits)){
 const q=d.quality;if(q?.schema!=='vostek-quality-v1'||q.review_only!==true||q.semantic_gear_verified!==false||typeof q.layer_bytes!=='string'||q.layer_bytes.length>90000||!Array.isArray(q.persons)||q.persons.length!==d.persons.length||!Array.isArray(q.region_checks)||q.region_checks.length!==d.region_checks.length)return false;
 let b;try{b=atob(q.layer_bytes)}catch{return false}
 const ids=new Set(d.persons.map(p=>Number(p.id.slice(1))));
 if(b.length!==d.mask_width*d.mask_height)return false;
 for(let i=0;i<b.length;i++){const c=b.charCodeAt(i)>>5,o=b.charCodeAt(i)&31;if(!((c===0||c===4)?o===0:[1,2,3].includes(c)&&ids.has(o))||(c===1)!==Boolean(bits.charCodeAt(i>>3)&(128>>(i&7))))return false}
 const keys=['initial','overlap','semantic','shadow','bright','outlier','usable','risk','other'];
 for(const [i,v] of q.persons.entries()){const p=d.persons[i];if(v?.person_id!==p.id||!keys.every(k=>Number.isInteger(v[k])&&v[k]>=0&&v[k]<=d.width*d.height)||v.initial!==v.overlap+v.semantic+v.shadow+v.bright+v.outlier+v.usable||v.risk>v.usable||p.clothing_pixels!==v.usable||p.overlap_excluded_pixels!==v.overlap||!Number.isFinite(v.delta_e_threshold)||v.delta_e_threshold<24||v.delta_e_threshold>300)return false}
 if(q.persons.some(p=>p.boundary!==undefined&&(!Number.isInteger(p.boundary)||p.boundary<0||p.boundary>p.semantic))||q.persons.reduce((a,p)=>a+p.usable,0)!==d.mask_pixels)return false;
 return q.region_checks.every((v,i)=>{const r=d.region_checks[i];if(!r.inside_predicted_mask||v?.person_id!==r.person_id||!Array.isArray(v.pixels)||v.pixels.length!==4||!v.pixels.every((x,j)=>x===r.pixels[j]))return false;const [x,y,x1,y1]=v.pixels;return Number.isInteger(v.risk_pixels)&&v.risk_pixels>=0&&v.risk_pixels<=(x1-x)*(y1-y)&&v.reference_size===(x1-x===96&&y1-y===96)});
}
export function sampleRows(d){
 const counts=new Map();return (d?.region_checks||[]).map((r,i)=>{const n=(counts.get(r.person_id)||0)+1;counts.set(r.person_id,n);return {id:r.person_id+'-S'+n,index:i,region:r}});
}
export function brushCoverage(pixels,strokes,subject){
 const [x,y,x1,y1]=pixels,w=x1-x,h=y1-y,total=w*h;if(total<1||total>100000)return null;
 const excluded=new Uint8Array(total);let count=0;
 for(const s of strokes){if(s.subject!==subject)continue;for(let j=Math.max(y,Math.floor(s.y-s.radius));j<Math.min(y1,Math.ceil(s.y+s.radius));j++)for(let i=Math.max(x,Math.floor(s.x-s.radius));i<Math.min(x1,Math.ceil(s.x+s.radius));i++){const k=(j-y)*w+i-x;if(!excluded[k]&&(i+.5-s.x)**2+(j+.5-s.y)**2<=s.radius**2){excluded[k]=1;count++}}}
 return {total,excluded:count,percent:100*(total-count)/total};
}
export function textileMetrics(rgba,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>100000||rgba.length!==w*h*4)throw Error('Invalid verified crop');
 const rgb=Array.from({length:3},()=>Array(64).fill(0)),lab=Array.from({length:3},()=>Array(64).fill(0)),lum=new Float64Array(w*h);
 const bin=(v,min,max)=>Math.max(0,Math.min(63,Math.floor((v-min)/(max-min)*64)));
 const linear=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};
 const f=v=>v>216/24389?Math.cbrt(v):(24389/27*v+16)/116;
 for(let i=0;i<w*h;i++){
  const j=i*4,R=rgba[j],G=rgba[j+1],B=rgba[j+2];if(rgba[j+3]!==255)throw Error('Transparent crop pixel');
  for(const [k,v] of [R,G,B].entries())rgb[k][bin(v,0,256)]++;
  const r=linear(R),g=linear(G),b=linear(B),X=f((.4124564*r+.3575761*g+.1804375*b)/.95047),Y=f(.2126729*r+.7151522*g+.072175*b),Z=f((.0193339*r+.119192*g+.9503041*b)/1.08883);
  lab[0][bin(116*Y-16,0,100)]++;lab[1][bin(500*(X-Y),-128,128)]++;lab[2][bin(200*(Y-Z),-128,128)]++;lum[i]=.2126*R+.7152*G+.0722*B;
 }
 let adjacent=0,total=0,edges=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;for(const j of [x+1<w?i+1:-1,y+1<h?i+w:-1])if(j>=0){const d=Math.abs(lum[i]-lum[j]);total+=d;edges+=Number(d>=24);adjacent++}}
 const lagContrast=[1,2,4,8].map(lag=>{let sum=0,pairs=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(x+lag<w){sum+=Math.abs(lum[i]-lum[i+lag]);pairs++}if(y+lag<h){sum+=Math.abs(lum[i]-lum[i+lag*w]);pairs++}}return {lag,pairs,value:pairs?sum/pairs:null}});
 return {pixels:w*h,rgb,lab,lagContrast,meanAdjacentDifference:adjacent?total/adjacent:0,edgeFraction:adjacent?edges/adjacent:0,illuminantCorrected:false};
}
export function marginInspection(candidate){
 if(!candidate||!Number.isFinite(candidate.score))return {status:'Not measured',margin:null};
 const margin=Number.isFinite(candidate.margin)?candidate.margin:null;
 // Similarity is not probability. One-class scores cannot establish a two-class margin.
 if(candidate.mode==='reference_similarity'||margin===null)return {status:'Similarity only',margin:null};
 return {status:margin<.06?'Ambiguous · review required':'Candidate · review required',margin};
}
export function comparisonEvidence(p,countries,categories,branches,styles){
 if(!p||p.reviewOnly!==true||!Number.isFinite(p.score)||p.score< -1.0001||p.score>1.0001)throw Error('No valid comparison evidence returned');
 const label=studioCandidate(p,countries,categories,branches,styles),mode=['reference_similarity','multi_class'].includes(p.mode)?p.mode:'unknown';
 const margin=mode==='multi_class'&&Number.isFinite(p.margin)&&p.margin>=0&&p.margin<=2.0001?p.margin:null;
 const supported=mode==='multi_class'&&p.supported===true&&p.score>=.86&&margin!==null&&margin>=.06&&!!label.country&&!!label.category&&label.branch!=='Unassigned'&&!!label.pattern.trim();
 return {score:p.score,margin,mode,supported,label,name:[label.country,label.branch==='Unassigned'?'':label.branch,label.pattern].filter(Boolean).join(' / ').slice(0,180)||'Unknown reference'};
}
export const CUE_TYPES=Object.freeze(['flag_trf','pocket_collar','rank_slide','service_tape']);
const cueStatuses=['visible','uncertain','not_visible'];
export function cueReceipt(result,digest){
 const c=result?.cues;
 if(result?.state!=='completed'||result.complete!==true||result.verified!==false||!Array.isArray(result.regions)||result.regions.length||
    c?.schema!=='vostek-cues-v1'||c.review_only!==true||c.calibrated!==false||!HEX.test(digest||'')||c.image_sha256!==digest||
    !c.observations||Object.keys(c.observations).length!==CUE_TYPES.length)return null;
 const out={};
 for(const key of CUE_TYPES){
  const a=c.observations[key],extra=key==='flag_trf'?'country_code':key==='service_tape'?'service_text':null;
  if(!a||Object.keys(a).length!==(extra?4:3)||!cueStatuses.includes(a.status)||typeof a.observation!=='string'||a.observation.length>400)return null;
  if(a.status==='visible'?(!a.observation.trim()||!validStudioRegion(a.box)||Object.keys(a.box).length!==4):a.box!==null)return null;
  if(extra&&(typeof a[extra]!=='string'||a[extra]&&(a.status!=='visible'||(key==='flag_trf'?!/^[A-Z]{2}$/.test(a[extra])||a[extra]==='ZZ':a[extra].length>80))))return null;
  out[key]={status:a.status,observation:a.observation,box:a.box?{x:a.box.x,y:a.box.y,w:a.box.w,h:a.box.h}:null,...(extra?{[extra]:a[extra]}:{})};
 }
 return {schema:c.schema,review_only:true,calibrated:false,image_sha256:digest,observations:out};
}
const rgbDigest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');
export async function rankedComparisonReceipt(raw,p,countries,categories,branches,styles){
 if(!p||raw?.schema!=='vostek-comparison-v1'||raw.review_only!==true||raw.calibrated!==false||!Array.isArray(raw.candidates)||
 raw.candidates.length!==(p.mode==='multi_class'?2:p.mode==='reference_similarity'?1:0)||!raw.candidates.length)return null;
 const out=[],labelKeys=KEYS.slice(0,6);
 for(const [i,c] of raw.candidates.entries()){
  if(!c||!c.label||Object.keys(c.label).length!==labelKeys.length||!labelKeys.every(k=>typeof c.label[k]==='string'&&c.label[k].length<=1000)||
   !Number.isFinite(c.score)||c.score< -1.0001||c.score>1.0001||
   (i===0&&(!labelKeys.every(k=>c.label[k]===p[k])||Math.abs(c.score-p.score)>.00011))||
   (i===1&&(c.score>out[0].score||labelKeys.every(k=>c.label[k]===p[k])||!Number.isFinite(p.margin)||Math.abs(out[0].score-c.score-p.margin)>.00021)))return null;
  let swatch=null;
  if(c.swatch!==null){
   const w=c.swatch;if(w?.width!==96||w.height!==96||w.source!=='verified_training_crop'||!HEX.test(w.sha256||'')||
      typeof w.rgb!=='string'||w.rgb.length!==36864||!/^[A-Za-z0-9+/]+$/.test(w.rgb))return null;
   let bytes;try{bytes=Uint8Array.from(atob(w.rgb),ch=>ch.charCodeAt(0));if(bytes.length!==27648||await rgbDigest(bytes)!==w.sha256)return null}catch{return null}
   swatch={width:96,height:96,source:w.source,sha256:w.sha256,rgb:w.rgb};
  }
  let registry=null;
  if(c.registry!=null){const d=c.registry;if(!/^registry-[a-f0-9]{64}$/.test(d.id||'')||!Number.isInteger(d.revision)||d.revision<1||!Array.isArray(d.anchors)||d.anchors.length>32||d.anchors.some(x=>typeof x!=='string'||x.length>160))return null;registry={id:d.id,revision:d.revision,anchors:[...d.anchors]}}
  const label=studioCandidate(c.label,countries,categories,branches,styles);
  out.push({label,score:c.score,name:[label.country,label.branch==='Unassigned'?'':label.branch,label.pattern].filter(Boolean).join(' / ')||'Unknown reference',swatch,...(registry?{registry}:{})});
 }
 return {schema:raw.schema,review_only:true,calibrated:false,candidates:out};
}
// Text and flag identity are only model-proposed corroboration, never a final
// classification. Cut/rank need independently verified anchor references.
export function cueSignal(kind,observation,candidate){
 if(!candidate?.label||observation?.status!=='visible')return 'unassessed';
 const l=candidate.label;
 if(kind==='flag_trf'&&observation.country_code&&l.country)return observation.country_code===l.country?'suggested_match':'suggested_conflict';
 const normalize=v=>String(v||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 if(kind==='service_tape'&&observation.service_text&&l.branch&&l.branch!=='Unassigned'){
  const t=normalize(observation.service_text),b=normalize(l.branch);
  // Exact normalized branch text only; no substring, translation or inferred affiliation.
  if(t&&b&&t===b)return 'suggested_match';
 }
 return 'unassessed';
}
export function independentCueSummary(checks){
 const a=CUE_TYPES.map(k=>checks?.[k]);
 return {match:a.filter(x=>x==='match').length,conflict:a.filter(x=>x==='conflict').length,unassessed:a.filter(x=>!['match','conflict'].includes(x)).length};
}
export function referenceCoverage(rows){
 if(!Array.isArray(rows)||rows.length>10000)throw Error('Invalid reference library receipt');
 const groups=new Map(),trainSources=new Set(),holdoutSources=new Set();
 for(const r of rows){const original=r?.originalHash||r?.hash;if(r?.verified!==true||!HEX.test(original||'')||!['train','holdout'].includes(r.role)||!KEYS.slice(0,6).every(k=>typeof r[k]==='string'))continue;
  const label=Object.fromEntries(KEYS.slice(0,6).map(k=>[k,plain(r[k])])),key=JSON.stringify(label);
  if(!groups.has(key))groups.set(key,{label,train:new Set(),holdout:new Set()});
  groups.get(key)[r.role].add(original);(r.role==='train'?trainSources:holdoutSources).add(original);
 }
 const overlap=new Set([...trainSources].filter(x=>holdoutSources.has(x)));
 return {overlap:overlap.size,groups:[...groups.values()].map(g=>({label:g.label,train:[...g.train].filter(x=>!holdoutSources.has(x)).length,holdout:g.holdout.size})).sort((a,b)=>b.train-a.train)};
}
export function photoQuestion(text){
 return /(?:\b(?:photo|photograph|picture|image|uniforms?|garments?|regions?|camouflage|marpat|insignia|emblem|people|persons?|men|women|soldiers?|marines?)\b|\bhow many\b|\bwhat (?:do|can) you see\b|\b(?:see|look at|analy[sz]e|identify|count) (?:this|that|it|them|the)\b)/i.test(String(text??''));
}
export function proposedVisionRegions(result,countries,categories,branches,styles){
 if(result?.complete!==true||!Array.isArray(result.regions))return [];
 return result.regions.slice(0,MAX_REGIONS).filter(p=>validStudioRegion(p)&&p.w*p.h>=.002).map(p=>{
  const label=studioCandidate(p,countries,categories,branches,styles);
  label.notes=plain(p.observation,500);
  return {x:p.x,y:p.y,w:p.w,h:p.h,id:crypto.randomUUID(),label,state:'draft',candidate:null};
 });
}
const HEX=/^[a-f0-9]{64}$/i;
const ID=/^[a-f0-9-]{36}$/i;
const KEYS=['country','category','branch','style','era','pattern','notes'];
const plain=(v,n=500)=>String(v??'').slice(0,n);
const clone=v=>JSON.parse(JSON.stringify(v));
export function eligibleStudioPhoto(r){
 return !!r&&!r.adult&&typeof r.type==='string'&&r.type.startsWith('image/')&&HEX.test(String(r.hash))&&ID.test(String(r.id));
}
export function validStudioRegion(r){
 return !!r&&['x','y','w','h'].every(k=>Number.isFinite(r[k]))&&r.x>=0&&r.y>=0&&r.w>0&&r.h>0&&r.x+r.w<=1.00001&&r.y+r.h<=1.00001;
}
export function blankStudioLabel(){return {country:'',category:'',branch:'Unassigned',style:'Unclassified',era:'',pattern:'',notes:''}}
export function studioCandidate(p,countries,categories,branches,styles){
 const l=blankStudioLabel();
 if(!p||typeof p!=='object')return l;
 if(countries.some(x=>x[0]===p.country)&&p.country!=='ZZ')l.country=p.country;
 if(categories.includes(p.category))l.category=p.category;
 if(l.country&&l.category&&branches(l.country,l.category).includes(p.branch))l.branch=p.branch;
 if((styles[l.category]||[]).includes(p.style))l.style=p.style;
 for(const k of ['era','pattern'])l[k]=plain(p[k]);
 return l;
}
const css=`
.gsi-dialog [hidden]{display:none!important}
.gsi-dialog{color-scheme:dark!important;box-sizing:border-box!important;width:min(1760px,98vw)!important;max-width:98vw!important;height:96dvh!important;max-height:96dvh!important;padding:0!important;overflow:hidden!important;border:1px solid #41444b!important;border-radius:14px!important;background:#101114!important;color:#e8e9ec!important;box-shadow:0 24px 100px #000b!important;font-family:system-ui,-apple-system,BlinkMacSystemFont,sans-serif!important}
.gsi-dialog::backdrop{background:#000b}.gsi-dialog *{box-sizing:border-box;min-width:0}.gsi-dialog h2,.gsi-dialog h3,.gsi-dialog h4,.gsi-dialog p{margin:0!important}.gsi-frame{height:100%;display:flex;flex-direction:column;min-height:0}
.gsi-top,.gsi-toolbar{display:flex;align-items:center;gap:10px;padding:10px 14px;background:#1b1d21;border-bottom:1px solid #33363d;flex-wrap:wrap}.gsi-top{justify-content:space-between}.gsi-brand{font-weight:750;font-size:17px;letter-spacing:-.02em;display:flex;align-items:center;gap:9px}.gsi-brand b{color:#e96975;font-weight:800}.gsi-brand small{font-weight:500;color:#a9adb6;font-size:12px}.gsi-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.gsi-spacer{flex:1}
.gsi-dialog button,.gsi-dialog select,.gsi-dialog input,.gsi-dialog textarea{font:inherit!important;color:#e8e9ec!important;border:1px solid #444851!important;background:#24272c!important;border-radius:7px!important;padding:8px 10px!important;min-height:37px!important;max-width:100%;box-shadow:none!important;line-height:1.3!important}.gsi-dialog button{cursor:pointer;font-size:12px!important;white-space:normal}.gsi-dialog button:hover:not(:disabled){background:#333841!important;border-color:#7c818b!important}.gsi-dialog button:focus-visible,.gsi-dialog input:focus-visible,.gsi-dialog select:focus-visible,.gsi-dialog textarea:focus-visible{outline:2px solid #85bdf7!important;outline-offset:2px}.gsi-dialog button:disabled{opacity:.42!important;cursor:not-allowed}.gsi-dialog button.gsi-primary{background:#24624c!important;border-color:#418c6d!important;color:white!important}.gsi-dialog button.gsi-danger{background:#572a32!important;border-color:#a64b56!important}.gsi-dialog button[aria-pressed=true]{background:#3a3035!important;border-color:#de6c7a!important}.gsi-dialog input[type=checkbox]{width:18px!important;min-height:18px!important;padding:0!important;flex:none;accent-color:#438b6e}.gsi-dialog textarea{resize:vertical;min-height:68px!important;font-size:16px!important}.gsi-dialog input,.gsi-dialog select{width:100%;font-size:16px!important}.gsi-toolbar{font-size:12px;color:#c2c6ce}.gsi-toolbar .gsi-page{font-variant-numeric:tabular-nums}.gsi-status{padding:8px 14px;background:#15171b;color:#bfc3cb;border-bottom:1px solid #303239;font-size:12px;line-height:1.4;overflow-wrap:anywhere}.gsi-status[data-error=true]{color:#ffb4ab}
.gsi-main{display:grid;grid-template-columns:minmax(155px,15%) minmax(295px,37%) minmax(0,1fr);min-height:0;flex:1;overflow:hidden;gap:1px;background:#373940}.gsi-main[data-queue=hidden]{grid-template-columns:minmax(290px,42%) minmax(0,1fr)}.gsi-main[data-queue=hidden] .gsi-queue{display:none}.gsi-main[data-focus=photo]{grid-template-columns:minmax(0,1fr)}.gsi-main[data-focus=photo] .gsi-queue,.gsi-main[data-focus=photo] .gsi-review{display:none}.gsi-main[data-focus=chat]{grid-template-columns:minmax(0,1fr)}.gsi-main[data-focus=chat] .gsi-queue,.gsi-main[data-focus=chat] .gsi-evidence{display:none}
.gsi-queue,.gsi-review,.gsi-evidence{background:#14161a;min-height:0;display:flex;flex-direction:column;overflow:hidden}.gsi-panehead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid #34363d;background:#1b1e23;font-size:13px;font-weight:650}.gsi-muted{color:#a4aab4;font-size:11px;line-height:1.45}.gsi-list{display:flex;flex-direction:column;gap:6px;overflow:auto;padding:8px;min-height:0;flex:1}.gsi-qrow{display:flex!important;align-items:center;gap:8px;text-align:left!important;background:#1d2025!important;width:100%;overflow:hidden}.gsi-qrow img{width:44px;height:44px;object-fit:cover;border-radius:4px;flex:none;background:#0d0e10}.gsi-qrow span{min-width:0;overflow:hidden;text-overflow:ellipsis}.gsi-qrow strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px}.gsi-qrow small{display:block;text-wrap:wrap;font-size:10px;color:#aab1bd}.gsi-search{padding:8px}.gsi-search input{min-height:36px!important;font-size:13px!important}
.gsi-scroll{overflow:auto;min-height:0;flex:1;padding:12px;display:flex;flex-direction:column;gap:12px;scrollbar-width:thin}.gsi-chatlog{display:flex;flex-direction:column;gap:8px}.gsi-turn{padding:10px 12px;border:1px solid #373a41;border-radius:10px;background:#202329;font-size:13px;line-height:1.5;overflow-wrap:anywhere;white-space:pre-wrap}.gsi-turn[data-role=Director]{background:#303640;align-self:flex-end;max-width:95%}.gsi-turn b{display:block;color:#b6beca;font-size:10px;margin-bottom:4px;text-transform:uppercase;letter-spacing:.04em}.gsi-turn[data-role=Gunner] b{color:#87c8af}.gsi-composer{padding:10px;display:grid;gap:6px;background:#1d2025;border-top:1px solid #34363d}.gsi-composer .gsi-actions{justify-content:flex-end}.gsi-region-panel{max-height:42%;min-height:100px;overflow:auto;margin:0 8px 8px;flex:none}.gsi-region-panel[hidden]{display:none!important}.gsi-chatlog{flex-shrink:0}.gsi-composer [role=status]{min-height:1.5em}.gsi-section{border:1px solid #34373f;background:#1c1f24;border-radius:9px;padding:10px;display:grid;gap:9px}.gsi-regions{display:flex;flex-direction:column;gap:8px}.gsi-region{border:1px solid #3a3d45;border-radius:8px;background:#1c1f24;overflow:hidden}.gsi-region[data-selected=true]{border-color:#8faac6}.gsi-region[data-state=approved]{border-color:#40795f}.gsi-region-head{display:flex;gap:8px;align-items:center;width:100%;text-align:left}.gsi-region-head button{flex:1;text-align:left;background:none!important;border:0!important}.gsi-chip{padding:3px 7px;border-radius:5px;background:#362f30;font-size:10px;color:#e0b09e;white-space:nowrap}.gsi-chip[data-state=approved]{background:#1f4839;color:#a5e4c6}.gsi-chip[data-state=rejected]{background:#512a33;color:#f6b7c1}.gsi-details{display:grid;gap:8px;padding:9px;border-top:1px solid #34363d}.gsi-fields{display:grid;grid-template-columns:1fr 1fr;gap:7px}.gsi-field{display:grid;gap:4px;font-size:11px;color:#aeb5c0}.gsi-field:last-child:nth-child(odd){grid-column:1/-1}.gsi-check{display:flex;align-items:flex-start;gap:7px;font-size:12px;line-height:1.45;color:#c4c9d0}.gsi-crop-line{display:flex;gap:10px;align-items:center}.gsi-crop-line canvas{width:82px;height:82px;flex:none;border:1px solid #484b53;border-radius:5px;background:#0c0e10}.gsi-crop-line .gsi-muted{flex:1}
.gsi-samples{display:flex;gap:8px;overflow-x:auto;padding:4px 1px 8px;scrollbar-width:thin}.gsi-dialog button.gsi-sample{flex:0 0 116px;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;text-align:center;padding:6px!important}.gsi-sample canvas{width:90px;height:90px;max-width:100%;image-rendering:pixelated;object-fit:contain;background:#0a1014}.gsi-dialog button.gsi-sample[aria-pressed=true],.gsi-dialog button.gsi-brush[aria-pressed=true],.gsi-dialog button.gsi-layer[aria-pressed=true]{border-color:#6de1f9!important;background:#18353f!important;color:#a5f4ff!important;outline:1px solid #6de1f9}.gsi-radius{display:flex;align-items:center;gap:6px;font-size:11px;color:#aebac1;white-space:nowrap}.gsi-dialog input.gsi-radius-range{width:105px!important;min-height:32px!important;padding:0!important;accent-color:#6de1f9}.gsi-brush-cursor{position:absolute;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px #071016;pointer-events:none;z-index:3;transform:translate(-50%,-50%);box-sizing:border-box}.gsi-canvas-tools{padding:8px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:#1e2126;border-bottom:1px solid #34363d}.gsi-canvas-wrap{flex:1;min-height:180px;overflow:auto;background:#080a0c;padding:8px;display:flex;align-items:flex-start;justify-content:flex-start}.gsi-canvas-wrap canvas{display:block;margin:auto;flex:none;border:1px solid #41464c;max-width:none;height:auto;box-shadow:0 2px 20px #0009;touch-action:none}.gsi-empty{height:100%;width:100%;display:grid;place-content:center;text-align:center;color:#9ca3af;gap:8px;font-size:13px;padding:18px}.gsi-evidence-foot{background:#1b1e23;padding:8px 12px;border-top:1px solid #34363d;display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:11px;color:#b9c0c9}
@media(max-width:1100px){.gsi-main{grid-template-columns:minmax(130px,16%) minmax(280px,43%) minmax(0,1fr)}.gsi-top{padding:8px}.gsi-brand small{font-size:10px}.gsi-fields{grid-template-columns:1fr}.gsi-main[data-queue=hidden]{grid-template-columns:minmax(270px,43%) minmax(0,1fr)}}
@media(max-width:760px),(max-width:900px) and (orientation:portrait){.gsi-dialog{width:100vw!important;max-width:100vw!important;height:100dvh!important;max-height:100dvh!important;border-radius:0!important;border:0!important}.gsi-main,.gsi-main[data-queue=hidden]{display:flex;flex-direction:column;overflow:auto}.gsi-queue{max-height:160px;flex:none}.gsi-list{flex-direction:row;overflow:auto}.gsi-qrow{width:140px;flex:none}.gsi-evidence{order:-1;min-height:360px;flex:none}.gsi-canvas-wrap{height:260px;min-height:180px;flex:none;padding:6px}.gsi-review{flex:none;min-height:350px}.gsi-scroll{max-height:56dvh}.gsi-fields{grid-template-columns:1fr 1fr}.gsi-main[data-focus=photo] .gsi-evidence{flex:1}.gsi-main[data-focus=chat] .gsi-review{flex:1}.gsi-top,.gsi-toolbar{gap:5px}.gsi-dialog button{min-height:42px!important}.gsi-composer{position:sticky;bottom:0}.gsi-top .gsi-actions{margin-left:auto}}
.gsi-pipeline{display:grid;grid-template-columns:repeat(12,minmax(102px,1fr));overflow-x:auto;gap:4px;padding:7px 10px;background:#111519;border-bottom:1px solid #363c43;scrollbar-width:thin;flex:none}.gsi-dialog button.gsi-stage{display:grid;grid-template-columns:25px 1fr;grid-template-rows:auto auto;gap:3px 5px;align-items:center;text-align:left;padding:7px!important;min-height:54px!important;border:1px solid #38424a!important;background:#181e24!important;border-radius:6px!important}.gsi-dialog button.gsi-stage[aria-pressed=true]{background:#23363c!important;border-color:#63c8c1!important;box-shadow:inset 0 -2px #63c8c1!important}.gsi-stage-number{grid-row:1/3;align-self:start;font-size:11px;color:#88a7b1;font-weight:650}.gsi-stage-label{font-size:11px;font-weight:630;line-height:1.15}.gsi-stage-mini{color:#a4acb4;font-size:10px;line-height:1.15}.gsi-stage[data-state=Loaded] .gsi-stage-mini,.gsi-stage[data-state=Measured] .gsi-stage-mini,.gsi-stage[data-state="Review saved"] .gsi-stage-mini{color:#89dbb4}.gsi-stage[data-state=Proposals] .gsi-stage-mini,.gsi-stage[data-state=Ambiguous] .gsi-stage-mini,.gsi-stage[data-state="ROI only"] .gsi-stage-mini{color:#ebc77f}
.gsi-inspect{flex:0 1 38%;min-height:125px;max-height:43%;overflow:auto;background:#151b20;border-top:1px solid #37424b;display:flex;flex-direction:column;scrollbar-width:thin}.gsi-inspect-head{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#20282f;border-bottom:1px solid #39454e;padding:9px 12px;position:sticky;top:0;z-index:1;font-size:12px}.gsi-stage-nav{display:flex;gap:4px;flex:none}.gsi-dialog .gsi-stage-nav button{padding:3px 8px!important;min-height:32px!important;font-size:15px!important}.gsi-stage-status{font-size:10px;color:#d4b778;border:1px solid #62573f;border-radius:5px;padding:3px 7px}.gsi-stage-status[data-state=Loaded],.gsi-stage-status[data-state=Measured],.gsi-stage-status[data-state="Review saved"]{color:#92d8b8;border-color:#48725c}.gsi-inspect-body{display:grid;gap:9px;padding:10px 12px;min-height:0}.gsi-inspect-note{font-size:12px;line-height:1.5;color:#b7c2ca;white-space:normal;overflow-wrap:anywhere}.gsi-inspect-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:6px}.gsi-metric{display:grid;gap:5px;padding:8px;background:#1c242b;border:1px solid #35434b;border-radius:7px;overflow-wrap:anywhere}.gsi-metric small{font-size:10px;color:#a4b1bb}.gsi-metric strong{font-size:14px;font-weight:650;color:#e4edf2}.gsi-inspect-crop{display:flex;align-items:center;gap:12px} .gsi-histogram{width:100%;height:108px;border:1px solid #3d4b55;border-radius:5px;background:#0d1318}.gsi-inspect-crop canvas{width:88px;height:88px;object-fit:contain;flex:none;border:1px solid #52616a;border-radius:5px}.gsi-dialog button.gsi-dossier-row{text-align:left!important;overflow-wrap:anywhere}.gsi-main{grid-template-columns:minmax(128px,14%) minmax(275px,32%) minmax(0,1fr)}
.gsi-pipeline[data-overview=true]{grid-template-columns:repeat(6,minmax(0,1fr));overflow-x:hidden}.gsi-pipeline[data-overview=true] .gsi-stage{min-height:42px!important}
@media(max-width:1100px){.gsi-main{grid-template-columns:minmax(120px,14%) minmax(240px,33%) minmax(0,1fr)}.gsi-inspect{max-height:45%}}
@media(max-width:760px),(max-width:900px) and (orientation:portrait){.gsi-pipeline{grid-template-columns:repeat(12,108px);padding:5px 7px;gap:4px}.gsi-pipeline[data-overview=true]{grid-template-columns:repeat(3,minmax(0,1fr));max-height:190px;overflow-y:auto}.gsi-inspect{flex:none;min-height:140px;max-height:260px}.gsi-canvas-wrap{height:270px}.gsi-evidence{min-height:430px}.gsi-inspect-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
/* Full-width evidence comparison view. Status colors never imply model validation. */
.gsi-disambiguation{flex:1;min-height:0;overflow:auto;scrollbar-width:thin;padding:14px;display:flex;flex-direction:column;gap:10px;background:#10161d;color:#e5ebf0}
.gsi-disamb-header{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;padding:0 0 10px;border-bottom:1px solid #465564}
.gsi-disamb-header h2{font-size:clamp(17px,2vw,24px);line-height:1.2;letter-spacing:-.03em;color:#f3f6f9}
.gsi-disamb-header p{font-size:12px;color:#a8b6c3;margin-top:4px!important}
.gsi-disamb-controls{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.gsi-disamb-controls select{width:auto!important;max-width:min(330px,100%);font-size:13px!important}
.gsi-disamb-chip{display:inline-block;font-size:11px;font-weight:650;line-height:1.4;padding:4px 8px;border:1px solid #52616e;border-radius:4px;background:#202a34;color:#b9c8d4;white-space:normal}
.gsi-disamb-section{border:1px solid #485765;border-radius:6px;background:#151d26;overflow:hidden;flex:none}
.gsi-disamb-section[data-ambiguous=true]{border-left:4px solid #edaa59}
.gsi-disamb-section h3{font-size:13px;font-weight:750;letter-spacing:.015em;padding:7px 10px;background:linear-gradient(110deg,#303d49,#222c36);border-bottom:1px solid #465564;color:#f0f4f7}
.gsi-disamb-macro{display:grid;grid-template-columns:minmax(0,1fr) minmax(190px,.9fr) minmax(0,1fr);align-items:center;gap:12px;padding:12px}
.gsi-disamb-candidate{display:flex;align-items:center;gap:11px;color:#dfe7ee}
.gsi-disamb-candidate:last-child{flex-direction:row-reverse;text-align:right}
.gsi-disamb-swatch{width:104px;flex:0 0 104px;display:grid;gap:5px;color:#a8b8c6;font-size:10px;text-align:center}
.gsi-disamb-swatch canvas,.gsi-disamb-placeholder{width:104px;height:104px;object-fit:contain;image-rendering:pixelated;background:#0b1117;border:1px solid #566675;padding:3px;border-radius:3px}
.gsi-disamb-placeholder{display:grid;place-items:center;padding:8px;font-size:11px;color:#91a2b0;text-align:center;background:repeating-linear-gradient(135deg,#121b22,#121b22 7px,#19232c 7px,#19232c 8px)}
.gsi-disamb-summary{display:grid;gap:4px;overflow-wrap:anywhere;font-size:12px;line-height:1.45}
.gsi-disamb-summary strong{color:#f0f4f7;font-size:15px;line-height:1.3}
.gsi-disamb-gate{padding:12px 9px;background:#212a33;border:1px solid #647482;border-radius:6px;text-align:center;display:grid;gap:5px;font-size:12px;line-height:1.4;color:#d4e0e9}
.gsi-disamb-gate[data-ambiguous=true]{color:#ffd59d;background:#3a2b1d;border-color:#e6a34c}
.gsi-disamb-gate strong{font-size:13px;text-transform:uppercase;letter-spacing:.025em}
.gsi-disamb-flow{text-align:center;color:#efb66c;font-size:12px;font-weight:650;margin:0 10px 9px}
.gsi-disamb-matrix{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:7px;border:1px solid #43515e;border-radius:4px;overflow:hidden}
.gsi-disamb-column{background:#202b35;padding:9px;text-align:center;color:#f1f4f7;font-weight:700;font-size:12px;overflow-wrap:anywhere}
.gsi-disamb-column:nth-child(2){border-left:1px solid #43515e}
.gsi-disamb-cue{grid-column:1/-1;padding:5px 8px;background:#2a3641;color:#dfe8ef;font-size:11px;font-weight:750;border-top:1px solid #43515e;border-bottom:1px solid #43515e}
.gsi-disamb-cell{display:flex;align-items:flex-start;gap:9px;padding:8px 10px;font-size:12px;line-height:1.45;overflow-wrap:anywhere}
.gsi-disamb-cell[data-side=right]{border-left:1px solid #43515e}
.gsi-disamb-cell b{color:#bbc9d4;display:block;font-size:11px;margin-bottom:4px}
.gsi-disamb-foot{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:8px 10px;font-size:12px;line-height:1.4;color:#aebecb}
.gsi-disamb-notes{display:grid;gap:5px;padding:8px 10px;margin:0 7px 7px;border:1px solid #43515e;background:#111a22;border-radius:4px;overflow-wrap:anywhere;white-space:pre-wrap;font-size:12px;color:#d5e0e8}
.gsi-disamb-final{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:8px}
.gsi-disamb-card{display:grid;align-content:start;gap:5px;padding:10px;border:1px solid #536575;border-radius:5px;background:#19252e;overflow-wrap:anywhere}
.gsi-disamb-card[data-reviewed=true]{border-color:#4e9273;background:#142d2a}
.gsi-disamb-card[data-reviewed=true] .gsi-disamb-chip{border-color:#4e9273;background:#1a3c32;color:#a3e6bf}
.gsi-disamb-card-title{display:flex;justify-content:space-between;align-items:start;gap:6px;flex-wrap:wrap;font-size:13px}
.gsi-disamb-field{display:grid;grid-template-columns:minmax(95px,32%) minmax(0,1fr);gap:9px;font-size:12px;line-height:1.35;color:#e5edf3}
.gsi-disamb-field span:first-child{color:#a8bac8}
.gsi-cue-observation{grid-column:1/-1;display:flex;align-items:center;gap:10px;padding:8px 10px;background:#111b22;border-bottom:1px solid #43515e}
.gsi-cue-observation canvas{width:112px;height:70px;object-fit:contain;background:#080d12;border:1px solid #536575;border-radius:3px;flex:none}
.gsi-disamb-cell select{font-size:12px!important;min-height:34px!important;padding:4px 6px!important}
.gsi-disamb-footer{font-size:11px;text-align:center;color:#93a4b2;padding:0 8px 10px;line-height:1.45}
@media(max-width:860px){.gsi-disamb-macro{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.gsi-disamb-gate{grid-row:2;grid-column:1/-1}.gsi-disamb-swatch{width:72px;flex-basis:72px}.gsi-disamb-swatch canvas,.gsi-disamb-placeholder{width:72px;height:72px}.gsi-disamb-candidate:last-child{flex-direction:row;text-align:left}}
@media(max-width:520px){.gsi-disambiguation{padding:8px;gap:8px}.gsi-disamb-macro{grid-template-columns:minmax(0,1fr);padding:8px}.gsi-disamb-gate{grid-row:auto;grid-column:auto}.gsi-disamb-candidate:last-child{grid-row:2}.gsi-disamb-final{grid-template-columns:minmax(0,1fr)}.gsi-disamb-cell,.gsi-disamb-column{padding:7px}.gsi-disamb-field{grid-template-columns:minmax(85px,34%) minmax(0,1fr);gap:6px}}
`;
export function createGunnerIntelligenceStudio({shadow,alive,allowed,archiveReady,userId,client,drive,getRecords,journal,countries,categories,branches,styles,onVisibility=()=>{}}){
 const E=(tag,text,cl)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cl)e.className=cl;return e};
 const B=(text,fn,cl)=>{const b=E('button',text,cl);b.type='button';b.addEventListener('click',fn);return b};
 const dialog=E('dialog',null,'gsi-dialog');dialog.setAttribute('aria-label','VOSTEK Gunner Visual Inspection Studio');
 const sheet=E('style',css),frame=E('div',null,'gsi-frame'),top=E('header',null,'gsi-top'),brand=E('div',null,'gsi-brand');brand.append(E('b','VOSTEK'),E('span','| GUNNER'),E('small','Visual Evaluation Lab · '+BUILD));
 const topActions=E('div',null,'gsi-actions'),toolbar=E('div',null,'gsi-toolbar'),status=E('div','Choose a photograph from the private archive.','gsi-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const pipeline=E('nav',null,'gsi-pipeline');pipeline.setAttribute('aria-label','12 inspection stages');const main=E('div',null,'gsi-main'),queue=E('aside',null,'gsi-queue'),review=E('section',null,'gsi-review'),evidence=E('section',null,'gsi-evidence');
 const queueHead=E('div','Archive queue','gsi-panehead'),searchWrap=E('div',null,'gsi-search'),search=E('input');search.placeholder='Search archive';search.setAttribute('aria-label','Search archive');searchWrap.append(search);const qlist=E('div',null,'gsi-list');
 const queueFoot=E('div',null,'gsi-actions');queueFoot.style.padding='8px';queue.append(queueHead,searchWrap,qlist,queueFoot);
 const paneHead=E('div',null,'gsi-panehead');paneHead.append(E('span','Gunner Thompson · Visual intelligence'));const proof=E('small','Text chat / photo vision','gsi-muted');const regionToggle=B('Regions',()=>{regionBlock.hidden=!regionBlock.hidden;regionToggle.setAttribute('aria-pressed',String(!regionBlock.hidden))});paneHead.append(proof,regionToggle);
 const scroll=E('div',null,'gsi-scroll'),log=E('div',null,'gsi-chatlog'),regionBlock=E('section',null,'gsi-section'),regionHead=E('strong','Uniform regions'),regionSummary=E('small','No photo selected.','gsi-muted'),regionList=E('div',null,'gsi-regions');regionBlock.append(regionHead,regionSummary,regionList);scroll.append(log);regionBlock.classList?.add('gsi-region-panel');regionBlock.hidden=true;
 const compose=E('form',null,'gsi-composer'),chatStatus=E('div','Connecting to private Gunner…','gsi-muted'),prompt=E('textarea');chatStatus.setAttribute('role','status');chatStatus.setAttribute('aria-live','polite');prompt.rows=2;prompt.placeholder='Ask Gunner or describe a correction…';prompt.maxLength=20000;prompt.setAttribute('aria-label','Message Gunner');const ca=E('div',null,'gsi-actions'),send=B('Send',()=>void ask(),'gsi-primary');const stop=B('Stop waiting',()=>stopWaiting(),'gsi-danger'),resume=B('Refresh response',()=>void refreshPending());const askPhoto=B('Ask photo',()=>void ask(true),'gsi-primary');ca.append(stop,resume,send,askPhoto);compose.append(chatStatus,prompt,ca);review.append(paneHead,scroll,regionBlock,compose);
 const evHead=E('div','Live evidence canvas','gsi-panehead'),canvasTools=E('div',null,'gsi-canvas-tools'),canwrap=E('div',null,'gsi-canvas-wrap'),canvas=E('canvas'),empty=E('div','Select a photograph to begin.','gsi-empty'),foot=E('div',null,'gsi-evidence-foot');const layerTools=E('div',null,'gsi-canvas-tools'),telemetry=E('div',null,'gsi-muted');layerTools.style.flexWrap='wrap';layerTools.style.display='none';telemetry.style.cssText='position:absolute;top:8px;right:8px;max-width:90%;padding:8px;background:#101820ee;border:1px solid #47616c;border-radius:6px;pointer-events:none;z-index:2';canwrap.style.position='relative';const cursorPreview=E('div',null,'gsi-brush-cursor');cursorPreview.hidden=true;cursorPreview.setAttribute('aria-hidden','true');telemetry.hidden=true;canvas.hidden=true;canwrap.append(empty,canvas,telemetry,cursorPreview);const inspect=E('section',null,'gsi-inspect'),inspectHead=E('div',null,'gsi-inspect-head'),inspectTitle=E('strong','Inspection evidence'),inspectState=E('span','Waiting','gsi-stage-status'),inspectBody=E('div',null,'gsi-inspect-body');const stageNav=E('div',null,'gsi-stage-nav'),stagePrev=B('‹',()=>selectInspection(Math.max(0,inspectionStage-1))),stageNext=B('›',()=>selectInspection(Math.min(11,inspectionStage+1)));stagePrev.setAttribute('aria-label','Previous inspection stage');stageNext.setAttribute('aria-label','Next inspection stage');stageNav.append(stagePrev,stageNext);inspectHead.append(inspectTitle,inspectState,stageNav);inspect.append(inspectHead,inspectBody);evidence.append(evHead,canvasTools,layerTools,canwrap,foot,inspect);main.append(queue,review,evidence);const disambiguation=E('section',null,'gsi-disambiguation');disambiguation.hidden=true;disambiguation.setAttribute('aria-label','Global camouflage disambiguation');frame.append(top,toolbar,pipeline,status,main,disambiguation);dialog.append(sheet,frame);shadow.append(dialog);
 const cueRecords=new Map();let cueArchive=[],cueArchiveLoaded=false;let layer='all',brushMode='',brushRadius=12,brushPoint=null,sampleFocus=-1,strokes=[],strokeId=0,brushPointer=null,lastBrush=null;let inspectionStage=0,inspectionData=null,inspectionDetails=null,inspectionJpeg=null,inspectionBitmap=null,inspectionMetrics=new Map(),holdoutReport=null,coverageReport=null,inspectionStatus='idle',inspectionSource='',inspectionSize=null;let disposed=false,opening=0,rows=[],selected=null,bitmap=null,regions=[],active=-1,zoom=1,page=0,epoch=0,revision=0,serverRecords=new Map(),journalReady=false,network=null,saving=false,pending=null,visionPending=null,chatNetwork=null,chatEpoch=0,uncertain=null,chatLive='',turns=[],draft=null,history=[],thumbEpoch=0,thumbUrls=[],visibility=false,selectedHash='';
 const stages=INSPECTION_STAGES.map((label,index)=>{
  const b=B('',()=>selectInspection(index),'gsi-stage');const n=E('span',String(index+1).padStart(2,'0'),'gsi-stage-number'),t=E('span',label,'gsi-stage-label'),state=E('span','Waiting','gsi-stage-mini');b.append(n,t,state);pipeline.append(b);return {b,state};
 });
 function selectInspection(index){if(!disambiguation.hidden)setDisambiguation(false);inspectionStage=index;if(![2,3].includes(index)){brushMode='';brushPoint=null;cursorPreview.hidden=true;}if(index===3&&layer==='all')layer='excluded';stages[index]?.b.scrollIntoView?.({block:'nearest',inline:'nearest'});main.dataset.focus=main.dataset.focus==='chat'?'all':main.dataset.focus||'all';drawInspection();renderCanvas();requestAnimationFrame(renderCanvas)}
 function clearScanImage(){cueRecords.clear();for(const r of regions)r.candidate=null;strokes=[];brushMode='';brushPoint=null;sampleFocus=-1;cursorPreview.hidden=true;layer='all';brushPointer=null;lastBrush=null;telemetry.hidden=true;inspectionBitmap?.close?.();inspectionBitmap=null;inspectionJpeg=null;inspectionMetrics.clear()}
 function resetInspection(){cueArchive=[];cueArchiveLoaded=false;inspectionStage=0;inspectionData=null;inspectionDetails=null;clearScanImage();holdoutReport=null;coverageReport=null;inspectionStatus='idle';inspectionSource='';inspectionSize=null}
 function diagnosticRegion(r){
  if(!r||!inspectionDetails||!validStudioRegion(r))return null;
  const d=inspectionDetails,exact=d.region_checks.find(q=>['x','y','w','h'].every(k=>r[k]===q[k]));if(exact)return exact;
  // A smaller pixel rectangle entirely contained in an exact fully covered
  // detector ROI has the same predicted-mask containment guarantee.
  const pixels=[Math.round(r.x*d.width),Math.round(r.y*d.height),Math.round((r.x+r.w)*d.width),Math.round((r.y+r.h)*d.height)];
  const [x0,y0,x1,y1]=pixels;if(x0<0||y0<0||x1>d.width||y1>d.height||x1<=x0||y1<=y0)return null;
  const parent=d.region_checks.find(q=>q.inside_predicted_mask&&x0>=q.pixels[0]&&y0>=q.pixels[1]&&x1<=q.pixels[2]&&y1<=q.pixels[3]);
  return parent?{person_id:parent.person_id,pixels,inside_predicted_mask:true,derived:true}:null;
 }
 function missingDetectorRegions(){
  if(!inspectionDetails)return [];
  const close=(a,b)=>['x','y','w','h'].every(k=>a[k]===b[k]);
  return inspectionDetails.region_checks.filter(q=>q.inside_predicted_mask&&!regions.some(r=>close(q,r)));
 }
 function addDetectorRegions(){
  if(!activeSession()||network||saving)return;
  const missing=missingDetectorRegions().slice(0,Math.max(0,MAX_REGIONS-regions.length));
  if(!missing.length)return;
  if(!confirm('Add '+missing.length+' current detector crop(s) as new, unverified draft regions? All existing review records will be preserved.'))return;
  capture();active=regions.length;
  for(const q of missing)regions.push({x:q.x,y:q.y,w:q.w,h:q.h,id:crypto.randomUUID(),label:{...blankStudioLabel(),notes:q.person_id+' — detector-proposed fabric; review required.'},state:'draft',candidate:null});
  regionBlock.hidden=false;regionToggle.setAttribute('aria-pressed','true');inspectionStage=4;drawRegions();renderCanvas();msg('New detector samples added as drafts. No existing records changed.');
 }
 function matchingSample(r){return r?inspectionDetails?.region_checks.findIndex(q=>['x','y','w','h'].every(k=>r[k]===q[k]))??-1:-1}
 function activeSampleIndex(){const i=matchingSample(regions[active]);return i>=0?i:active<0?sampleFocus:-1}
 function focusSample(index){const q=inspectionDetails?.region_checks[index];if(!q||network||saving)return;sampleFocus=index;active=regions.findIndex(r=>['x','y','w','h'].every(k=>r[k]===q[k]));brushMode='';brushPoint=null;cursorPreview.hidden=true;setTelemetry(regions[active],q);drawRegions();renderCanvas()}
 function sampleStrip(){
  if(!inspectionDetails||!inspectionBitmap)return false;
  const samples=sampleRows(inspectionDetails);
  if(!samples.length){inspectBody.append(E('p','No exact detector samples available for this scan.','gsi-inspect-note'));return true}
  const strip=E('div',null,'gsi-samples');strip.setAttribute('aria-label','Exact detector fabric samples');
  for(const {id,index,region:q} of samples){const [x,y,x1,y1]=q.pixels,w=x1-x,h=y1-y,c=E('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(inspectionBitmap,x,y,w,h,0,0,w,h);
   const retained=inspectionDetails.quality?brushCoverage(q.pixels,strokes,q.person_id):null;
   const b=B('',()=>focusSample(index),'gsi-sample');b.setAttribute('aria-label',id+' · '+w+' × '+h+' exact scan pixels');b.setAttribute('aria-pressed',String(index===activeSampleIndex()));b.disabled=!!network||saving;
   b.append(c,E('strong',id),E('small',w+' × '+h+' px'),E('small',retained?.excluded?'Brush excluded':w===96&&h===96?'Review required':'Preview only','gsi-muted'));strip.append(b)
  }
  inspectBody.append(E('strong','Detector samples · '+samples.length),strip,E('p','Tap any swatch to highlight its exact scan box. Small crops are preview-only for reference scoring.','gsi-inspect-note'));return true
 }
 function regionQuality(r){const q=diagnosticRegion(r),d=inspectionDetails;if(!q||!d?.quality)return null;const v=d.quality.region_checks.find(v=>v.person_id===q.person_id&&v.pixels.every((x,i)=>x===q.pixels[i]));if(!v)return null;const coverage=brushCoverage(q.pixels,strokes,q.person_id);return coverage?{...v,...coverage,riskPercent:100*v.risk_pixels/coverage.total}:null}
 function scoreGate(r){const q=regionQuality(r);return !!(q?.reference_size&&q.excluded===0&&q.riskPercent<=5&&measuredRegion(r))}
 function setTelemetry(r,q){if(!r&&!q){telemetry.hidden=true;return}const v=regionQuality(r||q),m=marginInspection(r?.candidate),id=r?regions.indexOf(r)+1:null;
 telemetry.textContent=(id?'Region '+id:'Detector sample')+' · '+(q?.person_id||diagnosticRegion(r)?.person_id||'Unlinked')+' · Clean '+(v?v.percent.toFixed(1)+'% (proposal)':'not verified')+' · Sim '+(r?.candidate?.score?.toFixed(3)??'not measured')+' · Δ '+(m.margin===null?'unavailable':m.margin.toFixed(3));telemetry.hidden=false}
 function measuredRegion(r){const m=r&&inspectionMetrics.get(r.id);return m&&diagnosticRegion(r)?.inside_predicted_mask===true&&r.state!=='rejected'?m:null}
 function exactScanCrop(r){
  const q=diagnosticRegion(r);
  if(!inspectionBitmap||!q?.inside_predicted_mask||r.state==='rejected'||(inspectionDetails?.quality&&brushCoverage(q.pixels,strokes,q.person_id)?.excluded))return null;
  const [x0,y0,x1,y1]=q.pixels,c=E('canvas');c.width=x1-x0;c.height=y1-y0;
  c.getContext('2d').drawImage(inspectionBitmap,x0,y0,c.width,c.height,0,0,c.width,c.height);
  return c;
 }
 function measureRegion(){
  const r=regions[active],c=exactScanCrop(r);
  if(!r||!c||!activeSession()){msg('A current detector-covered region and exact scan preview are required.',true);return}
  if(!confirm('Confirm that the displayed exact scan crop contains only clean garment fabric: no face, skin, gloves, webbing, equipment, mud, heavy shadow or background. Measurements are apparent pixel statistics, not calibrated physical measurements.'))return;
  try{
   const m=textileMetrics(c.getContext('2d').getImageData(0,0,c.width,c.height).data,c.width,c.height);inspectionMetrics.set(r.id,m);inspectionStage=6;drawInspection();renderCanvas();msg('Clean crop reviewed. Apparent RGB/CIELAB and texture measurements available.');
  }catch(e){msg(String(e?.message||e),true)}
 }
 async function inspectReferenceCoverage(){
  await run(async(signal,valid)=>{const a=await api(UNIFORM,'status',{},signal);if(!valid())return;const b=await api(UNIFORM,'list',{},signal);if(!valid())return;
   const model=a.model;if(model!==null&&(!model||!Number.isInteger(model.classes)||model.classes<1))throw Error('Invalid model status');
   coverageReport={modelClasses:model?.classes??0,...referenceCoverage(b.references)};drawInspection();msg('Reference coverage retrieved. No references, model weights or training jobs changed.');
  },90000)
 }
 async function validateReferences(){
  await run(async(signal,valid)=>{const v=await api(UNIFORM,'validate',{},signal);if(!valid())return;const p=v.report;if(!p||![p.total,p.covered,p.correct].every(Number.isInteger)||p.total<0||p.covered<0||p.correct<0||p.correct>p.covered||p.covered>p.total)throw Error('Invalid holdout validation report');holdoutReport={total:p.total,covered:p.covered,correct:p.correct};drawInspection();msg('Existing holdout report retrieved. Calibration still requires independent validation.')},90000)
 }
 // The comparison API exposes only the top identity and a scalar margin, not
 // the runner-up identity or visual anchors. Never present these as measured.
 function setDisambiguation(show){
  if(show&&!activeSession())return;
  disambiguation.hidden=!show;disambiguationToggle.setAttribute('aria-pressed',String(show));main.hidden=show;pipeline.hidden=show;
  if(show){brushMode='';brushPoint=null;cursorPreview.hidden=true;drawDisambiguation()}
  else{disambiguation.replaceChildren();requestAnimationFrame(renderCanvas)}
 }
 function cueSubject(r){const q=diagnosticRegion(r);return q&&inspectionDetails?.persons.find(p=>p.id===q.person_id)||null}
 async function askCues(r){
  const subject=cueSubject(r);if(!activeSession()||!bitmap||!r||r.state==='rejected'||!subject||!validStudioRegion(subject.box)||chatNetwork||visionPending||network||saving)return;
  if(!confirm('Analyze the selected detector subject crop with the private vision model? Visible flags, garment construction, rank and service tapes will be proposed for review. Overlapping people may be present; no individual identification, classification approval or training.'))return;
  const hash=selectedHash,id=r.id,box={...subject.box},region=Object.fromEntries(['x','y','w','h'].map(k=>[k,r[k]]));
  await chatRun(async(signal,valid)=>{
   drawInspection();const image=await jpegPayload(1200,1000000,box),digest=await rgbDigest(Uint8Array.from(atob(image),ch=>ch.charCodeAt(0)));
   if(!valid()||selectedHash!==hash||!regions.some(x=>x.id===id))return;
   const started=await api(VISION,'scan',{image,question:'Inspect the four independent uniform cues.',mode:'cues'},signal);
   if(!valid()||selectedHash!==hash)return;
   if(typeof started.id!=='string'||started.state!=='running')throw Error('No verified cue job receipt');
   visionPending={id:started.id,hash,scan:false,cue:{regionId:id,region,subject:subject.id,box,digest}};
   drawInspection();await waitVision(signal,valid);
  });
 }
 function referenceSwatch(caption,c){
  const tile=E('div',null,'gsi-disamb-swatch'),w=c?.swatch;
  if(w){const cv=E('canvas');cv.width=cv.height=96;const ctx=cv.getContext('2d'),data=ctx.createImageData(96,96),rgb=atob(w.rgb);
   for(let i=0,j=0;i<rgb.length;i+=3,j+=4){data.data[j]=rgb.charCodeAt(i);data.data[j+1]=rgb.charCodeAt(i+1);data.data[j+2]=rgb.charCodeAt(i+2);data.data[j+3]=255}
   ctx.putImageData(data,0,0);cv.setAttribute('aria-label',caption+' verified training swatch');tile.append(cv,E('small','96 × 96 verified swatch'))
  }else tile.append(E('div','No reference image','gsi-disamb-placeholder'),E('small',caption));
  return tile
 }
 function cueAnchor(record,obs){
  if(!record||!obs?.box||!bitmap)return null;
  const b=record.box,q=obs.box,region={x:b.x+q.x*b.w,y:b.y+q.y*b.h,w:q.w*b.w,h:q.h*b.h};
  return validStudioRegion(region)?sourceCrop(region):null;
 }
 async function archiveCueEvidence(r){
  const entry=r&&cueRecords.get(r.id),ranked=r?.candidate?.ranked;
  if(!entry||!ranked||entry.savedId||!activeSession()||network||saving||chatNetwork||!journalReady)return;
  if(!confirm('Archive the current comparison and cue observations as review-only evidence? This does not approve a classification or modify training.'))return;
  const id=entry.archiveId||(entry.archiveId='vostek43-'+crypto.randomUUID()),hash=selectedHash;
  const payload={schema:'vostek-multicue-evidence-v1',photoHash:hash,photoId:selected.id,regionId:r.id,region:Object.fromEntries(['x','y','w','h'].map(k=>[k,r[k]])),subject:entry.subject,subjectBox:entry.box,
   comparison:{schema:ranked.schema,review_only:true,calibrated:false,candidates:ranked.candidates.map(c=>({label:c.label,score:c.score,swatchHash:c.swatch?.sha256||null,...(c.registry?{registry:c.registry}:{})}))},
   cueReceipt:entry.receipt,reviewedCues:clone(entry.checks),review_only:true,calibrated:false};
  saving=true;drawRegions();try{
   const saved=await journal.save('comparison',id,0,payload);
   if(saved?.id!==id||saved.revision!==1||saved.payload?.schema!==payload.schema||saved.payload?.photoHash!==hash||saved.payload?.cueReceipt?.image_sha256!==entry.receipt.image_sha256)throw Error('Invalid archive receipt');
   if(activeSession()&&selectedHash===hash&&cueRecords.get(r.id)===entry){entry.savedId=id;cueArchive=[saved,...cueArchive.filter(x=>x.id!==id)].slice(0,50);msg('Review-only multi-cue evidence archived. No classification or training changed.')}
  }catch(e){msg('Evidence not saved: '+String(e?.message||e),true)}finally{saving=false;if(activeSession())drawRegions()}
 }
 async function loadCueArchive(){
  if(!activeSession()||!selected||network||saving||chatNetwork||!journalReady)return;
  const hash=selectedHash;
  await run(async(signal,valid)=>{
   const records=await journal.list('comparison');if(!valid()||selectedHash!==hash)return;
   if(!Array.isArray(records))throw Error('Invalid comparison archive response');
   cueArchive=records.filter(record=>{
    const p=record?.payload,c=p?.cueReceipt,ranked=p?.comparison;
    return p?.schema==='vostek-multicue-evidence-v1'&&p.photoHash===hash&&p.review_only===true&&p.calibrated===false&&
     validStudioRegion(p.region)&&validStudioRegion(p.subjectBox)&&typeof record.id==='string'&&
     ranked?.schema==='vostek-comparison-v1'&&ranked.review_only===true&&ranked.calibrated===false&&Array.isArray(ranked.candidates)&&ranked.candidates.length>=1&&ranked.candidates.length<=2&&
     ranked.candidates.every(x=>x?.label&&Number.isFinite(x.score)&&x.score>=-1.0001&&x.score<=1.0001)&&
     !!cueReceipt({state:'completed',complete:true,verified:false,regions:[],cues:c},c?.image_sha256)
   }).sort((a,b)=>String(b.savedAt||'').localeCompare(String(a.savedAt||''))).slice(0,50);cueArchiveLoaded=true;drawInspection();msg('Archived evidence loaded; current scan unchanged.');
  })
 }
 function drawDisambiguation(){
  disambiguation.replaceChildren();
  const r=regions[active],p=r?.candidate,m=marginInspection(p),ambiguous=m.margin!==null&&m.margin<.06;
  const available=!!p&&Number.isFinite(p.score),runner=available&&p.mode==='multi_class'&&m.margin!==null,ranked=p?.ranked?.candidates||[],entry=r&&cueRecords.get(r.id);
  const score=available?p.score.toFixed(3):'Not measured',runnerScore=ranked[1]?ranked[1].score.toFixed(3):runner?'≈ '+(p.score-m.margin).toFixed(3):'Not available';
  const topName=available?p.name||'Unknown reference':'Top candidate pending',runnerName=ranked[1]?.name||(runner?'Runner-up identity unavailable':'Second candidate unavailable');
  const regionName=(r,i)=>'Region '+(i+1)+' · '+(diagnosticRegion(r)?.person_id||'Unlinked')+' · '+(r.label.pattern||'Unclassified');
  const header=E('header',null,'gsi-disamb-header'),heading=E('div');heading.append(E('h2','VOSTEK | Global Disambiguation: Shared Camouflage Resolution'),E('p','Multi-cue hierarchical evidence review · '+(selected?plain(selected.name,100):'Select a photograph')));
  const controls=E('div',null,'gsi-disamb-controls'),selector=E('select');selector.setAttribute('aria-label','Disambiguation garment region');
  if(!regions.length){const o=E('option','No garment regions');o.value='-1';selector.append(o)}
  else for(const [i,region] of regions.entries()){const o=E('option',regionName(region,i));o.value=String(i);selector.append(o)}
  if(regions.length&&active<0){const o=E('option','Select garment region');o.value='-1';selector.append(o)}
  selector.value=String(active);selector.disabled=!regions.length||!!network||saving;
  selector.addEventListener('change',()=>{const i=Number(selector.value);if(!activeSession()||network||saving||!Number.isInteger(i)||!regions[i])return;active=i;sampleFocus=-1;drawRegions()});
  controls.append(E('span','Pipeline 4.3.1','gsi-disamb-chip'),E('span','Calibration: not validated','gsi-disamb-chip'),selector,B('Back to inspection',()=>setDisambiguation(false)));header.append(heading,controls);disambiguation.append(header);
  const section=(title)=>{const s=E('section',null,'gsi-disamb-section');s.append(E('h3',title));disambiguation.append(s);return s};
  const macro=section('STAGE 1: MACRO TEXTILE SIMILARITY');macro.dataset.ambiguous=String(ambiguous);
  const grid=E('div',null,'gsi-disamb-macro'),swatch=E('div',null,'gsi-disamb-swatch'),crop=r?exactScanCrop(r):null;
  if(crop){crop.setAttribute('aria-label','Exact input fabric crop');swatch.append(crop,E('small',crop.width+' × '+crop.height+' input pixels'))}
  else swatch.append(E('div','No exact input crop','gsi-disamb-placeholder'),E('small','Input sample pending'));
  const left=E('div',null,'gsi-disamb-candidate'),leftText=E('div',null,'gsi-disamb-summary');leftText.append(E('small','TOP REFERENCE'),E('strong',topName),E('span','Similarity: '+score),E('span',ranked[0]?.swatch?'Stored training crop · not an anchor':'Reference image not exposed'));left.append(ranked.length?referenceSwatch('Top reference',ranked[0]):swatch,leftText);
  const right=E('div',null,'gsi-disamb-candidate'),rightText=E('div',null,'gsi-disamb-summary'),rightSwatch=E('div',null,'gsi-disamb-swatch');
  rightSwatch.append(E('div','No reference image','gsi-disamb-placeholder'),E('small','Runner-up reference'));rightText.append(E('small','SECOND REFERENCE'),E('strong',runnerName),E('span','Similarity: '+runnerScore));right.append(ranked.length?referenceSwatch('Runner-up reference',ranked[1]):rightSwatch,rightText);
  const gate=E('div',null,'gsi-disamb-gate');gate.dataset.ambiguous=String(ambiguous);
  gate.append(E('strong',ambiguous?'Ambiguous pattern match':available?m.status:'Awaiting textile comparison'),E('span','Similarity gap Δ = '+(m.margin===null?'unavailable':m.margin.toFixed(3))),E('span','0.060 provisional review threshold'),E('small','Similarity is not a calibrated probability.'));
  grid.append(left,gate,right);macro.append(grid,E('p',ambiguous?'↓ Escalate to secondary anchor & cut review':available?'↓ Secondary evidence review required':'Review an exact garment sample before comparing.','gsi-disamb-flow'));
  const macroActions=E('div',null,'gsi-disamb-foot'),compare=B('Compare selected sample',()=>void compareRegion(active),'gsi-primary');compare.disabled=!r||!bitmap||!scoreGate(r)||r.state==='rejected'||!!network||saving;
  if(ranked.length)macroActions.append(swatch);macroActions.append(E('span',scoreGate(r)?'Current fabric sample meets comparison gate.':'Comparison requires a reviewed 96 × 96 sample.'),compare,B('Inspect fabric sample',()=>{setDisambiguation(false);selectInspection(4)}));macro.append(macroActions);
  const anchors=section('STAGE 2: SECONDARY ANCHOR & CUT DISAMBIGUATION'),matrix=E('div',null,'gsi-disamb-matrix');
  matrix.append(E('div',topName,'gsi-disamb-column'),E('div',runnerName,'gsi-disamb-column'));
  for(const [kind,title,description] of [
   ['flag_trf','01 · UPPER-SLEEVE NATIONAL FLAG / TRF','Inspect flag orientation, recognition flash and visible insignia.'],
   ['pocket_collar','02 · POCKET GEOMETRY & COLLAR CUT','Inspect pocket shape, collar, buttons, seams and sleeve construction.'],
   ['rank_slide','03 · CHEST RANK SLIDE','Inspect visible rank markings and their placement.'],
   ['service_tape','04 · SERVICE / BRANCH TAPE','Read legible service or branch text only; do not identify an individual.']
  ]){
   matrix.append(E('div',title,'gsi-disamb-cue'));
   const obs=entry?.receipt?.observations?.[kind];
   if(obs){const observed=E('div',null,'gsi-cue-observation'),image=cueAnchor(entry,obs),desc=E('div',null,'gsi-disamb-summary');
    if(image){image.setAttribute('aria-label','Unverified proposed anchor crop');observed.append(image)}
    desc.append(E('strong','Vision proposal · '+obs.status.replace('_',' ')),E('span',obs.observation||'No visible evidence'));
    if(obs.country_code)desc.append(E('span','Proposed flag country: '+obs.country_code));
    if(obs.service_text)desc.append(E('span','Proposed service text: '+obs.service_text));
    observed.append(desc);matrix.append(observed)
   }
   for(const side of [0,1]){
    const cell=E('div',null,'gsi-disamb-cell');cell.dataset.side=side?'right':'left';const t=E('div',null,'gsi-disamb-summary'),c=ranked[side];
    if(!obs){t.append(E('b',side?'Reference anchor unavailable':'Input observation required'),E('span',side?'No reference anchor crop or independent match score returned.':description))}
    else{
     const signal=cueSignal(kind,obs,c),status=signal==='suggested_match'?'Model-proposed agreement':signal==='suggested_conflict'?'Model-proposed disagreement':'Not automatically assessed';
     t.append(E('b',status),E('span',kind==='pocket_collar'||kind==='rank_slide'?'Independent verified anchor comparison unavailable. Visually review the proposal.':'Observed cue only; not proof of affiliation.'));
     if(c&&obs.status==='visible'){
      const select=E('select');select.setAttribute('aria-label',title+' · '+(side?'second':'top')+' candidate assessment');
      for(const [v,name] of [['unassessed','Unassessed'],['match','Director: agrees'],['conflict','Director: conflicts']]){const o=E('option',name);o.value=v;select.append(o)}
      select.value=entry.checks[side]?.[kind]||'unassessed';select.disabled=!!network||saving||!!chatNetwork;
      select.addEventListener('change',()=>{if(!activeSession()||network||saving||chatNetwork||!['unassessed','match','conflict'].includes(select.value)||cueRecords.get(r.id)!==entry||r.candidate?.ranked?.candidates!==ranked)return;
       if(select.value!=='unassessed'&&!confirm('Confirm you independently reviewed this visible cue for this candidate. This is a review assessment, not model validation.')){drawDisambiguation();return}
       (entry.checks[side]??={})[kind]=select.value;entry.savedId=null;entry.archiveId=null;drawDisambiguation()});
      t.append(select)
     }
    }
    cell.append(t);matrix.append(cell)
   }
  }
  anchors.append(matrix);
  if(ranked.some(c=>c.registry)){const definitions=E('div',null,'gsi-disamb-final');for(const c of ranked){const d=E('div',null,'gsi-disamb-notes');d.append(E('strong',c.name+' · registered anchors (unscored)'),E('span',c.registry?'Registry revision '+c.registry.revision:'No saved definition'));for(const a of c.registry?.anchors||[])d.append(E('span',a));definitions.append(d)}anchors.append(definitions)}

  const notes=E('div',null,'gsi-disamb-notes');notes.append(E('strong','Current region evidence notes'),E('span',r?.label?.notes||'No recorded observations.'));anchors.append(notes);
  const anchorActions=E('div',null,'gsi-disamb-foot'),scanCues=B('Scan independent cues',()=>void askCues(r),'gsi-primary');
  scanCues.disabled=!r||r.state==='rejected'||!cueSubject(r)||!bitmap||!!network||saving||!!chatNetwork||!!visionPending;
  const cueStatus=visionPending?.cue?'Cue inference in progress / pending recovery':entry?'Four unverified visual proposals · independently review each cue':'Select a detector-linked subject to scan visual cues.';
  anchorActions.append(E('span',cueStatus),scanCues,B('Inspect auxiliary evidence',()=>{setDisambiguation(false);selectInspection(8)}));
  if(visionPending?.cue){const refresh=B('Refresh cue response',()=>void refreshPending());refresh.disabled=!!chatNetwork;const stopCue=B('Stop waiting for cues',stopWaiting);stopCue.disabled=!chatNetwork;anchorActions.append(refresh,stopCue)}
  anchors.append(anchorActions);
  const final=section('STAGE 3: FINAL CLASSIFICATION & REVIEW'),cards=E('div',null,'gsi-disamb-final');
  const field=(card,k,v)=>{const f=E('div',null,'gsi-disamb-field');f.append(E('span',k),E('span',v||'Not established'));card.append(f)};
  const country=l=>l?.country?[l.country,countries.find(c=>c[0]===l.country)?.[1]].filter(Boolean).join(' · '):'Not established';
  const branch=l=>[l?.category,l?.branch!=='Unassigned'?l?.branch:null].filter(Boolean).join(' / ');
  const uniform=l=>[l?.style!=='Unclassified'?l?.style:null,l?.pattern].filter(Boolean).join(' · ');
  const model=E('div',null,'gsi-disamb-card'),modelTitle=E('div',null,'gsi-disamb-card-title');modelTitle.append(E('strong','Model evidence'),E('span',ambiguous?'AMBIGUOUS':available?'REVIEW REQUIRED':'PENDING','gsi-disamb-chip'));model.append(modelTitle);
  field(model,'Country',country(p?.label));field(model,'Service / branch',branch(p?.label));field(model,'Uniform / pattern',uniform(p?.label));field(model,'Reference score',score);field(model,'Margin',m.margin===null?'Unavailable':m.margin.toFixed(3));field(model,'Calibration','Not validated · no composite confidence');
  for(const [i,c] of ranked.entries()){const checks=independentCueSummary(entry?.checks?.[i]);field(model,(i?'Second':'Top')+' cue review',checks.match+' agree · '+checks.conflict+' conflict · '+checks.unassessed+' unassessed (Director)');}
  const saved=selected&&r&&serverRecords.get('gunner4-'+selectedHash)?.payload?.regions?.find(x=>x.id===r.id&&x.state===r.state&&KEYS.every(k=>plain(x.label?.[k])===plain(r.label[k]))&&['x','y','w','h'].every(k=>x[k]===r[k]));
  const reviewed=!!saved&&r.state==='approved',record=E('div',null,'gsi-disamb-card');record.dataset.reviewed=String(reviewed);
  const recordTitle=E('div',null,'gsi-disamb-card-title');recordTitle.append(E('strong','Director classification record'),E('span',reviewed?'APPROVED · SAVED':r?.state==='rejected'?'REJECTED':r?'REVIEW REQUIRED':'PENDING','gsi-disamb-chip'));record.append(recordTitle);
  field(record,'Country',country(r?.label));field(record,'Service / branch',branch(r?.label));field(record,'Uniform / pattern',uniform(r?.label));field(record,'Review',reviewed?'Saved Director approval · not model validation':r?.state==='rejected'?'Region rejected':'No confirmed saved approval');field(record,'Confidence','Unavailable until calibration');field(record,'Evidence',r?.label?.notes||'No recorded observations');
  cards.append(model,record);final.append(cards);
  const finalActions=E('div',null,'gsi-disamb-foot'),reviewBtn=B('Open region review',()=>{setDisambiguation(false);main.dataset.focus='all';regionBlock.hidden=false;regionToggle.setAttribute('aria-pressed','true');selectInspection(11);drawRegions()});reviewBtn.disabled=!r;
  const archive=B(entry?.savedId?'Evidence archived':'Archive multi-cue evidence',()=>void archiveCueEvidence(r));archive.disabled=!entry||!ranked.length||!!entry.savedId||!!network||saving||!!chatNetwork||!journalReady;
  finalActions.append(E('span','Candidate comparison does not change assignments, approvals or training.'),archive,reviewBtn,B('Inspect calibration',()=>{setDisambiguation(false);selectInspection(10)}));final.append(finalActions);
  const archiveSection=section('ARCHIVED COMPARISON EVIDENCE'),historyActions=E('div',null,'gsi-disamb-foot'),loadArchive=B('Load archived comparisons',()=>void loadCueArchive());
  loadArchive.disabled=!selected||!journalReady||!!network||saving||!!chatNetwork;
  historyActions.append(E('span',cueArchive.length?cueArchive.length+' archived review-only comparison(s) · current photo':cueArchiveLoaded?'No archived evidence for this photograph.':'Load the private comparison journal for this photograph.'),loadArchive);archiveSection.append(historyActions);
  for(const saved of cueArchive){const p=saved.payload,info=E('div',null,'gsi-disamb-notes');info.append(E('strong',plain(p.subject||'Subject',40)+' · '+plain(saved.savedAt||'Saved comparison',100)));
   for(const c of p.comparison.candidates)info.append(E('span',[c.label.country,c.label.branch,c.label.pattern].map(v=>plain(v,120)).filter(Boolean).join(' / ')+' · textile '+c.score.toFixed(3)));
   for(const kind of CUE_TYPES){const obs=p.cueReceipt.observations[kind];info.append(E('span',kind.replaceAll('_',' ').toUpperCase()+' · '+obs.status+' · '+plain(obs.observation,400)))}
   info.append(E('small','Historical review-only evidence. Does not populate or approve the current scan.'));archiveSection.append(info)}
  disambiguation.append(E('p','VOSTEK · Evidence-only disambiguation · Current archive photograph and private comparison receipt','gsi-disamb-footer'));
 }
 function drawHistogram(m,space){
  const c=E('canvas');c.width=360;c.height=108;c.className='gsi-histogram';const g=c.getContext('2d'),channels=m[space],peak=Math.max(1,...channels.flat());const colors=space==='rgb'?['#e16969','#68b77b','#70a5f2']:['#ddd','#d58c51','#6cc3be'];
  g.fillStyle='#0d1318';g.fillRect(0,0,360,108);
  for(let k=0;k<3;k++){g.fillStyle=colors[k];for(let i=0;i<64;i++){const height=channels[k][i]/peak*86;g.fillRect(8+i*5.4+k*1.55,96-height,1.5,height)}}
  return c;
 }
 function inspectionStates(){
  const r=regions[active],m=marginInspection(r?.candidate),measured=measuredRegion(r),saved=selected&&serverRecords.get('gunner4-'+selectedHash);
  return [
   bitmap?'Loaded':'Waiting',inspectionStatus==='running'?'Running':inspectionData?'Proposals':inspectionStatus==='failed'?'Failed':inspectionStatus==='unavailable'?'No receipt':'Waiting',
   inspectionDetails?'Mask preview':regions.length?'ROI only':'Pending',inspectionDetails?'Exclusion preview':'Not exposed',regions.length?'Crop preview':'Waiting',
   'No illuminant',''+(measured?'Measured':'Review gate'),measured?'Measured':'Review gate','Manual review',r?.candidate?'Measured':'Waiting',
   r?.candidate?m.status==='Ambiguous · review required'?'Ambiguous':'Uncalibrated':'Waiting',
   saved?.payload?.allReviewed===true&&regions.length&&regions.every(x=>x.state!=='draft')?'Review saved':regions.length?'Review required':'Waiting'
  ];
 }
 function drawInspection(){
  layerTools.style.display=inspectionDetails?.quality?'flex':'none';brushRadiusLabel.textContent='Radius '+brushRadius+' px';brushRadiusInput.disabled=!inspectionDetails?.quality||!!network||saving;for(const [k,b] of layerButtons)b.setAttribute('aria-pressed',String(k===layer));for(const [k,b] of brushButtons)b.setAttribute('aria-pressed',String(k===brushMode));
 const states=inspectionStates();stages.forEach(({b,state},i)=>{b.setAttribute('aria-pressed',String(inspectionStage===i));b.dataset.state=states[i];state.textContent=states[i]});
  inspectTitle.textContent=String(inspectionStage+1).padStart(2,'0')+' / '+INSPECTION_STAGES[inspectionStage];inspectState.textContent=states[inspectionStage];inspectState.dataset.state=states[inspectionStage];stagePrev.disabled=inspectionStage===0;stageNext.disabled=inspectionStage===11;
  if(!disambiguation.hidden)drawDisambiguation();
  inspectBody.replaceChildren();
  const note=t=>inspectBody.append(E('p',t,'gsi-inspect-note'));
  const metrics=entries=>{const g=E('div',null,'gsi-inspect-metrics');for(const [k,v] of entries){const a=E('div',null,'gsi-metric');a.append(E('small',k),E('strong',String(v)));g.append(a)}inspectBody.append(g)};
  const r=regions[active],m=measuredRegion(r),q=diagnosticRegion(r),crop=()=>{if(!bitmap||!r){note('Select a garment region on the photograph.');return false}const tile=E('div',null,'gsi-inspect-crop');const exact=exactScanCrop(r),preview=exact||sourceCrop(r);preview.style.width='min(180px, 48%)';preview.style.height='auto';preview.style.aspectRatio=preview.width+' / '+preview.height;tile.append(preview,E('div','Region '+(active+1)+' · '+preview.width+' × '+preview.height+(exact?' exact scan pixels. Detector coverage is not proof of clean fabric.':' source preview pixels. No verified detector coverage.'),'gsi-inspect-note'));inspectBody.append(tile);return true};
  const photoReady=!!bitmap;
  switch(inspectionStage){
   case 0:
    if(photoReady){metrics([['Photograph',plain(selected?.name,120)],['Decoded dimensions',bitmap.width+' × '+bitmap.height],['Input',inspectionSource||'Private image'],['Scan preview',inspectionSize?inspectionSize.w+' × '+inspectionSize.h+' JPEG':'Not submitted']]);note('Original metadata is not inferred. Camera, ISO and illuminant remain unknown unless supplied.')}
    else note('Select a private archive photograph to inspect its decoded image.');
    break;
   case 1:
    if(inspectionData){metrics([['Person proposals',inspectionData.person_proposals],['Garment proposals',inspectionData.displayed_regions],['People with proposals',inspectionData.persons_with_regions]]);note(inspectionDetails?'Actual detector person boxes are overlaid on the photo. Review every visible person. These are tentative counts.':'Private detector receipt. These are tentative counts; person boundary coordinates are not exposed by the current API. Review every visible person.')}
    else note(inspectionStatus==='running'?'Waiting for the authenticated detector response.':inspectionStatus==='failed'?'The scan failed. No person count is established.':inspectionStatus==='unavailable'?'No validated perception receipt was returned. Text observations are not detector counts.':'Press Analyze photograph to request a person and clothing scan.');
    break;
   case 2:
    metrics([['Current ROI boxes',regions.length],['New scan proposals',inspectionData?.displayed_regions??'Not available'],['Approved by Director',regions.filter(x=>x.state==='approved').length]]);
    if(inspectionDetails){metrics([['Predicted clothing pixels',inspectionDetails.mask_pixels],['Scan dimensions',inspectionDetails.width+' × '+inspectionDetails.height]]);if(inspectionDetails.quality){note('Cyan: retained textile proposal · Amber: generic accessory proposal or reviewer gear · Purple: reviewer headgear · Red hatch: excluded. This parser does not identify helmet, glove or sling classes.');for(const p of inspectionDetails.quality.persons){metrics([['Subject '+p.person_id+' · clean pixels',p.usable],['Original garment proposal',p.initial],['Detector samples',inspectionDetails.quality.region_checks.filter(r=>r.person_id===p.person_id).length],['Boundary pixels removed',p.boundary??'Not exposed']])}}else note('Legacy mask preview. Layered quality receipt unavailable; update the VPS and rescan.');const missing=missingDetectorRegions();if(missing.length){const b=B('Add '+Math.min(missing.length,MAX_REGIONS-regions.length)+' unmatched detector samples as drafts',addDetectorRegions);b.disabled=!!network||saving||regions.length>=MAX_REGIONS;inspectBody.append(b)}}else note('The detector proposes rectangular textile samples, but the current response does not contain a mask.');if(!sampleStrip())crop();break;
   case 3: if(inspectionDetails){metrics([['Not included in mask',inspectionDetails.width*inspectionDetails.height-inspectionDetails.mask_pixels],['Overlap pixels removed (per-person sum)',inspectionDetails.persons.reduce((a,p)=>a+p.overlap_excluded_pixels,0)]]);if(inspectionDetails.quality){for(const p of inspectionDetails.quality.persons){const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'Unavailable';metrics([['Subject '+p.person_id+' · usable clean area',pct(p.usable,p.initial)],['Shadow / bright / color-outlier rejected',pct(p.shadow+p.bright+p.outlier,p.initial)],['Semantic & edge pixels removed',p.semantic],['Boundary refinement (included above)',p.boundary??'Not exposed'],['Residual dark neutral pixels',pct(p.risk,p.usable)],['Contamination risk',!p.usable||p.risk/p.usable>.05?'Review recommended':'Low heuristic risk']])}note('Neutral dimming = outside retained/parser pixels. Hatched red = internal exclusions or ambiguous overlap. Outliers may be actual camouflage colors; not a confirmed mud/shadow diagnosis. Metrics are automatic pre-brush counts.')}else note('Legacy red overlay is not a verified material exclusion mask.');}else note('Actual mask not exposed until the VPS diagnostics upgrade is active.');break;
   case 4: if(!sampleStrip())crop();else if(r)crop();if(missingDetectorRegions().length&&regions.length<MAX_REGIONS){const b=B('Add unmatched detector samples as drafts',addDetectorRegions);b.disabled=!!network||saving;inspectBody.append(b)}if(inspectionDetails?.quality&&q){const v=regionQuality(r);metrics([['Subject',q.person_id],['ROI retained after brush',v?v.percent.toFixed(1)+'%':'Exact quality receipt unavailable'],['Residual dark-neutral risk',v?v.riskPercent.toFixed(1)+'%':'Unavailable'],['Reference scoring',v?.reference_size&&v.excluded===0&&v.riskPercent<=5?'96 × 96 candidate · review required':'Not eligible']])}if(q?.inside_predicted_mask&&inspectionBitmap&&r.state!=='rejected'&&exactScanCrop(r)){note('The sample is entirely inside predicted clothing pixels. Verify visually to remove possible model errors. To avoid straps or folds, use Draw garment box to select a smaller clean rectangle contained in this covered sample.');inspectBody.append(B('Confirm clean fabric & measure',()=>void measureRegion(),'gsi-primary'))}else note('No exact scan crop with full predicted mask coverage. Select a detector proposal or rescan. Manual rectangles cannot pass this measurement gate.');break;
   case 5: note('No validated illuminant correction is installed. The original decoded image is shown unchanged. White balance and material reflectance are unknown.');crop();break;
   case 6: if(m){metrics([['Reviewed scan pixels',m.pixels],['Bins per channel',64],['Illuminant correction','Not performed']]);inspectBody.append(E('strong','RGB · R / G / B'),drawHistogram(m,'rgb'),E('strong','CIELAB · L* / a* / b*'),drawHistogram(m,'lab'));note('Count histograms from the explicitly reviewed scan-preview crop; apparent camera-processed colors, sRGB assumption and D65 conversion. Not spectral reflectance.')}else{note('No histogram generated before full predicted-mask ROI coverage and Director clean-fabric confirmation.');if(q?.inside_predicted_mask&&inspectionBitmap&&r.state!=='rejected')inspectBody.append(B('Review crop first',()=>selectInspection(4)))}break;
   case 7: crop();if(m){metrics([['Mean adjacent luma difference',m.meanAdjacentDifference.toFixed(2)],['High-contrast adjacent pairs', (m.edgeFraction*100).toFixed(1)+'%']]);metrics(m.lagContrast.filter(v=>v.pairs).map(v=>['Mean luma difference at '+v.lag+' px',v.value.toFixed(2)]));note('Image texture metrics compare pixels at several distances (high contrast: adjacent luma delta ≥ 24). These do not measure fabric weave, physical pixel size or cut angle.')}else note('Texture metrics require the same clean-fabric review gate as color histograms. Pocket geometry is not yet measured.');break;
   case 8: inspectBody.append(B('Open multi-cue intelligence',()=>setDisambiguation(true)));if(r?.label?.notes)metrics([['Current evidence notes',plain(r.label.notes,500)]]);note('Use Ask photo for separate visual observations and edit region evidence notes. No automatic headgear or garment construction match is verified.');{const b=B('Request auxiliary observations',()=>{if(prompt.value.trim()){msg('Finish or clear your existing question first.');return}prompt.value='For archival garment review, describe each person separately, using left or right position only. Report visible garment cuts, pockets, seams, headgear covers, readable branch tapes, flags and insignia. Distinguish observed text from inferred labels. Mark unreadable or uncertain details unknown. Do not name or identify the people or infer country or branch from camouflage alone. Do not invent evidence.';updateControls();void ask(true,false)});b.disabled=!!chatNetwork||!!visionPending||!bitmap||!!network||saving;inspectBody.append(b)}break;
   case 9:
    inspectBody.append(B('Open global disambiguation',()=>setDisambiguation(true)));
    if(r?.candidate){metrics([['Reference score',r.candidate.score.toFixed(3)],['Top candidate',r.candidate.name||'Not exposed'],['Comparison type',r.candidate.mode||'Not exposed'],['Runner-up score',r.candidate.mode==='multi_class'&&Number.isFinite(r.candidate.margin)?'≈ '+(r.candidate.score-r.candidate.margin).toFixed(3):'Unavailable']]);note('Read-only candidate; saved labels and approvals are unchanged. '+(r.candidate.mode==='reference_similarity'?'Only one learned class exists; classification is unsupported.':'The runner-up score is derived from rounded values; identity is not exposed.')+' Not a calibrated probability.');if(r.label.pattern&&r.candidate.label?.pattern&&r.label.pattern!==r.candidate.label.pattern)note('Disagreement: existing label '+r.label.pattern+' vs candidate '+r.candidate.label.pattern+'. Existing label retained.');if(r.candidate.supported&&r.state==='draft')inspectBody.append(B('Apply candidate to draft',()=>applyComparison(active)))}
    else note('Select a clean garment crop and use Compare selected. No comparison score has been returned.');
    break;
   case 10:{
    inspectBody.append(B('Open global disambiguation',()=>setDisambiguation(true)));
    const m=marginInspection(r?.candidate);metrics([['Calibration','Not validated'],['Margin',m.margin===null?'Not exposed':m.margin.toFixed(3)],['Review gate',m.status]]);if(holdoutReport)metrics([['Holdout records',holdoutReport.total],['Covered',holdoutReport.covered],['Correct & covered',holdoutReport.correct]]);const check=B('Evaluate saved holdouts',()=>void validateReferences());check.disabled=!activeSession()||!!network||saving;inspectBody.append(check);const coverage=B('Inspect reference coverage',()=>void inspectReferenceCoverage());coverage.disabled=!activeSession()||!!network||saving;inspectBody.append(coverage);if(coverageReport){metrics([['Currently learned classes',coverageReport.modelClasses],['Reference classes',coverageReport.groups.length],['Train/holdout source conflicts',coverageReport.overlap]]);for(const g of coverageReport.groups.slice(0,100)){note([g.label.country,g.label.branch,g.label.pattern].filter(Boolean).join(' / ')+' · '+g.train+' independent train sources · '+g.holdout+' holdout sources'+(g.train<3?' · insufficient training references':''))}if(coverageReport.groups.length>100)note('Showing first 100 reference classes.');note('Coverage is a read-only count, not training, accuracy, or a calibrated confidence result.')}note('The proposed 0.06 margin is an initial review threshold, not an empirically validated decision boundary. Holdout counts are not calibration curves; confidence remains unavailable.');break;
   }
   case 11:
    if(!regions.length){note('No garment records have been proposed.');break}
    metrics([['Regions',regions.length],['Approved',regions.filter(x=>x.state==='approved').length],['Rejected',regions.filter(x=>x.state==='rejected').length],['Journal revision',revision||'Not saved']]);
    for(const [i,x] of regions.entries()){const b=B('Region '+(i+1)+' · '+[x.label.country,x.label.branch==='Unassigned'?'':x.label.branch,x.label.pattern].filter(Boolean).join(' / ')+' · '+x.state,()=>{active=i;regionBlock.hidden=false;regionToggle.setAttribute('aria-pressed','true');main.dataset.focus='all';drawRegions();renderCanvas()},'gsi-dossier-row');inspectBody.append(b)}
    note('Regional classifications are independent. Comparison never changes labels or approval. Draft, approved and rejected statuses represent Director review, not model calibration. No model promotion or archive move is performed.');break;
  }
 }
 const activeSession=()=>!disposed&&alive()&&allowed()&&dialog.open;
 function msg(s,error=false){status.textContent=plain(s,1000);status.dataset.error=String(error)}
 function visible(v){if(visibility===v)return;visibility=v;onVisibility(v)}
 function requireActive(){if(!activeSession())throw Error('Verified owner session required.')}
 function trail(role,text){const t={role,text:plain(text,24000)};turns.push(t);if(turns.length>30)turns.shift();drawLog(true)}
 function drawLog(bottom=false){log.replaceChildren();for(const t of turns){const n=E('div',null,'gsi-turn');n.dataset.role=t.role;n.append(E('b',t.role),E('span',t.text));log.append(n)}if(chatLive){const n=E('div',null,'gsi-turn');n.dataset.role='Gunner';n.append(E('b','Gunner'),E('span',chatLive));log.append(n)}if(bottom)scroll.scrollTop=Math.max(0,log.offsetTop+log.offsetHeight-scroll.clientHeight)}
 function updateControls(){const working=!!network||saving;send.disabled=!!chatNetwork||!!pending||!!uncertain||!!visionPending||!prompt.value.trim()||!activeSession();askPhoto.disabled=!!chatNetwork||!!visionPending||!bitmap||!!network||!prompt.value.trim()||!activeSession();stop.disabled=!chatNetwork&&(!network||saving);resume.disabled=!!chatNetwork||!activeSession();for(const b of [prev,next,detectBtn,visionBtn,drawBtn,undoBtn,compareBtn,allApprove])b.disabled=working||!selected;detectBtn.disabled ||= !bitmap;visionBtn.disabled ||= !bitmap||!!chatNetwork||!!visionPending;drawBtn.disabled ||= !bitmap;compareBtn.disabled ||= active<0||!bitmap||regions[active]?.state==='rejected';allApprove.disabled ||= !journalReady||!regions.length||!regions.every(r=>r.state==='approved'||r.state==='rejected');undoBtn.disabled ||= !history.length;prev.disabled ||= rows.findIndex(r=>r.id===selected?.id)<=0;next.disabled ||= rows.findIndex(r=>r.id===selected?.id)>=rows.length-1;prompt.disabled=false}
 async function api(endpoint,action,data={},signal){
  requireActive();const {data:s,error}=await client.auth.getSession();const session=s?.session;
  if(error||!session?.access_token||session.user?.id!==userId)throw Error('Verify corporate access.');
  const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,...data}),cache:'no-store',redirect:'error',signal});
  const v=await r.json().catch(()=>null);if(!r.ok||v?.ok!==true)throw Error(plain(endpoint===VISION&&r.status===404&&!v?.error?'Photo vision service is not connected (HTTP 404). Text chat cannot see this photo.':v?.error||('Private service unavailable (HTTP '+r.status+').'),300));if(endpoint===VISION&&v.provider!=='Gunner Vision / qwen3-vl:2b')throw Error('Vision service has not been upgraded to the verified photo-question API.');if(endpoint===GUNNER&&v.provider!=='Ollama / Mem0 local pilot')throw Error('Unverified Gunner response source');return v;
 }
 async function run(task,timeout=90000){if(network||saving)return;const controller=new AbortController(),token=epoch;network=controller;const timer=setTimeout(()=>controller.abort(),timeout);updateControls();drawRegions();try{await task(controller.signal,()=>activeSession()&&token===epoch&&!controller.signal.aborted)}catch(e){if(activeSession()&&token===epoch)msg(e?.name==='AbortError'?'Stopped waiting. An accepted server job may still be running.':String(e?.message||e),true)}finally{clearTimeout(timer);if(network===controller){network=null;updateControls();if(activeSession())drawRegions()}}}
 function stopWaiting(){if(chatNetwork){chatNetwork.abort();chatMessage('Stopped waiting. Use Refresh response to recover a server job.');return}if(network&&!saving){network.abort();msg('Stopping the browser request / polling. This does not guarantee server-side cancellation.');}}
 function refreshRows(){rows=archiveReady()?getRecords().filter(eligibleStudioPhoto).sort((a,b)=>Number(!!b.inbox)-Number(!!a.inbox)):[];const key=search.value.trim().toLowerCase();return rows.filter(r=>!key||plain(r.name,200).toLowerCase().includes(key))}
 function releaseThumbs(){thumbEpoch++;for(const u of thumbUrls)URL.revokeObjectURL(u);thumbUrls=[]}
 function drawQueue(){releaseThumbs();const te=thumbEpoch,filtered=refreshRows();page=Math.min(page,Math.max(0,Math.ceil(filtered.length/10)-1));qlist.replaceChildren();queueHead.textContent='Archive queue · '+filtered.length;if(!filtered.length)qlist.append(E('p',archiveReady()?'No eligible photographs.':'Private archive not ready.','gsi-muted'));for(const r of filtered.slice(page*10,page*10+10)){const b=B('',()=>void openPhoto(r),'gsi-qrow'),im=E('img');im.alt='';const text=E('span');text.append(E('strong',plain(r.name,120)||'Archive photo'),E('small',serverRecords.has('gunner4-'+String(r.hash).toLowerCase())?'Saved review':r.inbox?'Unsorted':'Archive'));b.setAttribute('aria-pressed',String(selected?.id===r.id));b.disabled=!!network||saving;b.append(im,text);qlist.append(b);Promise.resolve(drive.readPreview(r.id)).then(blob=>{if(!activeSession()||te!==thumbEpoch||!im.isConnected||!blob||blob.size<=16||blob.size>524288)return;const u=URL.createObjectURL(blob.slice(16,blob.size,'image/jpeg'));thumbUrls.push(u);im.src=u}).catch(()=>{})}pageText.textContent=(filtered.length?page*10+1:0)+'–'+Math.min(filtered.length,page*10+10)+' / '+filtered.length;qprev.disabled=page===0;qnext.disabled=(page+1)*10>=filtered.length}
 async function reloadJournal(){journalReady=false;try{const all=await journal.list('annotation');if(!activeSession())return;serverRecords=new Map(all.filter(r=>r.payload?.schema==='gunner-studio-v4'&&typeof r.id==='string').map(r=>[r.id,r]));journalReady=true;drawQueue();msg('Private archive ready. Verified annotations are preserved.')}catch(e){msg('Review storage unavailable: '+String(e?.message||e),true)}}
 function restoreRecord(r){const entry=serverRecords.get('gunner4-'+String(r.hash).toLowerCase());revision=entry?.revision||0;const saved=entry?.payload;regions=Array.isArray(saved?.regions)?saved.regions.filter(validStudioRegion).slice(0,MAX_REGIONS).map(x=>({x:x.x,y:x.y,w:x.w,h:x.h,id:plain(x.id,64)||crypto.randomUUID(),label:{...blankStudioLabel(),...Object.fromEntries(KEYS.map(k=>[k,plain(x.label?.[k])]))},state:['approved','rejected'].includes(x.state)?x.state:'draft',candidate:null})):[];active=regions.length?0:-1;history=[]}
 async function openPhoto(r){if(!activeSession()||network||saving||visionPending||!eligibleStudioPhoto(r))return;if(selected&&regions.some(x=>x.state==='draft')&&!confirm('Leave this photograph? Unapproved draft regions and unsaved corrections will be discarded.'))return;epoch++;resetInspection();const ticket=epoch;selected=r;selectedHash=String(r.hash).toLowerCase();bitmap?.close?.();bitmap=null;canvas.hidden=true;empty.hidden=false;empty.textContent='Loading private photograph…';drawLog();restoreRecord(r);drawQueue();drawRegions();await run(async(signal,valid)=>{let blob=null;if(Number(r.size)>0&&Number(r.size)<=24*1024*1024){try{const response=await drive.download(r.path);if(!response.error&&response.data?.size<=24*1024*1024)blob=response.data}catch(_){}}
  if(!valid())return;inspectionSource=blob?'Downloaded original':'Archive preview';if(!blob){const p=await drive.readPreview(r.id);if(!p||p.size<=16||p.size>524288)throw Error('No authorized preview available');blob=p.slice(16,p.size,'image/jpeg')}
  if(!valid())return;const image=await createImageBitmap(blob);if(!valid()||ticket!==epoch){image.close();return}
  bitmap=image;zoom=1;canvas.hidden=false;empty.hidden=true;renderCanvas();drawRegions();msg('Loaded '+plain(r.name,120)+' · '+image.width+' × '+image.height+(revision?' · saved review revision '+revision:''));},90000)}
 function renderCanvas(){if(!bitmap)return;const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const maxW=Math.max(160,canwrap.clientWidth-26),maxH=Math.max(150,canwrap.clientHeight-26);canvas.style.width=Math.round(Math.min(maxW,maxH*canvas.width/canvas.height)*zoom)+'px';const c=canvas.getContext('2d');c.drawImage(bitmap,0,0,canvas.width,canvas.height);
 if(inspectionDetails&&inspectionStage===1){for(const p of inspectionDetails.persons){const b=p.box,x=b.x*canvas.width,y=b.y*canvas.height;c.strokeStyle='#7bdded';c.lineWidth=Math.max(2,canvas.width/450);c.strokeRect(x,y,b.w*canvas.width,b.h*canvas.height);c.fillStyle='#7bdded';c.font='bold '+Math.max(16,canvas.width/65)+'px system-ui';c.fillText(p.id,x+4,y+20)}}
 if(inspectionDetails&&[2,3].includes(inspectionStage)){const m=inspectionDetails,mask=E('canvas');mask.width=m.mask_width;mask.height=m.mask_height;const mc=mask.getContext('2d'),rgba=mc.createImageData(mask.width,mask.height),bits=atob(m.mask_bits);const layers=m.quality?atob(m.quality.layer_bytes):null;
 for(let i=0;i<mask.width*mask.height;i++){const included=(bits.charCodeAt(i>>3)&(128>>(i&7)))!==0;const kind=layers?layers.charCodeAt(i)>>5:included?1:0;let v=null;
 if(layers){const f=layer;
 if(kind===0&&(f==='excluded'||f==='all'))v=[5,10,13,115];
 if(kind===1&&(f==='all'||f==='clean'))v=[32,185,226,108];
 if(kind===3&&(f==='all'||f==='gear'))v=[235,169,53,142];
 if((kind===2||kind===4)&&(f==='all'||f==='excluded'))v=[239,75,90,((i%mask.width+Math.floor(i/mask.width))%8<3)?210:48];
 }else if(inspectionStage===2?included:!included)v=inspectionStage===2?[42,210,159,100]:[238,79,98,100];
 if(v)rgba.data.set(v,i*4);
 }mc.putImageData(rgba,0,0);c.imageSmoothingEnabled=false;c.drawImage(mask,0,0,canvas.width,canvas.height);c.imageSmoothingEnabled=true;
 if(m.quality){for(const p of m.persons){const b=p.box;c.strokeStyle='#8dd9ef';c.lineWidth=2;c.strokeRect(b.x*canvas.width,b.y*canvas.height,b.w*canvas.width,b.h*canvas.height);c.fillStyle='#a0eaff';c.font='bold '+Math.max(14,canvas.width/65)+'px system-ui';c.fillText(p.id,b.x*canvas.width+4,b.y*canvas.height+18)}
 for(const s of strokes){if((layer==='gear'&&s.kind==='exclude')||(layer==='excluded'&&s.kind!=='exclude'))continue;const x=s.x/m.width*canvas.width,y=s.y/m.height*canvas.height,r=s.radius/m.width*canvas.width;c.save();c.beginPath();const b=m.persons.find(p=>p.id===s.subject)?.box;if(!b){c.restore();continue}c.rect(b.x*canvas.width,b.y*canvas.height,b.w*canvas.width,b.h*canvas.height);c.clip();c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=layer==='clean'?'#101820de':s.kind==='headgear'?'#ac75eebd':s.kind==='gear'?'#eeb746bd':'#ec465ca0';c.fill();if(s.kind==='exclude'){c.clip();c.strokeStyle='#ff8198';c.lineWidth=1.5;for(let k=-r*2;k<r*2;k+=6){c.beginPath();c.moveTo(x+k,y-r);c.lineTo(x+k+2*r,y+r);c.stroke()}}c.restore()}}}
 if(inspectionDetails&&[2,4].includes(inspectionStage)){const selected=activeSampleIndex();for(const {id,index,region:q} of sampleRows(inspectionDetails)){const x=q.x*canvas.width,y=q.y*canvas.height;c.strokeStyle=index===selected?'#fff49c':'#76d8ff';c.lineWidth=index===selected?Math.max(4,canvas.width/280):Math.max(2,canvas.width/450);c.setLineDash?.([6,4]);c.strokeRect(x,y,q.w*canvas.width,q.h*canvas.height);c.setLineDash?.([]);c.font='bold '+Math.max(13,canvas.width/75)+'px system-ui';c.fillStyle=c.strokeStyle;c.fillText(id,x+2,Math.max(16,y-4))}if(inspectionStage===4&&selected<0&&regions[active]){const r=regions[active];c.strokeStyle='#ecc773';c.lineWidth=3;c.strokeRect(r.x*canvas.width,r.y*canvas.height,r.w*canvas.width,r.h*canvas.height)}}
 for(const [i,r] of ([0,3,5,6].includes(inspectionStage)||(inspectionDetails&&[1,2,4].includes(inspectionStage))?[]:regions).entries()){const x=r.x*canvas.width,y=r.y*canvas.height,w=r.w*canvas.width,h=r.h*canvas.height;c.strokeStyle=i===active?'#76d8ff':r.state==='approved'?'#6ee0a7':r.state==='rejected'?'#ed7c8b':'#ecc773';c.lineWidth=Math.max(2,canvas.width/450);c.strokeRect(x,y,w,h);c.fillStyle=c.strokeStyle;c.fillRect(x,y,Math.max(26,canvas.width/45),Math.max(23,canvas.width/55));c.fillStyle='#090b10';c.font='bold '+Math.max(16,canvas.width/65)+'px system-ui';c.fillText(String(i+1),x+4,y+Math.max(17,canvas.width/70))}if(draft){c.strokeStyle='#fff';c.lineWidth=3;c.strokeRect(draft.x*canvas.width,draft.y*canvas.height,draft.w*canvas.width,draft.h*canvas.height)}if(brushPoint)showBrushCursor(brushPoint);else cursorPreview.hidden=true}
 function capture(){history.push({regions:clone(regions),active});if(history.length>12)history.shift()}
 function field(name,value,options,onChange){const l=E('label',name,'gsi-field'),input=options?E('select'):E('input');if(options){for(const [v,t] of options){const o=E('option',t);o.value=v;input.append(o)}}else input.maxLength=500;input.value=value??'';input.disabled=!!network||saving;input.addEventListener('change',()=>onChange(input.value));l.append(input);return l}
 function editRegion(i,k,v){const r=regions[i];if(!r||network||saving||r.state!=='draft')return;capture();r.candidate=null;r.label[k]=plain(v);if(k==='country'||k==='category'){r.label.branch='Unassigned';if(k==='category')r.label.style='Unclassified'}r.state='draft';drawRegions();renderCanvas()}
 function sourceCrop(r){if(!bitmap||!validStudioRegion(r))throw Error('Select a garment region');const c=E('canvas'),w=Math.max(1,Math.round(r.w*bitmap.width)),h=Math.max(1,Math.round(r.h*bitmap.height)),scale=Math.min(1,320/Math.max(w,h));c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));c.getContext('2d').drawImage(bitmap,r.x*bitmap.width,r.y*bitmap.height,r.w*bitmap.width,r.h*bitmap.height,0,0,c.width,c.height);return c}
 function cropCanvas(r,size=96){if(!bitmap||!validStudioRegion(r))throw Error('Select a garment region');const c=E('canvas');c.width=c.height=size;c.getContext('2d').drawImage(bitmap,r.x*bitmap.width,r.y*bitmap.height,r.w*bitmap.width,r.h*bitmap.height,0,0,size,size);return c}
 function cropPixels(r){let c=cropCanvas(r);const exact=measuredRegion(r)&&exactScanCrop(r);if(exact){c=E('canvas');c.width=c.height=96;c.getContext('2d').drawImage(exact,0,0,96,96)}const d=c.getContext('2d').getImageData(0,0,96,96).data;let out='';for(let i=0;i<d.length;i+=4)out+=String.fromCharCode(d[i],d[i+1],d[i+2]);return btoa(out)}
 function candidateText(p){if(!p)return 'No reference comparison yet.';const score=Number.isFinite(p.score)?p.score.toFixed(3):'unavailable';return 'Reference similarity '+score+' · '+(p.supported?'Candidate; review required':'Unconfirmed nearest reference')+(p.mode==='reference_similarity'?' · one known class':'')+'. This is not a calibrated probability.'}
 function labelValid(l){return countries.some(x=>x[0]===l.country)&&l.country!=='ZZ'&&categories.includes(l.category)&&l.branch&&l.branch!=='Unassigned'&&branches(l.country,l.category).includes(l.branch)&&typeof l.pattern==='string'&&l.pattern.trim().length>0}
 function drawRegions(){regionToggle.textContent='Regions · '+regions.length;regionSummary.textContent=regions.length+' region(s) · '+regions.filter(r=>r.state==='approved').length+' approved · '+regions.filter(r=>r.state==='rejected').length+' rejected. All people and uniforms must be accounted for.';regionList.replaceChildren();const ordered=regions.map((r,i)=>({r,i})).sort((a,b)=>(diagnosticRegion(a.r)?.person_id||'ZZ').localeCompare(diagnosticRegion(b.r)?.person_id||'ZZ'));let group='';ordered.forEach(({r,i})=>{const owner=diagnosticRegion(r)?.person_id||'Unlinked';if(owner!==group){group=owner;regionList.append(E('strong',owner==='Unlinked'?'Unlinked saved/manual regions':'Subject '+owner,'gsi-muted'))}const item=E('div',null,'gsi-region');item.dataset.selected=String(i===active);item.dataset.state=r.state;const h=E('div',null,'gsi-region-head'),sel=B((diagnosticRegion(r)?.person_id||'Unlinked')+' / Region '+(i+1)+' · '+(r.label.pattern||'Unclassified'),()=>{active=i;sampleFocus=-1;if(inspectionStage===0)inspectionStage=2;regionBlock.hidden=false;regionToggle.setAttribute('aria-pressed','true');drawRegions();renderCanvas()});const tag=E('span',r.state==='approved'?'Approved':r.state==='rejected'?'Rejected':'Review','gsi-chip');tag.dataset.state=r.state;h.append(sel,tag);item.append(h);if(i===active){const d=E('div',null,'gsi-details'),fields=E('div',null,'gsi-fields'),l=r.label;const f=(n,k,opts)=>{const el=field(n,l[k],opts,v=>editRegion(i,k,v));if(r.state!=='draft')el.lastElementChild?el.lastElementChild.disabled=true:el.children[el.children.length-1].disabled=true;return el};fields.append(f('Country','country',[['','Choose country'],...countries]),f('Service category','category',[['','Choose service'],...categories.map(x=>[x,x])]),f('Branch','branch',[['Unassigned','Unassigned'],...(l.country&&l.category?branches(l.country,l.category).filter(x=>x!=='Unassigned').map(x=>[x,x]):[])]),f('Uniform type','style',[['Unclassified','Unclassified'],...(styles[l.category]||[]).filter(x=>x!=='Unclassified').map(x=>[x,x])]),f('Camouflage / pattern','pattern'),f('Era / date range','era'),f('Evidence notes','notes'));d.append(fields);if(bitmap){const crop=E('div',null,'gsi-crop-line');crop.append(sourceCrop(r),E('p',r.candidate?(r.candidate.name+' · '+candidateText(r.candidate)):'No reference comparison yet.','gsi-muted'));d.append(crop)}const act=E('div',null,'gsi-actions'),approve=B('Approve region',()=>void approveRegion(i),'gsi-primary'),reject=B('Reject region',()=>void saveState(i,'rejected'),'gsi-danger'),remove=B('Remove box',()=>{if(r.state!=='draft'||serverRecords.get('gunner4-'+selectedHash)?.payload?.regions?.some(x=>x.id===r.id&&['approved','rejected'].includes(x.state))){msg('Saved reviewed records cannot be removed. Reopen and explicitly reject to record the correction.');return}capture();inspectionMetrics.delete(r.id);regions.splice(i,1);active=Math.min(i,regions.length-1);drawRegions();renderCanvas()}),compare=B('Compare reference',()=>void compareRegion(i));for(const b of [approve,reject,remove,compare])b.disabled=!!network||saving||!bitmap;compare.disabled ||= r.state==='rejected';approve.disabled ||= !journalReady||r.state!=='draft';reject.disabled ||= !journalReady||r.state!=='draft';remove.disabled ||= r.state!=='draft';act.append(compare,approve,reject,remove);if(r.state!=='draft'){const reopen=B('Reopen reviewed region',()=>{if(network||saving||!confirm('Reopen this reviewed region as an unsaved draft for correction? The saved review remains until you explicitly save a new revision.'))return;capture();r.state='draft';r.candidate=null;drawRegions();renderCanvas()});reopen.disabled=!!network||saving;act.append(reopen)}else if(r.candidate?.supported){const apply=B('Apply candidate to draft',()=>applyComparison(i));apply.disabled=!!network||saving;act.append(apply);}d.append(act);item.append(d)}regionList.append(item)});foot.textContent=selected?plain(selected.name,100)+' · '+(inspectionData?inspectionData.person_proposals+' subject proposal(s) · ':'')+regions.length+' saved/draft region(s)': 'No photograph selected';drawInspection();updateControls()}
 function reviewedConflict(target){
  const old=serverRecords.get('gunner4-'+selectedHash)?.payload?.regions;
  if(!Array.isArray(old))return false;
  for(const r of old){
   if(!['approved','rejected'].includes(r.state)||r.id===target?.id)continue;
   const now=regions.find(x=>x.id===r.id);
   if(!now||now.state!==r.state||['x','y','w','h'].some(k=>now[k]!==r[k])||KEYS.some(k=>plain(now.label[k])!==plain(r.label?.[k])))return true;
  }
  return false;
 }
 async function saveState(i,state){if(!activeSession()||!selected||!journalReady||saving||network||!regions[i])return;const r=regions[i];if(r.state!=='draft')return;if(reviewedConflict(r)){msg('Another saved review has unsaved changes. Resolve or undo that correction before saving this region.',true);return}if(state==='approved'&&(!labelValid(r.label)||!confirm('Verify the labels, usage rights and non-explicit garment-only crop for this region. Save this reviewed reference to the learning journal?'))){msg('Choose a verified country, service branch and pattern before approval.');return}const old=r.state;r.state=state;saving=true;drawRegions();try{const payload={schema:'gunner-studio-v4',photoHash:selectedHash,photoId:selected.id,regions:regions.map(x=>({id:x.id,x:x.x,y:x.y,w:x.w,h:x.h,label:Object.fromEntries(KEYS.map(k=>[k,plain(x.label[k])])),state:x.state})),allReviewed:false,learning:'verified_annotations_only'};const record=await journal.save('annotation','gunner4-'+selectedHash,revision,payload);if(record?.id!=='gunner4-'+selectedHash||!Number.isInteger(record.revision)||record.revision<revision||record.payload?.schema!=='gunner-studio-v4')throw Error('Invalid review receipt');revision=record.revision;serverRecords.set(record.id,record);history=[];msg('Region '+(i+1)+' '+state+' · server revision '+revision+'. No archive move or model training performed.');trail('Review','Region '+(i+1)+' '+state+' and saved to the verified review journal.')}catch(e){r.state=old;msg('Not saved: '+String(e?.message||e),true)}finally{saving=false;if(activeSession()){drawRegions();drawQueue();renderCanvas()}}}
 async function approveRegion(i){return saveState(i,'approved')}
 async function completePhoto(){if(!selected||!journalReady||!regions.length||!regions.every(x=>x.state!=='draft')||saving||network)return;if(reviewedConflict(null)){msg('Resolve unsaved changes to existing reviewed records before completing the photo.',true);return}if(!confirm('Confirm all visible uniform regions are accounted for, including rejected/uncertain regions. Mark this photograph reviewed?'))return;saving=true;updateControls();try{const payload={schema:'gunner-studio-v4',photoHash:selectedHash,photoId:selected.id,regions:regions.map(x=>({id:x.id,x:x.x,y:x.y,w:x.w,h:x.h,label:Object.fromEntries(KEYS.map(k=>[k,plain(x.label[k])])),state:x.state})),allReviewed:true,learning:'verified_annotations_only'};const record=await journal.save('annotation','gunner4-'+selectedHash,revision,payload);if(record?.id!=='gunner4-'+selectedHash||!Number.isInteger(record.revision)||record.revision<revision||record.payload?.schema!=='gunner-studio-v4')throw Error('Invalid review receipt');revision=record.revision;serverRecords.set(record.id,record);history=[];msg('Photo review saved · revision '+revision+'. Original and production model unchanged.');trail('Review','Complete photo review saved.')}catch(e){msg('Review not saved: '+String(e?.message||e),true)}finally{saving=false;drawRegions();drawQueue()}}
 async function jpegPayload(limit=640,max=112000,box=null){if(!bitmap)throw Error('Choose a photograph');if(box&&!validStudioRegion(box))throw Error('Invalid subject crop');const c=E('canvas'),w=bitmap.width*(box?.w??1),h=bitmap.height*(box?.h??1),s=Math.min(1,limit/Math.max(w,h));c.width=Math.max(1,Math.round(w*s));c.height=Math.max(1,Math.round(h*s));if(limit===1200&&!box)inspectionSize={w:c.width,h:c.height};c.getContext('2d').drawImage(bitmap,(box?.x??0)*bitmap.width,(box?.y??0)*bitmap.height,w,h,0,0,c.width,c.height);let b;for(const q of [.8,.6,.4]){b=await new Promise(r=>c.toBlob(r,'image/jpeg',q));if(b&&b.size<=max)break}if(!b||b.size>max)throw Error('Private preview too large');const bytes=new Uint8Array(await b.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(raw)}
 async function analyze(){if(!bitmap||!selected||regions.some(r=>r.state==='approved'||r.state==='rejected')){msg('Keep reviewed regions. Draw additional boxes or open a new photo.');return}if(!confirm('Authorize private processing of this non-explicit photograph preview for garment-region detection?'))return;await run(async(signal,valid)=>{msg('Detecting garment-region proposals on the private server…');const image=await jpegPayload();if(!valid())return;const v=await api(GUNNER,'uniform_scan_detect',{image,photo_hash:selectedHash,name:plain(selected.name||'Archive photo',180).replace(/[\x00-\x1f]/g,''),nonExplicit:true,fullPhotoConsent:true},signal);if(!valid())return;const d=v.record?.detection?.regions;if(!v.record?.id||!Array.isArray(d)||d.length>MAX_REGIONS||!d.every(validStudioRegion))throw Error('Detector returned an invalid or absent scan receipt');if(!d.length){msg('No reliable regions detected. Draw garment regions manually.');return}capture();regions=d.map(r=>({x:r.x,y:r.y,w:r.w,h:r.h,id:crypto.randomUUID(),label:blankStudioLabel(),state:'draft',candidate:null}));active=0;renderCanvas();drawRegions();trail('Gunner','Private detection receipt: '+d.length+' proposed garment region(s). Inspect every visible person, add missing garment regions, then compare each crop.');msg('Detection recorded. Review and compare each garment crop.');},90000)}
 function applyComparison(i){
  const r=regions[i],p=r?.candidate;
  if(!r||r.state!=='draft'||!p?.supported||network||saving)return;
  if(!confirm('Apply this supported but UNVERIFIED reference suggestion to the draft fields? Approval remains a separate Director action.'))return;
  capture();r.label={...p.label,notes:r.label.notes,era:r.label.era||p.label.era};drawRegions();renderCanvas();msg('Candidate copied to draft. No approval or server write performed.');
 }
 async function compareRegion(i){
  const r=regions[i];if(!bitmap||!r||r.state==='rejected')return;
  if(!scoreGate(r)){msg('Reference scoring requires a current exact 96 × 96 scan sample, ≤5% residual risk, no brush exclusion, and explicit clean-fabric confirmation. Select a different detector sample if needed.',true);selectInspection(4);return;}
  if(!confirm('Send only this reviewed non-explicit garment crop (no faces or identifying details) to the private uniform comparison server? '+(measuredRegion(r)?'The reviewed scan crop will be used.':'Check the displayed crop: no automatic clean-fabric verification exists for this comparison.')))return;
  await run(async(signal,valid)=>{
   msg('Comparing region '+(i+1)+' against the reference model…');const v=await api(UNIFORM,'compare',{crop:cropPixels(r),uniformOnly:true,nonExplicit:true},signal);
   if(!valid()||regions[i]!==r)return;
   const ranked=v.comparison?await rankedComparisonReceipt(v.comparison,v.prediction,countries,categories,branches,styles):null;
   if(!valid()||regions[i]!==r)return;
   if(v.comparison&&!ranked)throw Error('Invalid ranked comparison receipt');
   r.candidate={...comparisonEvidence(v.prediction,countries,categories,branches,styles),ranked};const old=cueRecords.get(r.id);if(old){old.checks={};old.savedId=null;old.archiveId=null;}
   inspectionStage=9;active=i;drawRegions();renderCanvas();if(ranked&&marginInspection(r.candidate).margin!==null&&marginInspection(r.candidate).margin<.06)setDisambiguation(true);
   trail('Gunner','Region '+(i+1)+': '+r.candidate.name+' · '+candidateText(r.candidate)+' Existing label and review status preserved.');
   msg('Comparison evidence only. Existing labels and approvals unchanged.');
  },90000)
 }
 function chatMessage(message,error=false){chatStatus.textContent=plain(message,500);chatStatus.style.color=error?'#ffb4ab':''}
 async function waitVision(signal,valid){
  const item=visionPending;if(!item)return;
  for(let i=0;i<86&&valid();i++){
   const result=await api(VISION,'result',{id:item.id},signal);if(!valid())return;
   if(result.state==='failed'){if(item.scan&&selectedHash===item.hash){inspectionStatus='failed';inspectionData=null;inspectionDetails=null;clearScanImage();drawInspection()}visionPending=null;chatLive='';drawLog();throw Error(result.error||'Photo vision failed.')}
   if(result.state==='completed'){
    if(item.cue){
     visionPending=null;chatLive='';const c=cueReceipt(result,item.cue.digest),r=regions.find(x=>x.id===item.cue.regionId);
     if(!c||selectedHash!==item.hash||!r||r.state==='rejected'||!['x','y','w','h'].every(k=>r[k]===item.cue.region[k])){drawInspection();throw Error('No valid current-subject cue receipt returned')}
     cueRecords.set(r.id,{receipt:c,box:item.cue.box,subject:item.cue.subject,checks:{},savedId:null});trail('Gunner Vision','Four independent cue proposals returned for '+item.cue.subject+'. Review each observation; no classification verified.');drawRegions();msg('Multi-cue evidence available for review.');return
    }
    if(typeof result.answer!=='string'||!result.answer.trim()||result.verified!==false)throw Error('Invalid vision response');
    if(item.scan&&selectedHash===item.hash&&bitmap){inspectionData=inspectionReceipt(result);inspectionDetails=inspectionDiagnostics(result);clearScanImage();inspectionJpeg=inspectionDetails?item.jpeg:null;
      if(inspectionJpeg){try{const bytes=Uint8Array.from(atob(inspectionJpeg),c=>c.charCodeAt(0)),decoded=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));if(!valid()||selectedHash!==item.hash||visionPending!==item){decoded.close();return}if(decoded.width!==inspectionDetails.width||decoded.height!==inspectionDetails.height){decoded.close();throw Error('Scan image size mismatch')}inspectionBitmap=decoded}catch(e){inspectionBitmap=null;msg('Exact scan preview unavailable; textile measurement blocked.',true)}}
      inspectionStatus=inspectionData?'complete':'unavailable';if(inspectionStage===0)inspectionStage=1;drawInspection();renderCanvas()}
    visionPending=null;chatLive='';trail('Gunner Vision',result.answer+(result.complete?'':' [Incomplete generation; review required]'));
    if(item.scan&&selectedHash===item.hash&&result.complete&&!regions.some(r=>r.state==='approved'||r.state==='rejected')){
     const candidates=proposedVisionRegions(result,countries,categories,branches,styles);
     if(candidates.length||inspectionData){capture();regions=candidates;active=candidates.length?0:-1;regionBlock.hidden=!candidates.length;regionToggle.setAttribute('aria-pressed',String(!!candidates.length));drawRegions();renderCanvas();msg(candidates.length?candidates.length+' proposed region(s). Inspect every garment; these boxes are not verified.':'No usable garment proposals. Draw a clean garment box manually.')}
    }
    proof.textContent=inspectionData&&item.scan?'Perception · Detector receipt':'Photo vision · Model response';drawInspection();chatMessage('Photo pixels analyzed by the private vision model. Results require review.');return
   }
   if(result.state!=='running')throw Error('Invalid vision job state');
   chatLive=item.cue?'Inspecting independent uniform cues…':'Analyzing the selected photograph…';drawLog(true);chatMessage('Vision analysis in progress · CPU inference may take several minutes.');
   await new Promise(resolve=>setTimeout(resolve,4000))
  }
  if(valid())chatMessage('Still processing. Refresh response to retrieve the scan.')
 }
 async function askVision(q,scan){
  if(!activeSession()||chatNetwork||visionPending)return;
  if(!bitmap||!selected){chatMessage('Select and load a photograph before asking a visual question.',true);return}
  if(scan&&regions.some(r=>r.state==='draft')&&!regions.some(r=>r.state==='approved'||r.state==='rejected')&&!confirm('Replace unapproved draft boxes with new visual proposals?'))return;
  if(!confirm('Send the selected non-explicit photo preview and this question to BLACKCELL’s private vision model? No automatic approval or training.'))return;
  const hash=selectedHash;
  await chatRun(async(signal,valid)=>{
   chatMessage('Preparing photo pixels…');const image=await jpegPayload(1200,1000000);
   if(!valid()||selectedHash!==hash)return;
   chatMessage('Sending photo pixels to private Gunner Vision…');
   let started;try{started=await api(VISION,'scan',{image,question:q,mode:scan?'regions':'question'},signal)}catch(error){proof.textContent='Photo vision · Connection needs attention';throw error}
   if(!valid())return;
   if(typeof started.id!=='string'||started.state!=='running')throw Error('No verified vision job receipt');
   visionPending={id:started.id,hash,scan,jpeg:scan?image:null};if(scan){inspectionData=null;inspectionDetails=null;clearScanImage();inspectionStatus='running';inspectionStage=1;drawInspection();renderCanvas()}if(prompt.value.trim()===q)prompt.value='';trail('Director',q);await waitVision(signal,valid)
  })
 }
 const activeJob=j=>j&&typeof j.id==='string'&&['queued','running'].includes(j.state);
 function verifiedJob(j,id){if(!j||typeof j.id!=='string'||!j.id||(id&&j.id!==id)||!['queued','running','completed','failed'].includes(j.state))throw Error('No matching Gunner job receipt. Refresh response.');return j}
 async function chatRequest(action,data,signal){requireActive();return journal.localGunner(action,data,signal)}
 async function chatRun(task){
  if(chatNetwork||!activeSession())return;
  const controller=new AbortController(),ticket=chatEpoch;chatNetwork=controller;
  const valid=()=>activeSession()&&ticket===chatEpoch&&!controller.signal.aborted;
  const timer=setTimeout(()=>controller.abort(),340000);updateControls();
  try{await task(controller.signal,valid)}catch(e){if(activeSession()&&ticket===chatEpoch){chatLive='';drawLog();chatMessage(controller.signal.aborted?'Stopped waiting. Refresh response to recover any server job.':String(e?.message||e)+' · Refresh response before retrying.',true)}}
  finally{clearTimeout(timer);if(chatNetwork===controller){chatNetwork=null;updateControls();if(!disambiguation.hidden&&activeSession())drawDisambiguation()}}
 }
 function adopt(j,showQuestion=true){
  verifiedJob(j);pending=j.id;if(showQuestion)trail('Director',j.question||'Previously submitted question');
  chatLive=plain(j.partial_answer||j.progress||(j.state==='queued'?'Queued on private server…':'Gunner is thinking…'),24000);drawLog(true);
 }
 async function waitJob(id,signal,valid,initial=null){
  let j=initial;
  for(let i=0;i<120&&valid();i++){
   if(!j){const data=await chatRequest('status',{id},signal);if(!valid())return;j=verifiedJob(data.job,id)}
   if(j.state==='completed'||j.state==='failed'){
    chatLive='';pending=null;uncertain=null;trail('Gunner',j.answer||j.error||'No response saved.');chatMessage(j.state==='completed'?'Gunner response received.':'Gunner request failed.',j.state==='failed');return
   }
   chatLive=plain(j.partial_answer||j.progress||(j.state==='queued'?'Queued on private server…':'Gunner is thinking…'),24000);drawLog(true);chatMessage(j.progress||(j.state==='queued'?'Request queued on private server.':'Gunner is processing your request.'));
   j=null;await new Promise(resolve=>setTimeout(resolve,1500));
  }
  if(valid())chatMessage('Still processing. Refresh response to continue waiting.')
 }
 async function listJobs(signal){const data=await chatRequest('list',{},signal);if(!Array.isArray(data.jobs))throw Error('Invalid Gunner job list');return data.jobs}
 async function recoverChat(signal,valid){
  if(pending){chatMessage('Recovering pending response…');await waitJob(pending,signal,valid);return true}
  const jobs=await listJobs(signal);if(!valid())return true;
  let found=uncertain?jobs.find(j=>j.question===uncertain.question&&!uncertain.previous.has(j.id)):null;
  if(found){if(prompt.value.trim()===uncertain.draft)prompt.value='';uncertain=null;adopt(found);await waitJob(found.id,signal,valid,found);return true}
  uncertain=null;
  found=jobs.find(activeJob);
  if(found){adopt(found);chatMessage('An earlier Gunner request is still running. Your new draft has not been sent.');await waitJob(found.id,signal,valid,found);return true}
  chatLive='';drawLog();chatMessage('Private Gunner connected · Ready to chat.');return false
 }
 async function ask(forcePhoto=false,scan=false){
  const q=scan?'Analyze every visible person and garment. Count distinguishable people; separate apparel from equipment. Propose garment-only boxes and evidence-supported classifications.':prompt.value.trim();
  if(!q||chatNetwork||!activeSession())return;
  if(forcePhoto||photoQuestion(q)){await askVision(q,scan);return}
  if(pending||uncertain||visionPending)return;
  await chatRun(async(signal,valid)=>{
   chatMessage('Checking Gunner connection…');
   const jobs=await listJobs(signal);if(!valid())return;
   const old=jobs.find(activeJob);
   if(old){adopt(old);chatMessage('An earlier Gunner request is still running. Your new draft has not been sent.');await waitJob(old.id,signal,valid,old);return}
   const question=q;uncertain={question,draft:q,previous:new Set(jobs.map(j=>j.id))};
   chatMessage('Sending to private Gunner…');chatLive='Sending…';drawLog(true);
   const body=await chatRequest('start',{question,remember:false,mode:'chat'},signal);
   if(!valid())return;
   const j=verifiedJob(body.job);uncertain=null;pending=j.id;
   if(prompt.value.trim()===q)prompt.value='';trail('Director',q);await waitJob(j.id,signal,valid,j)
  })
 }
 async function refreshPending(){await chatRun(async(signal,valid)=>{chatMessage('Connecting to private Gunner…');if(visionPending)await waitVision(signal,valid);else await recoverChat(signal,valid)})}
 const prev=B('Previous',()=>{const i=rows.findIndex(r=>r.id===selected?.id);if(i>0)void openPhoto(rows[i-1])}),next=B('Next',()=>{const i=rows.findIndex(r=>r.id===selected?.id);if(i>=0&&i+1<rows.length)void openPhoto(rows[i+1])}),queueToggle=B('Queue',()=>{if(!disambiguation.hidden)setDisambiguation(false);main.dataset.queue=main.dataset.queue==='hidden'?'shown':'hidden';requestAnimationFrame(renderCanvas)}),photoFocus=B('Photo',()=>{if(!disambiguation.hidden)setDisambiguation(false);main.dataset.focus=main.dataset.focus==='photo'?'all':'photo';requestAnimationFrame(renderCanvas)}),chatFocus=B('Chat',()=>{if(!disambiguation.hidden)setDisambiguation(false);main.dataset.focus=main.dataset.focus==='chat'?'all':'chat';requestAnimationFrame(renderCanvas)}),closeBtn=B('Close',()=>close());const overview=B('All stages',()=>{if(!disambiguation.hidden)setDisambiguation(false);const enabled=pipeline.dataset.overview!=='true';pipeline.dataset.overview=String(enabled);overview.setAttribute('aria-pressed',String(enabled));requestAnimationFrame(renderCanvas)});const registry=createRegistryWorkspace({shadow,allowed:activeSession,request:(action,data,signal)=>api(UNIFORM,action,data,signal),countries,branches,styles,getSample:include=>{const r=regions[active];if(!activeSession()||!selected||!r||r.state!=='approved'||!scoreGate(r))return null;return {hash:selectedHash,name:plain(selected.name,150),label:r.label,...(include?{crop:cropPixels(r)}:{})}}});const registryToggle=B('Taxonomy registry',()=>registry.open());
 const disambiguationToggle=B('Global disambiguation',()=>setDisambiguation(disambiguation.hidden));disambiguationToggle.setAttribute('aria-pressed','false');topActions.append(registryToggle,disambiguationToggle,overview,queueToggle,photoFocus,chatFocus,closeBtn);top.append(brand,topActions);
 const detectBtn=B('Legacy box proposals',()=>void analyze()),visionBtn=B('Analyze photograph',()=>void ask(true,true),'gsi-primary'),drawBtn=B('Draw garment box',()=>{if(inspectionStage===0)selectInspection(2);brushMode='';brushPoint=null;cursorPreview.hidden=true;drawing=!drawing;drawBtn.setAttribute('aria-pressed',String(drawing));drawInspection();msg(drawing?'Drag a box around garment fabric only.':'Select an existing region.')}),undoBtn=B('Undo draft',()=>{const h=history.pop();if(h){regions=h.regions;active=h.active;renderCanvas();drawRegions()}}),compareBtn=B('Compare selected',()=>void compareRegion(active)),allApprove=B('Complete photo review',()=>void completePhoto(),'gsi-primary');const pageText=E('small','0 / 0','gsi-muted'),qprev=B('‹',()=>{page--;drawQueue()}),qnext=B('›',()=>{page++;drawQueue()});queueFoot.append(qprev,pageText,qnext);toolbar.append(prev,next,E('span',null,'gsi-spacer'),visionBtn,allApprove);
 const minus=B('−',()=>{zoom=Math.max(.5,zoom-.25);renderCanvas()}),plus=B('+',()=>{zoom=Math.min(4,zoom+.25);renderCanvas()}),fit=B('Fit',()=>{zoom=1;renderCanvas()});canvasTools.append(drawBtn,undoBtn,compareBtn,E('span',null,'gsi-spacer'),minus,plus,fit);
 let drawing=false,start=null,pointer=null;
 const layerButtons=[['all','All regions'],['clean','Clean textile only'],['gear','Gear & helmet / other'],['excluded','Excluded / soiled']].map(([id,label])=>{const b=B(label,()=>{brushMode='';brushPoint=null;cursorPreview.hidden=true;layer=id;for(const [k,b] of layerButtons)b.setAttribute('aria-pressed',String(k===id));selectInspection(id==='excluded'?3:2)});b.className='gsi-layer';layerTools.append(b);return [id,b]});
 layerButtons[0][1].setAttribute('aria-pressed','true');
 function setBrush(id){if(!inspectionDetails?.quality||network||saving||brushPointer!==null)return;brushMode=brushMode===id?'':id;brushPoint=null;cursorPreview.hidden=true;drawing=false;drawBtn.setAttribute('aria-pressed','false');layer='all';selectInspection(2);msg(brushMode?'Paint inside one subject. Session-only correction; affected samples cannot score.':'Brush disabled. Select a sample.')}
 function undoBrush(){if(!strokes.length||network||saving||brushPointer!==null)return;const id=strokes.at(-1).id;strokes=strokes.filter(s=>s.id!==id);inspectionMetrics.clear();for(const r of regions)r.candidate=null;drawRegions();renderCanvas()}
 const brushButtons=[['exclude','Erase / exclude','E'],['gear','Mark gear','G'],['headgear','Mark headgear','H']].map(([id,label,key])=>{const b=B(label,()=>setBrush(id),'gsi-brush');b.setAttribute('title',key+' · '+label);b.setAttribute('aria-keyshortcuts',key);layerTools.append(b);return [id,b]});
 const undoBrushBtn=B('Undo brush',undoBrush,'gsi-brush');undoBrushBtn.setAttribute('aria-keyshortcuts','Z');layerTools.append(undoBrushBtn);
 const brushRadiusWrap=E('label',null,'gsi-radius'),brushRadiusLabel=E('span','Radius 12 px'),brushRadiusInput=E('input',null,'gsi-radius-range');brushRadiusInput.type='range';brushRadiusInput.min='8';brushRadiusInput.max='32';brushRadiusInput.step='1';brushRadiusInput.value=String(brushRadius);brushRadiusInput.setAttribute('aria-label','Brush radius in scan pixels');brushRadiusInput.addEventListener('input',()=>{const v=Number(brushRadiusInput.value);if(!Number.isInteger(v)||v<8||v>32)return;brushRadius=v;brushRadiusLabel.textContent='Radius '+v+' px';if(brushPoint)showBrushCursor(brushPoint)});brushRadiusWrap.append(brushRadiusLabel,brushRadiusInput);layerTools.append(brushRadiusWrap);
 function showBrushCursor(p){brushPoint=p;telemetry.hidden=true;const d=inspectionDetails;if(!brushMode||!d?.quality||![2,3].includes(inspectionStage)){cursorPreview.hidden=true;return}const inside=d.persons.filter(({box:b})=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h).length===1;const b=canvas.getBoundingClientRect(),wrap=canwrap.getBoundingClientRect();if(!b.width||!b.height){cursorPreview.hidden=true;return}cursorPreview.style.left=(b.left-wrap.left+(canwrap.scrollLeft||0)+p.x*b.width)+'px';cursorPreview.style.top=(b.top-wrap.top+(canwrap.scrollTop||0)+p.y*b.height)+'px';cursorPreview.style.width=2*brushRadius*b.width/d.width+'px';cursorPreview.style.height=2*brushRadius*b.height/d.height+'px';cursorPreview.style.borderColor=inside?(brushMode==='headgear'?'#be89ff':brushMode==='gear'?'#ffc662':'#ff8fa1'):'#fff';cursorPreview.style.borderStyle=inside?'solid':'dashed';cursorPreview.hidden=false}
 dialog.addEventListener('keydown',e=>{const tag=e.target?.tagName?.toUpperCase();if(!activeSession()||!disambiguation.hidden||!inspectionDetails?.quality||network||saving||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.repeat||e.isComposing||['INPUT','TEXTAREA','SELECT'].includes(tag)||e.target?.isContentEditable)return;const modes={e:'exclude',g:'gear',h:'headgear'},key=String(e.key||'').toLowerCase();if(key==='z'){e.preventDefault();undoBrush()}else if(modes[key]){e.preventDefault();setBrush(modes[key])}});
 function paint(p){const d=inspectionDetails;if(!d?.quality||!brushMode||strokes.length>=3000)return;const owners=d.persons.filter(({box:b})=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h);if(owners.length!==1){lastBrush=null;return}const subject=owners[0].id,x=p.x*d.width,y=p.y*d.height,radius=brushRadius,old=lastBrush?.subject===subject?lastBrush:null,steps=old?Math.max(1,Math.ceil(Math.hypot(x-old.x,y-old.y)/Math.max(1,radius/2))):1;
 for(let i=1;i<=steps&&strokes.length<3000;i++)strokes.push({id:strokeId,subject,x:old?old.x+(x-old.x)*i/steps:x,y:old?old.y+(y-old.y)*i/steps:y,radius,kind:brushMode});
 lastBrush={subject,x,y};inspectionMetrics.clear();for(const r of regions)r.candidate=null;telemetry.hidden=true;renderCanvas()}
 function hover(p){const i=regions.findIndex(r=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h);const q=inspectionDetails?.region_checks.find(r=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h);setTelemetry(i>=0?regions[i]:null,q)}

 const point=e=>{const b=canvas.getBoundingClientRect();return {x:Math.min(1,Math.max(0,(e.clientX-b.left)/b.width)),y:Math.min(1,Math.max(0,(e.clientY-b.top)/b.height))}};
 canvas.addEventListener('pointerdown',e=>{if(!bitmap||network||saving)return;const p=point(e);if(brushMode&&inspectionDetails?.quality){showBrushCursor(p);brushPointer=e.pointerId;lastBrush=null;strokeId++;canvas.setPointerCapture?.(brushPointer);paint(p);e.preventDefault();return}hover(p);if(!drawing){const sample=inspectionDetails?.region_checks.findIndex(r=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h)??-1;if(sample>=0&&[2,4].includes(inspectionStage)){focusSample(sample);return}const idx=regions.findIndex(r=>p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h);if(idx>=0){active=idx;sampleFocus=-1;if(inspectionStage===0)inspectionStage=2;regionBlock.hidden=false;regionToggle.setAttribute('aria-pressed','true');drawRegions();renderCanvas()}return}if(regions.length>=MAX_REGIONS){msg('Region limit reached.');return}start=p;pointer=e.pointerId;canvas.setPointerCapture?.(pointer);e.preventDefault()});
 canvas.addEventListener('pointermove',e=>{if(brushPointer===e.pointerId){showBrushCursor(point(e));paint(point(e));return}if(!start||pointer!==e.pointerId){if(brushMode)showBrushCursor(point(e));else hover(point(e));return}const p=point(e);draft={x:Math.min(p.x,start.x),y:Math.min(p.y,start.y),w:Math.abs(p.x-start.x),h:Math.abs(p.y-start.y)};renderCanvas()});
 canvas.addEventListener('pointerup',e=>{if(brushPointer===e.pointerId){brushPointer=null;lastBrush=null;drawRegions();renderCanvas();return}if(pointer!==e.pointerId)return;if(validStudioRegion(draft)&&draft.w*canvas.width>=20&&draft.h*canvas.height>=20){capture();regions.push({...draft,id:crypto.randomUUID(),label:blankStudioLabel(),state:'draft',candidate:null});active=regions.length-1;inspectionStage=4;regionBlock.hidden=false;regionToggle.setAttribute('aria-pressed','true')}draft=null;start=null;pointer=null;renderCanvas();drawRegions()});
 canvas.addEventListener('pointerleave',()=>{if(brushPointer===null){brushPoint=null;cursorPreview.hidden=true}});
 canvas.addEventListener('pointercancel',()=>{brushPoint=null;cursorPreview.hidden=true;brushPointer=null;lastBrush=null;draft=null;start=null;pointer=null;renderCanvas()});
 search.addEventListener('input',()=>{page=0;drawQueue()});prompt.addEventListener('input',updateControls);compose.addEventListener('submit',e=>{e.preventDefault();if(!send.disabled)void ask()});prompt.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!send.disabled)void ask()}});
 const resize=new ResizeObserver(()=>{if(activeSession())renderCanvas()});resize.observe(canwrap);
 function close(){if(saving&&alive()){msg('Wait for the review receipt before closing.');return false}if(activeSession()&&regions.some(r=>r.state==='draft')&&!confirm('Close studio and discard unapproved in-memory drafts? Saved reviews remain.'))return false;registry.close(true);epoch++;opening++;chatEpoch++;chatNetwork?.abort();chatNetwork=null;chatLive='';network?.abort();network=null;bitmap?.close?.();bitmap=null;selected=null;selectedHash='';regions=[];active=-1;turns=[];history=[];resetInspection();setDisambiguation(false);releaseThumbs();if(dialog.open)dialog.close();visible(false);updateControls();return true}
 dialog.addEventListener('cancel',e=>{e.preventDefault();close()});dialog.addEventListener('close',()=>visible(false));
 async function open(){if(disposed||!alive()||!allowed()||dialog.open)return;try{dialog.showModal();visible(true);const ticket=++opening;empty.hidden=false;canvas.hidden=true;empty.textContent='Select a photograph to begin.';drawLog();drawQueue();drawRegions();void refreshPending();await reloadJournal();if(!activeSession()||ticket!==opening)return;if(rows.length)await openPhoto(rows[0]);}catch(e){msg(String(e?.message||e),true)}}
 drawInspection();updateControls();
 return {open,close,dispose(){registry.dispose();disposed=true;epoch++;opening++;chatEpoch++;chatNetwork?.abort();network?.abort();bitmap?.close?.();releaseThumbs();resize.disconnect();if(dialog.open)dialog.close();visible(false);dialog.remove()}};
}

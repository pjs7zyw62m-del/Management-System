import {MODEL,normalizeVector,matchReferences,coverage,validateReference,openReferenceStore} from './blackcell-uniform-training-index.js?v=1';
/* Private, device-local training library. Original archive files are never moved or changed. */
export function mountUniformTrainingCenter({shadow,userId,drive,getRecords,canStart,blockedReason=()=>'',alive,setBusy,countries,categories,countryName,branches,styles}){
 const E=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
 const B=(text,fn,primary=false)=>{const b=E('button',text);b.type='button';b.onclick=fn;if(primary)b.className='primary';return b};
 const sel=(items)=>{const x=E('select');fill(x,items);return x};
 function fill(x,items){x.replaceChildren(...items.map(([v,t])=>new Option(t,v)))}
 const field=(name,node)=>{const x=E('label');x.style.cssText='display:grid;gap:5px;min-width:0';x.append(E('small',name),node);return x};
 const input=(placeholder='')=>{const x=E('input');x.placeholder=placeholder;x.maxLength=500;return x};
 const check=(text)=>{const x=E('input');x.type='checkbox';x.style.width='auto';const label=E('label');label.style.cssText='display:flex;gap:8px;align-items:center';label.append(x,E('span',text));return {x,label}};
 const dialog=E('dialog');dialog.className='dialog';dialog.setAttribute('aria-label','Global Uniform Training Center');dialog.style.cssText='width:min(1100px,95vw);max-height:90dvh;overflow:auto;background:#0b0d10;color:#eef0f3';
 const title=E('h2','Global Training Center'),intro=E('p','Uniform Intelligence · Verified references · Visual comparison · Coverage & validation');intro.className='notice';
 const summary=E('p'),status=E('p');status.className='notice';status.setAttribute('role','status');
 const nav=E('div');nav.className='actions';nav.style.flexWrap='wrap';
 const content=E('div');content.style.cssText='display:grid;gap:14px';
 dialog.append(title,intro,summary,nav,status,content);shadow.append(dialog);
 const store=openReferenceStore(userId),codes=countries.map(x=>x[0]);
 let refs=[],tab='coverage',busy=false,disposed=false,worker=null,pending=null,seq=0,bitmap=null,source=null,crop=null,sourceEpoch=0;
 const active=()=>!disposed&&alive();
 function show(message){if(active())status.textContent=message}
 function stopWorker(){worker?.terminate();worker=null;const reject=pending;pending=null;if(reject)reject(Error('Model interrupted'))}
 function model(blob){
  if(!worker)worker=new Worker(new URL('./blackcell-uniform-training-worker.js?v=1',import.meta.url),{type:'module'});
  const instance=worker,id=++seq;
  return new Promise((resolve,reject)=>{
   const finish=(e,v)=>{clearTimeout(timer);instance.removeEventListener('message',onMessage);instance.removeEventListener('error',onError);pending=null;e?reject(e):resolve(v)};
   const onMessage=e=>{if(e.data?.seq!==id)return;const vector=normalizeVector(e.data.vector);finish(e.data.error?Error(e.data.error):!vector?Error('Invalid feature vector'):null,vector)};
   const onError=()=>finish(Error('Local model failed to start'));
   const timer=setTimeout(()=>{finish(Error('Model timed out'));stopWorker()},240000);pending=e=>finish(e);
   instance.addEventListener('message',onMessage);instance.addEventListener('error',onError);instance.postMessage({seq:id,blob,method:'embedding'})
  })
 }
 function lock(value){busy=value;if(!disposed)setBusy(value);for(const b of nav.querySelectorAll('button'))b.disabled=value;for(const n of content.querySelectorAll('button,input,select'))n.disabled=value}
 function resetSource(){sourceEpoch++;bitmap?.close?.();bitmap=null;source=null;crop=null}
 function section(title,subtitle){const box=E('section');box.style.cssText='padding:14px;border:1px solid #2d333b;border-radius:12px;display:grid;gap:12px;background:#111419';box.append(E('strong',title));if(subtitle){const p=E('small',subtitle);p.style.color='#a5adb7';box.append(p)}content.append(box);return box}
 async function reload(){refs=await store.all();if(!active())return;const indexed=refs.filter(r=>r.vector&&r.model===MODEL&&r.role==='train').length;summary.textContent=countries.length+' countries & territories · '+categories.length+' services · '+refs.length+' verified references · '+indexed+' visual training examples · '+refs.filter(r=>r.role==='holdout').length+' validation examples'}
 function displayName(r){return [countryName(r.country),r.category,r.branch,r.style,r.era,r.pattern].filter(x=>x&&x!=='Unassigned'&&x!=='Unclassified').join(' / ')}
 const buttons=[['coverage','Global Coverage'],['reference','Add Reference'],['compare','Compare Unknown'],['validation','Validation Lab'],['library','Reference Library']];
 for(const [id,name] of buttons)nav.append(B(name,()=>{if(busy)return;resetSource();tab=id;render()}));
 nav.append(B('Close',()=>{if(!busy){resetSource();stopWorker();dialog.close()}}));
 function render(){if(!active())return;content.replaceChildren();if(tab==='coverage')renderCoverage();else if(tab==='reference'||tab==='compare')renderEditor(tab==='compare');else if(tab==='validation')renderValidation();else renderLibrary()}
 function renderCoverage(){
  const box=section('Worldwide coverage','Coverage is measured from your verified examples, not from an assumed trained model. A country with no references is shown as empty.');
  const data=coverage(countries,categories,refs),search=input('Search country or territory'),list=E('div');list.style.cssText='max-height:48dvh;overflow:auto;display:grid;gap:6px';
  const filter=sel([['all','All countries'],['empty','No references'],['started','Has references']]);box.append(search,filter,list);
  const paint=()=>{list.replaceChildren();const q=search.value.trim().toLowerCase();for(const c of data){const count=c.services.reduce((n,s)=>n+s.train+s.holdout,0);if(q&&!c.name.toLowerCase().includes(q)&&c.code.toLowerCase()!==q)continue;if(filter.value==='empty'&&count||filter.value==='started'&&!count)continue;const d=E('details');d.style.cssText='border:1px solid #30363d;padding:9px;border-radius:8px';const s=E('summary',c.name+' · '+count+' references');d.append(s);for(const service of c.services){const x=E('div',service.category+' — '+service.indexed+' indexed / '+service.train+' training / '+service.holdout+' validation');x.style.cssText='font-size:12px;color:'+(service.indexed?'#96d6b3':'#9aa5b3')+';padding:5px 0';d.append(x)}list.append(d)}if(!list.children.length)list.append(E('p','No countries match.'))};search.oninput=paint;filter.onchange=paint;paint()
 }
 async function hashBlob(b){const h=await crypto.subtle.digest('SHA-256',await b.arrayBuffer());return Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,'0')).join('')}
 function renderEditor(compare){
  const box=section(compare?'Compare an unknown uniform':'Teach a verified uniform','Choose a photo or existing video still. Draw a rectangle around the actual uniform, patch or insignia; exclude faces, people’s identifying details and backgrounds.'); 
  const picker=sel([['','Choose from your private archive…']]),file=E('input');file.type='file';file.accept='image/jpeg,image/png,image/webp,image/avif';
  const sourceInfo=E('small','No image loaded'),preview=E('canvas');preview.width=1;preview.height=1;preview.style.cssText='width:auto;height:auto;max-width:100%;max-height:45dvh;margin:auto;object-fit:fill;background:#08090b;border:1px solid #30363d;touch-action:none;display:none';
  const country=sel([['','Select country…'],...countries]),category=sel([['','Select service…'],...categories.map(x=>[x,x])]),branch=sel([['Unassigned','Unassigned']]),style=sel([['Unclassified','Unclassified']]),era=input('e.g. 2000–2010'),pattern=input('e.g. MTP, OCP'),notes=input('Distinguishing details'),role=sel([['train','Training example'],['holdout','Independent validation example']]),url=input('https:// source page'),license=input('License or permission'),verified=check('I verified this uniform classification, and have the right to use this reference.'),pixels=check('The selected region contains uniform details only; no faces or identifying information.'),rights=check('This is non-explicit reference material.'),modelConsent=check('Enable on-device visual model (public model/runtime download; no paid API).');
  const labels=E('div');labels.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px';
  const sync=()=>{fill(branch,[['Unassigned','Unassigned'],...(country.value&&category.value?branches(country.value,category.value).filter(b=>b!=='Unassigned').map(b=>[b,b]):[])]);fill(style,[['Unclassified','Unclassified'],...(styles[category.value]||[]).map(s=>[s,s])])};country.onchange=category.onchange=sync;
  labels.append(field('Country / territory',country),field('Service',category),field('Branch',branch),field('Uniform style',style),field('Era / date range',era),field('Camouflage / pattern',pattern),field('Reference use',role),field('Notes',notes),field('External source (required for imported references)',url),field('License / permission',license));
  const records=getRecords().filter(r=>!r.adult&&r.hash&&(r.type.startsWith('image/')||r.type.startsWith('video/'))&&(compare?r.inbox:!r.inbox&&r.country!=='ZZ'&&categories.includes(r.category)));
  fill(picker,[['','Choose from your private archive…'],...records.map(r=>[r.id,r.name+' · '+(r.inbox?'Unsorted':countryName(r.country)+' / '+r.category)+(r.type.startsWith('video/')?' · still':'')])]);
  box.append(field('Private archive',picker),field('Or import a non-explicit reference photo',file),sourceInfo,preview);if(!compare)box.append(labels,verified.label);box.append(pixels.label,rights.label,modelConsent.label);
  const action=B(compare?'Compare selected crop':'Save verified reference & index',()=>void save(),true),clear=B('Clear crop',()=>{crop=null;pixels.x.checked=false;paint()});box.append(clear,action);const result=E('div');box.append(result);
  function paint(){if(!bitmap)return;const ctx=preview.getContext('2d');ctx.clearRect(0,0,preview.width,preview.height);ctx.drawImage(bitmap,0,0,preview.width,preview.height);if(crop){ctx.strokeStyle='#ff4055';ctx.lineWidth=3;ctx.strokeRect(crop.x,crop.y,crop.w,crop.h)}}
  let start=null;
  function point(e){const r=preview.getBoundingClientRect();return {x:Math.max(0,Math.min(preview.width,(e.clientX-r.left)/r.width*preview.width)),y:Math.max(0,Math.min(preview.height,(e.clientY-r.top)/r.height*preview.height))}}
  preview.onpointerdown=e=>{if(busy||!bitmap)return;preview.setPointerCapture(e.pointerId);start=point(e);crop=null;pixels.x.checked=false;paint()};
  preview.onpointermove=e=>{if(!start)return;const p=point(e);crop={x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),w:Math.abs(start.x-p.x),h:Math.abs(start.y-p.y)};paint()};
  preview.onpointerup=preview.onpointercancel=()=>{start=null;if(crop&&(crop.w<20||crop.h<20))crop=null;paint()};
  async function load(r,f){
   if(busy||!canStart())return;resetSource();const epoch=sourceEpoch;sourceInfo.textContent='Loading image…';preview.style.display='none';result.replaceChildren();pixels.x.checked=rights.x.checked=verified.x.checked=false;lock(true);
   try{
    let blob,hash,kind;
    if(r){hash=r.hash;if(r.type.startsWith('video/')){const p=await drive.readPreview(r.id);if(!p||p.size<=16||p.size>524288)throw Error('Video still unavailable');blob=p.slice(16,p.size,'image/jpeg');kind='existing video still (one frame only)'}
     else if(r.size<=24*1024*1024){const res=await drive.download(r.path);if(res.error)throw Error(res.error.message);blob=res.data;kind='original photo'}
     else{const p=await drive.readPreview(r.id);if(!p||p.size<=16||p.size>524288)throw Error('Large photo preview unavailable');blob=p.slice(16,p.size,'image/jpeg');kind='large-photo preview'}
    }else{if(!f||f.size<=0||f.size>24*1024*1024||!/^image\/(jpeg|png|webp|avif)$/.test(f.type))throw Error('Choose a supported photo up to 24 MiB');blob=f;hash=await hashBlob(f);kind='imported photo'}
    if(!active()||epoch!==sourceEpoch)return;
    const decoded=await createImageBitmap(blob);if(!active()||epoch!==sourceEpoch){decoded.close();return}bitmap=decoded;const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));preview.width=Math.max(1,Math.round(bitmap.width*scale));preview.height=Math.max(1,Math.round(bitmap.height*scale));preview.style.display='block';source={hash,kind,name:r?r.name:f.name,source:r?'archive':'licensed'};
    if(r&&!compare){country.value=r.country;category.value=r.category;sync();if([...branch.options].some(o=>o.value===r.branch))branch.value=r.branch;if([...style.options].some(o=>o.value===r.style))style.value=r.style}
    sourceInfo.textContent=source.name+' · '+kind+' · '+bitmap.width+' × '+bitmap.height+' · select a uniform crop';paint()
   }catch(e){show(String(e?.message||e));sourceInfo.textContent='No image loaded'}finally{lock(false)}
  }
  picker.onchange=()=>{file.value='';const r=records.find(x=>x.id===picker.value);if(r)void load(r,null)};file.onchange=()=>{picker.value='';if(file.files[0])void load(null,file.files[0])};
  async function cropBlob(){
   if(!crop||!bitmap||crop.w<20||crop.h<20)throw Error('Draw a rectangle around the uniform first');
   const sx=bitmap.width/preview.width,sy=bitmap.height/preview.height,w=crop.w*sx,h=crop.h*sy,ratio=Math.min(1,768/Math.max(w,h));const c=E('canvas');c.width=Math.max(1,Math.round(w*ratio));c.height=Math.max(1,Math.round(h*ratio));c.getContext('2d').drawImage(bitmap,crop.x*sx,crop.y*sy,w,h,0,0,c.width,c.height);
   const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.84));if(!blob)throw Error('Crop could not be created');return blob
  }
  async function save(){
   if(busy||!active()||!canStart())return;if(!source||!crop||!pixels.x.checked||!rights.x.checked||!modelConsent.x.checked){show('Choose a crop and confirm non-explicit uniform-only content and the local model.');return}
   if(!compare&&!verified.x.checked){show('Verify the reference classification and usage rights.');return}
   const r=compare?null:{hash:source.hash,name:source.name.slice(0,1000),country:country.value,category:category.value,branch:branch.value,style:style.value,era:era.value.trim(),pattern:pattern.value.trim(),notes:notes.value.trim(),source:source.source,sourceUrl:source.source==='licensed'?url.value.trim():'',license:source.source==='licensed'?license.value.trim():'Owner verified archive',role:role.value,verified:true,model:MODEL,vector:null,updatedAt:new Date().toISOString()};
   if(r&&!validateReference(r,codes,categories)){show('Select valid labels and provide source / license for imported examples.');return}
   if(r&&refs.some(x=>x.hash===r.hash)&&!window.confirm('Replace the existing reference for this exact original?'))return;
   if(compare&&!refs.some(x=>x.role==='train'&&x.vector)){show('Add verified training references first.');return}
   lock(true);show('Loading local model and analyzing selected uniform crop…');result.replaceChildren();
   try{const vector=await model(await cropBlob());if(!active())return;
    if(compare){const m=matchReferences(vector,refs,{excludeHash:source.hash});if(!m){result.append(E('p','No eligible matching reference.'));show('Comparison complete. No files moved.');return}result.append(E('strong',displayName(m)),E('p','Similarity '+m.score.toFixed(3)+' · '+m.examples+' distinct training examples · '+(m.supported?'Stronger reference agreement':'Insufficient reference agreement')+'. Review only, not a probability or confirmed identification.'));show('Comparison complete. No files moved.')}
    else{r.vector=vector;await store.save(r);await reload();show('Verified reference saved and indexed on this device. No archive file changed.');result.append(E('strong',displayName(r)),E('p',r.role==='holdout'?'Independent validation reference; excluded from training matches.':'Training reference ready for visual matching.'))}
   }catch(e){show(String(e?.message||e))}finally{lock(false)}
  }
 }
 function renderValidation(){
  const box=section('Validation Lab','Test against separately labeled, held-out images. Exact duplicate hashes are excluded. Similarity is not calibrated confidence.');const report=E('div');box.append(B('Evaluate held-out references',()=>{
   const cases=refs.filter(x=>x.role==='holdout'&&x.vector&&x.model===MODEL);let correct=0,covered=0;report.replaceChildren();for(const r of cases){const m=matchReferences(r.vector,refs,{excludeHash:r.hash});if(m){covered++;if(m.country===r.country&&m.category===r.category)correct++}report.append(E('p',r.name+' · expected '+countryName(r.country)+' / '+r.category+' · '+(m?displayName(m)+' · similarity '+m.score.toFixed(3):'No match')))}
   report.prepend(E('strong',cases.length?correct+' correct country/service of '+cases.length+' held-out examples · '+covered+' received a suggestion. Small samples are not a global accuracy estimate.':'No independent validation examples yet.'));}),report)
 }
 function renderLibrary(){
  const box=section('Verified Reference Library','Device-local labels and uniform embeddings. Clear references without deleting the original media. Export is optional and contains private derived data.');const filter=input('Filter by country, service, branch or filename'),list=E('div');list.style.cssText='max-height:47dvh;overflow:auto;display:grid;gap:6px';
  const paint=()=>{list.replaceChildren();const q=filter.value.toLowerCase();for(const r of refs.filter(x=>!q||(displayName(x)+' '+x.name).toLowerCase().includes(q))){const d=E('div');d.style.cssText='border:1px solid #30363d;padding:9px;border-radius:8px';d.append(E('strong',displayName(r)),E('p',r.name+' · '+r.role+' · '+(r.vector?'indexed':'labels only')),E('small',r.license||''),B('Remove reference',async()=>{if(!active()||busy||!window.confirm('Remove this training reference? The original file stays untouched.'))return;try{await store.remove(r.hash);await reload();paint()}catch(e){show(String(e?.message||e))}}));list.append(d)}if(!list.children.length)list.append(E('p','No verified references.'))};filter.oninput=paint;box.append(filter,list);
  box.append(B('Export private reference backup',()=>{if(!active()||!window.confirm('Export private derived training data, including labels and filenames? Keep the file secure.'))return;const b=new Blob([JSON.stringify({schema:1,model:MODEL,references:refs},null,2)],{type:'application/json'}),u=URL.createObjectURL(b),a=E('a');a.href=u;a.download='blackcell-uniform-training-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}));paint()
 }
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();else{resetSource();stopWorker()}});
 const onPageHide=()=>{resetSource();stopWorker()};window.addEventListener('pagehide',onPageHide);
 return {async open(){if(!active()||busy)return;try{if(!dialog.open)dialog.showModal();show('Opening training library…');await reload();if(!active())return;tab='coverage';render();show(!canStart()?(blockedReason()||'Archive not ready. Refresh and reopen.'):'Training data is stored in this browser for the signed-in owner. No automatic cross-device synchronization.');if(!dialog.open)dialog.showModal()}catch(e){show(String(e?.message||e));if(!dialog.open)dialog.showModal()}},dispose(){disposed=true;resetSource();stopWorker();store.close();window.removeEventListener('pagehide',onPageHide);dialog.remove()}};
}

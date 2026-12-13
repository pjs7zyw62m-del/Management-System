const MODEL='blackcell-uniform-core-v1';
const API='https://api.blackcellcorp.com/uniform-ai/v1';
function coverage(countries,categories,refs){const counts=new Map();for(const r of refs){const key=r.country+'|'+r.category;const n=counts.get(key)||{train:0,holdout:0,indexed:0};if(r.role==='train'){n.train++;if(r.indexed)n.indexed++}else n.holdout++;counts.set(key,n)}return countries.map(([code,name])=>({code,name,services:categories.map(category=>({category,...(counts.get(code+'|'+category)||{train:0,holdout:0,indexed:0})}))}))}
/* Server-only training, reference storage and classification. Browser is a crop editor only. */
export function mountUniformServerTrainingCenter({shadow,userId,client,drive,getRecords,canStart,archiveReady=()=>true,alive,setBusy,countries,categories,countryName,branches,styles}){
 const E=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
 const B=(text,fn,primary=false)=>{const b=E('button',text);b.type='button';b.onclick=fn;if(primary)b.className='primary';return b};
 const sel=(items)=>{const x=E('select');fill(x,items);return x};
 function fill(x,items){x.replaceChildren(...items.map(([v,t])=>new Option(t,v)))}
 const field=(name,node)=>{const x=E('label');x.style.cssText='display:grid;gap:5px;min-width:0';x.append(E('small',name),node);return x};
 const input=(placeholder='')=>{const x=E('input');x.placeholder=placeholder;x.maxLength=500;return x};
 const check=(text)=>{const x=E('input');x.type='checkbox';x.style.width='auto';const label=E('label');label.style.cssText='display:flex;gap:8px;align-items:center';label.append(x,E('span',text));return {x,label}};
 const dialog=E('dialog');dialog.className='dialog';dialog.setAttribute('aria-label','Global Uniform Training Center');dialog.style.cssText='width:min(1100px,95vw);max-height:90dvh;overflow:auto;background:#0b0d10;color:#eef0f3';
 const title=E('h2','Global Training Center'),intro=E('p','BLACKCELL-owned AI · Private VPS · Verified references · Validation');intro.className='notice';
 const summary=E('p'),status=E('p');status.className='notice';status.setAttribute('role','status');
 const nav=E('div');nav.className='actions';nav.style.flexWrap='wrap';
 const content=E('div');content.style.cssText='display:grid;gap:14px';
 dialog.append(title,intro,summary,nav,status,content);shadow.append(dialog);
 const codes=countries.map(x=>x[0]);let serverStatus=null;
 let refs=[],tab='coverage',busy=false,opening=false,disposed=false,bitmap=null,source=null,crop=null,sourceEpoch=0;
 const active=()=>!disposed&&alive();
 function show(message){if(active())status.textContent=message}
 function stopWorker(){} // No model runtime or training store in this browser.
 async function api(action,data={}){
  const {data:session,error}=await client.auth.getSession();if(error||session?.session?.user?.id!==userId||!session.session.access_token)throw Error('Verify corporate access.');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
  try{const res=await fetch(API,{method:'POST',headers:{Authorization:'Bearer '+session.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,...data}),signal:controller.signal,cache:'no-store',redirect:'error'});const body=await res.json().catch(()=>null);if(!res.ok||!body?.ok)throw Error(body?.error||'Private training server unavailable (HTTP '+res.status+').');return body}finally{clearTimeout(timer)}
 }
 function lock(value){busy=value;if(!disposed)setBusy(value);for(const b of nav.querySelectorAll('button'))b.disabled=value;for(const n of content.querySelectorAll('button,input,select'))n.disabled=value}
 function resetSource(){sourceEpoch++;bitmap?.close?.();bitmap=null;source=null;crop=null}
 function section(title,subtitle){const box=E('section');box.style.cssText='padding:14px;border:1px solid #2d333b;border-radius:12px;display:grid;gap:12px;background:#111419';box.append(E('strong',title));if(subtitle){const p=E('small',subtitle);p.style.color='#a5adb7';box.append(p)}content.append(box);return box}
 async function reload(){const next=await api('status');if(next.storage!=='server'||next.version!==MODEL)throw Error('Wrong server model version. No browser fallback.');const data=await api('list');if(!Array.isArray(data.references))throw Error('Invalid server reference library.');refs=data.references;serverStatus=next;if(!active())return;summary.textContent=refs.length+' verified server references · '+refs.filter(r=>r.role==='train').length+' training · '+refs.filter(r=>r.role==='holdout').length+' validation · '+(serverStatus.model?serverStatus.model.classes+' learned classes':'Model not trained');}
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
  const country=sel([['','Select country…'],...countries]),category=sel([['','Select service…'],...categories.map(x=>[x,x])]),branch=sel([['Unassigned','Unassigned']]),style=sel([['Unclassified','Unclassified']]),era=input('e.g. 2000–2010'),pattern=input('e.g. MTP, OCP'),notes=input('Distinguishing details'),role=sel([['train','Training example'],['holdout','Independent validation example']]),url=input('https:// source page'),license=input('License or permission'),verified=check('I verified this uniform classification, and have the right to use this reference.'),pixels=check('The selected region contains uniform details only; no faces or identifying information.'),rights=check('This is non-explicit reference material.'),modelConsent=check('Send only this selected uniform crop to the private BLACKCELL training server.');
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
   if(busy||!canStart())return;if(r&&!archiveReady()){show('Private archive not ready. Refresh media catalog, or import a verified reference photo.');return;}resetSource();const epoch=sourceEpoch;sourceInfo.textContent='Loading image…';preview.style.display='none';result.replaceChildren();pixels.x.checked=rights.x.checked=verified.x.checked=false;lock(true);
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
  function cropPixels(){
   if(!crop||!bitmap||crop.w<20||crop.h<20)throw Error('Draw a rectangle around the uniform first');
   const sx=bitmap.width/preview.width,sy=bitmap.height/preview.height,c=E('canvas');c.width=c.height=96;
   const ctx=c.getContext('2d');if(!ctx)throw Error('Crop editor unavailable');ctx.drawImage(bitmap,crop.x*sx,crop.y*sy,crop.w*sx,crop.h*sy,0,0,96,96);
   const rgba=ctx.getImageData(0,0,96,96).data;let raw='';for(let i=0;i<rgba.length;i+=4)raw+=String.fromCharCode(rgba[i],rgba[i+1],rgba[i+2]);return btoa(raw)
  }
  async function save(){
   if(busy||!active()||!canStart())return;if(!source||!crop||!pixels.x.checked||!rights.x.checked||!modelConsent.x.checked){show('Choose a crop and confirm non-explicit uniform-only content and private server processing.');return}
   if(!compare&&!verified.x.checked){show('Verify the reference classification and usage rights.');return}
   const r=compare?null:{hash:source.hash,name:source.name.slice(0,1000),country:country.value,category:category.value,branch:branch.value,style:style.value,era:era.value.trim(),pattern:pattern.value.trim(),notes:notes.value.trim(),source:source.source,sourceUrl:source.source==='licensed'?url.value.trim():'',license:source.source==='licensed'?license.value.trim():'Owner verified archive',role:role.value,verified:true,uniformOnly:true,nonExplicit:true};
   if(r&&(!codes.includes(r.country)||!categories.includes(r.category)||(r.source==='licensed'&&(!/^https:\/\//.test(r.sourceUrl)||!r.license)))){show('Select valid labels and provide source / license for imported examples.');return}
   if(r&&refs.some(x=>x.hash===r.hash)){show('This original is already indexed. Remove its reference before replacing it.');return;}
   if(compare&&!serverStatus?.model){show('Train the server model in Validation Lab first.');return}
   lock(true);show('Processing uniform crop on BLACKCELL private server…');result.replaceChildren();
   try{const pixels=cropPixels();
    if(compare){const m=(await api('compare',{crop:pixels,uniformOnly:true,nonExplicit:true})).prediction;if(!active())return;result.append(E('strong',m.supported?displayName(m):'Needs review'),E('p','Closest candidate: '+displayName(m)+' · similarity '+m.score.toFixed(3)+' · margin '+m.margin.toFixed(3)+'. Heuristic match, not calibrated probability. No media moved.'));show('Server comparison complete.')}
    else{await api('add',{reference:r,crop:pixels});await reload();show('Reference saved on the private server. Retrain the model after changes. No archive file changed.');result.append(E('strong',displayName(r)),E('p',r.role==='holdout'?'Independent validation reference.':'Training reference saved.'))}
   }catch(e){show(String(e?.message||e))}finally{lock(false)}
  }
 }
 function renderValidation(){
  const box=section('Validation Lab','Train the BLACKCELL-owned model on verified server examples, then evaluate independent holdouts. Results include abstentions; no automatic sorting.');const report=E('div');box.append(B('Train server model',async()=>{if(busy||!canStart())return;lock(true);show('Training on the private server…');try{const m=(await api('train')).model;await reload();report.replaceChildren(E('strong',m.classes+' classes trained · '+m.version));show('Training complete. Independent validation is still required.')}catch(e){show(String(e?.message||e))}finally{lock(false)}},true),B('Evaluate held-out references',async()=>{if(busy||!canStart())return;lock(true);try{const r=(await api('validate')).report;report.replaceChildren(E('strong',r.total?r.correct+' exact full-label matches / '+r.total+' held-out · '+r.correctCountryService+' country/service correct · '+r.covered+' supported':'No independent validation examples yet.'));for(const d of r.details.slice(0,100))report.append(E('p',d.name+' · expected '+displayName(d.expected)+' · '+(d.prediction.supported?displayName(d.prediction):'Needs review')));show('Validation complete. This is not a global accuracy estimate.')}catch(e){show(String(e?.message||e))}finally{lock(false)}}),report)
 }
 function renderLibrary(){
  const box=section('Verified Reference Library','Server-resident verified crops and labels. Removing a reference invalidates the model without deleting archive originals.');const filter=input('Filter by country, service, branch or filename'),list=E('div');list.style.cssText='max-height:47dvh;overflow:auto;display:grid;gap:6px';
  const paint=()=>{list.replaceChildren();const q=filter.value.toLowerCase();for(const r of refs.filter(x=>!q||(displayName(x)+' '+x.name).toLowerCase().includes(q))){const d=E('div');d.style.cssText='border:1px solid #30363d;padding:9px;border-radius:8px';d.append(E('strong',displayName(r)),E('p',r.name+' · '+r.role+' · '+(r.indexed?'server indexed':'labels only')),E('small',r.license||''),B('Remove reference',async()=>{if(!active()||busy||!canStart()||!window.confirm('Remove this training reference? The original file stays untouched.'))return;lock(true);try{await api('remove',{hash:r.hash});await reload();paint()}catch(e){show(String(e?.message||e))}finally{lock(false)}}));list.append(d)}if(!list.children.length)list.append(E('p','No verified references.'))};filter.oninput=paint;box.append(filter,list);
  paint()
 }
 dialog.addEventListener('cancel',e=>{if(busy||opening)e.preventDefault();else{resetSource();stopWorker()}});
 const onPageHide=()=>{resetSource();stopWorker()};window.addEventListener('pagehide',onPageHide);
 const controller={async open(){if(!active()||busy||opening)return;opening=true;serverStatus=null;refs=[];content.replaceChildren();summary.textContent='Checking private server…';try{if(!dialog.open)dialog.showModal();show('Verifying your live owner session…');for(const b of nav.querySelectorAll('button'))b.disabled=true;await reload();if(!active()||!dialog.open)return;tab='coverage';render();show('LIVE OWNER SESSION VERIFIED · SERVER STORAGE CONNECTED · No browser fallback.')}catch(e){if(active()){summary.textContent='Private server connection not verified';show(String(e?.message||e));content.replaceChildren(B('Retry server connection',()=>void controller.open(),true));}}finally{opening=false;for(const b of nav.querySelectorAll('button'))b.disabled=!serverStatus&&b.textContent!=='Close';}},dispose(){disposed=true;resetSource();stopWorker();window.removeEventListener('pagehide',onPageHide);dialog.remove()}};return controller;
}

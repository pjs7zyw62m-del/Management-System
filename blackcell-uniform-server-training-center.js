const MODEL='blackcell-uniform-core-v1';
export const ANNOTATION_BUILD='3.0.4+20261214-unsortedreferences';
export function eligibleArchiveReference(record,compare,categories){
 if(!record||record.adult||!record.hash||typeof record.type!=='string'||!(/^(image|video)\//.test(record.type)))return false;
 return compare?!!record.inbox:!!record.inbox||record.country==='ZZ'||categories.includes(record.category);
}
export function referenceSourceStates(refs){
 const states=new Map();
 for(const r of refs){
  const hash=r.originalHash||r.hash;
  if(!hash)continue;
  const state=r.role==='holdout'?'validation':r.role==='train'?'trained':'used';
  const prior=states.get(hash);
  states.set(hash,prior&&prior!==state?'used':state);
 }
 return states;
}
export function referenceSourceMatches(states,hash,filter){
 const state=states.get(hash)||'unused';
 return filter==='all'||state===filter;
}
export function annotationCapabilities(status){
 const connected=status?.storage==='server'&&status?.version===MODEL;
 const grouped=connected&&status.groupedReferences===true;
 return {build:ANNOTATION_BUILD,regionLimit:MAX_ANNOTATION_REGIONS,server:connected?'Connected · '+status.version:'Not verified',grouped:grouped?'Enabled':connected?'Server upgrade required':'Not verified'};
}
export const MAX_REFERENCE_REGIONS=4;
export const MAX_ANNOTATION_REGIONS=24;
// V1 accepts exactly one 96x96 RGB payload per original. Pack only explicitly selected
// rectangles into deterministic horizontal bands; never sample the gaps between rectangles.
export function referenceRegionLayout(regions,width,height){
 if(!Array.isArray(regions)||regions.length<1||regions.length>MAX_REFERENCE_REGIONS||!Number.isFinite(width)||!Number.isFinite(height))throw Error('Select one to four uniform regions');
 const sorted=regions.map(r=>{if(!r||!['x','y','w','h'].every(k=>Number.isFinite(r[k]))||r.x<0||r.y<0||r.w<20||r.h<20||r.x+r.w>width+1e-6||r.y+r.h>height+1e-6)throw Error('Invalid uniform region');return {...r}}).sort((a,b)=>a.y-b.y||a.x-b.x||a.h-b.h||a.w-b.w);
 return sorted.map((r,i)=>({...r,dx:0,dy:Math.floor(i*96/sorted.length),dw:96,dh:Math.floor((i+1)*96/sorted.length)-Math.floor(i*96/sorted.length)}));
}
// Core V1 supports one classification per original. Never flatten conflicting region labels.
export function uniformRegionLabelsAgree(regions){
 const keys=['country','category','branch','style','era','pattern','notes'];
 if(!Array.isArray(regions)||!regions.length||regions.some(r=>!r?.label?.country||!r?.label?.category))return false;
 return regions.every(r=>keys.every(k=>String(r.label[k]??'').trim()===String(regions[0].label[k]??'').trim()));
}
export function groupUniformRegions(regions){
 const keys=['country','category','branch','style','era','pattern'], groups=new Map();
 for(const r of regions){
  if(!r.label?.country||!r.label?.category)throw Error('Classify every numbered region before saving.');
  const label=Object.fromEntries(keys.map(k=>[k,String(r.label[k]??'').trim()]));
  const key=JSON.stringify(keys.map(k=>label[k]));
  if(!groups.has(key))groups.set(key,{label,regions:[],notes:new Set()});
  const g=groups.get(key);g.regions.push(r);if(r.label.notes?.trim())g.notes.add(r.label.notes.trim());
 }
 return [...groups.values()].map(g=>({label:{...g.label,notes:[...g.notes].join('; ').slice(0,1000)},regions:g.regions}));
}
export function groupedRegionLayout(regions,width,height){
 if(!Array.isArray(regions)||!regions.length||regions.length>MAX_ANNOTATION_REGIONS)throw Error('Invalid group size');
 if(regions.length<=MAX_REFERENCE_REGIONS)return referenceRegionLayout(regions,width,height);
 const sorted=[...regions].sort((a,b)=>a.y-b.y||a.x-b.x||a.h-b.h||a.w-b.w);
 const cols=Math.ceil(Math.sqrt(sorted.length)),rows=Math.ceil(sorted.length/cols);
 return sorted.map((r,i)=>{
  referenceRegionLayout([r],width,height);
  const x=i%cols,y=Math.floor(i/cols);
  return {...r,dx:Math.floor(x*96/cols),dy:Math.floor(y*96/rows),dw:Math.floor((x+1)*96/cols)-Math.floor(x*96/cols),dh:Math.floor((y+1)*96/rows)-Math.floor(y*96/rows)};
 });
}
const API='https://api.blackcellcorp.com/uniform-ai/v1';
function coverage(countries,categories,refs){const counts=new Map();for(const r of refs){const key=r.country+'|'+r.category;const n=counts.get(key)||{train:0,holdout:0,indexed:0};if(r.role==='train'){n.train++;if(r.indexed)n.indexed++}else n.holdout++;counts.set(key,n)}return countries.map(([code,name])=>({code,name,services:categories.map(category=>({category,...(counts.get(code+'|'+category)||{train:0,holdout:0,indexed:0})}))}))}
/* Server-only training, reference storage and classification. Browser is a crop editor only. */
export function trainingReadiness(refs){
 const groups=new Map(),holdouts=new Set(refs.filter(r=>r.role==='holdout').map(r=>r.originalHash||r.hash));
 for(const r of refs){if(r.role!=='train'||holdouts.has(r.originalHash||r.hash))continue;
  const fields=['country','category','branch','style','era','pattern'].map(k=>r[k]||''), key=JSON.stringify(fields);
  if(!groups.has(key))groups.set(key,{fields,originals:new Set()});groups.get(key).originals.add(r.originalHash||r.hash);
 }
 return [...groups.values()].map(g=>({fields:g.fields,count:g.originals.size})).sort((a,b)=>b.count-a.count||a.fields.join(' / ').localeCompare(b.fields.join(' / ')));
}
export function mountUniformServerTrainingCenter({shadow,userId,client,drive,getRecords,canStart,canTrain=canStart,archiveReady=()=>true,alive,setBusy,countries,categories,countryName,branches,styles,embeddedHost=null}){
 const E=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
 const B=(text,fn,primary=false)=>{const b=E('button',text);b.type='button';b.onclick=fn;if(primary)b.className='primary';return b};
 const sel=(items)=>{const x=E('select');fill(x,items);return x};
 function fill(x,items){x.replaceChildren(...items.map(([v,t])=>new Option(t,v)))}
 const field=(name,node)=>{const x=E('label');x.style.cssText='display:grid;gap:5px;min-width:0';x.append(E('small',name),node);return x};
 const input=(placeholder='')=>{const x=E('input');x.placeholder=placeholder;x.maxLength=500;return x};
 const check=(text)=>{const x=E('input');x.type='checkbox';x.style.width='auto';const label=E('label');label.style.cssText='display:flex;gap:8px;align-items:center';label.append(x,E('span',text));return {x,label}};
 const dialog=E(embeddedHost?'section':'dialog');dialog.className=embeddedHost?'vostek-embedded bc-training-workspace':'dialog bc-training-workspace';if(embeddedHost){dialog.hidden=true;dialog.style.cssText='height:100%;width:100%;min-height:0;overflow:hidden'}const isOpen=()=>embeddedHost?!dialog.hidden:dialog.open;dialog.setAttribute('aria-label','BLACKCELL CORPORATION Global Training Center');
 const title=E('h2','AI Training & Validation'),intro=E('p','BLACKCELL-owned AI · Private VPS · Verified references · Validation');intro.className='notice';
 const summary=E('p'),status=E('p');status.className='notice';status.setAttribute('role','status');
 const nav=E('div');nav.className='actions';nav.style.flexWrap='wrap';
 const content=E('div');content.style.cssText='display:grid;gap:14px';
 const css=E('style',"\n.dialog.bc-training-workspace{width:min(1500px,96vw)!important;max-width:96vw!important;height:min(940px,94dvh);max-height:94dvh!important;padding:0!important;overflow:hidden!important;background:#090a0c!important;border:1px solid #383b43!important;color:#f3f4f6!important;border-radius:16px!important;box-shadow:0 30px 110px #000d}\n.bc-training-workspace *{box-sizing:border-box}.bc-training-layout{height:100%;display:grid;grid-template-columns:210px minmax(0,1fr);min-height:0}.bc-training-nav{background:#111318;border-right:1px solid #2b2e36;padding:22px 13px;display:flex;flex-direction:column;gap:18px;overflow:auto;min-height:0}.bc-training-brand{display:flex;align-items:center;gap:10px;padding:0 4px 18px;border-bottom:1px solid #292c34}.bc-training-emblem{display:grid;place-items:center;width:36px;height:40px;flex:none;border-radius:8px;background:#351d25;border:1px solid #b14b5e;color:#f28b9d;font-size:20px;font-weight:750}.bc-training-brand strong{display:block;font-size:11px;letter-spacing:.09em;line-height:1.45}.bc-training-brand small,.bc-training-muted{color:#959ba7;font-size:11px;line-height:1.5}.bc-training-nav .actions{display:grid!important;gap:6px;margin:0!important;justify-content:stretch!important}.bc-training-nav button{text-align:left;background:transparent!important;border:1px solid transparent!important;min-height:42px;padding:10px 12px!important;color:#cbd0d9!important}.bc-training-nav button[aria-current=page]{background:#321e26!important;border-color:#663443!important;color:#fff!important;box-shadow:inset 3px 0 #e45b73}.bc-training-nav button:hover:not(:disabled){background:#25272d!important}.bc-training-sidecard{margin-top:auto;display:grid;gap:8px;padding:13px;border:1px solid #30333b;border-radius:10px;background:#191b21}.bc-training-sidecard strong{font-size:11px;letter-spacing:.08em;color:#b2b8c4}.bc-training-main{min-width:0;min-height:0;overflow:auto;scrollbar-width:thin;padding:24px;display:flex;flex-direction:column;gap:17px}.bc-training-header{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}.bc-training-header h2{font-size:clamp(22px,3vw,34px);letter-spacing:-.045em;margin:4px 0 4px!important}.bc-training-kicker{font-size:10px;color:#a2a8b3;letter-spacing:.16em;font-weight:650}.bc-training-header p{font-size:12px;color:#a2a8b3;margin:0!important}.bc-training-pill{display:inline-flex;align-items:center;gap:7px;background:#21242a;border:1px solid #383d45;border-radius:20px;padding:8px 12px;color:#c9ced7;font-size:11px;font-weight:650}.bc-training-pill[data-state=online]{color:#9ce1bf;background:#14261e;border-color:#3a6650}.bc-training-pill[data-state=error]{color:#ffc0c3;background:#351c24;border-color:#703743}.bc-training-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.bc-training-metric{min-width:0;display:grid;gap:7px;padding:15px;background:linear-gradient(145deg,#1a1c21,#111216);border:1px solid #30323b;border-radius:10px}.bc-training-metric small{font-size:11px;color:#a3aab5}.bc-training-metric strong{font-size:clamp(20px,2.8vw,30px);line-height:1.15;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.bc-training-workspace .bc-training-status{margin:0!important;padding:11px 13px;border:1px solid #32363e;border-radius:8px;background:#17191e;font-size:12px;color:#d4d9e1;overflow-wrap:anywhere}.bc-training-content{min-width:0;display:grid;gap:12px}.bc-training-section{min-width:0;padding:18px!important;border:1px solid #30333b!important;border-radius:12px!important;background:#111317!important;display:grid;gap:13px}.bc-training-section>strong{font-size:17px;letter-spacing:-.02em}.bc-training-section>small{font-size:12px;line-height:1.5}.bc-training-workspace label{margin:0!important;min-width:0}.bc-training-workspace input:not([type=checkbox]),.bc-training-workspace select{width:100%;min-width:0;min-height:38px;background:#0a0c0f!important;border:1px solid #343843!important;border-radius:7px;padding:8px 10px;color:#e6e9ef!important;font-size:13px}.bc-training-workspace input[type=checkbox]{accent-color:#c64560;flex:none}.bc-training-workspace button{min-height:38px;font-size:12px}.bc-training-workspace button.primary{background:#a32d47!important;border-color:#ca4e66!important;color:white!important}.bc-training-coverage-tools{display:grid;grid-template-columns:2fr 1fr;gap:10px}.bc-training-countries{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));align-items:start;gap:9px}.bc-training-country{min-width:0;border:1px solid #30343d;border-radius:9px;background:#191b20;padding:12px}.bc-training-country[data-started=true]{border-color:#365c49}.bc-training-country summary{cursor:pointer;list-style:none;display:grid;gap:8px}.bc-training-country summary::-webkit-details-marker{display:none}.bc-training-country-title{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:650}.bc-training-country-flag{font-size:19px;flex:none}.bc-training-country-meta{font-size:11px;color:#9da5b2}.bc-training-country[data-started=true] .bc-training-country-meta{color:#95d8b5}.bc-training-country details{min-width:0}.bc-training-country .bc-training-service{font-size:11px;color:#a8b0bc;padding-top:7px;border-top:1px solid #292d35;margin-top:7px;line-height:1.5}.bc-training-editor{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:16px;align-items:start}.bc-training-imagepane,.bc-training-formpane{min-width:0;display:grid;gap:12px;padding:14px;border:1px solid #2c3038;border-radius:10px;background:#0d0f13}.bc-training-stage{min-height:180px;display:grid;place-items:center;border:1px dashed #3b404a;border-radius:8px;background:#080a0d;padding:10px;overflow:hidden}.bc-training-stage canvas{max-width:100%;max-height:54dvh!important}.bc-training-controls{display:flex;flex-wrap:wrap;gap:8px}.bc-training-controls .primary{flex:1}.bc-training-result{padding:10px;border-radius:8px;background:#181b21;overflow-wrap:anywhere}.bc-training-result:empty{display:none}.bc-training-guide{border:1px solid #3b3c44;background:#1b1b20;padding:13px;border-radius:9px;display:grid;gap:9px}.bc-training-guide p{margin:0;color:#b2b7c1;font-size:12px;line-height:1.5}.bc-training-library{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;align-items:start}.bc-training-library article{min-width:0;padding:14px;border-radius:9px;border:1px solid #30343b;background:#191b21;display:grid;gap:8px;overflow-wrap:anywhere}.bc-training-library article p{margin:0;color:#b5bac4;font-size:12px}.bc-training-library article small{color:#929aa8;font-size:11px}\n@media(max-width:1000px){.bc-training-layout{grid-template-columns:175px minmax(0,1fr)}.bc-training-main{padding:16px}.bc-training-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.bc-training-editor{grid-template-columns:1fr}.bc-training-nav{padding:16px 9px}}\n@media(max-width:680px){.dialog.bc-training-workspace{width:98vw!important;max-width:98vw!important;height:94dvh;border-radius:11px!important}.bc-training-layout{display:flex;flex-direction:column}.bc-training-nav{flex:none;border-right:0;border-bottom:1px solid #2b2e36;padding:9px;gap:9px;overflow:visible}.bc-training-brand{padding:0;border:0}.bc-training-nav .actions{display:flex!important;flex-wrap:nowrap!important;overflow-x:auto;justify-content:flex-start!important;gap:4px}.bc-training-nav button{white-space:nowrap;min-height:36px;padding:7px 10px!important;font-size:11px}.bc-training-sidecard{display:none}.bc-training-main{flex:1;padding:11px;gap:12px}.bc-training-metric{padding:10px}.bc-training-coverage-tools{grid-template-columns:1fr}.bc-training-countries{grid-template-columns:repeat(2,minmax(0,1fr))}.bc-training-country{padding:9px}.bc-training-country-title{overflow-wrap:anywhere}.bc-training-section{padding:12px!important}.bc-training-editor{gap:9px}}\n");dialog.append(css);
 const layout=E('div');layout.className='bc-training-layout';
 const sidebar=E('aside');sidebar.className='bc-training-nav';
 const brand=E('div');brand.className='bc-training-brand';const emblem=E('span','B');emblem.className='bc-training-emblem';emblem.setAttribute('aria-hidden','true');const words=E('div');words.append(E('strong','BLACKCELL CORPORATION'),E('small','UNIFORM INTELLIGENCE'));brand.append(emblem,words);
 const side=E('div');side.className='bc-training-sidecard';side.append(E('strong','PRIVATE AI CORE'),E('small','Server-side training'),E('small','Core V1 · CPU classifier'),E('small','No browser model fallback'));
 if(!embeddedHost)sidebar.append(brand);sidebar.append(nav,side);
 const main=E('main');main.className='bc-training-main';const header=E('header');header.className='bc-training-header';const head=E('div');const kicker=E('div','BLACKCELL AI / TRAINING WORKSPACE');kicker.className='bc-training-kicker';head.append(kicker,title,intro);const pill=E('span','Checking server');pill.className='bc-training-pill';pill.dataset.state='pending';const buildPanel=E('div');buildPanel.style.cssText='display:grid;gap:5px;justify-items:end;text-align:right;max-width:100%;font-size:11px';const buildLabel=E('strong','Annotation Studio · '+ANNOTATION_BUILD);const capacityLabel=E('small');const branchLabel=E('small');const uniformLabel=E('small');const serverLabel=E('small');const checkBuild=B('Check server capability',async()=>{if(busy||opening||!active())return;lock(true);try{await reload();show('Server capabilities verified. Current selections preserved.')}catch(e){show(String(e?.message||e))}finally{lock(false)}});buildPanel.append(buildLabel,pill,capacityLabel,branchLabel,uniformLabel,serverLabel,checkBuild);header.append(head,buildPanel);
 const metrics=E('div');metrics.className='bc-training-metrics';const values=[];for(const name of ['Verified references','Training examples','Validation examples','Learned classes']){const card=E('div');card.className='bc-training-metric';const value=E('strong','—');card.append(E('small',name),value);values.push(value);metrics.append(card)}
 summary.className='bc-training-muted';summary.style.margin='0';status.className='bc-training-status';content.className='bc-training-content';content.style.cssText='';
 main.append(header,metrics,summary,status,content);layout.append(sidebar,main);dialog.append(layout);(embeddedHost||shadow).append(dialog);
 const codes=countries.map(x=>x[0]);let serverStatus=null;
 let refs=[],tab='coverage',busy=false,opening=false,disposed=false,bitmap=null,source=null,crops=[],sourceEpoch=0;
 function paintCapabilities(){const c=annotationCapabilities(serverStatus);capacityLabel.textContent='Annotation capacity: '+c.regionLimit+' regions';branchLabel.textContent='Multi-branch saving: '+c.grouped;uniformLabel.textContent='Multi-uniform saving: '+c.grouped;serverLabel.textContent='Training server: '+c.server;checkBuild.disabled=busy||opening;}
 paintCapabilities();
 const active=()=>!disposed&&alive();
 function show(message){if(active())status.textContent=message}
 function stopWorker(){} // No model runtime or training store in this browser.
 async function api(action,data={},endpoint=API){
  const {data:session,error}=await client.auth.getSession();if(error||session?.session?.user?.id!==userId||!session.session.access_token)throw Error('Verify corporate access.');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
  try{const res=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+session.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,...data}),signal:controller.signal,cache:'no-store',redirect:'error'});const body=await res.json().catch(()=>null);if(!res.ok||!body?.ok)throw Error(body?.error||'Private training server unavailable (HTTP '+res.status+').');return body}finally{clearTimeout(timer)}
 }
 function lock(value){busy=value;paintCapabilities();if(!disposed)setBusy(value);for(const b of nav.querySelectorAll('button'))b.disabled=value;for(const n of content.querySelectorAll('button,input,select'))n.disabled=value}
 let refreshReferencePicker=()=>{};
 function resetSource(){sourceEpoch++;bitmap?.close?.();bitmap=null;source=null;crops=[]}
 function section(title,subtitle){const box=E('section');box.className='bc-training-section';box.append(E('strong',title));if(subtitle){const p=E('small',subtitle);p.style.color='#a5adb7';box.append(p)}content.append(box);return box}
 async function reload(){serverStatus=null;paintCapabilities();pill.textContent='Checking server';pill.dataset.state='pending';try{const next=await api('status');if(next.storage!=='server'||next.version!==MODEL)throw Error('Wrong server model version. No browser fallback.');const data=await api('list');if(!Array.isArray(data.references))throw Error('Invalid server reference library.');refs=data.references;serverStatus=next;if(!active())return;refreshReferencePicker();const counts=[refs.length,refs.filter(r=>r.role==='train').length,refs.filter(r=>r.role==='holdout').length,serverStatus.model?.classes??0];counts.forEach((v,i)=>values[i].textContent=String(v));pill.textContent='● Server connected';pill.dataset.state='online';summary.textContent=(serverStatus.model?'Model trained · independent validation required':'Model not trained')+' · '+new Set(refs.map(r=>r.country)).size+' countries with references';paintCapabilities();}catch(e){serverStatus=null;if(active()){refreshReferencePicker();pill.textContent='Connection unverified';pill.dataset.state='error';paintCapabilities()}throw e}}
 function displayName(r){return [countryName(r.country),r.category,r.branch,r.style,r.era,r.pattern].filter(x=>x&&x!=='Unassigned'&&x!=='Unclassified').join(' / ')}
 const buttons=[['coverage','Global Coverage'],['reference','Add Reference'],['compare','Compare Unknown'],['validation','Validation Lab'],['library','Reference Library']];
 for(const [id,name] of buttons){const b=B(name,()=>{if(busy||!serverStatus)return;resetSource();tab=id;render();main.scrollTop=0});b.dataset.tab=id;nav.append(b)}
 if(!embeddedHost)nav.append(B('Close',()=>{if(!busy){resetSource();stopWorker();dialog.close()}}));
 function render(){if(!active())return;refreshReferencePicker=()=>{};for(const b of nav.querySelectorAll('[data-tab]')){if(b.dataset.tab===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}content.replaceChildren();if(tab==='coverage')renderCoverage();else if(tab==='reference'||tab==='compare')renderEditor(tab==='compare');else if(tab==='validation')renderValidation();else renderLibrary()}
 function renderCoverage(){
  if(!refs.length){const guide=section('Begin your private training library','No examples have been saved yet. Add verified uniform-only crops, then train and validate the model.');const note=E('p','Core V1 requires at least two distinct classes with three training examples each. Independent validation images are separate.');const go=B('Add first reference',()=>{tab='reference';render();main.scrollTop=0},true);const panel=E('div');panel.className='bc-training-guide';panel.append(note,go);guide.append(panel)}
  const box=section('Worldwide coverage','Actual reference coverage by country and service. Empty countries have no verified training examples.');
  const data=coverage(countries,categories,refs),search=input('Search country or territory'),list=E('div');list.className='bc-training-countries';
  const filter=sel([['all','All countries'],['empty','No references'],['started','Has references']]);const tools=E('div');tools.className='bc-training-coverage-tools';tools.append(search,filter);box.append(tools,list);
  const flag=code=>/^[A-Z]{2}$/.test(code)?String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt(0))):'◈';
  const paint=()=>{list.replaceChildren();const q=search.value.trim().toLowerCase();for(const c of data){const count=c.services.reduce((n,s)=>n+s.train+s.holdout,0);if(q&&!c.name.toLowerCase().includes(q)&&c.code.toLowerCase()!==q)continue;if(filter.value==='empty'&&count||filter.value==='started'&&!count)continue;const d=E('details');d.className='bc-training-country';d.dataset.started=String(count>0);const head=E('summary'),name=E('div');name.className='bc-training-country-title';const icon=E('span',flag(c.code));icon.className='bc-training-country-flag';icon.setAttribute('aria-hidden','true');name.append(icon,E('span',c.name));const meta=E('small',count?count+' verified references':'Not yet trained');meta.className='bc-training-country-meta';head.append(name,meta);d.append(head);for(const service of c.services){const x=E('div',service.category+' · '+service.train+' train / '+service.holdout+' validation');x.className='bc-training-service';d.append(x)}list.append(d)}if(!list.children.length)list.append(E('p','No countries match.'))};search.oninput=paint;filter.onchange=paint;paint()
 }
 async function hashBlob(b){const h=await crypto.subtle.digest('SHA-256',await b.arrayBuffer());return Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,'0')).join('')}
 function renderEditor(compare){
  const box=section(compare?'Compare an unknown uniform':'Teach a verified uniform','Choose a photo or existing video still. Draw up to 24 separate rectangles for training, or four for comparison around garment fabric, cut or pattern. Exclude faces, identifying details, exposed skin and background. Select each numbered region to edit its own labels. Regions with identical labels are grouped; different branches, countries and uniform styles are saved independently when the private server supports grouped references.'); 
  const picker=sel([['','Choose from your private archive…']]),file=E('input');file.type='file';file.accept='image/jpeg,image/png,image/webp,image/avif';
  const sourceInfo=E('small','No image loaded'),preview=E('canvas');preview.width=1;preview.height=1;preview.style.cssText='width:auto;height:auto;max-width:100%;max-height:45dvh;margin:auto;object-fit:fill;background:#08090b;border:1px solid #30363d;touch-action:none;display:none';
  const country=sel([['','Select country…'],...countries]),category=sel([['','Select service…'],...categories.map(x=>[x,x])]),branch=sel([['Unassigned','Unassigned']]),style=sel([['Unclassified','Unclassified']]),era=input('e.g. 2000–2010'),pattern=input('e.g. MTP, OCP'),notes=input('Distinguishing details'),role=sel([['train','Training example'],['holdout','Independent validation example']]),url=input('https:// source page'),license=input('License or permission'),verified=check('I verified the classification of every selected region, and have the right to use this reference.'),pixels=check('Every selected region contains uniform details only; no faces or identifying information.'),rights=check('This is non-explicit reference material.'),modelConsent=check('Send only the selected uniform regions to the private BLACKCELL training server, grouped by classification.');
  const labels=E('div');labels.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px';
  const sync=()=>{fill(branch,[['Unassigned','Unassigned'],...(country.value&&category.value?branches(country.value,category.value).filter(b=>b!=='Unassigned').map(b=>[b,b]):[])]);fill(style,[['Unclassified','Unclassified'],...(styles[category.value]||[]).map(s=>[s,s])])};country.onchange=category.onchange=sync;
  labels.append(field('Country / territory',country),field('Service',category),field('Branch',branch),field('Uniform style',style),field('Era / date range',era),field('Camouflage / pattern',pattern),field('Reference use',role),field('Notes',notes),field('External source (required for imported references)',url),field('License / permission',license));
  const includeClassified=check('Include already classified archive photos');
  const eligible=r=>eligibleArchiveReference(r,compare,categories)||(compare&&includeClassified.x.checked&&eligibleArchiveReference(r,false,categories));
  let records=getRecords().filter(eligible);
  const referenceFilter=sel([['unused','Unused references'],['trained','Already used for training'],['validation','Validation references'],['all','All references']]);
  const referenceCount=E('small');referenceCount.setAttribute('role','status');
  function paintReferencePicker(){
   const prior=picker.value,states=referenceSourceStates(refs);
   records=getRecords().filter(eligible);
   const visible=compare?records:serverStatus?records.filter(r=>referenceSourceMatches(states,r.hash,referenceFilter.value)):[];
   const names={unused:'Unused',trained:'Training',validation:'Validation',used:'Used / review'};
   fill(picker,[['',visible.length?'Choose from your private archive…':'No matching archive references'],...visible.map(r=>[r.id,r.name+' · '+(r.inbox||r.country==='ZZ'?'Unsorted':countryName(r.country)+' / '+r.category)+(r.type.startsWith('video/')?' · still':'')+(compare?'':' · '+names[states.get(r.hash)||'unused'])])]);
   if(visible.some(r=>r.id===prior))picker.value=prior;
   referenceCount.textContent=serverStatus?visible.length+' of '+records.length+' eligible archive items · server reference status. Changing filters does not clear the loaded image or selected regions.':'Reference status unavailable — reconnect to the private server.';
  }
  referenceFilter.onchange=includeClassified.x.onchange=()=>{if(!busy)paintReferencePicker()};
  refreshReferencePicker=()=>{if(!compare&&picker.isConnected)paintReferencePicker()};
  paintReferencePicker();
  const editor=E('div');editor.className='bc-training-editor';const imagepane=E('div');imagepane.className='bc-training-imagepane';const formpane=E('div');formpane.className='bc-training-formpane';const stage=E('div');stage.className='bc-training-stage';const placeholder=E('small','Choose a reference photo to begin selecting garment regions.');placeholder.className='bc-training-muted';stage.append(placeholder,preview);imagepane.append(E('strong','01 / Reference image'));if(!compare)imagepane.append(field('Reference status',referenceFilter),referenceCount);else imagepane.append(includeClassified.label);imagepane.append(field('Private archive',picker),field('Or import a non-explicit reference photo',file),sourceInfo,stage);formpane.append(E('strong',compare?'02 / Review crop':'02 / Verify classification'));const regionHeading=E('strong','Select a region to edit');const regionButtons=E('div');regionButtons.style.cssText='display:flex;flex-wrap:wrap;gap:6px';if(!compare)formpane.append(regionHeading,regionButtons,labels,verified.label);const fullPhotoConsent=check('Allow a reduced, non-explicit full-photo preview to be processed privately on the BLACKCELL server for person detection only.');if(compare)formpane.append(fullPhotoConsent.label);formpane.append(pixels.label,rights.label,modelConsent.label);editor.append(imagepane,formpane);box.append(editor);
  const action=B(compare?'Compare selected regions':'Save verified reference & index',()=>void save(),true),clear=B('Clear all regions',()=>{if(busy)return;crops=[];activeRegion=-1;draft=null;start=null;invalidate();paint()}),undo=B('Undo last region',()=>{if(busy)return;crops.pop();if(activeRegion>=crops.length){activeRegion=-1;if(crops.length)selectRegion(crops.length-1)}invalidate();paint()});
  const regionLimit=compare?MAX_REFERENCE_REGIONS:MAX_ANNOTATION_REGIONS;
  const selectionInfo=E('small','0 / '+regionLimit+' regions selected');selectionInfo.setAttribute('role','status');const composite=E('canvas');composite.width=composite.height=96;composite.style.cssText='width:96px;height:96px;background:#090a0c;border:1px solid #3a4048;display:none';const selectionBox=E('div');selectionBox.style.cssText='display:grid;gap:8px;padding:10px;border:1px solid #30343b;border-radius:8px';selectionBox.append(E('strong','Selected garment regions'),selectionInfo,E('small','Draw again to add a region. Click a numbered region to edit or remove it. A composite preview appears only for up to four matching regions; mixed labels are never combined. Save groups independently when server support is online.'),composite);imagepane.append(selectionBox);
  const remove=B('Remove selected region',()=>{if(busy||activeRegion<0||!crops[activeRegion])return;const i=activeRegion;crops.splice(i,1);activeRegion=-1;if(crops.length)selectRegion(Math.min(i,crops.length-1));invalidate();paint()});
  const controls=E('div');controls.className='bc-training-controls';controls.append(undo,clear);if(!compare)controls.append(remove);controls.append(action);if(compare)controls.append(B('Auto-detect uniform regions',()=>void autoDetect()),B('Ask Gunner · separate regions',()=>void save(true)));formpane.append(controls);const feedback=E('p');feedback.className='bc-training-result';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');feedback.setAttribute('aria-atomic','true');const result=E('div');result.className='bc-training-result';formpane.append(feedback,result);
  function editorStatus(message){if(active()){feedback.textContent=message;show(message)}}
  async function autoDetect(){
   if(!active()||busy||!canStart()||!compare||!bitmap||!source||start){editorStatus('Choose a photograph and finish any active selection first.');return}
   if(!fullPhotoConsent.x.checked||!rights.x.checked){editorStatus('Confirm private full-photo processing and non-explicit material first.');return}
   const epoch=sourceEpoch;lock(true);editorStatus('Detecting people on the private BLACKCELL server…');
   try{
    const c=E('canvas'),scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);
    let blob=null;for(const quality of [.8,.6,.4]){blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=112000)break}
    if(!blob||blob.size>112000)throw Error('Cannot fit preview within the private request limit.');
    const bytes=new Uint8Array(await blob.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    const response=await api('uniform_detect',{image:btoa(raw),nonExplicit:true,fullPhotoConsent:true},'https://api.blackcellcorp.com/gunner-local/v1');
    if(!active()||epoch!==sourceEpoch)return;
    if(!Array.isArray(response.regions)||response.regions.length>4||response.reviewRequired!==true)throw Error('Invalid detector response.');
    const proposed=response.regions.map(r=>{if(![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.x<0||r.y<0||r.w<=0||r.h<=0||r.x+r.w>1.00001||r.y+r.h>1.00001)throw Error('Invalid region coordinates.');return {x:r.x*preview.width,y:r.y*preview.height,w:r.w*preview.width,h:r.h*preview.height}});
    if(!proposed.length){editorStatus('No reliable person regions detected. Existing selections preserved; draw a garment region manually or try another photo.');return}
    crops=proposed;activeRegion=-1;invalidate();paint();
    editorStatus('Proposed '+crops.length+' independent torso regions. Review each crop, remove incorrect regions and confirm garment-only processing before Ask Gunner. Detection does not confirm military affiliation.');
   }catch(e){editorStatus(String(e?.message||e))}finally{fullPhotoConsent.x.checked=false;lock(false)}
  }
  let start=null,draft=null,pointer=null,activeRegion=-1,activeScanId=null;
  const regionColors=['#ff5268','#60a5fa','#4ade80','#e5c589','#c084fc','#22d3ee','#fb923c','#f472b6'];
  const colorFor=i=>regionColors[i%regionColors.length];
  const labelFields={country,category,branch,style,era,pattern,notes};
  const readLabel=()=>Object.fromEntries(Object.entries(labelFields).map(([k,v])=>[k,v.value]));
  function writeLabel(label){
   country.value=label.country||'';category.value=label.category||'';sync();
   branch.value=label.branch||'Unassigned';style.value=label.style||'Unclassified';
   era.value=label.era||'';pattern.value=label.pattern||'';notes.value=label.notes||'';
  }
  function updateRegion(){if(compare||activeRegion<0||!crops[activeRegion])return;crops[activeRegion].label=readLabel();verified.x.checked=false;result.replaceChildren();paint()}
  for(const key of Object.keys(labelFields)){const field=labelFields[key];field.onchange=()=>{if(key==='country'||key==='category')sync();updateRegion()};if(field.tagName==='INPUT')field.oninput=updateRegion}
  function selectRegion(i){if(compare||!crops[i])return;if(activeRegion>=0&&crops[activeRegion])crops[activeRegion].label=readLabel();activeRegion=i;writeLabel(crops[i].label);paint()}
  function paintRegionButtons(){
   if(compare)return;
   regionHeading.textContent=activeRegion<0?'Draw a region to begin classification':'Editing region '+(activeRegion+1);
   regionButtons.replaceChildren(...crops.map((r,i)=>{const b=B((i+1)+' · '+[r.label?.country,r.label?.branch,r.label?.style].filter(Boolean).join(' / '),()=>selectRegion(i));b.style.borderColor=colorFor(i);b.style.color=colorFor(i);b.setAttribute('aria-pressed',String(i===activeRegion));b.disabled=busy;return b}));
  }
  function invalidate(){pixels.x.checked=false;modelConsent.x.checked=false;verified.x.checked=false;feedback.textContent='';result.replaceChildren()}
  function paint(){
   paintRegionButtons();
   const compatible=compare||uniformRegionLabelsAgree(crops);
   selectionInfo.textContent=crops.length+' / '+regionLimit+' regions selected'+(crops.length===regionLimit?' · maximum reached':'')+(!compare&&crops.length&&(!compatible||crops.length>MAX_REFERENCE_REGIONS)&&!serverStatus?.groupedReferences?' · requires multi-region server support':'');
   const showComposite=bitmap&&crops.length&&crops.length<=MAX_REFERENCE_REGIONS&&compatible;
   composite.style.display=showComposite?'block':'none';
   if(!bitmap)return;const ctx=preview.getContext('2d');ctx.clearRect(0,0,preview.width,preview.height);ctx.drawImage(bitmap,0,0,preview.width,preview.height);
   crops.forEach((r,i)=>{ctx.strokeStyle=colorFor(i);ctx.lineWidth=i===activeRegion?5:3;ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.fillStyle=colorFor(i);ctx.fillRect(r.x,r.y,26,20);ctx.fillStyle='#fff';ctx.font='bold 14px system-ui';ctx.fillText(String(i+1),r.x+5,r.y+15)});
   if(draft){ctx.strokeStyle='#e5c589';ctx.lineWidth=2;ctx.strokeRect(draft.x,draft.y,draft.w,draft.h)}
   if(showComposite)drawRegions(composite);
  }
  function point(e){const r=preview.getBoundingClientRect();return {x:Math.max(0,Math.min(preview.width,(e.clientX-r.left)/r.width*preview.width)),y:Math.max(0,Math.min(preview.height,(e.clientY-r.top)/r.height*preview.height))}}
  preview.onpointerdown=e=>{if(busy||!bitmap||start||e.button!==0)return;const p=point(e);if(!compare){const hit=crops.findIndex(r=>p.x>=r.x&&p.x<=r.x+26&&p.y>=r.y&&p.y<=r.y+20);if(hit>=0){selectRegion(hit);return}}if(crops.length>=regionLimit)return;preview.setPointerCapture(e.pointerId);pointer=e.pointerId;start=p;draft=null;paint()};
  preview.onpointermove=e=>{if(!start||pointer!==e.pointerId)return;const p=point(e);draft={x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),w:Math.abs(start.x-p.x),h:Math.abs(start.y-p.y)};paint()};
  preview.onpointerup=e=>{if(pointer!==e.pointerId)return;preview.onpointermove(e);if(draft&&draft.w>=20&&draft.h>=20&&crops.length<regionLimit){if(!compare)draft.label=readLabel();crops.push(draft);if(!compare)selectRegion(crops.length-1);invalidate()}start=null;draft=null;pointer=null;paint()};
  preview.onpointercancel=preview.onlostpointercapture=e=>{if(pointer!==e.pointerId)return;start=null;draft=null;pointer=null;paint()};
  async function load(r,f){
   if(busy||!canStart())return;if(r&&!archiveReady()){show('Private archive not ready. Refresh media catalog, or import a verified reference photo.');return;}resetSource();activeScanId=null;activeRegion=-1;start=null;draft=null;pointer=null;writeLabel({});invalidate();paint();const epoch=sourceEpoch;sourceInfo.textContent='Loading image…';preview.style.display='none';placeholder.hidden=false;result.replaceChildren();pixels.x.checked=rights.x.checked=verified.x.checked=fullPhotoConsent.x.checked=false;lock(true);
   try{
    let blob,hash,kind;
    if(r){hash=r.hash;if(r.type.startsWith('video/')){const p=await drive.readPreview(r.id);if(!p||p.size<=16||p.size>524288)throw Error('Video still unavailable');blob=p.slice(16,p.size,'image/jpeg');kind='existing video still (one frame only)'}
     else if(r.size<=24*1024*1024){const res=await drive.download(r.path);if(res.error)throw Error(res.error.message);blob=res.data;kind='original photo'}
     else{const p=await drive.readPreview(r.id);if(!p||p.size<=16||p.size>524288)throw Error('Large photo preview unavailable');blob=p.slice(16,p.size,'image/jpeg');kind='large-photo preview'}
    }else{if(!f||f.size<=0||f.size>24*1024*1024||!/^image\/(jpeg|png|webp|avif)$/.test(f.type))throw Error('Choose a supported photo up to 24 MiB');blob=f;hash=await hashBlob(f);kind='imported photo'}
    if(!active()||epoch!==sourceEpoch)return;
    const decoded=await createImageBitmap(blob);if(!active()||epoch!==sourceEpoch){decoded.close();return}bitmap=decoded;const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));preview.width=Math.max(1,Math.round(bitmap.width*scale));preview.height=Math.max(1,Math.round(bitmap.height*scale));preview.style.display='block';placeholder.hidden=true;source={hash,kind,name:r?r.name:f.name,source:r?'archive':'licensed'};
    if(!compare){const known=referenceSourceStates(refs).get(hash);if(known==='trained')role.value='train';else if(known==='validation')role.value='holdout';}
    if(r&&!compare&&!r.inbox&&r.country!=='ZZ'&&codes.includes(r.country)&&categories.includes(r.category)){country.value=r.country;category.value=r.category;sync();if([...branch.options].some(o=>o.value===r.branch))branch.value=r.branch;if([...style.options].some(o=>o.value===r.style))style.value=r.style}
    sourceInfo.textContent=source.name+' · '+kind+' · '+bitmap.width+' × '+bitmap.height+' · select one or more garment regions';paint()
   }catch(e){show(String(e?.message||e));sourceInfo.textContent='No image loaded'}finally{lock(false)}
  }
  picker.onchange=()=>{file.value='';const r=records.find(x=>x.id===picker.value);if(r)void load(r,null)};file.onchange=()=>{picker.value='';if(file.files[0])void load(null,file.files[0])};
  function drawRegions(c,regions=crops){
   if(!bitmap)throw Error('Choose a photograph first');
   const layout=groupedRegionLayout(regions,preview.width,preview.height),sx=bitmap.width/preview.width,sy=bitmap.height/preview.height;
   const ctx=c.getContext('2d');if(!ctx)throw Error('Crop editor unavailable');ctx.clearRect(0,0,96,96);
   for(const r of layout)ctx.drawImage(bitmap,r.x*sx,r.y*sy,r.w*sx,r.h*sy,r.dx,r.dy,r.dw,r.dh);
   return ctx;
  }
  function cropPixels(regions=crops){
   const c=E('canvas');c.width=c.height=96;const ctx=drawRegions(c,regions);
   const rgba=ctx.getImageData(0,0,96,96).data;let raw='';for(let i=0;i<rgba.length;i+=4)raw+=String.fromCharCode(rgba[i],rgba[i+1],rgba[i+2]);return btoa(raw)
  }
  async function save(gunner=false){
   if(!active())return;if(busy){editorStatus('An operation is already in progress.');return}if(!canStart()){editorStatus('The workspace is not ready or another operation is blocking this request. No request was sent.');return}if(!source||!crops.length||start||!pixels.x.checked||!rights.x.checked||!modelConsent.x.checked){editorStatus('Select garment regions and confirm all regions contain non-explicit uniform-only content and consent to private server processing.');return}
   if(!compare&&activeRegion>=0&&crops[activeRegion])crops[activeRegion].label=readLabel();
   if(!compare&&!serverStatus?.groupedReferences&&!uniformRegionLabelsAgree(crops)){editorStatus('Different region classifications detected. Core V1 cannot save mixed branches, countries or uniform styles from one original yet. No reference was sent.');return}
   if(!serverStatus?.groupedReferences&&crops.length>MAX_REFERENCE_REGIONS){editorStatus('Core V1 accepts up to four matching regions per source. Your selections are unchanged; no reference was sent.');return}
   if(!compare&&!verified.x.checked){editorStatus('Verify the reference classification and usage rights.');return}
   const r=compare?null:{hash:source.hash,name:source.name.slice(0,1000),country:country.value,category:category.value,branch:branch.value,style:style.value,era:era.value.trim(),pattern:pattern.value.trim(),notes:notes.value.trim(),source:source.source,sourceUrl:source.source==='licensed'?url.value.trim():'',license:source.source==='licensed'?license.value.trim():'Owner verified archive',role:role.value,verified:true,uniformOnly:true,nonExplicit:true};
   if(r&&((!serverStatus?.groupedReferences&&(!codes.includes(r.country)||!categories.includes(r.category)))||(r.source==='licensed'&&(!/^https:\/\//.test(r.sourceUrl)||!r.license)))){editorStatus('Select valid labels and provide source / license for imported examples.');return}
   if(r&&!serverStatus?.groupedReferences&&refs.some(x=>x.hash===r.hash)){editorStatus('This original is already indexed. Remove its reference before replacing it.');return;}
   if(compare&&!serverStatus?.model){editorStatus('Train the server model in Validation Lab first.');return}
   let groups=null;
   if(r&&serverStatus?.groupedReferences){
    try{groups=groupUniformRegions(crops);if(groups.some(g=>!codes.includes(g.label.country)||!categories.includes(g.label.category)))throw Error('Select a valid country and service for every region.');if(refs.some(x=>(x.originalHash||x.hash)===r.hash&&x.role!==r.role))throw Error('This original already belongs to the other training/validation split.');}
    catch(e){editorStatus(String(e.message||e));return}
   }
   lock(true);editorStatus('Processing selected uniform regions on BLACKCELL private server…');result.replaceChildren();
   let completed=0;
   try{
    if(groups){
     for(const g of groups){
      editorStatus('Saving classification '+(completed+1)+' / '+groups.length+'…');
      await api('add_group',{reference:{...r,...g.label},crop:cropPixels(g.regions)});
      completed++;
      result.append(E('p','Saved: '+displayName(g.label)));
     }
     await reload();editorStatus('Saved '+completed+' classification groups from the same original. Retrain the model; archive media unchanged.');return;
    }
    if(compare&&gunner){
     editorStatus('Gunner is requesting private VOSTEK evidence for each selected region…');
     const receipt=await api('uniform_compare',{crops:crops.map(region=>cropPixels([region])),uniformOnly:true,nonExplicit:true,...(activeScanId?{scan_id:activeScanId}:{})},'https://api.blackcellcorp.com/gunner-local/v1');
     if(!active())return;
     if(receipt.job?.state!=='completed'||typeof receipt.job.answer!=='string')throw Error('Gunner did not return an archived comparison receipt.');
     const report=E('p',receipt.job.answer);report.style.whiteSpace='pre-wrap';result.append(E('strong','Gunner Thompson / VOSTEK evidence'),report,E('small','Saved to Gunner’s private conversation history. No archive files or labels changed.'));editorStatus('Gunner comparison archived.');return;
    }
    const pixels=cropPixels();
    if(compare){const m=(await api('compare',{crop:pixels,uniformOnly:true,nonExplicit:true})).prediction;if(!active())return;result.append(E('strong',m.mode==='reference_similarity'?'Similarity test only':m.supported?displayName(m):'Needs review'),E('p','Closest candidate: '+displayName(m)+' · similarity '+m.score.toFixed(3)+(m.mode==='reference_similarity'?'. No competing class available; classification is not confirmed.':' · margin '+m.margin.toFixed(3)+'.')+' Heuristic match, not calibrated probability. No media moved.'));editorStatus('Server comparison complete.')}
    else{await api('add',{reference:r,crop:pixels});await reload();editorStatus('Reference saved on the private server. Retrain the model after changes. No archive file changed.');result.append(E('strong',displayName(r)),E('p',r.role==='holdout'?'Independent validation reference.':'Training reference saved as one original-source reference.'))}
   }catch(e){if(groups){try{await reload()}catch{}editorStatus('Saved '+completed+' of '+groups.length+' groups in this attempt. '+String(e?.message||e)+' · Keep selections and retry; unchanged groups are idempotent.')}else editorStatus(String(e?.message||e))}finally{lock(false)}
  }
  if(compare){
   const scanPanel=E('section');scanPanel.className='bc-training-section';
   const batchConsent=check('I authorize private processing of the non-explicit photo previews listed on this page. Restricted media and videos are excluded.'), autoCropConsent=check('Also authorize preliminary comparisons of automatically estimated torso crops. These crops are not manually verified; all identifications require review.');
   const batchStatus=E('p','Load a batch of up to eight archive photos. Each preview is sent to the server separately; only detection evidence is retained.');batchStatus.setAttribute('role','status');batchStatus.setAttribute('aria-live','polite');
   const pageList=E('div'),history=E('div');history.style.cssText='display:grid;gap:8px;max-height:320px;overflow:auto';
   let batchPage=0;
   const scanAPI='https://api.blackcellcorp.com/gunner-local/v1';
   const batchRecords=()=>getRecords().filter(r=>eligible(r)&&r.type.startsWith('image/')&&/^[0-9a-f]{64}$/i.test(String(r.hash))&&/^[0-9a-f-]{36}$/i.test(String(r.id)));
   function pageRows(){const rows=batchRecords();batchPage=Math.min(batchPage,Math.max(0,Math.ceil(rows.length/8)-1));return rows.slice(batchPage*8,batchPage*8+8)}
   function paintBatch(){const rows=batchRecords(),page=pageRows();pageList.replaceChildren(E('strong','Photos '+(page.length?batchPage*8+1:0)+'–'+(batchPage*8+page.length)+' of '+rows.length),...page.map(r=>E('small',String(r.name).slice(0,160))));batchConsent.x.checked=autoCropConsent.x.checked=false}
   async function boundedPreview(r){
    const packed=await drive.readPreview(r.id);if(!packed||packed.size<=16||packed.size>524288)throw Error('Existing private preview unavailable');
    const b=await createImageBitmap(packed.slice(16,packed.size,'image/jpeg'));
    try{const c=E('canvas'),scale=Math.min(1,640/Math.max(b.width,b.height));c.width=Math.max(1,Math.round(b.width*scale));c.height=Math.max(1,Math.round(b.height*scale));c.getContext('2d').drawImage(b,0,0,c.width,c.height);let jpeg=null;for(const quality of [.8,.6,.4]){jpeg=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',quality));if(jpeg&&jpeg.size<=112000)break}if(!jpeg||jpeg.size>112000)throw Error('Preview exceeds private size limit');return jpeg}finally{b.close()}
   }
   async function imagePayload(jpeg){const bytes=new Uint8Array(await jpeg.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(raw)}
   async function refreshScanHistory(){
    const response=await api('uniform_scan_list',{limit:100},scanAPI);if(!active())return;
    if(!Array.isArray(response.records))throw Error('Invalid server scan history');
    history.replaceChildren(E('strong','Latest archived scan records ('+response.records.length+')'));
    const rows=batchRecords();
    for(const item of response.records){const card=E('div');card.style.cssText='display:grid;gap:6px;padding:9px;border:1px solid #34363d;border-radius:8px';card.append(E('strong',item.name),E('small',new Date(item.created).toLocaleString()+' · '+item.detection.regions.length+' proposed region(s) · '+(item.comparison?'Reviewed crop comparison saved':item.automatic?'Automatic candidates — review required':'Awaiting garment review')));
     const evidence=item.comparison||item.automatic;if(evidence)for(const region of evidence.regions){card.append(E('small',[region.labels.country,region.labels.branch,region.labels.style,region.labels.pattern].filter(Boolean).join(' / ')+' · '+(region.supported?'Candidate; review required':'Unconfirmed nearest reference')+' · similarity '+Number(region.score).toFixed(3)))}
     const r=rows.find(r=>String(r.hash).toLowerCase()===item.photo_hash);
     if(r)card.append(B('Review regions',()=>void reviewScan(r,item)));else card.append(E('small','Photo is not in the currently eligible archive view.'));
     history.append(card)
    }
   }
   async function scanBatch(identify=false){
    if(!active()||busy||!canStart()||!archiveReady()||!batchConsent.x.checked){batchStatus.textContent='Confirm this batch and verify archive access before scanning.';return}
    if(identify&&!autoCropConsent.x.checked){batchStatus.textContent='Authorize automatic crop comparisons before identifying this batch.';return}
    const selected=pageRows();if(!selected.length){batchStatus.textContent='No eligible photo previews on this page.';return}
    lock(true);let done=0,cached=0,failed=0;const failures=[];
    try{
     for(const r of selected){if(!active())break;batchStatus.textContent='Scanning '+(done+failed+1)+' / '+selected.length+' · '+String(r.name).slice(0,100);
      try{const jpeg=await boundedPreview(r);if(!active())break;const data=await api(identify?'uniform_scan_identify':'uniform_scan_detect',{...(identify?{automaticCropConsent:true}:{}),image:await imagePayload(jpeg),photo_hash:String(r.hash).toLowerCase(),name:String(r.name||'Archive photo').replace(/[\x00-\x1f]/g,' ').slice(0,180),nonExplicit:true,fullPhotoConsent:true},scanAPI);if(!data.record?.id||(identify&&!data.automatic?.id))throw Error('Missing archived scan receipt');done++;if(data.record.cached)cached++}catch(e){failed++;failures.push(String(r.name).slice(0,80)+': '+String(e?.message||e).slice(0,100))}
     }
     if(active()){try{await refreshScanHistory()}catch(e){failures.push('History: '+String(e?.message||e))}batchStatus.textContent='Batch complete · '+done+' archived ('+cached+' reused) · '+failed+' failed. '+(identify?'Preliminary uniform candidates archived; review required. ':'Review regions before classification. ')+failures.join(' | ')}
    }finally{batchConsent.x.checked=autoCropConsent.x.checked=false;lock(false)}
   }
   async function reviewScan(r,item){
    if(!active()||busy||!canStart()||!archiveReady())return;
    lock(true);try{const jpeg=await boundedPreview(r);if(await hashBlob(jpeg)!==item.preview_hash)throw Error('Preview has changed. Rescan this photo before review.');const decoded=await createImageBitmap(jpeg);if(!active()){decoded.close();return}
     resetSource();bitmap=decoded;activeScanId=item.id;activeRegion=-1;start=null;draft=null;pointer=null;preview.width=decoded.width;preview.height=decoded.height;preview.style.display='block';placeholder.hidden=true;source={hash:r.hash,kind:'archived scan preview',name:r.name,source:'archive'};picker.value=r.id;file.value='';
     crops=item.detection.regions.map(v=>({x:v.x*preview.width,y:v.y*preview.height,w:v.w*preview.width,h:v.h*preview.height}));invalidate();rights.x.checked=false;fullPhotoConsent.x.checked=false;sourceInfo.textContent=r.name+' · archived scan preview · '+crops.length+' proposed regions';paint();editorStatus(crops.length?'Review each proposed garment region, adjust if needed, then confirm and press Ask Gunner.':'No regions detected. Draw a garment region manually to submit a reviewed comparison.');editor.scrollIntoView({block:'start'})
    }catch(e){batchStatus.textContent=String(e?.message||e)}finally{lock(false)}
   }
   scanPanel.append(E('strong','Gunner Intelligent Scan · photo batches'),E('small','Detect people or identify preliminary uniform candidates using VOSTEK. Results are archived and never automatically change archive labels. Existing private previews are used, not original files.'),pageList,batchConsent.label,autoCropConsent.label,B('Previous 8 photos',()=>{if(!busy){batchPage=Math.max(0,batchPage-1);paintBatch()}}),B('Next 8 photos',()=>{if(!busy){batchPage++;paintBatch()}}),B('Scan this batch',()=>void scanBatch()),B('Identify this batch',()=>void scanBatch(true),true),B('Refresh scan history',async()=>{if(busy)return;lock(true);try{await refreshScanHistory()}catch(e){batchStatus.textContent=String(e?.message||e)}finally{lock(false)}}),batchStatus,history);
   box.insertBefore(scanPanel,editor);const oldChange=includeClassified.x.onchange;includeClassified.x.onchange=()=>{oldChange();batchPage=0;paintBatch()};paintBatch()
  }
 }
 function renderValidation(){
  const box=section('Validation Lab','Train the BLACKCELL-owned model on verified server examples, then evaluate independent holdouts. Results include abstentions; no automatic sorting.');
  const readiness=E('div');readiness.style.cssText='display:grid;gap:7px';
  const report=E('div');report.className='bc-training-result';report.setAttribute('role','status');report.setAttribute('aria-live','polite');
  function message(t){report.replaceChildren(E('p',t));show(t)}
  function paintReadiness(){
   const rows=trainingReadiness(refs),eligible=rows.filter(r=>r.count>=3).length;
   readiness.replaceChildren(E('strong',eligible+' eligible uniform classes · '+(serverStatus?.singleClassTraining===true?'1 required for similarity testing; 2 for classification':'2 required by current server')),E('p','Each class requires three distinct original photographs with identical country, service, branch, style, era and pattern. Holdouts do not count.'));
   for(const r of rows)readiness.append(E('small',r.fields.map(x=>x||'(blank)').join(' / ')+' — '+r.count+' / 3 original photos'));
   if(!rows.length)readiness.append(E('small','No training references yet.'));
   return eligible;
  }
  async function runTraining(){
   if(busy){message('Another training operation is running.');return}
   if(!active()||!canTrain()){message('Training is blocked by another active operation or an unavailable session. Finish the operation, then retry.');return}
   lock(true);message('Checking current training references on the server…');
   try{
    await reload();
    const minimum=serverStatus?.singleClassTraining===true?1:2;
    if(paintReadiness()<minimum){message('Need '+minimum+' eligible uniform class'+(minimum===1?'':'es')+', each with three verified independent training photographs. See the counts above.');return}
    message('Training on the private server…');
    const m=(await api('train')).model;
    await reload();paintReadiness();message(m.classes+' classes trained · '+m.version+(m.mode==='reference_similarity'?' · Similarity test only; add another class for classification.':' · Independent validation is still required.'));
   }catch(e){message('Training failed: '+String(e?.message||e))}finally{lock(false)}
  }
  async function evaluate(){
   if(busy||!active()||!canTrain()){message('Validation is blocked by another operation or an unavailable session.');return}
   lock(true);message('Evaluating held-out references…');
   try{const r=(await api('validate')).report;message(r.total?r.correct+' exact full-label matches / '+r.total+' held-out · '+r.correctCountryService+' country/service correct · '+r.covered+' supported':'No independent validation examples yet.');for(const d of r.details.slice(0,100))report.append(E('p',d.name+' · expected '+displayName(d.expected)+' · '+(d.prediction.supported?displayName(d.prediction):'Needs review')))}
   catch(e){message('Validation failed: '+String(e?.message||e))}finally{lock(false)}
  }
  paintReadiness();box.append(readiness,B('Train server model',runTraining,true),B('Evaluate held-out references',evaluate),report);
 }
 function renderLibrary(){
  const box=section('Verified Reference Library','Server-resident verified crops and labels. Removing a reference invalidates the model without deleting archive originals.');const filter=input('Filter by country, service, branch or filename'),list=E('div');list.className='bc-training-library';
  const paint=()=>{list.replaceChildren();const q=filter.value.toLowerCase();for(const r of refs.filter(x=>!q||(displayName(x)+' '+x.name).toLowerCase().includes(q))){const d=E('article');d.append(E('strong',displayName(r)),E('p',r.name+' · '+r.role+' · '+(r.indexed?'server indexed':'labels only')),E('small',r.license||''),B('Remove reference',async()=>{if(!active()||busy||!canStart()||!window.confirm('Remove this training reference? The original file stays untouched.'))return;lock(true);try{await api('remove',{hash:r.hash});await reload();paint()}catch(e){show(String(e?.message||e))}finally{lock(false)}}));list.append(d)}if(!list.children.length)list.append(E('p','No verified references.'))};filter.oninput=paint;box.append(filter,list);
  paint()
 }
 dialog.addEventListener('cancel',e=>{if(busy||opening)e.preventDefault();else{resetSource();stopWorker()}});
 const onPageHide=()=>{resetSource();stopWorker()};window.addEventListener('pagehide',onPageHide);
 const controller={async open(initialTab='coverage'){if(!active()||busy||opening)return;opening=true;serverStatus=null;paintCapabilities();refs=[];content.replaceChildren();summary.textContent='Checking private server…';pill.textContent='Checking server';pill.dataset.state='pending';values.forEach(v=>v.textContent='—');try{if(embeddedHost)dialog.hidden=false;else if(!dialog.open)dialog.showModal();show('Verifying your live owner session…');for(const b of nav.querySelectorAll('button'))b.disabled=true;await reload();if(!active()||!isOpen())return;tab=buttons.some(([id])=>id===initialTab)?initialTab:'coverage';render();show('LIVE OWNER SESSION VERIFIED · SERVER STORAGE CONNECTED · No browser fallback.')}catch(e){if(active()){summary.textContent='Private server connection not verified';pill.textContent='Connection unverified';pill.dataset.state='error';show(String(e?.message||e));content.replaceChildren(B('Retry server connection',()=>void controller.open(initialTab),true));}}finally{opening=false;paintCapabilities();for(const b of nav.querySelectorAll('button'))b.disabled=!serverStatus&&b.textContent!=='Close';}},canLeave:()=>!busy&&!opening,leave(){if(busy||opening)return false;resetSource();stopWorker();content.replaceChildren();serverStatus=null;paintCapabilities();refs=[];if(embeddedHost)dialog.hidden=true;else if(dialog.open)dialog.close();return true},dispose(){disposed=true;resetSource();stopWorker();window.removeEventListener('pagehide',onPageHide);dialog.remove()}};return controller;
}

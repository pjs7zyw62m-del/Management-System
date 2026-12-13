import {descriptiveMetadata,suggestUniform} from './blackcell-uniform-inbox-recognition.js?v=1';
/* Owner's private intake review. No media is re-uploaded, no paid inference API is called.
 * Bounded read of the first chunk and the existing thumbnail. File moves require explicit approval.
 */
export function mountUniformInboxIntelligence({shadow,drive,getRecords,canStart,blockedReason=()=>'',alive,setBusy,refresh,countries,countryName,branches,styles,moveApproved,manualReview}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
 const btn=(label,fn,primary=false)=>{const b=el('button',label);b.type='button';if(primary)b.className='primary';b.onclick=fn;return b};
 const dialog=el('dialog');dialog.className='dialog';dialog.setAttribute('aria-label','Uniform Intelligence');dialog.style.cssText='width:min(800px,94vw);max-height:88dvh;overflow:auto';
 const title=el('h2','Uniform Intelligence'),intro=el('p','Scan your existing unsorted photos and videos. Nothing is moved until you approve it.');intro.className='notice';
 const stats=el('p'),status=el('p'),progress=el('progress');status.setAttribute('role','status');status.className='notice';progress.style.width='100%';progress.max=1;progress.value=0;
 const row=el('div');row.className='actions';row.style.flexWrap='wrap';
 const options=el('div');options.style.cssText='display:grid;gap:8px;margin:12px 0';
 function option(text){const l=el('label'),x=el('input');x.type='checkbox';x.style.width='auto';l.style.cssText='display:flex;align-items:center;gap:8px';l.append(x,el('span',text));options.append(l);return x}
 const embedded=option('Read embedded descriptions (up to 4 MiB per file)');embedded.checked=true;
 const ocr=option('Read uniform lettering with local English OCR (experimental)');
 const vision=option('Suggest service from thumbnail with local visual AI (experimental)');
 const privacy=el('p','Optional AI downloads public model/runtime files from jsDelivr and Hugging Face. It processes existing thumbnail pixels on this device; no inference API is used. Model downloads and media reads use bandwidth. Flagged 18+ media is excluded from thumbnail analysis.');privacy.className='notice';
 const list=el('div');list.style.cssText='max-height:43dvh;overflow:auto;display:grid;gap:6px;margin:12px 0';
 const actions=el('div');actions.className='actions';actions.style.flexWrap='wrap';
 let scanning=false,applying=false,disposed=false,cancelled=false,abort=null,worker=null,seq=0,activeReject=null,results=new Map(),chosen=new Set(),last='';
 const scan=btn('Scan unsorted files',()=>void runScan(),true),stop=btn('Stop scan',()=>stopScan()),close=btn('Close',()=>{if(!scanning&&!applying)dialog.close();else if(scanning)stopScan()}),select=btn('Select strong matches',()=>{for(const [id,x] of results)if(x.suggestion.strong&&current(x))chosen.add(id);render()}),apply=btn('Approve selected & sort',()=>void applySelected(),true);
 row.append(scan,stop,close);actions.append(select,apply);dialog.append(title,intro,stats,options,privacy,row,progress,status,actions,list);shadow.append(dialog);
 const inbox=()=>getRecords().filter(r=>r.inbox);
 const current=x=>inbox().some(r=>r.id===x.r.id&&r.path===x.r.path);
 const enabled=()=>!disposed&&alive();
 const eligible=x=>!!x.suggestion.country&&!!x.suggestion.category&&!x.suggestion.conflict&&current(x);
 function endWorker(){const reject=activeReject;activeReject=null;worker?.terminate();worker=null;if(reject)reject(Error('Local model interrupted'))}
 function stopScan(){cancelled=true;abort?.abort();endWorker();status.textContent='Stopping safely…'}
 function model(blob,method){
  if(!worker)worker=new Worker(new URL('./blackcell-uniform-local-vision-worker.js?v=1',import.meta.url),{type:'module'});
  const id=++seq,instance=worker;
  return new Promise((resolve,reject)=>{
   const finish=(error,value)=>{clearTimeout(timer);instance.removeEventListener('message',message);instance.removeEventListener('error',errorEvent);activeReject=null;error?reject(error):resolve(value)};
   const message=e=>{if(e.data?.seq!==id)return;finish(e.data.error?Error(e.data.error):null,e.data)};
   const errorEvent=()=>finish(Error('Local model unavailable'));
   const timer=setTimeout(()=>{finish(Error('Local model timed out'));endWorker()},180000);
   activeReject=e=>finish(e);
   instance.addEventListener('message',message);instance.addEventListener('error',errorEvent);instance.postMessage({seq:id,blob,method});
  })
 }
 function render(){
  const rows=inbox(),valid=[...results.values()].filter(current);
  for(const id of [...chosen])if(!valid.some(x=>x.r.id===id&&eligible(x)))chosen.delete(id);
  const strong=valid.filter(x=>x.suggestion.strong).length;
  stats.textContent=rows.length+' unsorted · '+valid.length+' scanned · '+strong+' strong text matches · '+(valid.length-strong)+' need review';
  scan.disabled=scanning||applying||!rows.length||!canStart();scan.textContent=valid.length?'Scan / refresh suggestions':'Scan '+rows.length+' unsorted files';
  stop.hidden=!scanning;close.disabled=applying;select.disabled=scanning||applying||!strong;apply.disabled=scanning||applying||!chosen.size||!canStart();
  apply.textContent='Approve & sort '+chosen.size+' selected';for(const x of [embedded,ocr,vision])x.disabled=scanning||applying;
  if(!scanning&&!applying)status.textContent=!canStart()?(blockedReason()||'Archive not ready. Refresh and reopen.') : !rows.length?'No unsorted media. Import files before scanning.':last||'Ready. Choose scan options and start scanning.';
  list.replaceChildren();
  for(const x of valid){
   const {r,suggestion:s}=x,box=el('div');box.style.cssText='border:1px solid #30363d;border-radius:9px;padding:10px;display:grid;gap:5px;overflow-wrap:anywhere';
   const top=el('div');top.style.cssText='display:flex;align-items:center;gap:8px';
   const check=el('input');check.type='checkbox';check.style.width='auto';check.checked=chosen.has(r.id);check.disabled=scanning||applying||!eligible(x);check.setAttribute('aria-label','Approve '+r.name);
   check.onchange=()=>{if(check.checked)chosen.add(r.id);else chosen.delete(r.id);render()};top.append(check,el('strong',r.name));
   const label=el('div',[s.country?countryName(s.country):'Country unknown',s.category||'Service unknown',s.branch==='Unassigned'?'':s.branch,s.style==='Unclassified'?'':s.style].filter(Boolean).join(' · '));
   const evidence=el('small',s.conflict?'Conflicting clues — manual review required':s.strong?'Strong text match — verify before sorting':s.category||s.country?'Suggested match — review required':'No reliable classification found');evidence.style.color=s.strong?'#7dd9a6':'#e3bb7c';
   box.append(top,label,evidence);
   if(s.evidence.length)box.append(el('small',s.evidence.join(' · ')));
   if(x.note)box.append(el('small',x.note));
   const edit=btn('Review / edit classification',()=>{if(scanning||applying||!canStart()||!current(x))return;dialog.close();manualReview(r,s)});edit.disabled=scanning||applying;box.append(edit);list.append(box)
  }
 }
 async function runScan(){
  if(!enabled()||scanning||applying||!canStart())return;
  const files=inbox();if(!files.length)return;
  scanning=true;cancelled=false;results.clear();chosen.clear();setBusy(true);progress.max=files.length;progress.value=0;
  let ocrReady=ocr.checked,visionReady=vision.checked,modelFailures=0,readFailures=0;
  render();
  try{for(let i=0;i<files.length&&enabled()&&!cancelled;i++){
   const r=files[i];status.textContent='Scanning '+(i+1)+' / '+files.length+' · '+r.name;let metadata=[],text='',visual=null,notes=[];
   if(embedded.checked&&(/^(image\/(jpeg|png)|video\/)/.test(r.type))){
    try{abort=new AbortController();const part=await drive.readVideoChunk(r.id,0,abort.signal);if(cancelled||!enabled())break;metadata=descriptiveMetadata(await part.arrayBuffer(),r.type)}catch{if(cancelled||!enabled())break;notes.push('Metadata unavailable');readFailures++}finally{abort=null}
   }
   if((ocrReady||visionReady)&&!r.adult&&!cancelled&&enabled()){
    let thumb=null;try{const packed=await drive.readPreview(r.id);if(packed&&packed.size>16&&packed.size<=524288)thumb=packed.slice(16,packed.size,'image/jpeg')}catch{readFailures++}
    if(!thumb)notes.push('No existing preview available');
    if(thumb&&ocrReady&&!cancelled&&enabled())try{text=(await model(thumb,'ocr')).ocr||''}catch{if(cancelled||!enabled())break;ocrReady=false;modelFailures++;notes.push('OCR unavailable; remaining files use other evidence');endWorker()}
    if(thumb&&visionReady&&!cancelled&&enabled())try{visual=(await model(thumb,'visual')).visual||null}catch{if(cancelled||!enabled())break;visionReady=false;modelFailures++;notes.push('Visual model unavailable; remaining files use text evidence');endWorker()}
   }
   if(!enabled()||cancelled)break;
   const folder=r.path.split('/').slice(3,-1).filter(p=>!p.startsWith('@')).join(' ');
   const suggestion=suggestUniform({filename:r.name,folder,metadata,ocr:text,visual,countries,allowedBranches:branches,styles});
   results.set(r.id,{r,suggestion,note:notes.join(' · ')});progress.value=i+1;render();await new Promise(resolve=>setTimeout(resolve,0))
  }}finally{endWorker();scanning=false;abort=null;setBusy(false);last=(cancelled?'Scan stopped':'Scan finished')+' · '+results.size+' of '+files.length+' analyzed'+(readFailures?' · '+readFailures+' read errors':'')+(modelFailures?' · '+modelFailures+' optional model(s) unavailable':'')+'. No files moved.';if(enabled())render()}
 }
 async function applySelected(){
  if(!enabled()||applying||scanning||!canStart())return;
  const pending=[...chosen].map(id=>results.get(id)).filter(x=>x&&eligible(x));if(!pending.length)return;
  applying=true;setBusy(true);progress.max=pending.length;progress.value=0;render();
  let moved=0,failed=0;
  try{
   // Refresh the real private catalog immediately before any mutation.
   const raw=await drive.listBunnyCatalog();if(raw.error)throw Error(raw.error.message);
   const catalog=new Map((raw.data||[]).filter(r=>r.state==='ready').map(r=>[String(r.id),r.path]));
   for(const x of pending){
    if(!enabled())break;const {r,suggestion}=x;
    try{if(catalog.get(r.id)!==r.path.split('/').slice(1).join('/'))throw Error('File changed; rescan before sorting');
     await moveApproved(r,suggestion);chosen.delete(r.id);results.delete(r.id);moved++}
    catch(e){failed++;x.note='Sort failed: '+String(e?.message||e).slice(0,160)}
    progress.value=moved+failed;status.textContent='Sorting '+(moved+failed)+' / '+pending.length
   }
   last=moved+' sorted · '+failed+' failed. Originals remain in private storage.'
  }catch(e){last='Sorting stopped: '+String(e?.message||e).slice(0,160)}
  finally{applying=false;setBusy(false);if(enabled()){await refresh();render()}}
 }
 dialog.addEventListener('cancel',e=>{if(scanning||applying){e.preventDefault();if(scanning)stopScan()}});
 const pagehide=()=>{cancelled=true;abort?.abort();endWorker()};window.addEventListener('pagehide',pagehide);
 return {open(){if(!enabled())return;try{if(!dialog.open)dialog.showModal();render()}catch(e){status.textContent='Unable to open scanner: '+String(e?.message||e).slice(0,180);if(!dialog.open)throw e}},dispose(){disposed=true;cancelled=true;abort?.abort();endWorker();window.removeEventListener('pagehide',pagehide);if(dialog.open)dialog.close();dialog.remove()}};
}

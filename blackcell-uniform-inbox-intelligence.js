import {descriptiveMetadata,suggestUniform} from './blackcell-uniform-inbox-recognition.js?v=1';

// Read JPEG dimensions before handing untrusted compressed bytes to a browser decoder.
// Existing generated thumbnails are at most 960px on the longest edge.
export function safePreviewDimensions(bytes){
 if(bytes.length<4||bytes[0]!==255||bytes[1]!==216)return false;
 let i=2;while(i<bytes.length){if(bytes[i++]!==255)return false;while(i<bytes.length&&bytes[i]===255)i++;if(i>=bytes.length)return false;const marker=bytes[i++];if(marker===217||marker===218||marker===0)return false;if(marker===1||(marker>=208&&marker<=215))continue;if(i+2>bytes.length)return false;const len=bytes[i]*256+bytes[i+1];if(len<2||i+len>bytes.length)return false;
  if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){if(len<8)return false;const h=bytes[i+3]*256+bytes[i+4],w=bytes[i+5]*256+bytes[i+6];return w>0&&h>0&&w<=1280&&h<=1280&&w*h<=1048576}
  i+=len;
 }return false
}
/* Owner's private intake review. No media is re-uploaded, no paid inference API is called.
 * Bounded read of the first chunk and the existing thumbnail. File moves require explicit approval.
 */
export function mountUniformInboxIntelligence({shadow,drive,getRecords,canStart,blockedReason=()=>'',alive,setBusy,refresh,countries,countryName,branches,styles,moveApproved,manualReview,openTraining=()=>{},onPanelVisibility=()=>{}}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
 const btn=(label,fn,primary=false)=>{const b=el('button',label);b.type='button';if(primary)b.className='primary';b.onclick=fn;return b};
 const dialog=el('dialog');dialog.className='dialog';dialog.setAttribute('aria-label','Uniform Intelligence');dialog.classList.add('uic-command');dialog.style.cssText='width:min(1600px,97vw);height:min(930px,94dvh);max-width:97vw;max-height:94dvh;padding:0;overflow:hidden';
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
 const style=el('style',"\n.uic-command{box-sizing:border-box;background:#08090b!important;border:1px solid #363b42!important;color:#edf0f5;border-radius:12px!important;box-shadow:0 30px 100px #000c;font:13px system-ui,sans-serif}\n.uic-command[open]{display:block!important}.uic-command *{box-sizing:border-box}.uic-command::backdrop{background:#030407;backdrop-filter:none!important}\n.uic-layout{height:100%;display:grid;grid-template-columns:minmax(170px,17%) minmax(0,1fr) minmax(235px,25%);min-height:0}\n.uic-sidebar,.uic-main,.uic-inspector{min-width:0;min-height:0;overflow:auto;scrollbar-width:thin;scrollbar-color:#444a53 transparent}\n.uic-sidebar{background:#101216;border-right:1px solid #2c3037;padding:18px 12px;display:flex;flex-direction:column;gap:16px}\n.uic-brand{display:flex;gap:9px;align-items:center;padding:0 3px 14px;border-bottom:1px solid #2a3038}\n.uic-mark{display:grid;place-items:center;border:1px solid #e35b67;background:#2b161c;color:#f47783;width:32px;height:36px;border-radius:8px;font-size:17px;flex:none;font-weight:800}\n.uic-brand strong{display:block;font-size:11px;letter-spacing:.09em;line-height:1.35}.uic-brand small,.uic-muted{display:block;color:#9ba4b2;font-size:11px;line-height:1.5}\n.uic-nav{display:grid;gap:5px}.uic-command button{font:inherit;color:#e4e9ef;background:#20242b;border:1px solid #3a404a;border-radius:6px;padding:8px 10px;cursor:pointer;min-height:34px}\n.uic-command button:disabled{opacity:.42;cursor:not-allowed}.uic-command button:hover:not(:disabled){background:#303640}.uic-nav button{text-align:left;border:0;background:transparent;padding:12px 9px}.uic-nav button[aria-pressed=true]{background:#312128;box-shadow:inset 3px 0 #ed5266}\n.uic-system{margin-top:auto;border:1px solid #30353d;background:#181b20;border-radius:8px;padding:12px;display:grid;gap:8px}.uic-system strong{font-size:10px;color:#aeb8c6;letter-spacing:.08em}\n.uic-main{padding:16px;display:flex;flex-direction:column;gap:12px}.uic-banner{background:#14211e;border:1px solid #325a49;border-radius:8px;padding:12px;display:grid;gap:5px}.uic-banner p{margin:0}.uic-banner progress{height:5px;accent-color:#56bc94}.uic-banner .notice{font-size:11px;color:#c3d4cb;overflow-wrap:anywhere}\n.uic-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}.uic-heading h2{font-size:17px;margin:0;letter-spacing:-.025em}.uic-filters,.uic-toolbar,.uic-page,.uic-actions{display:flex;flex-wrap:wrap;align-items:center;gap:7px}.uic-toolbar{justify-content:space-between;border-bottom:1px solid #2a3037;padding-bottom:10px}.uic-filters select{max-width:100%;width:auto;background:#181c22;color:#dce3ed;border:1px solid #39414d;border-radius:6px;padding:7px;font-size:11px}.uic-command .primary{background:#9f283b!important;border-color:#cf4257!important;color:white!important}\n.uic-grid{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:10px!important;align-content:start;min-height:0;max-height:none!important;overflow:visible!important;margin:0!important}.uic-tile{min-width:0;background:#171a1f;border:1px solid #343a42;border-radius:8px;overflow:hidden;display:flex;flex-direction:column}.uic-tile[data-selected=true]{border-color:#e36477;box-shadow:0 0 0 1px #e3647766}.uic-tile button.uic-pick{display:block;width:100%;padding:0;background:transparent;border:0;border-radius:0;text-align:left}.uic-tilehead{padding:9px 8px;font-size:11px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.uic-photo{position:relative;aspect-ratio:4/5;background:#0b0d10;overflow:hidden;display:grid;place-items:center}.uic-photo img{display:block;width:100%;height:100%;object-fit:contain}.uic-photo .uic-placeholder{padding:12px;color:#8793a1;text-align:center;font-size:11px}.uic-photo .uic-label{position:absolute;top:7px;left:7px;right:7px;width:max-content;max-width:calc(100% - 14px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:1px solid #c6a25b;background:#382b17e8;color:#f5d99b;border-radius:4px;padding:4px 6px;font-size:9px}.uic-label[data-strong=true]{background:#183d30e8;color:#a8e9c9;border-color:#4d9a7c}\n.uic-tilefoot{display:flex;align-items:center;gap:5px;padding:8px;font-size:10px;color:#aeb8c6}.uic-tilefoot span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}.uic-tilefoot input{width:14px!important;flex:none;accent-color:#d6485a}\n.uic-inspector{background:#111419;border-left:1px solid #30353c;padding:15px;display:flex;flex-direction:column;gap:12px}.uic-inspector h3{font-size:12px;margin:0;letter-spacing:.06em}.uic-inspector .uic-photo{aspect-ratio:4/4.6;border-radius:7px;flex:none}.uic-inspector dl{display:grid;grid-template-columns:auto 1fr;gap:10px;margin:0;font-size:12px}.uic-inspector dt{color:#a2abb8}.uic-inspector dd{margin:0;text-align:right;overflow-wrap:anywhere}.uic-evidence{background:#1a1e25;border:1px solid #303743;border-radius:6px;padding:10px;color:#c5ceda;line-height:1.6;overflow-wrap:anywhere}.uic-inspector .uic-actions button{flex:1 1 auto}.uic-page{justify-content:center;margin-top:auto}.uic-config{font-size:11px}.uic-config summary{cursor:pointer;font-weight:650}.uic-config p{font-size:10px;line-height:1.6}.uic-command .uic-empty{grid-column:1/-1;padding:28px 10px;text-align:center;color:#aeb7c4}\n@media(max-width:1050px){.uic-layout{grid-template-columns:155px minmax(0,1fr) 220px}.uic-main{padding:12px}.uic-grid{grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}}\n@media(max-width:740px){.uic-command{overflow:auto!important}.uic-layout{height:auto;display:flex;flex-direction:column}.uic-sidebar,.uic-main,.uic-inspector{overflow:visible;border:0}.uic-sidebar{padding:10px;gap:8px}.uic-nav{display:flex;flex-wrap:wrap}.uic-nav button{padding:8px}.uic-system{display:none}.uic-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.uic-inspector{border-top:1px solid #30353c}.uic-inspector .uic-photo{max-height:55vh}.uic-brand strong{font-size:12px}.uic-main{padding:10px}.uic-page{margin:0}}\n");dialog.append(style);
 const layout=el('div');layout.className='uic-layout';const sidebar=el('aside'),main=el('main'),inspector=el('aside');sidebar.className='uic-sidebar';main.className='uic-main';inspector.className='uic-inspector';
 const brand=el('div');brand.className='uic-brand';const mark=el('span','B');mark.className='uic-mark';mark.setAttribute('aria-hidden','true');const words=el('div');words.append(el('strong','BLACKCELL CORPORATION'),el('small','UNIFORM INTELLIGENCE / COMMAND CENTER'));brand.append(mark,words);
 const nav=el('nav');nav.className='uic-nav';let view='all',page=0,selectedId='',countryFilter='',serviceFilter='';const views=[['all','Batch queue'],['review','Needs review'],['scanned','Scanned results'],['approved','Selected for approval']];const navButtons=new Map();
 for(const [id,label] of views){const b=btn(label,()=>{view=id;page=0;render()});navButtons.set(id,b);nav.append(b)}
 nav.append(btn('Global Training Center',()=>{if(scanning||applying)return;dialog.close();openTraining()}));
 const config=el('details');config.className='uic-config';config.append(el('summary','Scan configuration'),options,privacy);
 const sys=el('section');sys.className='uic-system';const engineStatus=el('small');sys.append(el('strong','ENGINE STATUS'),el('span','Current engine: metadata + optional local AI'),engineStatus,el('small','Server training online · batch integration pending · VPS telemetry unavailable'));
 sidebar.append(brand,nav,config,sys,close);
 const heading=el('div');heading.className='uic-heading';title.textContent='Uniform Intelligence';heading.append(title);
 const banner=el('section');banner.className='uic-banner';banner.append(stats,progress,status);
 const filters=el('div');filters.className='uic-filters';const countrySelect=el('select'),serviceSelect=el('select');countrySelect.setAttribute('aria-label','Filter country');serviceSelect.setAttribute('aria-label','Filter service');countrySelect.onchange=()=>{countryFilter=countrySelect.value;page=0;render()};serviceSelect.onchange=()=>{serviceFilter=serviceSelect.value;page=0;render()};filters.append(countrySelect,serviceSelect);
 const toolbar=el('div');toolbar.className='uic-toolbar';row.className='uic-actions';row.append(scan,stop);actions.className='uic-actions';actions.append(select,apply);toolbar.append(filters,row,actions);
 const exportReport=btn('Export CSV report',()=>downloadReport());const previewToggle=btn('Load page previews',()=>{if(scanning||applying)return;previewsEnabled=!previewsEnabled;if(!previewsEnabled)clearPreviews();render()});actions.append(previewToggle,exportReport);
 list.className='uic-grid';list.style.cssText='';const pager=el('div');pager.className='uic-page';const prev=btn('‹ Previous',()=>{page--;render()}),next=btn('Next ›',()=>{page++;render()}),pageLabel=el('small');pager.append(prev,pageLabel,next);
 main.append(heading,banner,toolbar,list,pager);layout.append(sidebar,main,inspector);dialog.append(layout);shadow.append(dialog);
 const PAGE_SIZE=12,previewCache=new Map();let previewEpoch=0,previewQueue=[],previewRunning=0,previewsEnabled=false,panelVisible=false;
 function clearPreviews(){previewEpoch++;previewQueue=[];for(const x of previewCache.values())if(x.url)URL.revokeObjectURL(x.url);previewCache.clear()}
 function attachPreview(node,url){const img=el('img');img.alt='Private media preview';img.decoding='async';img.src=url;node.replaceChildren(img);node.style.cssText='padding:0;width:100%;height:100%'}
 function pumpPreviews(){while(previewRunning<1&&previewQueue.length&&enabled()&&dialog.open&&previewsEnabled&&!scanning&&!applying){const job=previewQueue.shift();if(job.epoch!==previewEpoch||!job.node.isConnected)continue;previewRunning++;void (async()=>{try{let entry=previewCache.get(job.r.id);if(!entry){entry={url:null};previewCache.set(job.r.id,entry);const packed=await drive.readPreview(job.r.id);if(packed&&packed.size>16&&packed.size<=524288&&job.epoch===previewEpoch){const image=packed.slice(16,packed.size,'image/jpeg');const bytes=new Uint8Array(await image.arrayBuffer());if(safePreviewDimensions(bytes)&&job.epoch===previewEpoch)entry.url=URL.createObjectURL(image)}}if(job.epoch===previewEpoch&&job.node.isConnected&&entry.url)attachPreview(job.node,entry.url)}catch{}finally{previewRunning--;pumpPreviews()}})()}}
 function preview(r){const frame=el('div');frame.className='uic-photo';const body=el('div');body.className='uic-placeholder';body.textContent=r.adult?'Restricted preview':!previewsEnabled?'Preview paused · load page previews':r.type?.startsWith('video/')?'Video · preview unavailable':'Preview unavailable';frame.append(body);if(previewsEnabled&&!r.adult&&!scanning&&!applying){const cached=previewCache.get(r.id);if(cached?.url)attachPreview(body,cached.url);else previewQueue.push({r,node:body,epoch:previewEpoch})}return frame}
 function downloadReport(){const fields=['filename','country','service','branch','style','evidence','review'];const esc=v=>{let x=String(v??'');if(/^\s*[=+@-]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"'};const lines=[fields.join(',')];for(const x of results.values()){const a=x.suggestion;lines.push([x.r.name,a.country,a.category,a.branch,a.style,a.evidence.join('; '),a.strong?'Strong text match':'Review required'].map(esc).join(','))}const blob=new Blob([lines.join('\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='BLACKCELL-uniform-intelligence.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 function panelState(value){if(panelVisible===value)return;panelVisible=value;onPanelVisibility(value)}
 dialog.addEventListener('close',()=>{if(dialog.open)return;previewsEnabled=false;list.replaceChildren();inspector.replaceChildren();clearPreviews();panelState(false)});
 const inbox=()=>getRecords().filter(r=>r.inbox);
 const current=(x,byId)=>!!x&&(byId?byId.get(x.r.id)?.path===x.r.path:inbox().some(r=>r.id===x.r.id&&r.path===x.r.path));
 const enabled=()=>!disposed&&alive();
 const eligible=(x,byId)=>!!x.suggestion.country&&!!x.suggestion.category&&!x.suggestion.conflict&&current(x,byId);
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
  const rows=inbox(),byId=new Map(rows.map(r=>[r.id,r])),valid=[...results.values()].filter(x=>byId.get(x.r.id)?.path===x.r.path);
  const validMap=new Map(valid.map(x=>[x.r.id,x]));for(const id of [...chosen])if(!validMap.has(id)||!eligible(validMap.get(id),byId))chosen.delete(id);
  const strong=valid.filter(x=>x.suggestion.strong).length,review=valid.length-strong;
  stats.textContent=(scanning?'BATCH SCAN RUNNING':valid.length?'BATCH RESULTS':'BATCH QUEUE')+' · '+valid.length+' / '+rows.length+' FILES ANALYZED · '+strong+' STRONG TEXT MATCHES';
  scan.disabled=scanning||applying||!rows.length||!canStart();scan.textContent=valid.length?'Rescan queue':'Start batch scan';
  stop.hidden=!scanning;close.disabled=applying;select.disabled=scanning||applying||!strong;apply.disabled=scanning||applying||!chosen.size||!canStart();
  apply.textContent='Approve & sort '+chosen.size+' selected';for(const x of [embedded,ocr,vision])x.disabled=scanning||applying;
  exportReport.disabled=!valid.length;previewToggle.disabled=scanning||applying||!rows.length;previewToggle.textContent=previewsEnabled?'Pause previews':'Load page previews';engineStatus.textContent=scanning?'Scanning on this device':applying?'Applying approved classifications':canStart()?'Ready · private catalog':'Waiting for private catalog';
  if(!scanning&&!applying)status.textContent=!canStart()?(blockedReason()||'Archive not ready. Refresh and reopen.') : !rows.length?'No unsorted media. Import files before scanning.':last||'Ready · lightweight mode. Load previews only if needed, or start scanning.';
  const counts={all:rows.length,review,scanned:valid.length,approved:chosen.size};for(const [id,label] of views){const b=navButtons.get(id);b.textContent=label+' ('+counts[id]+')';b.setAttribute('aria-pressed',String(view===id))}
  const fill=(node,all,values,selected,label)=>{node.replaceChildren(new Option(all,''),...values.map(v=>new Option(label(v),v)));node.value=values.includes(selected)?selected:''};
  const countriesFound=[...new Set(valid.map(x=>x.suggestion.country).filter(Boolean))].sort(),servicesFound=[...new Set(valid.map(x=>x.suggestion.category).filter(Boolean))].sort();
  if(countryFilter&&!countriesFound.includes(countryFilter))countryFilter='';if(serviceFilter&&!servicesFound.includes(serviceFilter))serviceFilter='';
  fill(countrySelect,'All countries',countriesFound,countryFilter,countryName);fill(serviceSelect,'All services',servicesFound,serviceFilter,x=>x);
  const visible=rows.filter(r=>{const x=validMap.get(r.id),a=x?.suggestion;if(view==='review'&&(!x||a.strong)||view==='scanned'&&!x||view==='approved'&&!chosen.has(r.id))return false;return (!countryFilter||a?.country===countryFilter)&&(!serviceFilter||a?.category===serviceFilter)});
  const pages=Math.max(1,Math.ceil(visible.length/PAGE_SIZE));page=Math.min(pages-1,Math.max(0,page));const items=visible.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE);if(!items.some(r=>r.id===selectedId))selectedId=items[0]?.id||'';
  previewQueue=[];const pageIds=new Set(items.map(r=>r.id));for(const [id,entry] of previewCache)if(!pageIds.has(id)){if(entry.url)URL.revokeObjectURL(entry.url);previewCache.delete(id)}list.replaceChildren();for(const r of items){const x=validMap.get(r.id),a=x?.suggestion;const tile=el('article');tile.className='uic-tile';tile.dataset.selected=String(r.id===selectedId);const pick=btn('',()=>{selectedId=r.id;render()});pick.className='uic-pick';pick.setAttribute('aria-label','Inspect '+r.name);const head=el('div',a?.country?countryName(a.country)+' / '+(a.category||'Unknown service'):'UNCLASSIFIED');head.className='uic-tilehead';const photo=preview(r);const tag=el('span',!a?'QUEUED':a.strong?'STRONG TEXT MATCH':a.conflict?'CONFLICTING EVIDENCE':'NEEDS REVIEW');tag.className='uic-label';tag.dataset.strong=String(!!a?.strong);photo.append(tag);pick.append(head,photo);const foot=el('div');foot.className='uic-tilefoot';const check=el('input');check.type='checkbox';check.checked=chosen.has(r.id);check.disabled=scanning||applying||!x||!eligible(x,byId);check.setAttribute('aria-label','Select '+r.name+' for approval');check.onchange=()=>{if(check.checked)chosen.add(r.id);else chosen.delete(r.id);render()};foot.append(check,el('span',r.name));tile.append(pick,foot);list.append(tile)}
  if(!items.length){const empty=el('p',rows.length?'No files match the current filters.':'Your private batch queue is empty.');empty.className='uic-empty';list.append(empty)}
  prev.disabled=page===0;next.disabled=page>=pages-1;pageLabel.textContent='Page '+(page+1)+' / '+pages+' · '+visible.length+' items';
  inspector.replaceChildren(el('h3','INSPECTOR / CLASSIFICATION'));const r=byId.get(selectedId),x=r&&validMap.get(r.id),a=x?.suggestion;
  if(r){inspector.append(el('strong',r.name),preview(r));const sub=el('small',!a?'Waiting for scan':a.strong?'Strong text evidence · verification required':'Manual review required');sub.className='uic-muted';inspector.append(sub,el('h3','STRUCTURED INTELLIGENCE'));const dl=el('dl');for(const [k,v] of [['Country',a?.country?countryName(a.country):'Unknown'],['Service',a?.category||'Unknown'],['Branch',a?.branch||'Unassigned'],['Uniform style',a?.style||'Unclassified'],['Insignia / gear','Not analyzed'],['Confidence','Not calibrated']])dl.append(el('dt',k),el('dd',v));inspector.append(dl,el('h3','RECOGNITION EVIDENCE'));const evidence=el('div',(a?.evidence||[]).join(' · ')||'No verified evidence yet.');evidence.className='uic-evidence';inspector.append(evidence);if(x?.note)inspector.append(el('small',x.note));const controls=el('div');controls.className='uic-actions';const confirm=btn(chosen.has(r.id)?'✓ Selected':'Select for approval',()=>{chosen.add(r.id);render()},true),reject=btn('Remove selection',()=>{chosen.delete(r.id);render()}),edit=btn('Review / edit',()=>{if(scanning||applying||!canStart()||!current(x))return;dialog.close();manualReview(r,a)});confirm.disabled=scanning||applying||!x||!eligible(x,byId)||!canStart();reject.disabled=scanning||applying||!chosen.has(r.id);edit.disabled=scanning||applying||!x||!canStart();controls.append(confirm,reject,edit);inspector.append(controls,el('small','Files move only when you approve & sort selected items.'))}else inspector.append(el('p','Select a file to inspect its available evidence.'));
  pumpPreviews();
 }
 async function runScan(){
  if(!enabled()||scanning||applying||!canStart())return;
  const files=inbox();if(!files.length)return;
  scanning=true;previewsEnabled=false;clearPreviews();cancelled=false;results.clear();chosen.clear();setBusy(true);progress.max=files.length;progress.value=0;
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
   results.set(r.id,{r,suggestion,note:notes.join(' · ')});progress.value=i+1;if(i===0||(i+1)%10===0||i+1===files.length)render();await new Promise(resolve=>setTimeout(resolve,0))
  }}finally{endWorker();scanning=false;abort=null;setBusy(false);last=(cancelled?'Scan stopped':'Scan finished')+' · '+results.size+' of '+files.length+' analyzed'+(readFailures?' · '+readFailures+' read errors':'')+(modelFailures?' · '+modelFailures+' optional model(s) unavailable':'')+'. No files moved.';if(enabled())render()}
 }
 async function applySelected(){
  if(!enabled()||applying||scanning||!canStart())return;
  const pending=[...chosen].map(id=>results.get(id)).filter(x=>x&&eligible(x));if(!pending.length)return;
  applying=true;previewsEnabled=false;clearPreviews();setBusy(true);progress.max=pending.length;progress.value=0;render();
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
 const pagehide=()=>{cancelled=true;abort?.abort();endWorker();previewsEnabled=false;clearPreviews()};window.addEventListener('pagehide',pagehide);
 return {open(){if(!enabled()||dialog.open)return;try{previewsEnabled=false;clearPreviews();panelState(true);dialog.showModal();render()}catch(e){status.textContent='Unable to open scanner: '+String(e?.message||e).slice(0,180);if(!dialog.open)panelState(false)}},dispose(){disposed=true;cancelled=true;abort?.abort();endWorker();window.removeEventListener('pagehide',pagehide);clearPreviews();panelState(false);if(dialog.open)dialog.close();dialog.remove()}};
}

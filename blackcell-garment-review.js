/* Original photographs stay in the authenticated browser. Only reviewed boxes,
 * manual garment labels and non-spatial textile totals enter the review API. */
const fields = {
  country:'Country', organization:'Organization', branch:'Branch', uniformType:'Uniform type',
  fabric:'Fabric', color:'Color', pattern:'Pattern', characteristics:'Garment characteristics'
};
const labels = Object.keys(fields).slice(0,4);
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
const parts = ['x','y','width','height'];
const limit = 10000;
export function validBox(b) {
  return Array.isArray(b) && b.length===4 && b.every(n=>Number.isInteger(n)&&n>=0) &&
    b[2]>=10 && b[3]>=10 && b[0]+b[2]<=limit && b[1]+b[3]<=limit;
}
export function adjustBox([x,y,w,h], mode, dx,dy) {
  if(mode==='move') return [clamp(x+dx,0,limit-w),clamp(y+dy,0,limit-h),w,h];
  let a=x,b=y,c=x+w,d=y+h;
  if(mode.includes('w'))a=clamp(x+dx,0,c-10);
  if(mode.includes('n'))b=clamp(y+dy,0,d-10);
  if(mode.includes('e'))c=clamp(c+dx,a+10,limit);
  if(mode.includes('s'))d=clamp(d+dy,b+10,limit);
  return [a,b,c-a,d-b];
}
export function totals(bytes) {
  if(bytes.length!==64*64*4)throw Error('Incomplete textile sample.');
  const out={red:0,green:0,blue:0,light:0,squared:0,edges:0};
  const row=new Uint8Array(64);
  for(let i=0;i<4096;i++){
    const j=i*4,x=i%64,r=bytes[j],g=bytes[j+1],b=bytes[j+2];
    const l=Math.round((299*r+587*g+114*b)/1000);
    out.red+=r;out.green+=g;out.blue+=b;out.light+=l;out.squared+=l*l;
    if(x)out.edges+=Math.abs(l-row[x-1]);
    if(i>=64)out.edges+=Math.abs(l-row[x]);
    row[x]=l;
  }
  return out;
}
function measure(image,box){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const [x,y,w,h]=box, sx=image.naturalWidth/limit, sy=image.naturalHeight/limit;
  const left=Math.ceil(x*sx),top=Math.ceil(y*sy);
  const width=Math.floor((x+w)*sx)-left,height=Math.floor((y+h)*sy)-top;
  if(width<4||height<4)throw Error('Enlarge the region to cover at least four pixels per side.');
  try{
    ctx.fillStyle='#fff';ctx.fillRect(0,0,64,64);
    ctx.drawImage(image,left,top,width,height,0,0,64,64);
    return totals(ctx.getImageData(0,0,64,64).data);
  }finally{canvas.width=canvas.height=0}
}
export function serialize(regions,dimensions,revision,sample){
  const rows=regions.map((r,i)=>{
    if(!validBox(r.box)||r.textileOnly!==true)throw Error('Confirm garment-only content in region '+(i+1)+'.');
    const row={id:r.id,box:[...r.box],verified:r.verified===true,textileOnly:true};
    for(const k in fields)row[k]=r[k].trim();
    if(row.verified&&labels.some(k=>!row[k]))throw Error('Complete the four classification fields in region '+(i+1)+'.');
    row.sample=sample(row.box);
    return row;
  });
  return {dimensions,expectedRevision:revision,regions:rows,confirmVerified:rows.filter(r=>r.verified).map(r=>r.id)};
}
// Compare fields as well as the revision. Never treat an HTTP success alone as a save.
export function verifySaved(record, data, photo) {
  checkRecord(record,photo,data.dimensions);
  const mismatch = record.revision!==data.expectedRevision+1 ||
    record.regions.length!==data.regions.length || record.regions.some((r,i)=>{
      const sent=data.regions[i];
      return r.id!==sent.id || r.verified!==sent.verified || r.textileOnly!==sent.textileOnly ||
        r.box.some((v,j)=>v!==sent.box[j]) || Object.keys(fields).some(k=>r[k]!==sent[k]);
    });
  if(mismatch)throw Error('Server revision does not match your edits. Reload to inspect it.');
  return record;
}
export function isPhoto(r){
  return !!r&&!r.adult&&/^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(r.type||'')&&/^[a-f0-9]{64}$/.test(r.hash||'');
}
function checkRecord(record,hash,dimensions){
  if(!record||record.photo!==hash||!Number.isSafeInteger(record.revision)||record.revision<0||
     !Array.isArray(record.regions)||record.regions.length>64||
     (record.revision>0&&JSON.stringify(record.dimensions)!==JSON.stringify(dimensions))||
     record.regions.some(r=>!validBox(r.box)||typeof r.id!=='string'||typeof r.verified!=='boolean'||
      r.textileOnly!==true||!Object.keys(fields).every(k=>typeof r[k]==='string')||
      !/^#[0-9a-f]{6}$/.test(r.evaluation?.averageColor)||
      ![r.evaluation.lumaDeviation,r.evaluation.neighborDifference].every(Number.isFinite)))
    throw Error('Review unavailable or original dimensions changed. No records replaced.');
  return record;
}
const template=`
<style>
*{box-sizing:border-box}dialog{color-scheme:dark;background:#101418;color:#f2f4f6;padding:0;border:1px solid #404750;border-radius:15px;width:min(1500px,98vw);height:96dvh;max-height:98dvh;max-width:99vw;font:14px/1.42 system-ui,sans-serif;overflow:hidden}
dialog[open]{display:flex;flex-direction:column}dialog::backdrop{background:#040607dd}
header,footer,.bar{display:flex;align-items:center;gap:9px;flex-wrap:wrap}header,footer{padding:10px 14px;background:#191e25}
header{border-bottom:1px solid #333b46}header strong{letter-spacing:.08em;font-size:12px;color:#ff96a7}
button,input,select{font:inherit;color:inherit;background:#242b35;border:1px solid #46505e;border-radius:8px;padding:9px;min-height:42px;min-width:0}
button{touch-action:manipulation;cursor:pointer;font-weight:550}button:hover{background:#353f50}button:disabled{opacity:.45;cursor:default}
button[aria-pressed=true],#save{background:#a32742;border-color:#d0526d}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #76cbff}
#photos{flex:1;max-width:48vw}main{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) clamp(300px,32%,410px)}
section{display:flex;flex-direction:column;min-height:0;min-width:0}.bar{padding:9px 12px}
#viewport{flex:1;overflow:auto;background:#06090c;overscroll-behavior:contain;position:relative}
#stage{position:relative;margin:auto;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
img{display:block;width:100%;height:100%;pointer-events:none}
#stage.draw,.rect,.handle{touch-action:none}#stage.draw{cursor:crosshair}#stage.draw .rect{pointer-events:none}
.rect{position:absolute;border:2px dashed #ffd077;box-shadow:0 0 0 1px #111;cursor:move}
.rect.ok{border-color:#65dfc2;border-style:solid}.rect.active{outline:2px solid white;outline-offset:2px;background:#79c5fc18;z-index:2}
.rect span{position:absolute;left:0;top:0;pointer-events:none;background:#10151dec;font-size:13px;font-weight:bold;padding:2px 7px}
.handle{position:absolute;width:34px;height:34px;display:grid;place-items:center;transform:translate(-50%,-50%)}
.handle:before{content:'';width:14px;height:14px;border-radius:50%;background:white;box-shadow:0 0 0 2px #12425c}
aside{min-height:0;overflow:auto;border-left:1px solid #333b46;padding:14px;background:#151a21}
.regionHead{position:sticky;top:-14px;padding:12px 0 4px;z-index:3;background:#151a21;border-bottom:1px solid #303741}aside{scroll-padding-top:112px}h2{font-size:15px;margin:0 0 10px}h3{font-size:12px;letter-spacing:.06em;text-transform:uppercase;margin:16px 0 6px;color:#bdc9d8}
#tabs{display:flex;gap:6px;overflow-x:auto;padding:3px 0 8px}#tabs button{flex:none;font-size:13px}
label{display:grid;gap:4px;margin:8px 0;color:#c3ccd6;font-size:13px;min-width:0}
label input,label select{width:100%;color:white;font-size:16px}
.check{display:flex;align-items:flex-start;gap:9px;padding:8px 0}.check input{width:21px;height:21px;min-height:0;flex:none;margin:0;accent-color:#c93051}
#coords{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}#coords input{padding:6px}
small,#hint,#status{color:#bcc7d6;overflow-wrap:anywhere}#hint{padding:9px 12px;font-size:13px}
#status{flex:1;min-width:150px}#status.warn{color:#ffc792}
#evaluation{background:#202b34;border-radius:8px;padding:10px;line-height:1.6}#evaluation b{display:inline-block;width:16px;height:16px;vertical-align:middle;border-radius:3px;border:1px solid #fff8}
[hidden]{display:none!important}fieldset{border:0;padding:0;margin:0;min-width:0}
@media(max-width:740px){dialog{width:100vw;height:100dvh;max-width:100vw;max-height:100dvh;border-radius:0}main{display:flex;flex-direction:column;overflow:auto}section{flex:none;height:54dvh}aside{overflow:visible;border:0}.regionHead{top:0}header strong{display:none}#photos{max-width:none}header,footer,.bar{padding:7px;gap:6px}button{font-size:13px;padding:8px}#status{font-size:12px}}
</style>
<dialog aria-label="Garment review">
<header><strong>VOSTEK / GARMENT REVIEW</strong><select id="photos" aria-label="Archive photograph"></select><button id="reload">Reload</button><button id="close">Close</button></header>
<main>
<section>
<div class="bar"><button id="draw">Draw region</button><button id="pan">Pan</button>
<button id="minus" aria-label="Zoom out">−</button><button id="plus" aria-label="Zoom in">+</button><button id="fit">Fit</button><button id="native">1:1</button><small id="size"></small></div>
<div id="viewport"><div id="stage"><img alt="Authorized archive original" draggable="false"><div id="boxes"></div></div></div>
<div id="hint">Select Draw region, then drag over fabric only. Drag a box to move it or its corners to resize.</div>
</section>
<aside><div class="regionHead"><h2 id="summary">Garment regions</h2><div id="tabs"></div></div>
<small id="empty">Mark each garment separately. Exclude faces, skin, name tapes, personal identifiers and backgrounds. Do not enter personal information.</small>
<fieldset id="editor" hidden>
<label class="check"><input id="textileOnly" type="checkbox">I checked this box. It contains only authorized garment material, with no people, faces or identifying details.</label>
<details><summary>Adjust box (%)</summary><div id="coords"></div></details>
<h3>Manual classification</h3><small>Describe the uniform only. No person or affiliation is inferred.</small>
<div id="classification"></div>
<label class="check"><input id="verified" type="checkbox">I manually verified all four classification fields for this garment.</label>
<h3>Textile observations</h3><div id="observations"></div>
<h3>Measured appearance</h3><div id="evaluation"></div>
<p><small>Values reflect lighting and framing. Material and pattern are manual observations. No confidence scores or DINOv2 inference.</small></p>
<button id="remove">Remove region</button>
</fieldset></aside>
</main>
<footer><button id="older" hidden>Previous revision</button><button id="latest" hidden>Latest</button><div id="status" role="status"></div><button id="save">Save review</button></footer>
</dialog>`;

export function openGarmentReview({host,photos,initial,countries,readOriginal,request,alive,onClose,storage='Private server'}){
  const root=document.createElement('div');
  const ui=root.attachShadow({mode:'open'});
  ui.innerHTML=template;
  const $=id=>ui.getElementById(id);
  const dialog=ui.querySelector('dialog'),image=ui.querySelector('img'),stage=$('stage'),viewport=$('viewport');
  const list=photos.filter(isPhoto);
  if(!list.length)throw Error('No eligible photographs in the private catalog.');
  for(const photo of list)$('photos').add(new Option(photo.name,photo.id));
  let photo=initial&&list.find(p=>p.id===initial.id)||list[0];
  let historical=false,regions=[],revision=0,selection=-1,dirty=false,ready=false,busy=false,closed=false;
  let url='',zoom=1,mode='pan',drag=null,epoch=0,syncing=false,conflict=false,timer;
  const active=()=>regions[selection];
  const live=()=>!closed&&alive();
  const dimensions=()=>[image.naturalWidth,image.naturalHeight];
  const message=(text,warn=false)=>{
    $('status').textContent=text;
    $('status').className=warn?'warn':'';
  };
  const create=(type,text)=>{const n=document.createElement(type);n.textContent=text;return n};
  function lock(){
    $('editor').disabled=busy||!ready||historical;
    $('older').hidden=revision<2||!ready;
    $('older').disabled=busy||!!drag||dirty;
    $('latest').hidden=!historical;
    $('latest').disabled=busy;
    $('save').hidden=historical;
    $('photos').disabled=$('reload').disabled=busy||!!drag;
    $('save').disabled=busy||!ready||!dirty||!!drag||conflict;
    for(const key of ['draw','pan','minus','plus','fit','native'])$(key).disabled=busy||!ready;
    $('draw').disabled ||= historical||regions.length>=64;
  }
  function change(){
    dirty=true;lock();
    message(conflict?'A newer revision exists. Reload to discard local edits.':'Unsaved changes · '+storage+' · Revision '+revision,true);
  }
  function updateBadges(){
    const pending=regions.filter(r=>!r.verified).length;
    $('summary').textContent=regions.length+(regions.length===1?' region · ':' regions · ')+pending+' unclassified';
    const tabs=$('tabs');tabs.replaceChildren();
    regions.forEach((r,i)=>{
      const tab=create('button',(i+1)+' · '+(r.verified?'Verified':'Review'));
      tab.setAttribute('aria-pressed',String(i===selection));
      tab.disabled=busy;
      tab.onclick=()=>{if(!drag&&!busy){selection=i;ui.querySelector('aside').scrollTop=0;setMode('pan');paint()}};
      tabs.append(tab);
    });
    const current=tabs.children[selection];
    if(current)tabs.scrollLeft=Math.max(0,current.offsetLeft-tabs.firstElementChild.offsetLeft-12);
    $('editor').setAttribute('aria-label','Region '+(selection+1));
  }
  function drawBoxes(){
    const boxes=$('boxes');boxes.replaceChildren();
    regions.forEach((r,index)=>{
      const n=create('div','');
      n.dataset.index=String(index);
      n.className='rect'+(index===selection?' active':'')+(r.verified?' ok':'');
      const [x,y,w,h]=r.box;
      Object.assign(n.style,{left:x/100+'%',top:y/100+'%',width:w/100+'%',height:h/100+'%'});
      n.append(create('span',String(index+1)));
      if(!historical&&index===selection)for(const corner of ['nw','ne','sw','se']){
        const handle=create('div','');handle.className='handle';handle.dataset.corner=corner;
        handle.style.left=corner.endsWith('w')?'0%':'100%';
        handle.style.top=corner.startsWith('n')?'0%':'100%';
        handle.style.cursor=corner+'-resize';n.append(handle);
      }
      boxes.append(n);
    });
  }
  function controls(){
    const r=active();if(!r)return;
    $('verified').checked=r.verified;
    $('verified').disabled=!r.textileOnly||labels.some(k=>!r[k].trim());
    $('textileOnly').checked=r.textileOnly;
    const out=$('evaluation'),ev=r.evaluation;
    out.textContent='Confirm the garment-only box and save to measure its appearance.';
    if(ev){
      const chip=create('b','');chip.style.backgroundColor=ev.averageColor;
      out.replaceChildren(chip,' Mean color '+ev.averageColor,create('br',''),
        'Lightness deviation '+ev.lumaDeviation+' / 255',create('br',''),
        'Mean neighboring difference '+ev.neighborDifference+' / 255');
    }
  }
  function paint(){
    updateBadges();drawBoxes();lock();
    const r=active();
    $('empty').hidden=!!r;$('editor').hidden=!r;
    if(!r)return;
    for(const key in fields)$(key).value=r[key];
    parts.forEach((k,i)=>$(k).value=String(r.box[i]/100));
    controls();
  }
  function invalidateBox(r){
    r.verified=false;r.textileOnly=false;delete r.evaluation;delete r.verifiedAt;
  }
  for(const [key,title] of Object.entries(fields)){
    const input=document.createElement(key==='country'?'select':'input');
    if(key==='country'){
      input.add(new Option('Unclassified',''));
      for(const [code,name] of countries)input.add(new Option(name,code));
    }else{
      input.maxLength=key==='characteristics'?240:96;input.autocomplete='off';
    }
    input.id=key;const label=create('label',title);label.append(input);
    $(labels.includes(key)?'classification':'observations').append(label);
    input.oninput=()=>{
      const r=active();r[key]=input.value;r.verified=false;delete r.verifiedAt;
      change();controls();updateBadges();drawBoxes();
    };
  }
  parts.forEach((key,index)=>{
    const input=document.createElement('input');input.type='number';input.step='0.01';
    input.min='0';input.max='100';input.id=key;input.inputMode='decimal';
    const label=create('label',['Left','Top','Width','Height'][index]);label.append(input);$('coords').append(label);
    input.onchange=()=>{
      const r=active(),box=[...r.box];box[index]=Math.round(input.valueAsNumber*100);
      if(!validBox(box)){input.value=String(r.box[index]/100);message('Keep the box inside the photo. Minimum side is 0.1%.',true);return}
      if(box[index]!==r.box[index]){r.box=box;invalidateBox(r);change();paint()}
    };
  });
  $('textileOnly').onchange=()=>{
    const r=active();r.textileOnly=$('textileOnly').checked;
    if(!r.textileOnly)invalidateBox(r);
    change();paint();
  };
  $('verified').onchange=()=>{active().verified=$('verified').checked;change();paint()};
  $('remove').onclick=()=>{
    if(!window.confirm('Remove this region from the next revision? The original stays unchanged.'))return;
    regions.splice(selection,1);selection=Math.min(selection,regions.length-1);
    change();paint();
  };
  function setMode(next){
    mode=next;stage.classList.toggle('draw',mode==='draw');
    for(const k of ['draw','pan'])$(k).setAttribute('aria-pressed',String(k===mode));
    $('hint').textContent=mode==='draw'?'Drag a rectangle over fabric only. Exclude faces, skin, names and other personal details.':
      'Pan on the photo. Drag a box to move it or its corners to resize. Choose Draw region for another garment.';
  }
  function scale(next){
    if(!ready)return;
    const [w,h]=dimensions();
    const old=stage.getBoundingClientRect(),frame=viewport.getBoundingClientRect();
    const cx=old.width?clamp((frame.left+viewport.clientWidth/2-old.left)/old.width,0,1):0.5;
    const cy=old.height?clamp((frame.top+viewport.clientHeight/2-old.top)/old.height,0,1):0.5;
    const fit=Math.min(viewport.clientWidth/w,viewport.clientHeight/h,1);
    zoom=clamp(next||fit,fit,Math.max(2,fit*8));
    stage.style.width=w*zoom+'px';stage.style.height=h*zoom+'px';
    viewport.scrollLeft=cx*w*zoom-viewport.clientWidth/2;
    viewport.scrollTop=cy*h*zoom-viewport.clientHeight/2;
    $('size').textContent=w+' × '+h+' · '+Math.round(zoom*100)+'%';
  }
  $('plus').onclick=()=>scale(zoom*1.5);$('minus').onclick=()=>scale(zoom/1.5);
  $('fit').onclick=()=>scale(0);$('native').onclick=()=>scale(1);
  $('draw').onclick=()=>setMode('draw');$('pan').onclick=()=>setMode('pan');
  function point(e){
    const b=stage.getBoundingClientRect();
    return [clamp(Math.round((e.clientX-b.left)*limit/b.width),0,limit),
            clamp(Math.round((e.clientY-b.top)*limit/b.height),0,limit)];
  }
  stage.onpointerdown=e=>{
    if(!ready||busy||drag||e.button!==0||!e.isPrimary)return;
    const hit=e.target.closest('.rect');
    if(historical){
      if(hit){selection=Number(hit.dataset.index);paint()}
      return;
    }
    const kind=mode==='draw'?'draw':hit?e.target.dataset.corner||'move':null;
    if(!kind||kind==='draw'&&regions.length>=64)return;
    const [x,y]=point(e);
    e.preventDefault();stage.setPointerCapture(e.pointerId);
    const before=selection;
    if(kind==='draw'){
      const r={id:crypto.randomUUID(),box:[x,y,0,0],verified:false,textileOnly:false};
      for(const key in fields)r[key]='';
      regions.push(r);selection=regions.length-1;
    }else selection=Number(hit.dataset.index);
    drag={before,x,y,kind,id:e.pointerId,box:[...active().box]};
    lock();drawBoxes();
  };
  stage.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const [x,y]=point(e),dx=x-drag.x,dy=y-drag.y;
    active().box=drag.kind==='draw'?[Math.min(x,drag.x),Math.min(y,drag.y),Math.abs(dx),Math.abs(dy)]:
      adjustBox(drag.box,drag.kind,dx,dy);
    drawBoxes();
  };
  function finish(e,cancel){
    if(!drag||e.pointerId!==drag.id)return;
    const r=active(),d=drag;drag=null;
    if(!cancel)ui.querySelector('aside').scrollTop=0;
    if(cancel||!validBox(r.box)){
      if(d.kind==='draw'){regions.pop();selection=d.before}else r.box=d.box;
    }else if(r.box.some((v,i)=>v!==d.box[i])){
      invalidateBox(r);change();setMode('pan');
    }
    paint();
  }
  stage.onpointerup=e=>finish(e,false);
  stage.onpointercancel=stage.onlostpointercapture=e=>finish(e,true);
  function accept(record,previous=false){
    historical=previous;
    const id=active()?.id;
    revision=record.revision;regions=record.regions;
    selection=regions.length?Math.max(0,regions.findIndex(r=>r.id===id)):-1;
    dirty=false;conflict=false;paint();
    message((historical?'Read-only history · ':'')+storage+' · Revision '+revision+(record.savedAt?' · '+new Date(record.savedAt).toLocaleString():' · No regions saved'));
  }
  function clearImage(){
    image.removeAttribute('src');if(url)URL.revokeObjectURL(url);url='';
    $('size').textContent='';stage.style.width=stage.style.height='0px';
  }
  function discard(){return !dirty||window.confirm('Discard unsaved garment edits?')}
  async function load(target){
    if(!live()||busy||drag||!discard()){$('photos').value=photo.id;return}
    const token=++epoch;busy=true;ready=false;dirty=false;conflict=false;
    historical=false;photo=target;$('photos').value=photo.id;
    clearImage();regions=[];selection=-1;paint();setMode('pan');
    message('Reading authorized original and review…');
    try{
      const record=await request('garment_read',photo,{});
      if(token!==epoch||!live())return;
      const blob=await readOriginal(photo);
      if(token!==epoch||!live())return;
      url=URL.createObjectURL(blob);image.src=url;await image.decode();
      if(token!==epoch||!live())return;
      checkRecord(record,photo.hash,dimensions());
      ready=true;scale(0);accept(record);
      ui.querySelector('aside').scrollTop=0;
      if(!regions.length)setMode('draw');
    }catch(e){
      if(token===epoch&&live()){
        clearImage();message('Cannot open review. '+e.message,true);
      }
    }finally{if(token===epoch&&live()){busy=false;paint()}}
  }
  $('photos').onchange=()=>load(list.find(p=>p.id===$('photos').value));
  // Refresh the review against the same digest without downloading the original again.
  $('reload').onclick=()=>{
    if(!ready)return load(photo);
    if(discard())return browse(false,true);
  };
  async function browse(previous,reload=false){
    if(!live()||!ready||busy||(dirty&&!reload)||drag)return;
    const token=++epoch, wanted=revision-1;
    busy=true;lock();
    try{
      const record=await request('garment_read',photo,previous?{revision:wanted}:{});
      if(!live()||token!==epoch)return;
      checkRecord(record,photo.hash,dimensions());
      if(!previous&&record.revision<revision)throw Error('Missing current revision. Review storage may have changed.');
      if(previous&&record.revision!==wanted)throw Error('Historical revision unavailable.');
      setMode('pan');accept(record,previous);
    }catch(e){if(live()&&token===epoch)message(e.message,true)}
    finally{if(live()&&token===epoch){busy=false;paint()}}
  }
  $('older').onclick=()=>browse(true);
  $('latest').onclick=()=>browse(false);
  $('save').onclick=async()=>{
    if(historical||!ready||!live()||!dirty||busy||drag||conflict)return;
    const unchecked=regions.findIndex(r=>!r.textileOnly);
    if(unchecked!==-1){
      selection=unchecked;paint();ui.querySelector('aside').scrollTop=0;
      message('Confirm garment-only content in region '+(unchecked+1)+'.',true);return;
    }
    const verified=regions.filter(r=>r.verified).length;
    if(verified&&!window.confirm('Confirm manual verification of '+verified+' garment classification(s)? No whole-photo tags will change.'))return;
    const token=++epoch;
    busy=true;paint();message('Saving garment review…');
    try{
      const data=serialize(regions,dimensions(),revision,box=>measure(image,box));
      const record=await request('garment_save',photo,data);
      if(!live()||token!==epoch)return;
      verifySaved(record,data,photo.hash);
      message('Checking the saved revision…');
      const saved=await request('garment_read',photo,{revision:record.revision});
      if(!live()||token!==epoch)return;
      verifySaved(saved,data,photo.hash);
      if(saved.savedAt!==record.savedAt||saved.regions.some((region,i)=>{
        const ev=record.regions[i].evaluation;
        return region.verifiedAt!==record.regions[i].verifiedAt||
          ['method','averageColor','lumaDeviation','neighborDifference'].some(k=>region.evaluation[k]!==ev[k]);
      }))throw Error('Saved measurements or verification timestamps changed. Reload to check.');
      accept(saved);
    }catch(e){
      if(live()&&token===epoch){
        conflict=/revision conflict/i.test(e.message);
        message('Save unconfirmed. '+e.message,true);
      }
    }finally{if(live()&&token===epoch){busy=false;paint()}}
  };
  async function sync(){
    if(historical||!live()||!ready||busy||syncing||drag||document.hidden||conflict)return;
    const token=epoch;
    syncing=true;
    try{
      const record=await request('garment_read',photo,{});
      if(!live()||token!==epoch||busy||drag)return;
      checkRecord(record,photo.hash,dimensions());
      if(record.revision>revision){
        if(dirty){conflict=true;change()}else accept(record);
      }else if(record.revision<revision){
        conflict=true;lock();message('Review history changed. Reload before editing.',true);
      }else if(!dirty)message(storage+' · Revision '+revision+' · Synced');
    }catch{
      if(live()&&token===epoch)message('Sync unavailable. Check connection before saving. Local edits retained.',true);
    }finally{syncing=false}
  }
  const resize=new ResizeObserver(()=>{if(!drag)scale(zoom)});
  function warn(e){if(dirty||busy){e.preventDefault();e.returnValue=''}}
  function dispose(){
    if(closed)return;
    closed=true;epoch++;clearInterval(timer);resize.disconnect();
    window.removeEventListener('beforeunload',warn);window.removeEventListener('pagehide',dispose);
    document.removeEventListener('visibilitychange',sync);
    clearImage();regions=[];if(dialog.open)dialog.close();root.remove();onClose();
  }
  function close(){
    if(busy&&ready){message('Wait for the server receipt before closing.',true);return}
    if(discard())dispose();
  }
  dialog.oncancel=e=>{e.preventDefault();close()};
  dialog.onclose=dispose;$('close').onclick=close;
  host.append(root);
  try{dialog.showModal()}catch(e){root.remove();throw e}
  resize.observe(viewport);window.addEventListener('beforeunload',warn);
  window.addEventListener('pagehide',dispose);document.addEventListener('visibilitychange',sync);
  timer=setInterval(()=>{if(!live())dispose();else void sync()},20000);
  void load(photo);
  return {dispose};
}

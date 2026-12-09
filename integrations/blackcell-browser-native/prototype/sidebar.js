const $=id=>document.getElementById(id);
const status=s=>$("status").textContent=s;
let currentWindow;
async function render(){
 const w=await browser.windows.getCurrent();currentWindow=w.id;
 const {tabGroups={}}=await browser.storage.local.get("tabGroups");
 const tabs=await browser.tabs.query({windowId:w.id});
 $("tabs").replaceChildren();
 for(const t of tabs.filter(t=>(tabGroups[t.id]||"Personal")===$("group").value)){
  const b=document.createElement("button");b.className="tab"+(t.active?" active":"");b.textContent=t.title||"Untitled tab";b.addEventListener("click",()=>browser.tabs.update(t.id,{active:true}).catch(e=>status(e.message)));$("tabs").append(b);
 }
 if(!$("tabs").childElementCount){const p=document.createElement("p");p.className="muted";p.textContent="No tabs in this workspace.";$("tabs").append(p)}
}
function safe(fn){return ()=>Promise.resolve().then(fn).catch(e=>status(e.message))}
$("group").addEventListener("change",safe(render));
$("assign").addEventListener("click",safe(async()=>{const [t]=await browser.tabs.query({windowId:currentWindow,active:true});if(!t)return;await browser.runtime.sendMessage({type:"assign",tabId:t.id,group:$("group").value});await render()}));
$("new").addEventListener("click",safe(async()=>{const t=await browser.tabs.create({windowId:currentWindow,url:browser.runtime.getURL("start.html")});await browser.runtime.sendMessage({type:"assign",tabId:t.id,group:$("group").value});await render()}));
$("downloads").addEventListener("click",async()=>{try{if(!await browser.permissions.request({permissions:["downloads"]})){status("Download permission not granted.");return}const rows=await browser.downloads.search({limit:5,orderBy:["-startTime"]});$("downloadList").replaceChildren();for(const d of rows){const p=document.createElement("div");p.className="download";p.textContent=(d.filename||"Download").split(/[\\/]/).pop()+" · "+d.state;$("downloadList").append(p)}if(!rows.length)$("downloadList").textContent="No recent downloads."}catch(e){status(e.message)}});
$("save").addEventListener("click",safe(async()=>{await browser.storage.local.set({eclipseNote:$("notes").value.slice(0,10000)});status("Saved locally.")}));
browser.storage.local.get("eclipseNote").then(x=>$("notes").value=x.eclipseNote||"").catch(()=>{});
browser.tabs.onCreated.addListener(safe(render));browser.tabs.onUpdated.addListener(safe(render));browser.tabs.onRemoved.addListener(safe(render));browser.tabs.onActivated.addListener(safe(render));safe(render)();

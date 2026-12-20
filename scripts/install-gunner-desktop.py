"""Install the owner desktop simulation into a bind-mounted BLACKCELL OS release."""
import hashlib, json, os, subprocess, tempfile, urllib.request
from pathlib import Path
REV='41c74f8b258b2eeb39435d4d086413c0b0d9bbd9'
BASE='https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/'+REV+'/'
CORE='blackcell-gunner-core.js'
LAUNCHER=r'''
// Gunner Neural Core desktop integration v1 (simulation only)
;(()=>{
 const shell=$('desktop');
 if(!shell||preview)return;
 const valid=uid=>!!uid&&uid===storeProfile&&contextAllowed()&&trainingAccess('globaluniform')&&!appProtected('gunner')&&!appProtected('globaluniform');
 const core=document.createElement('button');
 core.type='button';
 core.title='Open Gunner Neural Core · Simulation';
 core.setAttribute('aria-label',core.title);
 core.style.cssText='position:absolute;pointer-events:auto;z-index:2;width:94px;height:90px;display:grid;justify-items:center;align-content:center;gap:5px;background:transparent;border:0;color:white;font:600 12px/1.15 system-ui;text-shadow:0 1px 5px black;cursor:pointer';
 core.innerHTML='<svg width="52" height="52" viewBox="0 0 52 52" style="background:linear-gradient(140deg,#47474f,#17171e 55%,#401520);border-radius:14px;box-shadow:inset 0 0 0 1px #ffffff44,0 5px 16px #0006" fill="none" stroke="#f5dfe3" stroke-width="1.7"><path d="M26 12C21 6 15 11 15 16Q8 18 11 26Q7 34 15 36C16 44 25 43 26 38C29 44 37 43 37 36Q45 34 41 26Q44 18 37 16C37 11 31 6 26 12V38M15 16L20 21 16 29 22 34M37 16L32 21 36 29 30 34M20 21H32"/><g fill="#ff405b" stroke="none"><circle cx="20" cy="21" r="3"/><circle cx="32" cy="21" r="3"/><circle cx="16" cy="29" r="2.5"/><circle cx="36" cy="29" r="2.5"/></g></svg><span>Gunner<br>Neural Core</span>';
 let panel=null,account=null,layer=null;
 function closeCore(){
  if(!panel)return;
  const old=panel;panel=null;
  old.close();old.remove();
 }
 function clear(){closeCore();core.remove();account=null}
 shell.addEventListener('bc:unmount-core',clear);
 window.addEventListener('pagehide',clear);
 core.onclick=async()=>{
  const s=account;if(!valid(s)||panel)return;
  const win=document.createElement('dialog');
  win.setAttribute('aria-label','Gunner Neural Core simulation');
  win.style.cssText='position:fixed;inset:0;margin:auto;width:96vw;height:92dvh;max-width:96vw;max-height:92dvh;background:#0c1014;color:white;border:1px solid #555964;border-radius:14px;padding:0;overflow:hidden;box-shadow:0 18px 90px #000c';
  const bar=document.createElement('div');
  bar.style.cssText='height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;font:600 13px system-ui';
  bar.textContent='Gunner Neural Core · Simulation';
  const close=document.createElement('button');
  close.type='button';close.textContent='Close ×';
  close.style.cssText='cursor:pointer;border:1px solid #ffffff35;border-radius:7px;background:#292c33;color:white;padding:6px 12px';
  close.onclick=closeCore;
  win.oncancel=e=>{e.preventDefault();closeCore()};
  const content=document.createElement('div');
  content.style.cssText='height:calc(100% - 44px);color:#ddd';
  content.textContent='Loading neural map…';
  bar.append(close);win.append(bar,content);shell.append(win);
  panel=win;win.showModal();
  try{
   const {default:html}=await import('./blackcell-gunner-core.js?v=1');
   if(panel!==win)return;
   if(!valid(s)){closeCore();return}
   const view=document.createElement('iframe');
   view.title='Interactive neural map · simulated telemetry';
   view.setAttribute('sandbox','allow-scripts');
   view.referrerPolicy='no-referrer';
   view.style.cssText='display:block;width:100%;height:100%;border:0';
   view.srcdoc=html;
   content.replaceChildren(view);
  }catch{
   if(panel===win)content.textContent='Neural map unavailable. Close and reopen to retry.';
  }
 };
 function position(){
  const rect=layer.getBoundingClientRect();
  const busy=Array.from(layer.children).filter(n=>n!==core&&!n.hidden).map(n=>n.getBoundingClientRect());
  for(let x=10;x+94<=rect.width;x+=98)for(let y=8;y+90<=rect.height;y+=96){
   const left=rect.left+x,top=rect.top+y;
   if(!busy.some(r=>r.width&&r.height&&r.right>left&&r.left<left+94&&r.bottom>top&&r.top<top+90)){
    core.style.left=x+'px';core.style.top=y+'px';return;
   }
  }
  core.style.left='10px';core.style.top='8px';
 }
 const watch=new MutationObserver(()=>sync(true));
 function sync(reflow=false){
  if(!valid(storeProfile)){if(account)clear();return}
  if(account!==storeProfile){clear();account=storeProfile}
  const next=shell.querySelector('.bc-unified-home-layer');
  if(layer!==next){watch.disconnect();layer=next;if(layer)watch.observe(layer,{childList:true})}
  if(!layer||layer.hidden){core.remove();return}
  if(core.parentNode!==layer){layer.append(core);position()}
  else if(reflow)position();
 }
 addEventListener('resize',()=>sync(true));
 addEventListener('blackcell:desktop-ready',()=>sync(true));
 new MutationObserver(()=>sync()).observe(shell,{attributes:true,attributeFilter:['hidden','class']});
 setInterval(()=>sync(),1000);
 sync();
})();
'''
OS='blackcell-os.js'
HOME='blackcell-os.html'
def check(ok,msg):
    if not ok: raise SystemExit(msg)
def read(url):
    with urllib.request.urlopen(url,timeout=20) as r:
        return r.read()
def fetch(name,digest):
    data=read(BASE+name)
    check(hashlib.sha256(data).hexdigest()==digest,'Source verification failed: '+name)
    return data
def docker(*args):
    return subprocess.check_output(['docker',*args],text=True)
def served(name):
    return read('http://127.0.0.1:3180/'+name+'?check='+REV)
def put(path,data):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        tmp=Path(f.name)
        f.write(data)
    try:
        if path.exists():
            st=path.stat()
            os.chown(tmp,st.st_uid,st.st_gid)
            os.chmod(tmp,st.st_mode & 0o777)
        else: os.chmod(tmp,0o644)
        os.replace(tmp,path)
    finally: tmp.unlink(missing_ok=True)
def main():
    ids=docker('ps','-q','--filter','publish=3180').split()
    if not ids:
        ids=docker('ps','-q').split()
    matches=[]
    for container in ids:
        cfg=json.loads(docker('inspect',container))[0]
        binds=cfg['NetworkSettings']['Ports'].get('80/tcp') or []
        if not any(p['HostPort']=='3180' for p in binds): continue
        for m in cfg['Mounts']:
            if m['Type']=='bind' and m['Destination']=='/usr/share/nginx/html':
                matches.append(Path(m['Source']))
    check(len(matches)==1,'STOP: expected one nginx website bind mount on port 3180. No files changed.')
    root=matches[0]
    print('OS directory:',root)
    for n in (CORE,OS,HOME): check(not (root/n).is_symlink(),'STOP: symlink '+n)
    check(all((root/n).is_file() for n in (OS,HOME)),'STOP: OS loader or desktop script missing. No files changed.')
    old={n:(root/n).read_bytes() for n in (OS,HOME)}
    for n,data in old.items(): check(served(n)==data,'STOP: served file mismatch '+n)
    if (root/CORE).exists(): old[CORE]=(root/CORE).read_bytes()
    osjs=old[OS].decode()
    home=old[HOME].decode()
    print('Desktop source:',hashlib.sha256(old[OS]).hexdigest()[:12])
    for guard in ("function trainingAccess(id){return id==='globaluniform'&&!preview&&active&&owner&&!leaving}", "function contextAllowed(){return active&&!preview&&!leaving&&!workspaceLock?.isLocked()&&!$('desktop').hidden}", "function appProtected(id){return !preview&&protectedApps.has(appBase(id))}"):
        check(guard in osjs,'STOP: unexpected access logic in '+guard.split('(')[0])
    check('blackcell-os-unified-home.js' in home and (root/'blackcell-os-unified-home.js').is_file(),'STOP: unified desktop layer missing.')
    check('blackcell-os-obsidian.js' not in osjs,'STOP: Obsidian loader detected. Do not mix installers.')
    core=fetch(CORE,'c6c5180d2f675101845fa9a22c6fa04c3add498ed56917af0a08cf7a65c318c3')
    lock="onLock:()=>{finishGenieTransitions();"
    guarded="onLock:()=>{$('desktop').dispatchEvent(new Event('bc:unmount-core'));finishGenieTransitions();"
    loader="import('./blackcell-os.js?v="
    updated="import('./blackcell-os.js?gunnerCore=1&v="
    if osjs.endswith(LAUNCHER) and guarded in osjs and updated in home and old.get(CORE)==core:
        check(served(CORE)==core,'STOP: check web server routing.')
        print('PASS: already installed on port 3180.');return
    check('gunnerCore=1' not in home and 'bc:unmount-core' not in osjs,'STOP: partial installation.')
    check(CORE not in old or old[CORE]==core,'STOP: existing simulation file differs.')
    check(osjs.count(lock)==1 and home.count(loader)==1,'STOP: unexpected lock hook or OS import.')
    new={CORE:core,OS:(osjs.replace(lock,guarded)+LAUNCHER).encode(),HOME:home.replace(loader,updated).encode()}
    backup=Path(tempfile.mkdtemp(prefix='gunner-desktop-',dir=Path.home()))
    print('Backup:',backup)
    for n,data in old.items():
        (backup/n).write_bytes(data)
    changed=[]
    try:
        for n,data in new.items():
            p=root/n
            check((p.read_bytes() if p.exists() else None)==old.get(n),'STOP: website changed during install.')
            put(p,data);changed.append(n)
        for n,data in new.items(): check(served(n)==data,'Verification failed: '+n)
    except BaseException:
        for n in reversed(changed):
            p=root/n
            if p.read_bytes()!=new[n]: continue
            if n in old: put(p,old[n])
            else: p.unlink()
        print('Installation failed. Rollback attempted. Backup:',backup)
        raise
    print('PASS: Gunner Neural Core served on port 3180. Reload the owner desktop.')
if __name__=='__main__': main()

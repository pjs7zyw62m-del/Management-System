"""Install the owner desktop simulation into a bind-mounted BLACKCELL OS release."""
import hashlib, json, os, subprocess, tempfile, urllib.request
from pathlib import Path
REV='9576da9dd7fea1de531343460cfb22e7b4121b21'
BASE='https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/'+REV+'/'
CORE='blackcell-gunner-core.js'
HUD='blackcell-os-obsidian.js'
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
def public(new):
    try:
        for name in (HOME,OS,HUD,CORE):
            url='https://blackcellcorp.com/'+name+'?obsidianCheck='+REV
            data=read(url)
            if data!=new[name]:
                print('PUBLIC DIFFERENCE:',name,'marker:',b'tablet8' in data or b'bc-obsidian' in data)
                return
        print('PUBLIC MATCH: all four files verified at blackcellcorp.com')
    except Exception as e:
        print('PUBLIC CHECK INCONCLUSIVE:',type(e).__name__,getattr(e,'code',''))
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
    for n in (CORE,HUD,OS,HOME): check(not (root/n).is_symlink(),'STOP: symlink '+n)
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
    if (root/HUD).exists(): old[HUD]=(root/HUD).read_bytes()
    core=fetch(CORE,'c6c5180d2f675101845fa9a22c6fa04c3add498ed56917af0a08cf7a65c318c3')
    hud=fetch(HUD,'05af99ccf63ce4bc123536f41e4150230ab330a82ea6d05b475b78677d99e744')
    check(old.get(CORE,core)==core,'STOP: different Neural Core source.')
    if HUD in old:
        check(old[HUD]==hud or hashlib.sha256(old[HUD]).hexdigest() in ('4cc84087d0500b3a17a99c70366da6bc5efe085c4af00314c7466789b4a88fdb','b874a7b71df71f7ae546ada4069786ee68aade2f94d7625a082de28343105c4c'),'STOP: unfamiliar HUD.')
    def swap(text,a,b):
        check(text.count(a)==1,'STOP: unexpected source near '+a[:45])
        return text.replace(a,b)
    marker='\n// Gunner Neural Core desktop integration v1 (simulation only)'
    if marker in osjs:
        start=osjs.index(marker)
        check(hashlib.sha256(osjs[start:].encode()).hexdigest()=='ff2de87a682d4313668ab3a36e0221534410aad1fd5bf6340c51bc26b85de46b','STOP: modified shortcut detected.')
        osjs=swap(osjs[:start],"onLock:()=>{$('desktop').dispatchEvent(new Event('bc:unmount-core'));","onLock:()=>{")
        home=swap(home,'blackcell-os.js?gunnerCore=1&v=','blackcell-os.js?v=')
        print('Previous standalone shortcut found. Migrating to owner widget.')
    trailer="\n// Keep desktop enhancements optional during rolling upgrades.\nimport('./blackcell-os-obsidian.js?v=8').then(({mountObsidian})=>{\n obsidianDesktop=mountObsidian($('desktop'),()=>contextAllowed()&&trainingAccess('globaluniform')&&storeProfile&&client&&!appProtected('globaluniform')&&!appProtected('gunner')?{uid:storeProfile,client}:null,()=>!!(contextAllowed()&&trainingAccess('globaluniform')&&storeProfile&&client));\n}).catch(()=>console.warn('Desktop enhancements unavailable'));\n"
    if 'blackcell-os-obsidian.js' in osjs:
        tag='\n// Keep desktop enhancements optional during rolling upgrades.'
        check(osjs.count(tag)==1 and 'obsidianDesktop?.reset()' in osjs,'STOP: different Obsidian integration.')
        body,tail=osjs.split(tag)
        check(tail.strip().endswith("}).catch(()=>console.warn('Desktop enhancements unavailable'));") and len(tail)<550,'STOP: extra OS changes after Obsidian.')
        osjs=body+trailer
    else:
        check('obsidianDesktop' not in osjs,'STOP: existing desktop hooks.')
        osjs='var obsidianDesktop;\n'+osjs
        osjs=swap(osjs,'onLock:()=>{finishGenieTransitions();','onLock:()=>{obsidianDesktop?.reset();finishGenieTransitions();')
        osjs=swap(osjs,'onUnlock:()=>{if(!preview)', 'onUnlock:()=>{obsidianDesktop?.schedule();if(!preview)')
        osjs=swap(osjs,'function blocked(message){','function blocked(message){obsidianDesktop?.reset();')
        osjs+=trailer
    if 'blackcell-os.js?tablet8&v=' not in home and 'obsidianDesktop=20261219-tablet8' not in home:
        home=swap(home,"import('./blackcell-os.js?v=","import('./blackcell-os.js?tablet8&v=")
    new={CORE:core,HUD:hud,OS:osjs.encode(),HOME:home.encode()}
    if old==new:
        for n,data in new.items():check(served(n)==data,'STOP: mismatch '+n)
        print('LOCAL PASS: tablet desktop already installed.');public(new);return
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
    print('LOCAL PASS: tablet desktop and Neural Core verified on port 3180.')
    public(new)
if __name__=='__main__': main()

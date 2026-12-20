"""Install the Neural Core monitor into a bind-mounted BLACKCELL OS release."""
import hashlib, json, os, subprocess, tempfile, urllib.request
from pathlib import Path
REV='neural9'
CORE='blackcell-gunner-core.js'
HUD='blackcell-os-obsidian.js'
OS='blackcell-os.js'
HOME='blackcell-os.html'
def check(ok,msg):
    if not ok: raise SystemExit(msg)
def read(url):
    with urllib.request.urlopen(url,timeout=20) as r:
        return r.read()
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
                print('PUBLIC DIFFERENCE:',name,'marker:',b'neural9' in data or b'bc-obsidian' in data)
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
    old={n:(root/n).read_bytes() for n in (CORE,HUD,OS,HOME)}
    for n,data in old.items():
        check(served(n)==data,'STOP: served desktop differs '+n)
    src=Path(__file__).resolve().parent
    core=(src/CORE).read_bytes()
    hud=(src/HUD).read_bytes()
    if old[CORE]==core and old[HUD]==hud and b'blackcell-os-obsidian.js?v=9' in old[OS]:
        print('Neural Core files already installed.');return
    check(hashlib.sha256(old[CORE]).hexdigest()=='c6c5180d2f675101845fa9a22c6fa04c3add498ed56917af0a08cf7a65c318c3','STOP: different neural core.')
    check(hashlib.sha256(old[HUD]).hexdigest()=='05af99ccf63ce4bc123536f41e4150230ab330a82ea6d05b475b78677d99e744','STOP: expected tablet 8 desktop.')
    osjs=old[OS].decode()
    home=old[HOME].decode()
    previous="// Keep desktop enhancements optional during rolling upgrades.\nimport('./blackcell-os-obsidian.js?v=8').then(({mountObsidian})=>{\n obsidianDesktop=mountObsidian($('desktop'),()=>contextAllowed()&&trainingAccess('globaluniform')&&storeProfile&&client&&!appProtected('globaluniform')&&!appProtected('gunner')?{uid:storeProfile,client}:null,()=>!!(contextAllowed()&&trainingAccess('globaluniform')&&storeProfile&&client));\n}).catch(()=>console.warn('Desktop enhancements unavailable'));\n"
    check(osjs.endswith(previous),'STOP: unexpected OS identity hooks.')
    osjs=osjs[:-len(previous)]+"// Keep desktop enhancements optional during rolling upgrades.\nimport('./blackcell-os-obsidian.js?v=9').then(({mountObsidian})=>{\n obsidianDesktop=mountObsidian($('desktop'),()=>contextAllowed()&&trainingAccess('globaluniform')&&storeProfile&&client&&!appProtected('globaluniform')&&!appProtected('gunner')?{uid:storeProfile,client}:null,()=>!!(contextAllowed()&&trainingAccess('globaluniform')&&storeProfile&&client),()=>contextAllowed()&&!owner&&storeLevel>0&&!appProtected('gunner')&&!appProtected('globaluniform')?storeProfile:null);\n}).catch(()=>console.warn('Desktop enhancements unavailable'));\n"
    check(home.count('blackcell-os.js?tablet8&v=')+home.count('obsidianDesktop=20261219-tablet8')==1,'STOP: different OS loader.')
    home=home.replace('blackcell-os.js?tablet8&v=','blackcell-os.js?neural9&v=').replace('obsidianDesktop=20261219-tablet8','obsidianDesktop=20261219-neural9')
    new={CORE:core,HUD:hud,OS:osjs.encode(),HOME:home.encode()}
    if __import__('sys').argv[1:]==['--check']:
        print('PASS: tablet 8 matched');return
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

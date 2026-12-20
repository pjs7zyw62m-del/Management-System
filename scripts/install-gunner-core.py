"""Install the owner desktop simulation into a bind-mounted BLACKCELL OS release."""
import hashlib, json, os, subprocess, tempfile, urllib.request
from pathlib import Path
REV='41c74f8b258b2eeb39435d4d086413c0b0d9bbd9'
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
    check(all((root/n).is_file() for n in (HUD,OS,HOME)),'STOP: Obsidian desktop build missing. No files changed.')
    old={n:(root/n).read_bytes() for n in (HUD,OS,HOME)}
    for n,data in old.items(): check(served(n)==data,'STOP: served file mismatch '+n)
    if (root/CORE).exists(): old[CORE]=(root/CORE).read_bytes()
    osjs=old[OS].decode()
    home=old[HOME].decode()
    check('trainingAccess(\'globaluniform\')' in osjs and "!appProtected('gunner')" in osjs and 'contextAllowed()&&trainingAccess' in osjs,'STOP: owner access checks differ.')
    core=fetch(CORE,'c6c5180d2f675101845fa9a22c6fa04c3add498ed56917af0a08cf7a65c318c3')
    newhud=fetch(HUD,'b874a7b71df71f7ae546ada4069786ee68aade2f94d7625a082de28343105c4c')
    if old.get(CORE)==core and old[HUD]==newhud and 'blackcell-os-obsidian.js?v=7' in osjs and '20261219-neuralcore7' in home:
        check(served(CORE)==core,'STOP: verify nginx static file routing.')
        print('Already installed and verified on port 3180.');return
    check(CORE not in old or old[CORE]==core,'STOP: existing brain file differs.')
    check(hashlib.sha256(old[HUD]).hexdigest()=='4cc84087d0500b3a17a99c70366da6bc5efe085c4af00314c7466789b4a88fdb','STOP: different Obsidian build. No files changed.')
    def replace(s,a,b):
        check(s.count(a)==1,'STOP: different OS loader '+a)
        return s.replace(a,b).encode()
    new={CORE:core,HUD:newhud,OS:replace(osjs,'blackcell-os-obsidian.js?v=6','blackcell-os-obsidian.js?v=7'),HOME:replace(home,'20261219-threadhud6','20261219-neuralcore7')}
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

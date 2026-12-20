"""Install the Evolution Registry into a bind-mounted BLACKCELL OS release."""
import hashlib, json, os, subprocess, tempfile, urllib.request
from pathlib import Path
REV='evolution10'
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
                print('PUBLIC DIFFERENCE:',name,'marker:',b'evolution10' in data or b'bc-obsidian' in data)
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
    variants=[
     ('demo','8','1','tablet8','c6c5180d2f675101845fa9a22c6fa04c3add498ed56917af0a08cf7a65c318c3','05af99ccf63ce4bc123536f41e4150230ab330a82ea6d05b475b78677d99e744','bd3358354294545a0cde3eda7542d41059271bc00cbbaa81e0c1cbdbf834ee1a','9576da9dd7fea1de531343460cfb22e7b4121b21'),
     ('live','9','2','neural9','4e27e3cf1d892909eaf02eac4bde5f23a2ad68c6522a793caa34afc277bd0d0f','a616fa2d37d7d94754a6196e53adc6169ffdf83dab14adecadafc56678219d1e','ab8fea30a8d798d7f5103a5c0822274a638501b1e6ba6cded99472763db5baeb','6439d7621eb86268442e8437bcaac9e28006e00c')]
    digest=lambda b:hashlib.sha256(b).hexdigest()
    for name,hudver,corever,marker,prior,hudhash,updated,original in variants:
        if digest(old[CORE]) in (prior,updated):break
    else:raise SystemExit('STOP: Unrecognized Neural Core. No changes.')
    import sys
    undo=sys.argv[1:]==['--undo']
    check(undo or not sys.argv[1:],'Use no arguments or --undo')
    print('Detected mode:',name)
    if (digest(old[CORE])==updated)!=undo:
        print('Already in requested state.');public(old);return
    def swap(data,a,b):
        if undo:a,b=b,a
        check(data.count(a.encode())==1,'STOP: unexpected loader '+a)
        return data.replace(a.encode(),b.encode())
    hud=swap(old[HUD],'blackcell-gunner-core.js?v='+corever,'blackcell-gunner-core.js?v=evolution10-'+name)
    check(digest(hud if undo else old[HUD])==hudhash,'STOP: modified desktop widget')
    osjs=swap(old[OS],'blackcell-os-obsidian.js?v='+hudver,'blackcell-os-obsidian.js?v=evolution10-'+name)
    if b'blackcell-os.js?'+(b'evolution10' if undo else marker.encode())+b'&v=' in old[HOME]:
        home=swap(old[HOME],'blackcell-os.js?'+marker+'&v=','blackcell-os.js?evolution10&v=')
    else:
        home=swap(old[HOME],'obsidianDesktop=20261219-'+marker,'obsidianDesktop=20261219-evolution10')
    base='https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/'
    core=read(base+(original+'/'+CORE if undo else 'b1073be86244e80f777d1a0b3f1ef25d8063f635/server/gunner-local/neural/evolution/'+name+'.js'))
    check(digest(core)==(prior if undo else updated),'STOP: download checksum failed.')
    new={CORE:core,HUD:hud,OS:osjs,HOME:home}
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
    print('LOCAL PASS: desktop files verified on port 3180.')
    public(new)
if __name__=='__main__': main()

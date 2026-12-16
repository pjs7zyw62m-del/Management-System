#!/usr/bin/env bash
# Update only the four reviewed Gunner UI assets in the active bind-mounted site.
set -Eeuo pipefail
umask 077
REPO=/opt/blackcell/gunner-source/repository
BASE=1563d527574b9b14e98c6fe61b8028f3d01ff4a7
REV="$1"
[[ "$REV" =~ ^[0-9a-f]{40}$ ]]
git -C "$REPO" cat-file -e "$REV^{commit}"
git -C "$REPO" cat-file -e "$BASE^{commit}"
python3 - "$REPO" "$BASE" "$REV" <<'PY'
import json,os,pathlib,re,shutil,stat,subprocess,sys,tempfile
from datetime import datetime,timezone
repo,base,rev=sys.argv[1:]
names=("blackcell-vostek.js","blackcell-global-uniform-dashboard.js","blackcell-os.js","blackcell-os.html")
def git(ref,name):
    return subprocess.check_output(["git","-C",repo,"show",ref+":"+name])
ids=subprocess.check_output(["docker","ps","--filter","name=blackcell-os-web","--format","{{.ID}}"],text=True).split()
if not ids:raise SystemExit("No running BLACKCELL OS web container found; backend installation is separate.")
containers=json.loads(subprocess.check_output(["docker","inspect",*ids]))
# Resolve actual Nginx document roots and container paths instead of assuming
# that the top-level mount contains the application files.
candidates={}
for c in containers:
    cid=c["Id"]
    name=c["Name"].lstrip("/")
    try:
        cfg=subprocess.check_output(["docker","exec",cid,"nginx","-T"],stderr=subprocess.DEVNULL,text=True,timeout=15)
    except (subprocess.SubprocessError,OSError):
        print("Could not inspect Nginx roots:",name)
        continue
    roots=sorted(set(re.findall(r'(?m)^\s*root\s+(/[^\s;$]+)\s*;',cfg)))
    print("Nginx container:",name,"configured roots:",", ".join(roots) or "none")
    mounts=sorted(c.get("Mounts",[]),key=lambda m:len(m["Destination"]),reverse=True)
    for root in roots:
        paths={}
        actual={}
        for n in names:
            try:
                cp=subprocess.check_output(["docker","exec",cid,"readlink","-f",root.rstrip("/")+"/"+n],stderr=subprocess.DEVNULL,text=True,timeout=10).strip()
                subprocess.check_call(["docker","exec",cid,"test","-f",cp],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
                m=next(m for m in mounts if cp==m["Destination"] or cp.startswith(m["Destination"].rstrip("/")+"/"))
                if m["Type"]!="bind":raise ValueError("Not a host bind mount")
                source=pathlib.Path(m["Source"]).resolve(strict=True)
                if not source.is_dir():raise ValueError("Individual file mount requires container recreation")
                relative=pathlib.PurePosixPath(cp).relative_to(m["Destination"])
                p=(source/relative).resolve(strict=True)
                if not p.is_relative_to(source) or not p.is_file():raise ValueError("Unsafe asset path")
                if p.read_bytes()!=subprocess.check_output(["docker","exec",cid,"cat",cp],timeout=15):raise ValueError("Host/container content mismatch")
                paths[n]=p
                actual[n]=cp
            except (subprocess.SubprocessError,OSError,ValueError,StopIteration):
                break
        if len(paths)==len(names) and len(set(paths.values()))==len(names):
            key=tuple(str(paths[n]) for n in names)
            candidates.setdefault(key,[]).append((cid,actual))
            print("Verified application root:",root,"in",name)
if len(candidates)!=1:
    raise SystemExit("Cannot identify exactly one verified writable application file set. No website files changed. Send the Nginx root diagnostics above.")
key,views=next(iter(candidates.items()))
paths=dict(zip(names,map(pathlib.Path,key)))
old={};new={};meta={}
for n,p in paths.items():
    old[n]=p.read_bytes();new[n]=git(rev,n);meta[n]=p.stat()
    if old[n] not in (git(base,n),new[n]):raise SystemExit("Live asset differs from reviewed baseline: "+n+"; no website files changed.")
if shutil.which("node"):
    for n in names[:-1]:
        with tempfile.NamedTemporaryFile(suffix=".mjs") as tmp:
            tmp.write(new[n]);tmp.flush();subprocess.run(["node","--check",tmp.name],check=True)
else:print("Node unavailable: JavaScript syntax checks not run on VPS.")
stamp=datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
backup=pathlib.Path("/opt/blackcell/gunner-infrastructure")/("site-admin-"+stamp)
backup.mkdir(mode=0o700)
for n in names:(backup/n).write_bytes(old[n])
def put(n,data):
    fd,tmp=tempfile.mkstemp(prefix=".gunner-admin-",dir=paths[n].parent)
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(data);f.flush();os.fsync(f.fileno())
        os.chown(tmp,meta[n].st_uid,meta[n].st_gid)
        os.chmod(tmp,stat.S_IMODE(meta[n].st_mode))
        os.replace(tmp,paths[n])
    finally:
        if os.path.exists(tmp):os.unlink(tmp)
try:
    for n in names:put(n,new[n])
    for n in names:
        if paths[n].read_bytes()!=new[n]:raise RuntimeError("Asset verification failed: "+n)
    for cid,actual in views:
        for n in names:
            if subprocess.check_output(["docker","exec",cid,"cat",actual[n]],timeout=15)!=new[n]:raise RuntimeError("Container asset verification failed: "+n)
except BaseException:
    for n in names:put(n,old[n])
    raise
print("PASS: administration UI assets installed and verified; original assets saved at",backup)
PY

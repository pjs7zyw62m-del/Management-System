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
import hashlib,json,os,pathlib,shutil,stat,subprocess,sys,tempfile
from datetime import datetime,timezone
repo,base,rev=sys.argv[1:]
names=("blackcell-vostek.js","blackcell-global-uniform-dashboard.js","blackcell-os.js","blackcell-os.html")
def git(ref,name):
    return subprocess.check_output(["git","-C",repo,"show",ref+":"+name])
ids=subprocess.check_output(["docker","ps","--filter","name=blackcell-os-web","--format","{{.ID}}"],text=True).split()
if not ids:raise SystemExit("No running BLACKCELL OS web container found; backend installation is separate.")
containers=json.loads(subprocess.check_output(["docker","inspect",*ids]))
roots={m["Source"] for c in containers for m in c.get("Mounts",[]) if m["Type"]=="bind" and m["Destination"]=="/usr/share/nginx/html"}
if len(roots)!=1:raise SystemExit("Cannot identify one active site mount; no website files changed.")
site=pathlib.Path(roots.pop())
old={};new={};meta={}
for n in names:
    p=site/n
    if p.is_symlink() or not p.is_file():raise SystemExit("Unexpected website asset: "+n)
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
    fd,tmp=tempfile.mkstemp(prefix=".gunner-admin-",dir=site)
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(data);f.flush();os.fsync(f.fileno())
        os.chown(tmp,meta[n].st_uid,meta[n].st_gid)
        os.chmod(tmp,stat.S_IMODE(meta[n].st_mode))
        os.replace(tmp,site/n)
    finally:
        if os.path.exists(tmp):os.unlink(tmp)
try:
    for n in names:put(n,new[n])
    for n in names:
        if (site/n).read_bytes()!=new[n]:raise RuntimeError("Asset verification failed: "+n)
except BaseException:
    for n in names:put(n,old[n])
    raise
print("PASS: administration UI assets installed and verified; original assets saved at",backup)
PY

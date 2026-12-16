#!/usr/bin/env python3
"""Private host-side Gunner infrastructure controller. No public HTTP listener."""
import argparse
import datetime as dt
import fcntl
import hashlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile

PROJECT = "blackcell-gunner-local"
ROOT = Path("/opt/blackcell/gunner-infrastructure")
BACKUPS = ROOT / "backups"
SERVICES = ("gunner", "ollama", "browser-reader", "browser-fetch", "pdf-reader")
def run(*args, timeout=30):
    return subprocess.check_output(args, text=True, stderr=subprocess.DEVNULL, timeout=timeout).strip()
def inspect(service):
    name = PROJECT + "-" + service + "-1"
    try:
        value = json.loads(run("docker", "inspect", name))[0]
    except (subprocess.SubprocessError, ValueError, IndexError):
        return None
    if value["Config"]["Labels"].get("com.docker.compose.project") != PROJECT:
        raise RuntimeError("Unexpected container project")
    return value
def atomic_json(path, value):
    fd, tmp = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd,"w") as out:
            json.dump(value,out,indent=2)
            out.flush()
            os.fsync(out.fileno())
        os.replace(tmp,path)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()
def status():
    services = {}
    for service in SERVICES:
        x = inspect(service)
        if not x:
            services[service] = {"state":"not_found"}
            continue
        state = x["State"]
        services[service] = {"state":state["Status"],"health":state.get("Health",{}).get("Status","not_configured"),
            "started_at":state["StartedAt"],"restarts":x["RestartCount"],
            "restart_policy":x["HostConfig"]["RestartPolicy"]["Name"],
            "persistent_mounts":[m["Destination"] for m in x["Mounts"] if m["Type"]=="volume"]}
    mem = {}
    for line in Path("/proc/meminfo").read_text().splitlines():
        if line.startswith(("MemTotal:","MemAvailable:")):
            key,value = line.split(":",1)
            mem[key+"_kib"]=int(value.split()[0])
    disk = shutil.disk_usage(ROOT)
    receipts = sorted(BACKUPS.glob("*/receipt.json"))
    result = {"captured_at":now(),"services":services,"memory":mem,
              "disk":{"total":disk.total,"free":disk.free},
              "latest_database_backup":json.loads(receipts[-1].read_text()) if receipts else None}
    atomic_json(ROOT/"status.json",result)
    return result
def digest(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda:f.read(1048576),b""): h.update(chunk)
    return h.hexdigest()
def verify_database(path):
    with sqlite3.connect("file:"+str(path)+"?mode=ro",uri=True) as db:
        if db.execute("PRAGMA integrity_check").fetchall()!=[("ok",)]:
            raise RuntimeError("SQLite integrity check failed")
        tables={r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {"jobs","gunner_access_events"}.issubset(tables):
            raise RuntimeError("Expected Gunner database tables missing")
        return {"jobs":db.execute("SELECT count(*) FROM jobs").fetchone()[0]}
def backup():
    x=inspect("gunner")
    if not x or not x["State"]["Running"]: raise RuntimeError("Gunner not running")
    if not any(m["Type"]=="volume" and m["Destination"]=="/data" and m["Name"]==PROJECT+"_memory" for m in x["Mounts"]):
        raise RuntimeError("Unexpected memory mount")
    stamp=dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    target=BACKUPS/stamp
    target.mkdir(mode=0o700)
    container=PROJECT+"-gunner-1"
    remote="/tmp/gunner-infrastructure-"+stamp+".sqlite3"
    path=target/"gunner.sqlite3"
    try:
        run("docker","exec",container,"python","-c",
            "import sqlite3,sys; a=sqlite3.connect('file:/data/gunner.sqlite3?mode=ro',uri=True); b=sqlite3.connect(sys.argv[1]); a.backup(b); b.close(); a.close()",remote,timeout=180)
        # docker cp may not see a container's tmpfs mounts. Stream binary
        # bytes via the running container instead, without a TTY or decoding.
        with path.open("xb") as out:
            subprocess.run(["docker","exec",container,"python","-c",
                "import shutil,sys; f=open(sys.argv[1],'rb'); shutil.copyfileobj(f,sys.stdout.buffer); f.close()",remote],
                stdout=out,check=True,timeout=180)
            out.flush()
            os.fsync(out.fileno())
        path.chmod(0o600)
        counts=verify_database(path)
        receipt={"created_at":now(),"scope":"SQLite jobs, research, learning and audit tables only; not model weights, vector store or full volume",
                 "bytes":path.stat().st_size,"sha256":digest(path),"integrity":"ok",**counts}
        atomic_json(target/"receipt.json",receipt)
        return receipt
    except Exception:
        shutil.rmtree(target)
        raise
    finally:
        try: run("docker","exec",container,"rm","-f",remote)
        except subprocess.SubprocessError: pass
def verify_latest():
    receipts=sorted(BACKUPS.glob("*/receipt.json"))
    if not receipts: raise RuntimeError("No completed backup")
    receipt=json.loads(receipts[-1].read_text())
    path=receipts[-1].parent/"gunner.sqlite3"
    if digest(path)!=receipt["sha256"]:raise RuntimeError("Backup hash mismatch")
    # Restore drill uses a temporary independent database, never live data.
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        restore=Path(tmp)/"restored.sqlite3"
        with sqlite3.connect("file:"+str(path)+"?mode=ro",uri=True) as source,sqlite3.connect(restore) as dest:
            source.backup(dest)
        counts=verify_database(restore)
        if counts["jobs"]!=receipt["jobs"]:raise RuntimeError("Restore count mismatch")
    return {"verified_at":now(),"restore_drill":"passed","scope":receipt["scope"],"source_sha256":receipt["sha256"]}
def main():
    p=argparse.ArgumentParser()
    p.add_argument("action",choices=("status","backup","verify-backup"))
    args=p.parse_args()
    os.umask(0o077)
    if os.geteuid()!=0:raise SystemExit("Run as authorized host administrator")
    ROOT.mkdir(mode=0o700,parents=True,exist_ok=True)
    BACKUPS.mkdir(mode=0o700,exist_ok=True)
    with (ROOT/"controller.lock").open("a") as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        result={"status":status,"backup":backup,"verify-backup":verify_latest}[args.action]()
        if args.action=="verify-backup":atomic_json(ROOT/"restore-verification.json",result)
        print(json.dumps(result,indent=2))
if __name__=="__main__": main()

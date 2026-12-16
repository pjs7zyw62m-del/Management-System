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
import urllib.request
import urllib.error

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
def gateway_ready():
    # Verify that the existing owner gateway responds and rejects anonymous requests.
    req=urllib.request.Request("http://127.0.0.1:8789/gunner-local/v1",
        data=b'{"action":"capabilities"}',headers={"Content-Type":"application/json"})
    try:
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(req,timeout=5):return "unexpected_anonymous_access"
    except urllib.error.HTTPError as exc:
        return "anonymous_blocked" if exc.code==403 else "unexpected_http_status"
    except (OSError,ValueError):
        return "unreachable"
def readiness(services):
    checks={}
    if services["gunner"]["state"]=="running":
        checks["owner_gateway"]=gateway_ready()
        try:
            result=run("docker","exec",PROJECT+"-gunner-1","python","-c",
                "import sqlite3; db=sqlite3.connect('file:/data/gunner.sqlite3?mode=ro',uri=True,timeout=3); db.execute('SELECT 1 FROM jobs LIMIT 1').fetchall(); db.execute('SELECT 1 FROM gunner_access_events LIMIT 1').fetchall(); print('ready'); db.close()",timeout=10)
            checks["database"]="ready" if result=="ready" else "unavailable"
        except (subprocess.SubprocessError,OSError):checks["database"]="unavailable"
    else:
        checks.update(owner_gateway="not_running",database="not_running")
    if services["ollama"]["state"]=="running":
        try:
            names={line.split()[0] for line in run("docker","exec",PROJECT+"-ollama-1","ollama","list",timeout=10).splitlines() if line.split()}
            checks["language_model"]="installed" if "dolphin3:8b-llama3.1-q4_K_M" in names else "missing"
            checks["embedding_model"]="installed" if "nomic-embed-text:v1.5" in names else "missing"
        except (subprocess.SubprocessError,OSError):checks.update(language_model="unavailable",embedding_model="unavailable")
    else:
        checks.update(language_model="not_running",embedding_model="not_running")
    return checks
def resource_stats(services):
    names=[PROJECT+"-"+k+"-1" for k,v in services.items() if v["state"]=="running"]
    if not names:return {}
    try:
        lines=run("docker","stats","--no-stream","--format","{{json .}}",*names,timeout=15).splitlines()
        result={}
        for line in lines:
            row=json.loads(line)
            if row.get("Name") in names:
                result[row["Name"].removeprefix(PROJECT+"-").removesuffix("-1")]={"cpu":row.get("CPUPerc"),"memory":row.get("MemUsage"),"memory_percent":row.get("MemPerc")}
        return result
    except (subprocess.SubprocessError,OSError,ValueError):return {}
def findings(services,checks,mem,disk):
    issues=[]
    for name in ("gunner","ollama"):
        v=services[name]
        if v["state"]!="running":issues.append("core_service_not_running:"+name)
        elif v.get("health")=="unhealthy":issues.append("core_service_unhealthy:"+name)
        if v.get("state")=="running" and v.get("restart_policy") not in ("always","unless-stopped"):issues.append("restart_policy_not_persistent:"+name)
    for name in ("browser-reader","browser-fetch","pdf-reader"):
        v=services[name]
        if v["state"]!="running" or v.get("health")=="unhealthy":issues.append("optional_service_unavailable:"+name)
    expected={"owner_gateway":"anonymous_blocked","database":"ready","language_model":"installed","embedding_model":"installed"}
    for name,value in expected.items():
        if checks.get(name)!=value:issues.append("readiness_failed:"+name)
    if mem.get("MemAvailable_kib",0)<3*1024*1024:issues.append("low_available_memory")
    if disk.free<5*1024**3 or disk.free/disk.total<0.1:issues.append("low_disk_space")
    return issues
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
    checks=readiness(services)
    issues=findings(services,checks,mem,disk)
    result = {"captured_at":now(),"services":services,"memory":mem,
              "core_readiness":checks,"resource_stats":resource_stats(services),
              "host_load_average":list(os.getloadavg()),"logical_cpus":os.cpu_count(),
              "issues":issues,"state":"attention_required" if issues else "checks_passed",
              "disk":{"total":disk.total,"free":disk.free},
              "latest_database_backup":json.loads(receipts[-1].read_text()) if receipts else None}
    if services["gunner"]["state"]=="running":
        # Publish only the existing bounded, non-secret health snapshot. No Docker
        # socket, host mount, shell command or privileged API is given to Gunner.
        try:
            subprocess.run(["docker","exec","-i",PROJECT+"-gunner-1","python","-c",
                "import json,os,sys,tempfile; raw=sys.stdin.buffer.read(65537); assert len(raw)<=65536; json.loads(raw); fd,p=tempfile.mkstemp(dir='/data',prefix='.infra-'); f=os.fdopen(fd,'wb'); f.write(raw); f.flush(); os.fsync(f.fileno()); f.close(); os.replace(p,'/data/infrastructure-status.json')"],
                input=json.dumps(result).encode(),check=True,timeout=15,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            result["dashboard_snapshot"]="published"
        except (subprocess.SubprocessError,OSError):
            result["dashboard_snapshot"]="publish_failed"
            result["issues"].append("dashboard_snapshot_publish_failed")
            result["state"]="attention_required"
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

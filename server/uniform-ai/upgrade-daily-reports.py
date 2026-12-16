"""Upgrade existing private VOSTEK service with daily intelligence reports; preserve its data volume."""
import json, os, re, subprocess, time, urllib.request, urllib.error
from pathlib import Path

AI="blackcell-uniform-ai"
def out(*args):
    return subprocess.check_output(args,text=True).strip()
def run(*args):
    subprocess.run(args,check=True)
def inspect():
    return json.loads(out("docker","inspect",AI))[0]
def health():
    for _ in range(30):
        try:
            with urllib.request.urlopen("http://127.0.0.1:8765/health",timeout=2) as r:
                if json.load(r)=={"ok":True,"version":"blackcell-uniform-core-v1"}: return
        except (OSError,ValueError): pass
        time.sleep(1)
    raise RuntimeError("AI health check failed")
def main():
    if os.geteuid()!=0: raise RuntimeError("Run as root on the private VPS")
    os.umask(0o077)
    source=Path(__file__).resolve().parent
    old=inspect()
    if not Path("/proc/meminfo").is_file(): raise RuntimeError("Expected Linux VPS.")
    memory=next(int(line.split()[1]) for line in Path("/proc/meminfo").read_text().splitlines() if line.startswith("MemAvailable:"))
    if memory<512*1024: raise RuntimeError("Less than 512 MiB available RAM; no changes.")
    print("Available RAM (MiB):",memory//1024)
    labels=old["Config"]["Labels"]
    if not old["State"]["Running"] or labels.get("com.docker.compose.project")!="blackcell-uniform-ai" or labels.get("com.docker.compose.service")!="uniform-ai":
        raise RuntimeError("Unexpected running service; no changes")
    config=labels.get("com.docker.compose.project.config_files","").split(",")
    workdir=labels.get("com.docker.compose.project.working_dir","")
    image=old["Config"]["Image"]
    if not workdir or not Path(workdir).is_dir() or not all(Path(p).is_file() for p in config) or not re.fullmatch(r"blackcell-uniform-ai[-_](?:uniform-ai)(?::latest)?",image):
        raise RuntimeError("Unexpected Compose setup or image; no changes")
    mounts=[m for m in old["Mounts"] if m["Destination"]=="/data" and m["Type"]=="volume" and m["RW"]]
    if len(mounts)!=1: raise RuntimeError("Expected one persistent AI data volume")
    if not any(x=="SUPABASE_URL=http://supabase-envoy:8000" for x in old["Config"]["Env"]):
        raise RuntimeError("Expected private gateway; no changes")
    compose=["docker","compose","--project-directory",workdir,"-p","blackcell-uniform-ai"]
    for p in config: compose+=["-f",p]
    stamp=str(int(time.time()))
    new="blackcell-uniform-ai-daily-reports:"+stamp
    rollback="blackcell-uniform-ai-rollback:"+stamp
    run("docker","build","-t",new,str(source))
    run("docker","run","--rm","--network","none","--entrypoint","python",new,"-m","unittest","-v","test_engine.py","test_archive_jobs.py","test_daily_reports.py")
    # Backup the live SQLite database via its own consistent backup API.
    backup="/data/uniform-ai-before-daily-reports-"+stamp+".sqlite3"
    run("docker","exec",AI,"python","-c","import sqlite3,sys; a=sqlite3.connect('/data/uniform-ai.sqlite3'); b=sqlite3.connect(sys.argv[1]); a.backup(b); assert b.execute('PRAGMA integrity_check').fetchone()[0]=='ok'; b.close(); a.close()",backup)
    run("docker","tag",old["Image"],rollback)
    run("docker","tag",new,image)
    try:
        run(*compose,"up","-d","--no-build","--no-deps","--force-recreate","uniform-ai")
        health()
        current=inspect()
        if current["Image"]!=out("docker","image","inspect",new,"--format","{{.Id}}") or not any(m.get("Name")==mounts[0]["Name"] and m["Destination"]=="/data" for m in current["Mounts"]):
            raise RuntimeError("Image or data volume mismatch")
        run("docker","exec",AI,"python","-c","from service import Auth,dispatch; from engine import Store; import tempfile; assert Auth().base=='http://supabase-envoy:8000'; t=tempfile.TemporaryDirectory(); status=dispatch(Store(t.name),'synthetic',{'action':'status'}); assert status['groupedReferences'] is True and status['singleClassTraining'] is True and status['archiveInventoryJobs'] is True; report=dispatch(Store(t.name),'synthetic',{'action':'daily_report_list'}); assert report['today']['version']=='daily-report-v1'")
        req=urllib.request.Request("http://127.0.0.1:8765/uniform-ai/v1",data=b'{"action":"status"}',headers={"Content-Type":"application/json"})
        try:
            urllib.request.urlopen(req,timeout=5).close()
            raise RuntimeError("Anonymous access was accepted")
        except urllib.error.HTTPError as e:
            if e.code!=403: raise RuntimeError("Anonymous denial not verified") from None
    except Exception:
        run("docker","tag",rollback,image)
        run(*compose,"up","-d","--no-build","--no-deps","--force-recreate","uniform-ai")
        health()
        print("PREVIOUS AI IMAGE RESTORED; DATABASE BACKUP RETAINED")
        raise
    print("VOSTEK DAILY INTELLIGENCE REPORT: SERVER ONLINE")
    print("EXISTING REFERENCE SERVICE: PRESERVED")
    print("SYNTHETIC TESTS AND ANONYMOUS DENIAL: PASS")
    print("ORIGINAL TRAINING DATABASE BACKUP:",backup)
    print("LIVE OWNER SESSION AND DAILY REPORT: VERIFY IN VOSTEK")
if __name__=="__main__":
    main()

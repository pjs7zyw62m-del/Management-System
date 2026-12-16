"""Upgrade only the running Gunner gateway, with a retained rollback image."""
import json,os,subprocess,sys,time,urllib.request,urllib.error
from pathlib import Path

ROOT=Path(__file__).resolve().parent
PROJECT="blackcell-gunner-local"
NAME=PROJECT+"-gunner-1"
IMAGE=PROJECT+"-gunner:latest"
VOLUME=PROJECT+"_memory"
def run(*a,**kw):return subprocess.run(a,check=True,**kw)
def out(*a):return subprocess.check_output(a,text=True).strip()
def inspect(n):return json.loads(out("docker","inspect",n))[0]
def available():return next(int(x.split()[1]) for x in Path("/proc/meminfo").read_text().splitlines() if x.startswith("MemAvailable:"))
def pending(image):
    return int(out("docker","run","--rm","--network","none","--user","0","-v",VOLUME+":/data:ro","--entrypoint","python",image,"-c","import sqlite3; c=sqlite3.connect('file:/data/gunner.sqlite3?mode=ro',uri=True); print(c.execute(\"SELECT count(*) FROM jobs WHERE state IN ('queued','running')\").fetchone()[0])"))
def verify():
    for _ in range(45):
        try:
            req=urllib.request.Request("http://127.0.0.1:8789/gunner-local/v1",data=b'{"action":"list"}',headers={"Content-Type":"application/json"})
            with urllib.request.urlopen(req,timeout=3):raise RuntimeError("Anonymous access unexpectedly accepted")
        except urllib.error.HTTPError as e:
            if e.code==403 and json.loads(e.read()).get("error")=="Verified Level 7 owner required":return
            raise RuntimeError("Unexpected gateway response")
        except OSError:time.sleep(2)
    raise RuntimeError("Gateway did not become ready")
def main():
    if os.geteuid()!=0:raise RuntimeError("Run as root")
    if available()<8*1048576:raise RuntimeError("Require 8 GiB available RAM before upgrade")
    old=inspect(NAME);labels=old["Config"]["Labels"]
    if not old["State"]["Running"] or labels.get("com.docker.compose.project")!=PROJECT or labels.get("com.docker.compose.service")!="gunner":raise RuntimeError("Expected active Gunner gateway")
    mounts=[m for m in old["Mounts"] if m["Destination"]=="/data"]
    if len(mounts)!=1 or mounts[0]["Name"]!=VOLUME:raise RuntimeError("Unexpected persistent volume")
    oldfile=Path(labels["com.docker.compose.project.config_files"])
    settings=oldfile.parent/".pilot-deployment.env"
    if not settings.is_file():
        settings=Path("/opt/blackcell/gunner-local.gg3O4S/server/gunner-local/.pilot-deployment.env")
    if not settings.is_file():raise RuntimeError("Private pilot deployment settings missing")
    # Retain the current image BEFORE build. Use a distinct candidate tag.
    stamp=str(int(time.time()))
    rollback=PROJECT+"-gunner:rollback-"+stamp
    candidate=PROJECT+"-gunner:academy-"+stamp
    run("docker","tag",old["Image"],rollback)
    run("docker","build","-f",str(ROOT/"Dockerfile"),"-t",candidate,str(ROOT.parent))
    run("docker","run","--rm","--network","none","--memory","1536m",candidate,"python","-m","unittest","-v","test_runtime.py")
    if pending(rollback):raise RuntimeError("Finish active Gunner requests before upgrading")
    newsettings=ROOT/".pilot-deployment.env"
    newsettings.write_bytes(settings.read_bytes());newsettings.chmod(0o600)
    oldcmd=["docker","compose","--env-file",str(settings),"-p",PROJECT,"-f",str(oldfile)]
    newcmd=["docker","compose","--env-file",str(newsettings),"-p",PROJECT,"-f",str(ROOT/"compose.yaml")]
    stopped=False
    try:
        run(*oldcmd,"stop","gunner");stopped=True
        if pending(rollback):raise RuntimeError("An active request was interrupted; resume old gateway")
        os.umask(0o077)
        backup=Path("/root/gunner-academy-before-"+stamp+".tar.gz")
        with backup.open("wb") as file:
            run("docker","run","--rm","--network","none","--user","0","-v",VOLUME+":/data:ro","--entrypoint","tar",rollback,"-czf","-","-C","/data",".",stdout=file)
        run("tar","-tzf",str(backup),stdout=subprocess.DEVNULL)
        run("docker","tag",candidate,IMAGE)
        run(*newcmd,"up","-d","--no-build","--no-deps","--force-recreate","gunner")
        verify()
        active=inspect(NAME)
        if active["Image"]!=out("docker","image","inspect",candidate,"--format","{{.Id}}"):raise RuntimeError("Candidate not active")
        if active["HostConfig"]["Memory"]!=old["HostConfig"]["Memory"] or active["HostConfig"]["NanoCpus"]!=old["HostConfig"]["NanoCpus"]:raise RuntimeError("Resource limits changed")
        print("GUNNER LEARNING & DEVELOPMENT: ONLINE")
        print("PRIVATE AUTHORIZATION: PASS")
        print("MEMORY BACKUP:",backup)
        print("ROLLBACK IMAGE:",rollback)
        print("Verify the authenticated website and memory review; historical records retained.")
    except BaseException:
        if stopped:
            run("docker","tag",rollback,IMAGE)
            run(*oldcmd,"up","-d","--no-build","--no-deps","--force-recreate","gunner")
            verify()
            print("PREVIOUS GUNNER RESTORED; persistent volume retained")
        raise
if __name__=="__main__":main()

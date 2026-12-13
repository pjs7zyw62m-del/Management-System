"""First-stage installation on the existing BLACKCELL VPS.
No public route, archive changes, or existing service restarts.
"""
import json
import os
import re
import subprocess
import time
import urllib.request
import urllib.error
from pathlib import Path

def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)
def output(*args):
    return subprocess.check_output(args, text=True).strip()

def main():
    if os.geteuid()!=0:
        raise RuntimeError("Run as root on the BLACKCELL VPS.")
    os.chdir(Path(__file__).resolve().parent)
    os.umask(0o077)
    run("docker","compose","version",stdout=subprocess.DEVNULL)
    names=output("docker","ps","-a","--format","{{.Names}}").splitlines()
    if "blackcell-uniform-ai" in names:
        raise RuntimeError("AI container already exists. Inspect its status; no overwrite performed.")
    envpath=Path("/opt/blackcell/secrets/uniform-ai.env")
    if envpath.is_symlink():
        raise RuntimeError("AI environment file must not be a symbolic link.")
    if not envpath.exists():
        # The private VPS uses Envoy (api-gw), not Kong.
        # Read the existing Edge Functions configuration, which already has
        # the private-stack API credentials. Never print inspect output.
        ids=output("docker","ps","--filter","label=com.docker.compose.project=supabase","--filter","label=com.docker.compose.service=functions","--format","{{.ID}}").splitlines()
        if len(ids)!=1:
            raise RuntimeError("Could not uniquely identify the private Edge Functions container. No credentials changed.")
        container=json.loads(output("docker","inspect",ids[0]))[0]
        if container.get("Name")!="/supabase-edge-functions" or not container.get("State",{}).get("Running"):
            raise RuntimeError("Private Edge Functions container identity or running state mismatch.")
        config=container["Config"]["Env"]
        env=dict(x.split("=",1) for x in config if "=" in x)
        pub=env.get("SUPABASE_ANON_KEY","")
        private=env.get("SUPABASE_SERVICE_ROLE_KEY") or env.get("SUPABASE_SERVICE_KEY","")
        jwt=r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+"
        if not re.fullmatch(jwt,pub) or not re.fullmatch(jwt,private) or pub==private:
            raise RuntimeError("Expected distinct private-stack legacy JWT keys not found. No credentials changed.")
        envpath.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        with envpath.open("x") as f:
            f.write("SUPABASE_URL=https://api.blackcellcorp.com\nSUPABASE_ANON_KEY="+pub+"\nSUPABASE_SERVICE_ROLE_KEY="+private+"\n")
    if not envpath.is_file() or envpath.stat().st_uid!=0 or envpath.stat().st_mode & 0o077:
        raise RuntimeError("AI environment file must be a private regular file (0600).")
    project=("docker","compose","-p","blackcell-uniform-ai")
    run(*project,"build","uniform-ai")
    run(*project,"run","--rm","--no-deps","uniform-ai","python","-m","unittest","-v","test_engine.py")
    run(*project,"up","-d","--no-deps","uniform-ai")
    base="http://127.0.0.1:8765"
    health=None
    for _ in range(20):
        try:
            with urllib.request.urlopen(base+"/health",timeout=2) as response:
                health=json.load(response)
            break
        except (OSError,ValueError):
            time.sleep(1)
    if health!={"ok":True,"version":"blackcell-uniform-core-v1"}:
        raise RuntimeError("Core health verification failed. Inspect AI container only.")
    req=urllib.request.Request(base+"/uniform-ai/v1",data=b'{"action":"status"}',headers={"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req,timeout=5):
            raise RuntimeError("SECURITY FAIL: unauthenticated API was accepted.")
    except urllib.error.HTTPError as exc:
        if exc.code!=403:
            raise RuntimeError("Unexpected unauthenticated status: "+str(exc.code)) from None
    print("BLACKCELL AI CORE: ONLINE (loopback only)")
    print("SYNTHETIC CORE TESTS: PASS")
    print("UNAUTHENTICATED REQUEST: DENIED")
    print("PUBLIC ROUTE / LIVE OWNER AUTH / REVIEW WORKER: NOT YET ACTIVATED")
    print("EXISTING ARCHIVE AND UPLOADER: NOT MODIFIED")

if __name__=="__main__":
    try:
        main()
    except Exception as exc:
        print("BLACKCELL AI INSTALL STOPPED:",str(exc))
        raise SystemExit(1)

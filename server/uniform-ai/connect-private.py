"""Repair only the AI container's backend connection.
Verify the existing private Envoy network and credentials before replacing AI.
No gateway config changes, public route changes, password resets or archive edits.
"""
import json
import os
import re
import subprocess
import time
import urllib.request
import urllib.error
from pathlib import Path

AI = "blackcell-uniform-ai"
KEYFILE = "/opt/blackcell/secrets/uniform-ai.env"
PROBE = """
import json, os, urllib.request, urllib.error
from urllib.request import ProxyHandler, HTTPRedirectHandler, build_opener
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
base='http://supabase-envoy:8000'
key=os.environ['SUPABASE_SERVICE_ROLE_KEY']
req=urllib.request.Request(base+'/rest/v1/corp_access_members?select=role,active,clearance_level&role=eq.owner&active=eq.true&limit=2',headers={'apikey':key,'Authorization':'Bearer '+key,'Accept':'application/json'})
try:
    with build_opener(ProxyHandler({}),NoRedirect()).open(req,timeout=10) as r:
        rows=json.loads(r.read(65536))
    if not isinstance(rows,list) or not any(x.get('role')=='owner' and x.get('active') is True and x.get('clearance_level')==7 for x in rows):
        print('PRIVATE LEVEL 7 RECORD: NOT VERIFIED');raise SystemExit(2)
    print('INTERNAL DATABASE CONNECTION: PASS')
    print('LEVEL 7 OWNER RECORD: PASS')
except urllib.error.HTTPError as e:
    print('INTERNAL GATEWAY HTTP',e.code);raise SystemExit(2)
except Exception as e:
    print('INTERNAL GATEWAY ERROR',type(e).__name__);raise SystemExit(2)
"""
def out(*args):
    return subprocess.check_output(args,text=True).strip()
def run(*args,**kwargs):
    return subprocess.run(args,check=True,**kwargs)
def inspect(name):
    return json.loads(out("docker","inspect",name))[0]

def main():
    if os.geteuid()!=0: raise RuntimeError("Run on the VPS as root.")
    os.chdir(Path(__file__).resolve().parent)
    os.umask(0o077)
    old=inspect(AI)
    labels=old["Config"]["Labels"]
    if labels.get("com.docker.compose.project")!="blackcell-uniform-ai" or labels.get("com.docker.compose.service")!="uniform-ai" or not old["State"]["Running"]:
        raise RuntimeError("Existing AI container identity mismatch.")
    gateway=inspect("supabase-envoy");functions=inspect("supabase-edge-functions")
    for c,s in ((gateway,"api-gw"),(functions,"functions")):
        l=c["Config"]["Labels"]
        if l.get("com.docker.compose.project")!="supabase" or l.get("com.docker.compose.service")!=s or not c["State"]["Running"]:
            raise RuntimeError("Private stack identity mismatch.")
    common=set(gateway["NetworkSettings"]["Networks"]) & set(functions["NetworkSettings"]["Networks"])
    candidates=[]
    for name in sorted(common):
        n=json.loads(out("docker","network","inspect",name))[0]
        if n.get("Driver")=="bridge" and n.get("Scope")=="local" and (n.get("Labels") or {}).get("com.docker.compose.project")=="supabase":
            candidates.append(name)
    if len(candidates)!=1 or not re.fullmatch(r"[A-Za-z0-9_.-]+",candidates[0]):
        raise RuntimeError("Could not uniquely verify the private Supabase bridge network.")
    network=candidates[0]
    f=Path(KEYFILE)
    if f.is_symlink() or not f.is_file() or f.stat().st_uid!=0 or f.stat().st_mode&0o077:
        raise RuntimeError("AI credential file is not private.")
    # Temporary probe has no published ports, no mounted volumes and no archive access.
    # If the private query fails, the running AI container remains unchanged.
    run("docker","run","--rm","--network",network,"--env-file",KEYFILE,"--read-only","--cap-drop","ALL","--security-opt","no-new-privileges","--memory","128m","--cpus","0.5","--entrypoint","python",old["Image"],"-c",PROBE)
    # Preserve original release and image for rollback; no changes to the existing private stack.
    previous=labels.get("com.docker.compose.project.config_files","").split(",")
    workdir=labels.get("com.docker.compose.project.working_dir","")
    if not previous or not workdir or not all(Path(p).is_file() for p in previous):
        raise RuntimeError("Original AI compose configuration unavailable; no replacement performed.")
    previous_image=old["Image"]
    tag="blackcell-uniform-ai-rollback:"+previous_image.split(":")[-1][:12]
    run("docker","tag",previous_image,tag)
    envfile=Path(".env")
    with envfile.open("w") as handle: handle.write("BLACKCELL_PRIVATE_NETWORK="+network+"\n")
    os.environ["BLACKCELL_PRIVATE_NETWORK"]=network
    compose=("docker","compose","-p","blackcell-uniform-ai","-f","compose.yaml","-f","compose.internal.yaml")
    run(*compose,"build","uniform-ai")
    try:
        run(*compose,"up","-d","--no-deps","uniform-ai")
        for _ in range(20):
            try:
                with urllib.request.urlopen("http://127.0.0.1:8765/health",timeout=2) as r:
                    if json.load(r).get("version")=="blackcell-uniform-core-v1": break
            except (OSError,ValueError): pass
            time.sleep(1)
        else: raise RuntimeError("AI health check failed.")
        run("docker","exec",AI,"python","-c","from service import Auth; assert Auth().base == 'http://supabase-envoy:8000'")
        run("docker","exec",AI,"python","-c",PROBE)
        req=urllib.request.Request("http://127.0.0.1:8765/uniform-ai/v1",data=b'{"action":"status"}',headers={"Content-Type":"application/json"})
        try:
            with urllib.request.urlopen(req,timeout=5): raise RuntimeError("Unauthorized request accepted.")
        except urllib.error.HTTPError as exc:
            if exc.code!=403: raise RuntimeError("Unexpected anonymous status "+str(exc.code)) from None
    except Exception:
        print("AI upgrade failed; restoring previous AI image and compose configuration.")
        run("docker","tag",tag,"blackcell-uniform-ai-uniform-ai:latest")
        restore=["docker","compose","--project-directory",workdir,"-p","blackcell-uniform-ai"]
        for p in previous: restore.extend(["-f",p])
        run(*restore,"up","-d","--no-build","--no-deps","uniform-ai")
        raise
    print("BLACKCELL AI PRIVATE GATEWAY: CONNECTED")
    print("UNAUTHENTICATED REQUEST: DENIED")
    print("LIVE OWNER SESSION: NOT YET VERIFIED")
    print("EXISTING ARCHIVE AND AUTH SERVICES: NOT MODIFIED")
if __name__=="__main__":
    try: main()
    except subprocess.CalledProcessError as exc:
        print("AI CONNECTION REPAIR STOPPED: subprocess exit",exc.returncode)
        raise SystemExit(1)
    except Exception as exc:
        print("AI CONNECTION REPAIR STOPPED:",str(exc))
        raise SystemExit(1)

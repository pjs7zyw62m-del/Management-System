"""Install only the isolated local Gunner pilot. No existing service/proxy changes."""
import json,os,shutil,subprocess,sys,time,urllib.request,urllib.error,http.client
from pathlib import Path

ROOT=Path(__file__).resolve().parent
PROJECT="blackcell-gunner-local"
MODEL="dolphin3:8b-llama3.1-q4_K_M"
IMAGE="ollama/ollama:0.40.21"
MIN=3*1024*1024
ENV=dict(os.environ)
def run(*args,**kw):return subprocess.run(args,check=True,**kw)
def out(*args):return subprocess.check_output(args,text=True).strip()
def available():return next(int(x.split()[1]) for x in Path("/proc/meminfo").read_text().splitlines() if x.startswith("MemAvailable:"))
def guarded(args,timeout=1800):
    child=subprocess.Popen(args,env=ENV)
    start=time.monotonic()
    lowest=available()
    try:
        while child.poll() is None:
            lowest=min(lowest,available())
            if lowest<MIN:raise RuntimeError("Host available RAM fell below 3 GiB")
            if time.monotonic()-start>timeout:raise RuntimeError("Pilot operation timed out")
            time.sleep(2)
        if child.returncode:raise RuntimeError("Pilot operation failed")
        print("Minimum sampled available host RAM (GiB):",round(lowest/1048576,2),flush=True)
    finally:
        if child.poll() is None:
            child.terminate()
            try:child.wait(10)
            except subprocess.TimeoutExpired:child.kill();child.wait()
def inspect(name):return json.loads(out("docker","inspect",name))[0]
def wait_for_gateway(url,cid,attempts=90,probe=None,check=None,pause=time.sleep):
    """Retry transient TCP errors while the authenticated HTTP server initializes."""
    if probe is None:
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        def probe(req):
            with opener.open(req,timeout=3) as response:return response.status
    if check is None:
        def check():
            if available()<MIN:raise RuntimeError("Host RAM reserve fell below 3 GiB")
            container=inspect(cid)
            if container["State"].get("OOMKilled") or container.get("RestartCount",0)>=3:
                raise RuntimeError("Gateway startup failed or was OOM killed")
    for _ in range(attempts):
        check()
        try:
            req=urllib.request.Request(url,data=b'{"action":"list"}',headers={"Content-Type":"application/json"})
            status=probe(req)
        except urllib.error.HTTPError as e:
            status=e.code
        except (urllib.error.URLError, OSError, http.client.HTTPException):
            pause(2)
            continue
        if status==403:return
        raise RuntimeError("Unexpected anonymous gateway HTTP status: "+str(status))
    raise RuntimeError("Local gateway not ready after startup retries")

def main():
    if os.geteuid()!=0:raise RuntimeError("Run as root on the VPS")
    if available()<12*1048576:raise RuntimeError("Require 12 GiB available host RAM before first installation")
    if shutil.disk_usage("/opt/blackcell").free<30*1024**3:raise RuntimeError("Require 30 GiB free disk")
    if os.cpu_count()<4:raise RuntimeError("Require at least 4 logical CPUs")
    if not Path("/opt/blackcell/secrets/uniform-ai.env").is_file():raise RuntimeError("Existing private auth configuration not found")
    existing=out("docker","ps","-aq","--filter","label=com.docker.compose.project="+PROJECT).splitlines()
    resume=bool(existing)
    if resume:
        if out("docker","ps","-q","--filter","label=com.docker.compose.project="+PROJECT):raise RuntimeError("Pilot already running; inspect before retrying")
        for cid in existing:
            item=inspect(cid)
            if item["Config"]["Labels"].get("com.docker.compose.service") not in ("ollama","gunner") or item["Name"].lstrip("/") not in (PROJECT+"-ollama-1",PROJECT+"-gunner-1"):raise RuntimeError("Unexpected existing pilot container; inspect before retrying")
        print("Resuming stopped pilot; existing model and memory volumes retained",flush=True)
    if out("docker","ps","-aq","--filter","name=^/blackcell-gunner-model-download$"):raise RuntimeError("Existing provisioning container; inspect before continuing")
    ai=inspect("blackcell-uniform-ai")
    if not ai["State"]["Running"]:raise RuntimeError("Existing VOSTEK service not running")
    networks=set(ai["NetworkSettings"]["Networks"]) & set(inspect("supabase-envoy")["NetworkSettings"]["Networks"])
    if len(networks)!=1:raise RuntimeError("Cannot uniquely identify shared private auth network")
    ENV["GUNNER_AUTH_NETWORK"]=networks.pop()
    print("Preflight PASS: RAM, CPU, disk and private auth network",flush=True)
    guarded(["docker","pull",IMAGE])
    digest=next(x for x in json.loads(out("docker","image","inspect",IMAGE))[0]["RepoDigests"] if x.startswith("ollama/ollama@sha256:"))
    ENV["GUNNER_OLLAMA_IMAGE"]=digest
    print("Ollama image digest:",digest,flush=True)
    compose=["docker","compose","-p",PROJECT,"-f",str(ROOT/"compose.yaml")]
    created=False
    provision="blackcell-gunner-model-download"
    try:
        guarded(compose+["build","gunner"])
        # Compose initializes its own volume; never mount or reset existing BLACKCELL data.
        created=True
        run(*compose,"create","ollama",env=ENV)
        container=subprocess.check_output(compose+["ps","-aq","ollama"],env=ENV,text=True).strip()
        mounts=[x for x in inspect(container)["Mounts"] if x["Destination"]=="/root/.ollama" and x["Type"]=="volume"]
        if len(mounts)!=1 or mounts[0]["Name"]!=PROJECT+"_models":raise RuntimeError("Unexpected pilot model volume")
        if not resume:
            run("docker","run","-d","--name",provision,"--memory","8g","--memory-swap","8g","--cpus","3","-e","OLLAMA_NO_CLOUD=1","-v",mounts[0]["Name"]+":/root/.ollama",digest,stdout=subprocess.DEVNULL)
            for _ in range(60):
                if subprocess.run(["docker","exec",provision,"ollama","list"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0:break
                time.sleep(1)
            else:raise RuntimeError("Ollama provisioning service did not start")
            guarded(["docker","exec",provision,"ollama","pull",MODEL])
            guarded(["docker","exec",provision,"ollama","pull","nomic-embed-text:v1.5"])
            models=out("docker","exec",provision,"ollama","list")
            print(models,flush=True)
            if not any(line.split()[0]==MODEL and "d5ab9ae8e1f2" in line for line in models.splitlines() if line.split()):raise RuntimeError("Dolphin model digest differs from reviewed model; no activation")
            run("docker","rm","-f",provision,stdout=subprocess.DEVNULL)
        run(*compose,"up","-d","--no-build","ollama",env=ENV)
        container=subprocess.check_output(compose+["ps","-q","ollama"],env=ENV,text=True).strip()
        # Recheck both cached model identities, including on resumed installation.
        for _ in range(60):
            try:
                models=out("docker","exec",container,"ollama","list")
                break
            except subprocess.CalledProcessError:time.sleep(1)
        else:raise RuntimeError("Ollama not ready")
        for tag,identity in ((MODEL,"d5ab9ae8e1f2"),("nomic-embed-text:v1.5","0a109f422b47")):
            if not any(line.split()[0]==tag and identity in line for line in models.splitlines() if line.split()):raise RuntimeError("Missing or unexpected cached model: "+tag)
        guarded(compose+["run","--rm","--no-deps","gunner","python","-m","unittest","-v","test_runtime.py"],timeout=300)
        guarded(compose+["run","--rm","--no-deps","gunner","python","benchmark.py"],timeout=1200)
        run(*compose,"up","-d","--no-build","gunner",env=ENV)
        cid=subprocess.check_output(compose+["ps","-aq","gunner"],env=ENV,text=True).strip()
        if not cid:raise RuntimeError("No pilot gateway container")
        print("Waiting for private gateway initialization and anonymous denial...",flush=True)
        wait_for_gateway("http://127.0.0.1:8789/gunner-local/v1",cid)
        if available()<MIN:raise RuntimeError("Insufficient host RAM after activation")
        for name in ("ollama","gunner"):
            cid=subprocess.check_output(compose+["ps","-q",name],env=ENV,text=True).strip()
            state=inspect(cid)["State"]
            if not state["Running"] or state.get("OOMKilled"):raise RuntimeError("Pilot service unhealthy or OOM killed")
        run("docker","stats","--no-stream","--format","table {{.Name}}\\t{{.CPUPerc}}\\t{{.MemUsage}}",*[subprocess.check_output(compose+["ps","-q",s],env=ENV,text=True).strip() for s in ("ollama","gunner")])
        print("GUNNER LOCAL PILOT ONLINE — LOOPBACK ONLY",flush=True)
        print("REAL MODEL AND MEMORY BENCHMARK PASSED",flush=True)
        print("ANONYMOUS REQUEST DENIED",flush=True)
        print("Original Gunner and existing BLACKCELL services unchanged.",flush=True)
        print("Next: verify private reverse proxy and authenticated website access.",flush=True)
        # Save non-secret deployment settings for future stop/restart.
        settings=ROOT/".pilot-deployment.env"
        settings.write_text("GUNNER_AUTH_NETWORK="+ENV["GUNNER_AUTH_NETWORK"]+"\nGUNNER_OLLAMA_IMAGE="+digest+"\n")
        settings.chmod(0o600)
        print("Pilot settings:",settings,flush=True)
    except BaseException:
        if created:
            print("Pilot gateway diagnostic (local terminal only):",flush=True)
            subprocess.run(compose+["ps","-a"],env=ENV,check=False)
            subprocess.run(compose+["logs","--no-color","--tail","30","gunner"],env=ENV,check=False)
            subprocess.run(compose+["stop"],env=ENV,check=False)
            subprocess.run(["docker","rm","-f",provision],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        print("PILOT NOT ACTIVATED — existing services untouched; pilot volumes retained.",flush=True)
        raise
if __name__=="__main__":main()

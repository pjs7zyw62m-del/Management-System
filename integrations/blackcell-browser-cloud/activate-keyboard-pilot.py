#!/usr/bin/env python3
"""Activate the staged Selkies client on the owner's phone and tablet/desktop.

Preserve the current image, environment, resources, firewall, network, volume
and loopback port. Retain stopped originals for rollback. No gateway change.
"""
import copy, datetime, http.client, json, os, pathlib, socket, subprocess, time

ROOT = pathlib.Path("/opt/blackcell/selkies-touch-client-v2")
PREVIOUS = pathlib.Path("/opt/blackcell/selkies-touch-client-v1")
TARGET = "/opt/blackcell/touch-client"
SPECS = [
    ("blackcell-browser-owner-phone", 3193, "blackcell-browser-phone-net", "bc-phone0"),
    ("blackcell-browser-gecko-reset", 3191, "blackcell-browser-net", "bc-browser0"),
]
def run(*args):
    return subprocess.check_output(args, text=True, stderr=subprocess.DEVNULL).strip()
def inspect(name):
    return json.loads(run("docker", "inspect", name))[0]
def require(ok, message):
    if not ok:
        raise RuntimeError(message)
class DockerHTTP(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(30)
        self.sock.connect("/var/run/docker.sock")
def create(name, config):
    conn = DockerHTTP("localhost")
    try:
        conn.request("POST", "/containers/create?name=" + name,
                     json.dumps(config), {"Content-Type": "application/json"})
        response = conn.getresponse()
        body = response.read()
        require(response.status == 201, "Docker rejected candidate configuration (HTTP %s)" % response.status)
        return json.loads(body)["Id"]
    finally:
        conn.close()
def verify_http(port):
    expected = (ROOT / "index.html").read_bytes()
    for _ in range(45):
        try:
            body = subprocess.check_output([
                "curl", "-kfSs", "--compressed", "--max-time", "4",
                "https://127.0.0.1:%s/" % port
            ], stderr=subprocess.DEVNULL)
            if body == expected:
                return True
        except subprocess.CalledProcessError:
            pass
        time.sleep(2)
    return False
def quiet(*args):
    return subprocess.run(args, stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL).returncode == 0

def main():
    require(os.geteuid() == 0, "Run on the VPS as root")
    require((ROOT / "index.html").is_file(), "Staged web client not found")
    require(any(ROOT.rglob("*.js")), "Staged JavaScript not found")
    require(not any(p.is_symlink() for p in ROOT.rglob("*")), "Unexpected symlink in web client")
    plans = []
    stamp = datetime.datetime.now().strftime("%Y%m%d%H%M%S")
    # Preflight both containers before changing either.
    for name, port, network, bridge in SPECS:
        d = inspect(name)
        h = copy.deepcopy(d["HostConfig"])
        c = copy.deepcopy(d["Config"])
        require(d["State"]["Running"], name + " not running")
        require(not h["Privileged"], "Unexpected privileged container")
        require(h["NetworkMode"] == network and set(d["NetworkSettings"]["Networks"]) == {network}, "Unexpected network")
        require(h["PortBindings"] == {"3001/tcp":[{"HostIp":"127.0.0.1","HostPort":str(port)}]}, "Unexpected port mapping")
        require(h["RestartPolicy"]["Name"] in ("no", "unless-stopped"), "Unexpected restart policy")
        require(not h.get("AutoRemove") and not h.get("VolumesFrom"), "Unexpected container lifecycle")
        require(not d["NetworkSettings"]["Networks"][network].get("IPAMConfig"), "Static network address needs review")
        mounts = d["Mounts"]
        profiles = [m for m in mounts if m["Destination"] == "/config"]
        clients = [m for m in mounts if m["Destination"] == TARGET]
        require(len(mounts)==2 and len(profiles)==1 and profiles[0]["Type"]=="volume" and profiles[0]["RW"], "Unexpected storage layout")
        require(len(clients)==1 and clients[0]["Type"]=="bind" and clients[0]["Source"]==str(PREVIOUS) and not clients[0]["RW"], "Working scroll client not found")
        require(not h.get("Binds"), "Explicit existing binds need review")
        require("SELKIES_WEB_ROOT="+TARGET in c["Env"], "Unexpected web root")
        profile = profiles[0]
        helptext = subprocess.run(["docker","exec",name,"selkies","--help"],capture_output=True,text=True).stdout
        require("--web-root" in helptext and "--atspi-caret" in helptext, "Installed Selkies lacks required support")
        require(quiet("iptables","-C","FORWARD","-j","DOCKER-USER"), "Firewall forwarding guard missing")
        require(quiet("iptables","-C","INPUT","-i",bridge,"-m","conntrack","--ctstate","NEW","-j","REJECT"), "Browser host isolation missing")
        net = json.loads(run("docker","network","inspect",network))[0]
        require(not net["EnableIPv6"] and net["Options"].get("com.docker.network.bridge.name")==bridge,"Unexpected network settings")
        c["Image"] = d["Image"]
        c["Hostname"] = ""
        c["Env"] = [e for e in c["Env"] if not e.startswith("SELKIES_ATSPI_CARET=")]
        c["Env"].append("SELKIES_ATSPI_CARET=true")
        h["Mounts"] = [
            {"Type":"volume","Source":profile["Name"],"Target":"/config","ReadOnly":False,"VolumeOptions":{"NoCopy":True}},
            {"Type":"bind","Source":str(ROOT),"Target":TARGET,"ReadOnly":True}
        ]
        h["ContainerIDFile"] = ""
        c["HostConfig"] = h
        plans.append({"name":name,"old":d["Id"],"port":port,"backup":name+"-before-keyboard-"+stamp,
                      "candidate":name+"-keyboard-"+stamp,"config":c,"new":None,"stopped":False})
    try:
        for p in plans:
            p["new"] = create(p["candidate"], p["config"])
            candidate = inspect(p["new"])
            original = inspect(p["old"])
            # Confirm the engine preserved the critical restrictions before cutover.
            for key in ("Privileged","NetworkMode","PortBindings","Memory","MemorySwap","NanoCpus","CpuShares","SecurityOpt","CapAdd","CapDrop","Devices","PidMode","IpcMode","RestartPolicy"):
                require(candidate["HostConfig"].get(key)==original["HostConfig"].get(key), "Candidate security/resource mismatch: "+key)
            require(candidate["Image"]==original["Image"], "Image mismatch")
            require(any(m["Destination"]==TARGET and not m["RW"] for m in candidate["Mounts"]), "Read-only client mount missing")
            require(any(m["Destination"]=="/config" and m["Name"]==next(m["Name"] for m in original["Mounts"] if m["Destination"]=="/config") for m in candidate["Mounts"]), "Profile volume mismatch")
        for p in plans:
            print("Activating "+p["name"],flush=True)
            p["stopped"]=True
            run("docker","stop",p["old"])
            run("docker","rename",p["old"],p["backup"])
            run("docker","rename",p["new"],p["name"])
            run("docker","start",p["new"])
            require(verify_http(p["port"]), "Custom web client HTTP verification failed: "+p["name"])
            require(run("docker","exec",p["new"],"printenv","SELKIES_ATSPI_CARET")=="true", "Caret setting not active")
            require(inspect(p["new"])["State"]["Running"], "New container stopped")
            print("CUSTOM CLIENT HTTP VERIFIED: "+p["name"],flush=True)
    except Exception:
        for p in reversed(plans):
            if p["new"]:
                quiet("docker","rm","-f",p["new"])
            if p["stopped"]:
                try:
                    if inspect(p["old"])["Name"].lstrip("/")!=p["name"]:
                        run("docker","rename",p["old"],p["name"])
                    run("docker","start",p["old"])
                except Exception:
                    print("ROLLBACK NEEDS MANUAL REVIEW: "+p["name"],flush=True)
        raise
    print("BLACKCELL KEYBOARD PILOT: ACTIVE")
    print("Daramy, corporate gateway and database unchanged.")
    for p in plans:
        print("Rollback container retained (stopped): "+p["backup"])
    print("Physical keyboard and scrolling test required. Pink fallback remains.")

if __name__=="__main__":
    try:
        main()
    except Exception as exc:
        # Avoid dumping docker configuration, environment or credentials.
        print("STOP: "+(str(exc) if isinstance(exc,RuntimeError) else type(exc).__name__))
        raise SystemExit(1)

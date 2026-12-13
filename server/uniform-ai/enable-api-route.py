"""Add exactly one authenticated AI API route; preserve the existing API allowlist."""
import json
import os
import re
import stat
import subprocess
import tempfile
import time
import urllib.request
import urllib.error
from pathlib import Path

CONF=Path("/etc/nginx/conf.d/blackcell-api.conf")
ORIGIN="https://blackcellcorp.com"
PUBLIC="https://api.blackcellcorp.com/uniform-ai/v1"
LOCAL="http://127.0.0.1:8081/uniform-ai/v1"
MARK="# BLACKCELL UNIFORM AI V1"
BLOCK="""    # BLACKCELL UNIFORM AI V1
    location = /uniform-ai/v1 {
        client_max_body_size 64k;
        client_body_timeout 15s;
        proxy_connect_timeout 5s;
        proxy_read_timeout 90s;
        proxy_send_timeout 30s;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header Authorization $http_authorization;
        proxy_set_header Origin $http_origin;
        proxy_pass http://127.0.0.1:8765/uniform-ai/v1;
        proxy_cache off;
        proxy_hide_header Access-Control-Allow-Origin;
        proxy_hide_header Access-Control-Allow-Methods;
        proxy_hide_header Access-Control-Allow-Headers;
        add_header Access-Control-Allow-Origin "https://blackcellcorp.com" always;
        add_header Access-Control-Allow-Methods "POST, OPTIONS" always;
        add_header Access-Control-Allow-Headers "Authorization, Content-Type" always;
        add_header X-Content-Type-Options "nosniff" always;
    }

"""
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
def request(url,method,data=None,extra=None):
    headers={"Origin":ORIGIN,**(extra or {})}
    if url==LOCAL: headers["Host"]="api.blackcellcorp.com"
    req=urllib.request.Request(url,data=data,headers=headers,method=method)
    try:
        with opener.open(req,timeout=12) as r:
            return r.status,r.headers,r.read(65536)
    except urllib.error.HTTPError as e:
        return e.code,e.headers,e.read(65536)
def check(url):
    code,h,_=request(url,"OPTIONS",extra={"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"authorization,content-type"})
    if code not in (200,204) or h.get_all("Access-Control-Allow-Origin")!=[ORIGIN]:
        raise RuntimeError("Preflight failed (HTTP "+str(code)+")")
    allowed=h.get("Access-Control-Allow-Headers","").lower()
    if "authorization" not in allowed or "content-type" not in allowed:
        raise RuntimeError("Preflight headers missing")
    code,h,body=request(url,"POST",b'{"action":"status"}',{"Content-Type":"application/json"})
    if code!=403 or h.get_all("Access-Control-Allow-Origin")!=[ORIGIN]:
        raise RuntimeError("Anonymous denial or CORS failed (HTTP "+str(code)+")")
    payload=json.loads(body)
    if payload.get("ok") is not False or payload.get("error")!="Sign in required.":
        raise RuntimeError("Denial not confirmed from AI service")
def replace(raw,meta):
    fd,tmp=tempfile.mkstemp(prefix=".blackcell-api-",dir=CONF.parent)
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(raw);f.flush();os.fsync(f.fileno())
            os.fchmod(f.fileno(),stat.S_IMODE(meta.st_mode))
            os.fchown(f.fileno(),meta.st_uid,meta.st_gid)
        os.replace(tmp,CONF)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
def main():
    if os.geteuid()!=0: raise RuntimeError("Root required on VPS.")
    if CONF.is_symlink() or not CONF.is_file(): raise RuntimeError("Expected regular Nginx API config.")
    subprocess.run(["nginx","-t"],check=True)
    with opener.open("http://127.0.0.1:8765/health",timeout=5) as r:
        if json.load(r).get("version")!="blackcell-uniform-core-v1": raise RuntimeError("Unexpected AI version.")
    original=CONF.read_bytes();meta=CONF.stat();s=original.decode()
    if MARK in s:
        check(LOCAL);print("EXISTING AI ROUTE: VERIFIED")
    else:
        if len(re.findall(r"(?m)^\s*server\s*\{",s))!=1 or not re.search(r"(?m)^\s*listen\s+127\.0\.0\.1:8081\s*;",s) or not re.search(r"(?m)^\s*server_name\s+api\.blackcellcorp\.com\s*;",s):
            raise RuntimeError("Unexpected API server layout. No changes made.")
        if "/uniform-ai/v1" in s: raise RuntimeError("An AI route already exists; inspect before changing.")
        matches=list(re.finditer(r"(?m)^[ \t]*location\s+=\s+/healthz\s*\{",s))
        if len(matches)!=1: raise RuntimeError("Expected unique health route. No changes made.")
        os.umask(0o077)
        directory=Path("/opt/blackcell/nginx-backups")
        directory.mkdir(parents=True,exist_ok=True,mode=0o700)
        with tempfile.NamedTemporaryFile(prefix="blackcell-api-",suffix=".bak",dir=directory,delete=False) as backup:
            backup.write(original);backup_path=backup.name
        if CONF.read_bytes()!=original: raise RuntimeError("Config changed concurrently. No changes made.")
        pos=matches[0].start()
        try:
            replace((s[:pos]+BLOCK+s[pos:]).encode(),meta)
            subprocess.run(["nginx","-t"],check=True)
            subprocess.run(["systemctl","reload","nginx"],check=True)
            time.sleep(1)
            check(LOCAL)
        except Exception:
            replace(original,meta)
            subprocess.run(["nginx","-t"],check=True)
            subprocess.run(["systemctl","reload","nginx"],check=True)
            print("PREVIOUS NGINX CONFIGURATION RESTORED")
            raise
        print("AI ROUTE: LOCAL VERIFIED")
        print("CONFIG BACKUP:",backup_path)
    print("LOCAL CORS AND ANONYMOUS DENIAL: PASS")
    try:
        check(PUBLIC)
        print("PUBLIC AI ROUTE / CORS / ANONYMOUS DENIAL: PASS")
    except Exception as e:
        print("PUBLIC AI ROUTE: NOT VERIFIED ("+str(e)+")")
    print("LIVE OWNER SESSION: NOT YET VERIFIED")
    print("EXISTING API ALLOWLIST: PRESERVED")
if __name__=="__main__":
    try: main()
    except Exception as e:
        print("AI ROUTE INSTALL STOPPED:",str(e))
        raise SystemExit(1)

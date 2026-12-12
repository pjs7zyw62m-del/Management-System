#!/usr/bin/env python3
"""Publish only the isolated PIN pilot page to the verified live web root."""
import hashlib
import json
import pathlib
import re
import secrets
import subprocess
import urllib.request

REV="081158d0b59a700be6044fac72590a841c5531b4"
BASE="https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/"+REV+"/"
PUBLIC="https://blackcellcorp.com/"
FILES={
 "blackcell-pin.html":"3073a058cdeb2cb775ce7cbe6ba98033778b1af2",
 "blackcell-pin/entry.js":"468cd9b80f60dd7a85518ed681f430bcf551e9d3",
 "blackcell-pin/api.js":"133a3a21478b60ece2203e260e913f8dfb20d95d",
 "blackcell-pin/workspace.js":"4b440b420e0096e5ae5aa549a993eaf8c505eaba",
 "blackcell-pin/workspace.css":"65b7a3c9b8a81ef912b4c29ab5196a071590c1b2",
 "blackcell-pin-icon.svg":"721fc8fb97d91d812f2748e4556b726c866b0382",
}
def get(url):
 req=urllib.request.Request(url,headers={"Cache-Control":"no-cache"})
 with urllib.request.urlopen(req,timeout=25) as r:
  return r.read()
def sha(data):
 return hashlib.sha1(("blob "+str(len(data))+"\0").encode()+data).hexdigest()
def cmd(*args):
 return subprocess.check_output(args)
sql="""select count(*)=2 and count(*) filter(where m.active is true and m.role='owner' and m.clearance_level=7)=1
and count(*) filter(where m.active is true and m.role='employee' and lower(trim(m.display_name))='daramy' and m.password_activated_at is not null)=1
from bc_pin.pilot_accounts p join public.corp_access_members m on m.user_id=p.user_id where p.enabled;"""
approved=cmd("docker","exec","supabase-db","psql","-X","-U","supabase_admin","-d","postgres","-At","-v","ON_ERROR_STOP=1","-c",sql).decode().strip()
if approved!="t":raise SystemExit("STOP: exact owner and Daramy pilot authorization not confirmed")
print("Pilot accounts: VERIFIED")
mounts=json.loads(cmd("docker","inspect","--format","{{json .Mounts}}","blackcell-os-web"))
matches=[m for m in mounts if m.get("Destination")=="/usr/share/nginx/html" and m.get("Type") in ("bind","volume")]
if len(matches)!=1:raise SystemExit("STOP: standard persistent website root not found; no changes made")
root=pathlib.Path(matches[0]["Source"]).resolve(strict=True)
for name in ["corp-config.js","corp-auth.js","private-photo-ledger.html"]:
 f=root/name
 if not f.is_file() or f.is_symlink():raise SystemExit("STOP: expected site file missing")
 local=f.read_bytes()
 if local!=cmd("docker","exec","blackcell-os-web","cat","/usr/share/nginx/html/"+name):raise SystemExit("STOP: web container root mismatch")
 if name=="corp-config.js":
  public_config=get(PUBLIC+name+"?pin_preflight="+secrets.token_hex(8))
  print("Mounted configuration SHA:",sha(local))
  print("Public configuration SHA:",sha(public_config))
  print("Public matches checked GitHub main config:",sha(public_config)=="d88e351de39d403c8a82440f11dafcf55ffbbeb9")
  def settings(raw):
   source=raw.decode()
   url=re.search(r'\burl\s*:\s*["\x27]([^"\x27]+)["\x27]',source)
   key=re.search(r'\bpublishableKey\s*:\s*["\x27]([^"\x27]+)["\x27]',source)
   if not url or not key:raise SystemExit("STOP: could not parse corporate configuration")
   return url.group(1).rstrip("/"),key.group(1)
  public_settings=settings(public_config)
  print("Public API:",public_settings[0])
  print("Mounted API:",settings(local)[0])
  print("Same authentication configuration:",settings(local)==public_settings)
  if public_settings[0]!="https://api.blackcellcorp.com":
   raise SystemExit("STOP: unexpected public API; no PIN files published")
  if settings(local)!=public_settings:
   raise SystemExit("STOP: authentication settings differ; no PIN files published")
# Confirm public routing with a random, non-sensitive temporary marker.
# No existing file is modified. Always remove the marker after probing.
token=secrets.token_hex(20)
marker=root/("blackcell-pin-route-check-"+token+".txt")
payload=("BLACKCELL PIN route check "+token).encode()
try:
 with marker.open("xb") as f:f.write(payload)
 marker.chmod(0o644)
 try:served=get(PUBLIC+marker.name+"?check="+token)
 except Exception as e:
  raise SystemExit("STOP: public domain did not serve Hostinger route marker ("+str(e)+"); no PIN files published")
 if served!=payload:raise SystemExit("STOP: public domain serves a different web root; no PIN files published")
finally:
 marker.unlink(missing_ok=True)
print("Public Hostinger route: VERIFIED")
print("Persistent website root: VERIFIED")
assets={}
for name,expected in FILES.items():
 content=get(BASE+name)
 if sha(content)!=expected:raise SystemExit("STOP: source integrity failure: "+name)
 p=root/name
 if p.is_symlink() or any(q.is_symlink() for q in p.parents if q!=root and root in q.parents):raise SystemExit("STOP: unexpected symlink")
 if p.exists() and (not p.is_file() or p.read_bytes()!=content):raise SystemExit("STOP: existing different PIN file: "+name)
 assets[name]=content
# Install dependencies first; publish HTML last. Never overwrite existing files.
for name in sorted(assets,key=lambda n:n=="blackcell-pin.html"):
 p=root/name
 p.parent.mkdir(parents=True,exist_ok=True)
 if not p.exists():
  with p.open("xb") as f:f.write(assets[name])
  p.chmod(0o644)
 if cmd("docker","exec","blackcell-os-web","cat","/usr/share/nginx/html/"+name)!=assets[name]:
  raise SystemExit("STOP: staged file not visible: "+name)
 print(name+": STAGED")
for name,content in assets.items():
 try:live=get(PUBLIC+name+"?pin_release="+REV)
 except Exception as e:raise SystemExit("STAGED ONLY: public delivery failed for "+name+" ("+str(e)+")")
 if live!=content:raise SystemExit("STAGED ONLY: public response differs for "+name)
print("BLACKCELL PIN PILOT PAGE PUBLISHED")
print("https://blackcellcorp.com/blackcell-pin.html")
print("No existing OS or REDLINE files replaced; no service restart.")

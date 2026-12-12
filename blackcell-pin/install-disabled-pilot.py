#!/usr/bin/env python3
"""Install only new PIN database objects and disabled pilot functions. No restart."""
import hashlib
import json
import pathlib
import subprocess
import urllib.request
import os

REV="e1e4b56328ff6438fc29772be80d1569ff0b5aba"
BASE="https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/"+REV+"/"
FILES={
 "blackcell-pin/staging-schema.sql":"91442402e0150d2cdc75300ac86c5433dd8127d8",
 "blackcell-pin/staging-board-gateway.sql":"ba6150737d04f757420f6beed678fa19c571f8e4",
 "blackcell-pin/staging-retention.sql":"13e8fd1bdddc149371804304e2f30c85b4b8e43a",
 "blackcell-pin/staging-gallery.sql":"70c6431f6761ed7dc444c772e537867613ccde97",
 "blackcell-pin/staging-thumbnails.sql":"699fb283b64beb5416737acf4049a709fe20db49",
 "blackcell-pin/staging-delivery.sql":"601968b404ac39e59e69edddd62c2655fc135e2f",
 "blackcell-pin/staging-room-route.sql":"d5940c421f2f0bd40b891d7b5519784fee5d354e",
 "blackcell-pin/staging-pilot-gate.sql":"b15ba1078664770b6ff50ec7f5f94b544489909a",
 "blackcell-pin/rollback-checks.sql":"aa3008de5a8d21d03a7f2bb9415abd225ee5e96e",
 "blackcell-pin/rollback-delivery-checks.sql":"5768068cb35ceb49b9b9e749c4d9f2ec68d825ba",
 "supabase/functions/blackcell-pin-boards/index.ts":"a36f9763647b4a7e433229f2216c4cda28ee3232",
 "supabase/functions/blackcell-pin-media/index.ts":"e66e903f736fcb6cf53f9433506cff91d989170e"
}
def blob_sha(data):
 return hashlib.sha1(("blob "+str(len(data))+"\0").encode()+data).hexdigest()
def get(path):
 data=urllib.request.urlopen(BASE+path,timeout=30).read()
 if blob_sha(data)!=FILES[path]:
  raise SystemExit("Integrity check failed: "+path)
 return data
def psql(sql):
 return subprocess.check_output(["docker","exec","-i","supabase-db","psql","-X","-U","supabase_admin","-d","postgres","-At","-v","ON_ERROR_STOP=1"],input=sql,text=True)
data={p:get(p) for p in FILES}
mounts=json.loads(subprocess.check_output(["docker","inspect","--format","{{json .Mounts}}","supabase-edge-functions"],text=True))
matches=[m for m in mounts if m.get("Destination")=="/home/deno/functions" and m.get("Type")=="bind"]
if len(matches)!=1:
 raise SystemExit("STOP: expected functions bind mount not found; nothing installed")
root=pathlib.Path(matches[0]["Source"]).resolve(strict=True)
if not (root/"blackcell-redline-bunny"/"index.ts").is_file():
 raise SystemExit("STOP: existing REDLINE function not found; nothing installed")
targets={root/pathlib.Path(p).parent.name:data[p] for p in FILES if p.endswith("/index.ts")}
for folder in targets:
 if folder.exists() or folder.is_symlink():
  raise SystemExit("STOP: PIN function already exists; nothing overwritten")
if psql("select count(*) from pg_namespace where nspname='bc_pin';").strip()!="0":
 raise SystemExit("STOP: PIN schema already exists; nothing overwritten")
parts=["BEGIN;","SET LOCAL lock_timeout='3s';","SET LOCAL statement_timeout='30s';"]
for path,value in data.items():
 if "/staging-" not in path: continue
 sql=value.decode().strip()
 if not sql.endswith("commit;"): raise SystemExit("Invalid SQL wrapper")
 sql=sql[:-7].replace("begin;","",1).replace("create schema if not exists bc_pin;","create schema bc_pin;",1)
 parts.append(sql)
checks=[data[p].decode() for p in FILES if "/rollback-" in p]
# A savepoint ensures test rows are not retained by the permanent installation.
parts+=["SAVEPOINT pin_tests;"]+checks+["ROLLBACK TO SAVEPOINT pin_tests;"]
parts+=["""DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM bc_pin.pilot_accounts) THEN RAISE EXCEPTION 'Pilot not empty'; END IF;
 IF has_function_privilege('authenticated','public.bc_pin_pilot_enabled(uuid)','EXECUTE') OR
 has_function_privilege('anon','public.bc_pin_pilot_enabled(uuid)','EXECUTE') THEN
 RAISE EXCEPTION 'Pilot gate privilege invalid'; END IF;
 END $$;"""]
# Install only the two new function directories. Until the schema is installed,
# both functions fail closed; afterwards the empty allowlist still denies access.
for folder,value in targets.items():
 folder.mkdir(mode=0o755,exist_ok=False)
 with (folder/"index.ts").open("xb") as handle: handle.write(value)
 os.chmod(folder/"index.ts",0o644)
for folder,value in targets.items():
 actual=subprocess.check_output(["docker","exec","supabase-edge-functions","cat","/home/deno/functions/"+folder.name+"/index.ts"])
 if actual!=value: raise SystemExit("STOP: container visibility mismatch; new PIN files staged, database not installed")
print(psql("\n".join(parts+["NOTIFY pgrst, 'reload schema';","COMMIT;"])))
print(psql("select count(*) as pin_tables from pg_tables where schemaname='bc_pin'; select count(*) as enabled_pilot_accounts from bc_pin.pilot_accounts where enabled;"))
print("BLACKCELL PIN BACKEND INSTALLED — PILOT DISABLED")
print("No existing function files replaced. No services restarted. Runtime testing still required.")

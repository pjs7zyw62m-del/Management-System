#!/usr/bin/env python3
"""Add the five-star PIN import without replacing any existing service."""
import hashlib,json,os,pathlib,subprocess,urllib.request
BASE="https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/be4a4b348e054fdc417231da7171148a1e9f5901/"
def sha(b):return hashlib.sha1(("blob "+str(len(b))+"\0").encode()+b).hexdigest()
def get(path,expected):
 b=urllib.request.urlopen(BASE+path,timeout=30).read()
 if sha(b)!=expected:raise SystemExit("STOP: integrity failure "+path)
 return b
def sql(q):
 return subprocess.check_output(["docker","exec","-i","supabase-db","psql","-X","-U","supabase_admin","-d","postgres","-At","-v","ON_ERROR_STOP=1"],input=q,text=True).strip()
migration=get("blackcell-pin/staging-rating-import.sql","f0c8135bcda2cf3d33abcc1a2237e23be3ffd0ad")
edge=get("supabase/functions/blackcell-pin-import/index.ts","f16401a7172d02ce7d7e17a89f494ea69c70a35b")
mounts=json.loads(subprocess.check_output(["docker","inspect","--format","{{json .Mounts}}","supabase-edge-functions"],text=True))
roots=[m["Source"] for m in mounts if m.get("Destination")=="/home/deno/functions" and m.get("Type")=="bind"]
if len(roots)!=1:raise SystemExit("STOP: existing functions mount not identified")
root=pathlib.Path(roots[0]).resolve(strict=True)
old=root/"blackcell-pin-media"/"index.ts"
if not old.is_file() or sha(old.read_bytes())!="e66e903f736fcb6cf53f9433506cff91d989170e":raise SystemExit("STOP: deployed PIN media revision differs; no changes made")
folder=root/"blackcell-pin-import"
target=folder/"index.ts"
if folder.is_symlink() or target.is_symlink() or (target.exists() and target.read_bytes()!=edge):raise SystemExit("STOP: existing import differs; no files overwritten")
if folder.exists() and not target.exists():raise SystemExit("STOP: existing import directory requires review")
preflight="""select count(*)=2 and count(*) filter(where m.role='owner' and m.clearance_level=7 and m.active is true)=1 and count(*) filter(where m.role='employee' and lower(trim(m.display_name))='daramy' and m.active is true)=1 from bc_pin.pilot_accounts p join public.corp_access_members m on m.user_id=p.user_id where p.enabled;"""
if sql(preflight)!="t":raise SystemExit("STOP: verified two-person pilot required")
exists=sql("select to_regclass('bc_pin.rating_imports') is not null;")=="t"
checks="""DO $$
DECLARE actor uuid; photo uuid; result jsonb;
BEGIN
 IF has_table_privilege('anon','bc_pin.rating_imports','SELECT') OR has_table_privilege('authenticated','bc_pin.rating_imports','INSERT') OR
 has_function_privilege('anon','public.bc_pin_rating_import(uuid,uuid,text,bigint,text,uuid)','EXECUTE') OR
 has_function_privilege('authenticated','public.bc_pin_rating_import(uuid,uuid,text,bigint,text,uuid)','EXECUTE') OR
 NOT has_function_privilege('service_role','public.bc_pin_rating_import(uuid,uuid,text,bigint,text,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Invalid import grants'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='bc_pin' AND c.relname='rating_imports' AND c.relrowsecurity) THEN RAISE EXCEPTION 'Missing import RLS'; END IF;
 -- Check actual source columns and rating schema, without returning private data.
 PERFORM e.id,e.room_id,e.uploaded_by,e.image_path,e.file_name,e.photo_removal_status,e.decision_status,r.owner_id,r.member_id,t.stars
 FROM public.corp_private_photo_entries e JOIN public.corp_private_photo_rooms r ON r.id=e.room_id JOIN public.corp_redline_photo_ratings t ON t.photo_id=e.id LIMIT 1;
 SELECT m.user_id INTO actor FROM public.corp_access_members m JOIN bc_pin.pilot_accounts p ON p.user_id=m.user_id WHERE p.enabled AND m.role='owner';
 BEGIN
  PERFORM public.bc_pin_rating_import(actor,gen_random_uuid(),'lookup');
  RAISE EXCEPTION 'Unknown entry was not denied';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 SELECT e.id INTO photo FROM public.corp_private_photo_entries e JOIN public.corp_private_photo_rooms r ON r.id=e.room_id JOIN public.corp_redline_photo_ratings t ON t.photo_id=e.id WHERE r.owner_id=actor AND e.uploaded_by=r.member_id AND t.stars=5 AND coalesce(e.photo_removal_status::text,'')='' AND e.decision_status<>'rejected' ORDER BY t.rated_at DESC LIMIT 1;
 IF photo IS NOT NULL THEN
  result:=public.bc_pin_rating_import(actor,photo,'lookup');
  IF result->>'status' NOT IN ('saved','no_board','source','unsupported_source','pending') THEN RAISE EXCEPTION 'Invalid lookup result'; END IF;
 END IF;
END $$;"""
if not exists:
 body=migration.decode().strip()
 if not body.endswith("commit;") or "begin;" not in body:raise SystemExit("STOP: malformed migration")
 body=body[:-7].replace("begin;","",1)
 print(sql("BEGIN; SET LOCAL lock_timeout='3s'; SET LOCAL statement_timeout='30s';\n"+body+"\nSAVEPOINT import_test;\n"+checks+"\nROLLBACK TO SAVEPOINT import_test;\nNOTIFY pgrst, 'reload schema'; COMMIT;"))
else:
 print(sql("BEGIN; SET LOCAL statement_timeout='30s';\n"+checks+"\nROLLBACK;"))
print("Five-star database and authorization checks: PASS")
if not target.exists():
 folder.mkdir(mode=0o755)
 try:
  with target.open("xb") as f:f.write(edge)
  target.chmod(0o644)
 except Exception:
  if target.exists():target.unlink()
  folder.rmdir()
  raise
actual=subprocess.check_output(["docker","exec","supabase-edge-functions","cat","/home/deno/functions/blackcell-pin-import/index.ts"])
if actual!=edge:raise SystemExit("STOP: import function mount visibility mismatch")
print("New edge function file: VERIFIED")
print("BLACKCELL PIN FIVE-STAR IMPORT INSTALLED")
print("Existing PIN/REDLINE services preserved; no restart. Live photo copy still needs testing.")

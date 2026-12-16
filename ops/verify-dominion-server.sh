#!/usr/bin/env bash
# Read-only Phase 1 production diagnostic. No restarts, migrations, or data output.
set -uo pipefail
fail=0
echo "=== BLACKCELL / UNIFORM DOMINION SERVER READINESS ==="
date -u '+UTC %Y-%m-%d %H:%M:%S'
if ! command -v docker >/dev/null; then echo "FAIL: Docker unavailable"; exit 1; fi
if ! db_rows=$(docker ps --filter label=com.docker.compose.service=db --format '{{.Names}} {{.Image}}'); then echo "FAIL: Cannot inspect Docker"; exit 1; fi
mapfile -t candidates < <(printf '%s\n' "$db_rows" | awk '$2 ~ /supabase\/postgres/ {print $1}')
if [ "${#candidates[@]}" -ne 1 ]; then echo "FAIL: Cannot identify exactly one running private Supabase database"; exit 1; fi
DB="${candidates[0]}"
echo "Database container: $DB"
echo "=== SCHEMA AND SECURITY ==="
if ! docker exec -i "$DB" psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 <<'SQL'
BEGIN READ ONLY;
DO $$
DECLARE t text; p text; missing text[] := ARRAY[]::text[];
BEGIN
 FOREACH t IN ARRAY ARRAY['corp_dominion_dossiers_v2','corp_dominion_dossier_refs_v2','corp_dominion_comms_members','corp_dominion_comms_messages','corp_dominion_comms_blocks'] LOOP
  IF to_regclass('public.'||t) IS NULL THEN
   missing:=array_append(missing,t||': missing');
   RAISE WARNING '%: missing',t;
   CONTINUE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity) THEN
   missing:=array_append(missing,t||': RLS disabled');
  END IF;
  IF has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,REFERENCES') THEN
   missing:=array_append(missing,t||': anonymous access');
  END IF;
  IF NOT has_table_privilege('authenticated','public.'||t,'SELECT') THEN
   missing:=array_append(missing,t||': authenticated SELECT missing');
  END IF;
  RAISE NOTICE 'Checked %',t;
 END LOOP;
 FOR t,p IN SELECT * FROM (VALUES
 ('corp_dominion_dossiers_v2','dossier_owner'),
 ('corp_dominion_dossier_refs_v2','dossier_refs_owner'),
 ('corp_dominion_comms_members','tactical_directory_read'),
 ('corp_dominion_comms_members','tactical_join'),
 ('corp_dominion_comms_members','tactical_name'),
 ('corp_dominion_comms_messages','tactical_message_read'),
 ('corp_dominion_comms_messages','tactical_message_send'),
 ('corp_dominion_comms_messages','tactical_read_receipt'),
 ('corp_dominion_comms_blocks','tactical_block_own')
 ) AS v(tab,pol) LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=t AND policyname=p AND roles=ARRAY['authenticated'::name]) THEN
   missing:=array_append(missing,t||': missing or unexpected policy '||p);
  END IF;
 END LOOP;
 FOREACH p IN ARRAY ARRAY['eligible(uuid)','verified()','enrolled()','can_direct(uuid)'] LOOP
  IF to_regprocedure('dominion_comms_private.'||p) IS NULL THEN
   missing:=array_append(missing,'Missing comms helper: '||p);
  ELSIF has_function_privilege('anon','dominion_comms_private.'||p,'EXECUTE') THEN
   missing:=array_append(missing,'Anonymous helper access: '||p);
  END IF;
 END LOOP;
 IF cardinality(missing)>0 THEN RAISE EXCEPTION 'Readiness checks failed: %',array_to_string(missing,'; '); END IF;
 RAISE NOTICE 'PASS: required tables, named RLS policies and baseline grants present';
END $$;
ROLLBACK;
SQL
then echo "FAIL: schema readiness"; fail=1; fi
echo "=== SERVICE STATUS ==="
for name in "$DB" blackcell-uniform-ai; do
 if ! state=$(docker inspect --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' "$name" 2>/dev/null); then
  echo "FAIL: $name unavailable"; fail=1; continue
 fi
 echo "$name: $state"
 case "$state" in 'running healthy') ;; 'running no-healthcheck') echo "WARN: no healthcheck configured";; *) fail=1;; esac
done
if docker exec blackcell-uniform-ai python -c "import urllib.request; r=urllib.request.urlopen('http://127.0.0.1:8765/health',timeout=5); assert r.status==200" >/dev/null 2>&1; then
 echo "PASS: VOSTEK health endpoint"
else echo "FAIL: VOSTEK health endpoint"; fail=1; fi
echo "=== RESOURCE SNAPSHOT ==="
df -h / | tail -n 1
if command -v free >/dev/null; then free -h | head -n 3; fi
echo "=== MANUAL VERIFICATION REQUIRED ==="
echo "Test actual authenticated profile save/reload, cross-device persistence, two-member direct messages, unrelated-member denial, upload/download, and backup restore."
echo "This diagnostic does not prove policy predicates, API access, deployment revision, backup recoverability or model accuracy."
if [ "$fail" -eq 0 ]; then echo "BASELINE CHECKS PASSED"; else echo "BASELINE CHECKS FAILED"; fi
exit "$fail"

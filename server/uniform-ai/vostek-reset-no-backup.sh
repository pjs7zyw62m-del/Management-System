#!/usr/bin/env bash
# Destructive, owner-operated reset. No snapshot, database copy, or rollback.
set -Eeuo pipefail
umask 077
C=blackcell-uniform-ai
V=blackcell-gunner-vision-web
VOL=blackcell-uniform-ai_uniform_training
ROOT=/var/lib/docker/volumes/blackcell-uniform-ai_uniform_training/_data
DB="$ROOT/uniform-ai.sqlite3"
[[ "$(id -u)" == 0 ]]
for cmd in docker python3 systemctl curl flock; do command -v "$cmd" >/dev/null; done
exec 9>/opt/blackcell/gunner-vision/.vostek-reset.lock
flock -n 9
test -f /opt/blackcell/genesis/secrets/disabled
test -f /opt/blackcell/genesis/broker-private/disabled
test "$(docker inspect -f '{{.State.Running}}' "$C")" = true
systemctl is-active --quiet "$V"
CID=$(docker inspect -f '{{.Id}}' "$C")
MOUNT=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}|{{.Source}}|{{.Type}}|{{.RW}}{{end}}{{end}}' "$C")
test "$MOUNT" = "$VOL|$ROOT|volume|true"
test "$(docker volume inspect -f '{{.Mountpoint}}' "$VOL")" = "$ROOT"
test "$(docker exec "$C" python -c 'import os; print(os.environ.get("UNIFORM_AI_DATA","/data"))')" = /data
test "$(realpath "$ROOT")" = "$ROOT"
test -d "$ROOT"
test -f "$DB"
test ! -L "$DB"
test "$(docker ps --no-trunc -q --filter "volume=$VOL")" = "$CID"
# Read only schema/counts. No rows, credentials, or image content printed.
check_rows() {
 python3 - "$DB" "$1" <<'PY'
import pathlib, sqlite3, sys
db = pathlib.Path(sys.argv[1])
expected = {"refs","models","vostek_journal","vostek_ref_history","vostek_model_history","archive_jobs","archive_job_events","daily_report_owners","daily_report_events","daily_reports"}
with sqlite3.connect(db.as_uri()+"?mode=ro", uri=True, timeout=5) as conn:
    tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
    if tables != expected:
        raise SystemExit("Unexpected VOSTEK database schema; stopped without further deletion.")
    for table in sorted(expected):
        n = conn.execute('SELECT count(*) FROM "' + table + '"').fetchone()[0]
        print(f"{table}: {n}")
        if sys.argv[2] == "empty" and n != 0:
            raise SystemExit("Expected an empty table.")
PY
}
echo "=== VOSTEK LIVE RESET — NO BACKUP ==="
echo "Verified dedicated VOSTEK database:"
check_rows existing
echo "This permanently removes the active VOSTEK database and SQLite sidecars."
echo "Photos, videos, existing historical backup files, Gunner chat, model binaries, and all other services are not deleted."
read -r -p 'Type RESET VOSTEK to erase the active database: ' answer
test "$answer" = 'RESET VOSTEK'
# Record only service runtime metadata, not data.
snapshot() {
 docker inspect -f '{{.Id}} {{.State.StartedAt}} {{.State.Running}} {{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}' blackcell-gunner-local-gunner-1 blackcell-gunner-local-ollama-1 blackcell-gunner-vision-web-model blackcell-gunner-perception-web blackcell-os-web
}
BEFORE=$(snapshot)
changed=0
stopped=0
finish() {
 rc=$?
 trap - EXIT
 set +e
 if ((rc)); then
  echo "[FAIL] Reset stopped; inspect the error above."
  if ((changed)); then echo "[WARNING] Database removal may have begun. No backup or rollback was created."; fi
  if ((stopped)); then
   docker start "$C" >/dev/null || echo "[WARNING] Uniform service restart failed"
   systemctl start "$V" || echo "[WARNING] Vision service restart failed"
  fi
 fi
 exit "$rc"
}
trap finish EXIT
trap 'echo "[FAIL] Check failed at line $LINENO"' ERR
stopped=1
systemctl stop "$V"
docker stop -t 20 "$C" >/dev/null
test "$(docker inspect -f '{{.Id}}' "$C")" = "$CID"
test "$(docker inspect -f '{{.State.Running}}' "$C")" = false
test -z "$(docker ps -q --filter "volume=$VOL")"
# Recheck actual database after service shutdown; no recursive deletion.
check_rows existing
changed=1
python3 - "$ROOT" <<'PY'
import os, stat, sys
root = sys.argv[1]
if root != "/var/lib/docker/volumes/blackcell-uniform-ai_uniform_training/_data" or os.path.realpath(root) != root:
    raise SystemExit("Unexpected database directory")
names = ("uniform-ai.sqlite3", "uniform-ai.sqlite3-wal", "uniform-ai.sqlite3-shm", "uniform-ai.sqlite3-journal")
fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
try:
    present=[]
    for name in names:
        try: st=os.stat(name,dir_fd=fd,follow_symlinks=False)
        except FileNotFoundError: continue
        if not stat.S_ISREG(st.st_mode) or st.st_nlink != 1:
            raise SystemExit("Unexpected SQLite file type or link count")
        present.append(name)
    if names[0] not in present:
        raise SystemExit("Expected active database missing")
    for name in present: os.unlink(name,dir_fd=fd)
    os.fsync(fd)
    print("[PASS] Active VOSTEK SQLite files removed. No backup created.")
finally:
    os.close(fd)
PY
# Start the same existing container; Store recreates the schema on startup.
docker start "$C" >/dev/null
for attempt in $(seq 1 30); do
 if test -s "$DB" && docker exec "$C" python -c 'import urllib.request; assert urllib.request.urlopen("http://127.0.0.1:8765/health",timeout=2).status==200' >/dev/null 2>&1; then break; fi
 sleep 1
done
docker exec "$C" python -c 'import urllib.request; assert urllib.request.urlopen("http://127.0.0.1:8765/health",timeout=2).status==200'
echo "=== NEW EMPTY DATABASE ==="
check_rows empty
systemctl start "$V"
systemctl is-active --quiet "$V"
test "$(docker inspect -f '{{.State.Running}}' "$C")" = true
test "$(snapshot)" = "$BEFORE"
test -f /opt/blackcell/genesis/secrets/disabled
test -f /opt/blackcell/genesis/broker-private/disabled
CODE=$(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' -X POST -H 'Host: api.blackcellcorp.com' -H 'Content-Type: application/json' -d '{"action":"status"}' http://127.0.0.1:8081/uniform-ai/v1)
test "$CODE" = 403
echo "=== VOSTEK RESET COMPLETE ==="
echo "Live database: EMPTY"
echo "Backup created: NO"
echo "Old historical backup files: UNCHANGED"
echo "Photos and videos: NOT TOUCHED"
echo "Gunner and model runtime: PRESERVED"
echo "Owner-only security and GENESIS lockdown: RETAINED"
echo "Reload BLACKCELL OS on every device before starting a new review."

#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
C=blackcell-uniform-ai
SRC="$(cd "$(dirname "$0")" && pwd)"
ROOT=/opt/blackcell/gunner-infrastructure
[[ "$(id -u)" == 0 ]]
exec 9>"$ROOT/vostek-candidate-deploy.lock"
flock -n 9
test "$(docker inspect -f '{{.State.Running}}' "$C")" = true
if docker exec "$C" grep -q 'if action=="compare_auto_candidates":' /app/service.py; then
  echo "VOSTEK automatic candidate endpoint already installed."
  exit 0
fi
PROJECT=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$C")
DIR=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$C")
COMPOSE=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$C")
test -n "$PROJECT" && test -d "$DIR" && test -f "$COMPOSE"
test "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$C")" = uniform-ai
VOLUME=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$C")
test -n "$VOLUME"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
RELEASE="$ROOT/vostek-auto-candidates-$STAMP"
mkdir -m 700 "$RELEASE"
OLD=$(docker inspect -f '{{.Config.Image}}' "$C")
OLD_ID=$(docker inspect -f '{{.Image}}' "$C")
test "$(docker image inspect -f '{{.Id}}' "$OLD")" = "$OLD_ID"
NEW="blackcell-vostek:auto-candidates-$STAMP"
docker tag "$OLD_ID" "blackcell-vostek:rollback-auto-candidates-$STAMP"
cp -p "$COMPOSE" "$RELEASE/compose.before.yaml"
docker exec "$C" cat /app/service.py > "$RELEASE/service.before.py"
python3 "$SRC/vostek_auto_candidate_patch.py" "$RELEASE/service.before.py" "$RELEASE/service.py"
cp "$SRC/test_vostek_auto_candidate.py" "$RELEASE/test_vostek_auto_candidate.py"
cat > "$RELEASE/Dockerfile" <<DOCKER
FROM $OLD
COPY --chown=10001:10001 --chmod=0644 service.py test_vostek_auto_candidate.py /app/
DOCKER
docker build --network none -t "$NEW" "$RELEASE"
docker run --rm --network none -w /app --entrypoint python "$NEW" -m unittest -v test_engine.py test_archive_jobs.py test_daily_reports.py test_vostek_auto_candidate.py
python3 - "$COMPOSE" "$RELEASE/compose.next.yaml" "$NEW" <<'PY'
import re,sys
from pathlib import Path
p,o,new=sys.argv[1:]
s=Path(p).read_text()
m=re.search(r"(?m)^  uniform-ai:[ \t]*\n((?:^    [^\n]*\n|^[ \t]*\n)*)",s)
if not m:raise SystemExit("Unexpected VOSTEK Compose definition")
start,end=m.span(1)
body=s[start:end]
if re.search(r"(?m)^    image:",body):
    body,n=re.subn(r"(?m)^    image:[^\n]*$", "    image: "+new,body)
else:
    body="    image: "+new+"\n"+body;n=1
if n!=1:raise SystemExit("Unexpected VOSTEK image definition")
Path(o).write_text(s[:start]+body+s[end:])
PY
DC=(docker compose --project-directory "$DIR" -p "$PROJECT")
"${DC[@]}" -f "$RELEASE/compose.next.yaml" config --quiet
docker exec "$C" python -c 'import sqlite3, tempfile, os, sys; f=tempfile.NamedTemporaryFile(delete=False); f.close(); a=sqlite3.connect("/data/uniform-ai.sqlite3"); b=sqlite3.connect(f.name); a.backup(b); assert b.execute("PRAGMA integrity_check").fetchone()[0]=="ok"; b.close(); a.close(); sys.stdout.buffer.write(open(f.name,"rb").read()); os.unlink(f.name)' > "$RELEASE/uniform-ai.sqlite3"
python3 - "$RELEASE/uniform-ai.sqlite3" <<'PY'
import sqlite3,sys
with sqlite3.connect(sys.argv[1]) as db:
    assert db.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
    print("VOSTEK SQLite backup verified")
PY
ARMED=0
rollback(){
  rc=$?
  if [[ "$ARMED" == 1 && "$rc" != 0 ]]; then
    cp -p "$RELEASE/compose.before.yaml" "$COMPOSE"
    "${DC[@]}" -f "$COMPOSE" up -d --no-deps --no-build --force-recreate uniform-ai || echo "Rollback requires administrator attention"
  fi
}
trap rollback EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
ARMED=1
cp "$RELEASE/compose.next.yaml" "$COMPOSE"
"${DC[@]}" -f "$COMPOSE" up -d --no-deps --no-build --force-recreate uniform-ai
python3 <<'PY'
import time,urllib.request,urllib.error,json
for _ in range(40):
    try:
        with urllib.request.urlopen("http://127.0.0.1:8765/health",timeout=3) as r:
            if json.load(r).get("ok") is True:break
    except OSError:pass
    time.sleep(2)
else:raise SystemExit("VOSTEK health check failed")
req=urllib.request.Request("http://127.0.0.1:8765/uniform-ai/v1",data=b'{"action":"compare_auto_candidates"}',headers={"Content-Type":"application/json"})
try:urllib.request.urlopen(req,timeout=5)
except urllib.error.HTTPError as e:
    if e.code!=403:raise
else:raise SystemExit("VOSTEK anonymous access not blocked")
print("VOSTEK health and anonymous denial verified")
PY
test "$(docker inspect -f '{{.Image}}' "$C")" = "$(docker image inspect -f '{{.Id}}' "$NEW")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$C")" = "$VOLUME"
ARMED=0
echo "=== VOSTEK AUTOMATIC CANDIDATE ENDPOINT INSTALLED ==="

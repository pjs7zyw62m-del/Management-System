#!/usr/bin/env bash
# Existing private Gunner pilot only. No browser or model upgrade.
set -Eeuo pipefail
umask 077
PROJECT=blackcell-gunner-local
C="$PROJECT-gunner-1"
SRC="$(cd "$(dirname "$0")" && pwd)"
ROOT=/opt/blackcell/gunner-infrastructure
[[ "$(id -u)" == 0 ]]
exec 9>"$ROOT/memory-deploy.lock"
flock -n 9
test "$(docker inspect -f '{{.State.Running}}' "$C")" = true
test "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$C")" = "$PROJECT"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$C")" = "$PROJECT"_memory
DIR=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$C")
COMPOSE="$DIR/compose.yaml"
SETTINGS="$DIR/.pilot-deployment.env"
test -f "$COMPOSE" && test -f "$SETTINGS"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
RELEASE="$ROOT/memory-foundation-$STAMP"
mkdir -m 700 "$RELEASE"
OLD=$(docker inspect -f '{{.Config.Image}}' "$C")
OLD_ID=$(docker inspect -f '{{.Image}}' "$C")
test "$(docker image inspect -f '{{.Id}}' "$OLD")" = "$OLD_ID"
NEW="blackcell-gunner:memory-foundation-$STAMP"
docker tag "$OLD_ID" "blackcell-gunner:rollback-memory-foundation-$STAMP"
cp -p "$COMPOSE" "$RELEASE/compose.before.yaml"
docker exec "$C" cat /app/runtime.py > "$RELEASE/runtime.before.py"
python3 "$SRC/memory_foundation_patch.py" "$RELEASE/runtime.before.py" "$RELEASE/runtime.py"
cp "$SRC/test_memory_foundation.py" "$RELEASE/test_memory_foundation.py"
cat > "$RELEASE/Dockerfile" <<EOF
FROM $OLD
COPY --chown=10001:10001 --chmod=0644 runtime.py test_memory_foundation.py /app/
EOF
echo "=== BUILD AND TEST MEMORY FOUNDATION OFFLINE ==="
docker build --network none -t "$NEW" "$RELEASE"
docker run --rm --network none -w /app --entrypoint python "$NEW" -m unittest -v test_runtime.py test_identity_policy.py test_corporate_integration.py test_administration.py test_cognitive_foundation.py test_memory_foundation.py
python3 - "$COMPOSE" "$RELEASE/compose.next.yaml" "$OLD" "$NEW" <<'PY'
from pathlib import Path
import re,sys
src,out,old,new=sys.argv[1:]
s=Path(src).read_text()
s,n=re.subn(r"(?m)^    image: "+re.escape(old)+r"$","    image: "+new,s)
if n!=1:raise SystemExit("Unexpected Compose image configuration; no change made")
Path(out).write_text(s)
PY
DC=(docker compose --env-file "$SETTINGS" --project-directory "$DIR" -p "$PROJECT")
"${DC[@]}" -f "$RELEASE/compose.next.yaml" config --quiet
echo "=== PROTECT EXISTING DATABASE ==="
python3 "$ROOT/controller.py" backup
python3 "$ROOT/controller.py" verify-backup
docker exec "$C" python -c 'import sqlite3; db=sqlite3.connect("/data/gunner.sqlite3"); n=db.execute("SELECT count(*) FROM jobs WHERE state IN (?,?)",("queued","running")).fetchone()[0]; print("Pending jobs:",n); raise SystemExit(bool(n))'
ARMED=0
rollback(){
  rc=$?
  if [[ "$ARMED" == 1 && "$rc" != 0 ]]; then
    echo "=== ROLLBACK TO PREVIOUS GUNNER IMAGE ==="
    cp -p "$RELEASE/compose.before.yaml" "$COMPOSE"
    "${DC[@]}" -f "$COMPOSE" up -d --no-deps --no-build --force-recreate gunner || echo "Rollback requires administrator attention"
  fi
}
trap rollback EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
echo "=== ACTIVATE MEMORY FOUNDATION (GUNNER CORE ONLY) ==="
ARMED=1
cp "$RELEASE/compose.next.yaml" "$COMPOSE"
"${DC[@]}" -f "$COMPOSE" up -d --no-deps --no-build --force-recreate gunner
python3 <<'PY'
import time,urllib.request,urllib.error
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
for _ in range(60):
    try:
        req=urllib.request.Request("http://127.0.0.1:8789/gunner-local/v1",data=b'{"action":"infrastructure_status"}',headers={"Content-Type":"application/json"})
        opener.open(req,timeout=3)
        raise SystemExit("FAIL: anonymous administration access allowed")
    except urllib.error.HTTPError as e:
        if e.code==403:break
        raise
    except OSError:time.sleep(2)
else:raise SystemExit("FAIL: Gunner gateway unavailable")
print("PASS: anonymous administration access blocked")
PY
python3 "$ROOT/controller.py" status
docker exec "$C" python -c 'from runtime import ACCESS_POLICY_VERSION, memory_request; assert ACCESS_POLICY_VERSION.endswith("-context1-memory1"); assert memory_request("Recall memory: BLACKCELL")==("recall","BLACKCELL"); print("PASS: local memory routing installed")'
test "$(docker inspect -f '{{.Image}}' "$C")" = "$(docker image inspect -f '{{.Id}}' "$NEW")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$C")" = "$PROJECT"_memory
ARMED=0
echo "=== MEMORY FOUNDATION INSTALLED ==="
echo "Existing permissions and corporate connector restrictions preserved."
echo "Authenticated conversation acceptance testing remains pending."
python3 "$ROOT/controller.py" status

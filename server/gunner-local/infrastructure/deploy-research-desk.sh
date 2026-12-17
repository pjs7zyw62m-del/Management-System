#!/usr/bin/env bash
# Existing private Gunner pilot only. No browser or model upgrade.
set -Eeuo pipefail
umask 077
PROJECT=blackcell-gunner-local
C="$PROJECT-gunner-1"
SRC="$(cd "$(dirname "$0")" && pwd)"
ROOT=/opt/blackcell/gunner-infrastructure
[[ "$(id -u)" == 0 ]]
exec 9>"$ROOT/research-desk-deploy.lock"
flock -n 9
test "$(docker inspect -f '{{.State.Running}}' "$C")" = true
test "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$C")" = "$PROJECT"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$C")" = "$PROJECT"_memory
DIR=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$C")
COMPOSE="$DIR/compose.yaml"
SETTINGS="$DIR/.pilot-deployment.env"
test -f "$COMPOSE" && test -f "$SETTINGS"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
RELEASE="$ROOT/research-desk-$STAMP"
mkdir -m 700 "$RELEASE"
OLD=$(docker inspect -f '{{.Config.Image}}' "$C")
OLD_ID=$(docker inspect -f '{{.Image}}' "$C")
test "$(docker image inspect -f '{{.Id}}' "$OLD")" = "$OLD_ID"
NEW="blackcell-gunner:research-desk-$STAMP"
docker tag "$OLD_ID" "blackcell-gunner:rollback-research-desk-$STAMP"
cp -p "$COMPOSE" "$RELEASE/compose.before.yaml"
echo "Release and rollback files: $RELEASE"
mkdir "$RELEASE/base"
for file in runtime.py web_research.py; do
  docker exec "$C" cat "/app/$file" > "$RELEASE/base/$file"
done
python3 "$SRC/research_desk_patch.py" "$RELEASE/base" "$RELEASE/build"
cp "$SRC/test_research_desk.py" "$RELEASE/build/"
cat > "$RELEASE/build/Dockerfile" <<EOF
FROM blackcell-gunner:rollback-research-desk-$STAMP
COPY --chown=10001:10001 --chmod=0644 runtime.py web_research.py test_research_desk.py /app/
EOF
echo "=== OFFLINE BUILD AND TESTS ==="
docker build --network none --pull=false -t "$NEW" "$RELEASE/build"
docker run --rm --network none -w /app --entrypoint python "$NEW" -m unittest -q test_runtime test_research_desk test_identity_policy test_corporate_integration test_administration test_cognitive_foundation test_memory_foundation test_calculation test_uniform_visual test_uniform_auto test_uniform_scan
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
cmp "$COMPOSE" "$RELEASE/compose.before.yaml"
test "$(docker inspect -f '{{.Image}}' "$C")" = "$OLD_ID"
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
echo "=== ACTIVATE RESEARCH DESK (GUNNER CORE ONLY) ==="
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
docker exec "$C" python -c 'import runtime,sqlite3; assert runtime.desk_request("Show capability status"); db=sqlite3.connect("file:/data/gunner.sqlite3?mode=ro",uri=True); db.execute("SELECT owner,record,desk,due FROM gunner_desk LIMIT 0"); states={x["key"]:x["state"] for x in runtime.access_manifest()["capabilities"]}; assert states["admin.write"]=="denied" and states["research.schedule"]=="available" and states["collection.write"]=="available"; print("PASS: research desk and restricted administration")'
test "$(docker inspect -f '{{.Image}}' "$C")" = "$(docker image inspect -f '{{.Id}}' "$NEW")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$C")" = "$PROJECT"_memory
ARMED=0
echo "=== GUNNER RESEARCH DESK INSTALLED ==="
echo "Corporate and administrative restrictions preserved."
echo "Authenticated conversation acceptance testing remains pending."
python3 "$ROOT/controller.py" status

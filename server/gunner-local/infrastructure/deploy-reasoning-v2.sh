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
RELEASE="$ROOT/reasoning-v2-$STAMP"
mkdir -m 700 "$RELEASE"
OLD=$(docker inspect -f '{{.Config.Image}}' "$C")
OLD_ID=$(docker inspect -f '{{.Image}}' "$C")
test "$(docker image inspect -f '{{.Id}}' "$OLD")" = "$OLD_ID"
NEW="blackcell-gunner:reasoning-v2-$STAMP"
docker tag "$OLD_ID" "blackcell-gunner:rollback-reasoning-v2-$STAMP"
cp -p "$COMPOSE" "$RELEASE/compose.before.yaml"
echo "Release and rollback files: $RELEASE"
mkdir "$RELEASE/base"
docker exec "$C" cat /app/runtime.py > "$RELEASE/base/runtime.py"
mkdir "$RELEASE/build"
docker exec "$C" python -c 'import reasoning_core as r,hashlib; assert r.SUITE=="paired-v1-cbf0575611"; assert hashlib.sha256(open(r.__file__,"rb").read()).hexdigest()=="a9f4e75199306cfda7663bc8407d3350a487b8b6a8d136a41f96f671bbdcd1a8"'
python3 - "$RELEASE/base/runtime.py" "$RELEASE/build/runtime.py" <<'PYTHON'
from pathlib import Path
import ast,sys
s=Path(sys.argv[1]).read_text()
old="\nimport reasoning_core\n"
if s.count(old)!=1 or 'reasoning_core.execute(' not in s:
    raise SystemExit('Expected V1 runtime. No changes activated.')
s=s.replace(old,"\nimport reasoning_v2 as reasoning_core\n")
ast.parse(s)
Path(sys.argv[2]).write_text(s)
PYTHON
cp "$SRC/reasoning_v2.py" "$SRC/test_reasoning_v2.py" "$RELEASE/build/"
cat > "$RELEASE/build/Dockerfile" <<EOF
FROM blackcell-gunner:rollback-reasoning-v2-$STAMP
COPY --chown=10001:10001 --chmod=0644 runtime.py reasoning_v2.py test_reasoning_v2.py /app/
EOF
echo "=== OFFLINE BUILD AND TESTS ==="
docker build --network none --pull=false -t "$NEW" "$RELEASE/build"
docker run --rm --network none -w /app --entrypoint python "$NEW" -m unittest -q test_reasoning_v2 test_reasoning_core test_integrity_core test_learning_core test_runtime test_research_desk test_identity_policy test_corporate_integration test_administration test_cognitive_foundation test_memory_foundation test_calculation test_uniform_visual test_uniform_auto test_uniform_scan
docker run --rm --network none -w /app --entrypoint python "$NEW" -c 'import pathlib,subprocess,sys; tests=[p.stem for p in pathlib.Path(".").glob("test_*.py") if p.stem in ("test_uniform_identify","test_calculation_router")]; tests and subprocess.run([sys.executable,"-m","unittest","-q",*tests],check=True)'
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
echo "=== ACTIVATE REASONING V2 (GUNNER CORE ONLY) ==="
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
docker exec "$C" python -c 'import runtime,sqlite3; assert runtime.reasoning_core.command("Reasoning report"); assert runtime.reasoning_core.command("Run reasoning V2")==("v2run",None); assert runtime.integrity_core.SUITE=="core-v1-0a901f6eaf"; assert runtime.integrity_core.command("Integrity report"); assert runtime.learning_core.command("Learning help"); assert runtime.desk_request("Show capability status"); db=sqlite3.connect("file:/data/gunner.sqlite3?mode=ro",uri=True); db.execute("SELECT owner,run,idx,data FROM reasoning_answers LIMIT 0"); states={x["key"]:x["state"] for x in runtime.access_manifest()["capabilities"]}; assert states["integrity.evaluate"]=="available" and states["admin.write"]=="denied" and states["research.schedule"]=="available" and states["collection.write"]=="available"; print("PASS: reasoning core and restricted administration")'
test "$(docker inspect -f '{{.Image}}' "$C")" = "$(docker image inspect -f '{{.Id}}' "$NEW")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$C")" = "$PROJECT"_memory
ARMED=0
echo "=== GUNNER REASONING V2 INSTALLED ==="
echo "Corporate and administrative restrictions preserved."
echo "In owner chat send Reasoning V2 audit, then Run reasoning V2."
python3 "$ROOT/controller.py" status


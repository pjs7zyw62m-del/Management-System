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
RELEASE="$ROOT/neural-core-$STAMP"
mkdir -m 700 "$RELEASE"
OLD=$(docker inspect -f '{{.Config.Image}}' "$C")
OLD_ID=$(docker inspect -f '{{.Image}}' "$C")
test "$(docker image inspect -f '{{.Id}}' "$OLD")" = "$OLD_ID"
NEW="blackcell-gunner:neural-core-$STAMP"
docker tag "$OLD_ID" "blackcell-gunner:rollback-neural-core-$STAMP"
cp -p "$COMPOSE" "$RELEASE/compose.before.yaml"
echo "Release and rollback files: $RELEASE"
mkdir "$RELEASE/base"
docker exec "$C" cat /app/runtime.py > "$RELEASE/base/runtime.py"
mkdir "$RELEASE/build"
python3 "$SRC/desktop.py" --check
if grep -q '^import neural_core$' "$RELEASE/base/runtime.py"; then
  docker exec "$C" cat /app/neural_core.py > "$RELEASE/base/neural_core.py"
  if cmp -s "$RELEASE/base/neural_core.py" "$SRC/neural_core.py"; then
    docker exec "$C" python -c 'import runtime as r,neural_core as n; assert n.runtime_versions(r.Jobs.__new__(r.Jobs))["generation"]'
    python3 "$SRC/desktop.py"
    exit 0
  fi
  echo "9f6afc6fdfd6947390eb506bb5672c60b85da22f2a7b19f8cb2d5939e9efd885  $RELEASE/base/neural_core.py" | sha256sum -c -
  grep -q 'neural_core.dispatch(owner,body,jobs,memory,infrastructure_status)' "$RELEASE/base/runtime.py"
  cp "$RELEASE/base/runtime.py" "$RELEASE/build/runtime.py"
else
  python3 "$SRC/patch.py" "$RELEASE/base/runtime.py" "$RELEASE/build/runtime.py"
fi
cp "$SRC/neural_core.py" "$SRC/test_neural.py" "$RELEASE/build/"
cat > "$RELEASE/build/Dockerfile" <<EOF
FROM blackcell-gunner:rollback-neural-core-$STAMP
COPY --chown=10001:10001 --chmod=0644 runtime.py neural_core.py test_neural.py /app/
EOF
echo "=== OFFLINE BUILD AND TESTS ==="
chmod 644 "$RELEASE"/build/*
docker build --network none --pull=false -t "$NEW" "$RELEASE/build"
docker run --rm -i --network none -w /app --entrypoint python "$NEW" - < "$SRC/smoke.py"
docker run --rm --network none -w /app --entrypoint python "$NEW" -m unittest -q test_neural test_integrity_core test_learning_core test_runtime test_research_desk test_identity_policy test_corporate_integration test_administration test_cognitive_foundation test_memory_foundation test_calculation test_uniform_visual test_uniform_auto test_uniform_scan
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
python3 "$ROOT/controller.py" backup > "$RELEASE/backup-report.json"
python3 "$ROOT/controller.py" verify-backup > "$RELEASE/backup-verification.json"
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
echo "=== ACTIVATE NEURAL CORE (GUNNER CORE ONLY) ==="
ARMED=1
cp "$RELEASE/compose.next.yaml" "$COMPOSE"
"${DC[@]}" -f "$COMPOSE" up -d --no-deps --no-build --force-recreate gunner
python3 <<'PY'
import time,urllib.request,urllib.error
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
for _ in range(60):
    try:
        req=urllib.request.Request("http://127.0.0.1:8789/gunner-local/v1",data=b'{"action":"neural_status"}',headers={"Content-Type":"application/json"})
        opener.open(req,timeout=3)
        raise SystemExit("FAIL: anonymous administration access allowed")
    except urllib.error.HTTPError as e:
        if e.code==403:break
        raise
    except OSError:time.sleep(2)
else:raise SystemExit("FAIL: Gunner gateway unavailable")
print("PASS: anonymous administration access blocked")
PY

docker exec "$C" python -c 'import runtime,neural_core,os; assert runtime.neural_core is neural_core and os.access("/data",os.W_OK); assert neural_core.ollama() is not None; print("Running versions",neural_core.runtime_versions(runtime.Jobs.__new__(runtime.Jobs))); print("PASS: private Ollama connection")'
python3 "$ROOT/controller.py" status > "$RELEASE/host-status.json"
docker exec "$C" python -c 'import runtime; s=runtime.infrastructure_status(); assert s.get("memory",{}).get("MemTotal_kib"); print("PASS: host snapshot")'
python3 "$SRC/desktop.py"
ARMED=0
echo "PASS: gateway and desktop installed. Verify the owner session in Neural Core."

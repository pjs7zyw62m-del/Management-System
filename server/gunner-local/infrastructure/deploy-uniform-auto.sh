#!/usr/bin/env bash
# Existing private Gunner pilot only. No browser or model upgrade.
set -Eeuo pipefail
umask 077
PROJECT=blackcell-gunner-local
C="$PROJECT-gunner-1"
SRC="$(cd "$(dirname "$0")" && pwd)"
ROOT=/opt/blackcell/gunner-infrastructure
[[ "$(id -u)" == 0 ]]
exec 9>"$ROOT/uniform-auto-deploy.lock"
flock -n 9
test "$(docker inspect -f '{{.State.Running}}' "$C")" = true
test "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$C")" = "$PROJECT"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$C")" = "$PROJECT"_memory
DIR=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$C")
COMPOSE="$DIR/compose.yaml"
SETTINGS="$DIR/.pilot-deployment.env"
test -f "$COMPOSE" && test -f "$SETTINGS"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
RELEASE="$ROOT/uniform-auto-$STAMP"
mkdir -m 700 "$RELEASE"
OLD=$(docker inspect -f '{{.Config.Image}}' "$C")
OLD_ID=$(docker inspect -f '{{.Image}}' "$C")
test "$(docker image inspect -f '{{.Id}}' "$OLD")" = "$OLD_ID"
NEW="blackcell-gunner:uniform-auto-$STAMP"
docker tag "$OLD_ID" "blackcell-gunner:rollback-uniform-auto-$STAMP"
cp -p "$COMPOSE" "$RELEASE/compose.before.yaml"
docker exec "$C" cat /app/runtime.py > "$RELEASE/runtime.before.py"
python3 "$SRC/uniform_auto_patch.py" "$RELEASE/runtime.before.py" "$RELEASE/runtime.py"
cp "$SRC/test_uniform_auto.py" "$RELEASE/test_uniform_auto.py"
cp "$SRC/uniform_auto_detect.py" "$RELEASE/uniform_auto_detect.py"
echo "=== DOWNLOAD CHECKSUM-PINNED PUBLIC PERSON DETECTOR ==="
python3 - "$RELEASE/person-yolox.onnx" <<'PY'
import hashlib,sys,urllib.request
from pathlib import Path
url="https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/object_detection_yolox/object_detection_yolox_2022nov.onnx"
with urllib.request.urlopen(url,timeout=60) as response:
    raw=response.read(35858003)
if len(raw)!=35858002 or hashlib.sha256(raw).hexdigest()!="c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063":raise SystemExit("Detector checksum mismatch; active system unchanged")
Path(sys.argv[1]).write_bytes(raw)
PY
cat > "$RELEASE/Dockerfile" <<EOF
FROM $OLD
USER root
RUN python -m pip install --no-cache-dir --only-binary=:all: --no-deps opencv-python-headless==4.11.0.86 Pillow==12.1.1
RUN python -c 'import cv2, numpy; from PIL import Image; print("Visual dependencies verified", cv2.__version__, numpy.__version__, Image.__version__)'
COPY --chown=10001:10001 --chmod=0644 runtime.py uniform_auto_detect.py test_uniform_auto.py person-yolox.onnx /app/
USER 10001:10001
EOF
echo "=== BUILD AND TEST AUTOMATIC UNIFORM REGION DETECTOR OFFLINE ==="
docker build -t "$NEW" "$RELEASE"
docker run --rm --network none -w /app --entrypoint python "$NEW" -m unittest -v test_runtime.py test_identity_policy.py test_corporate_integration.py test_administration.py test_cognitive_foundation.py test_memory_foundation.py test_calculation.py test_uniform_visual.py test_uniform_auto.py
if docker run --rm --network none --entrypoint python "$NEW" -c 'import calculation_router' >/dev/null 2>&1; then docker run --rm --network none -w /app --entrypoint python "$NEW" -m unittest -v test_calculation_router.py; fi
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
echo "=== ACTIVATE AUTOMATIC UNIFORM REGION DETECTOR (GUNNER CORE ONLY) ==="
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
docker exec "$C" python -c 'from runtime import ACCESS_POLICY_VERSION, AccessGateway; from uniform_auto_detect import OPERATION; assert ACCESS_POLICY_VERSION.endswith("-visual1-auto1"); assert any(x["key"]==OPERATION for x in AccessGateway("/data/gunner.sqlite3").manifest("__probe__")["capabilities"]); print("PASS: automatic region detector installed")'
test "$(docker inspect -f '{{.Image}}' "$C")" = "$(docker image inspect -f '{{.Id}}' "$NEW")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$C")" = "$PROJECT"_memory
ARMED=0
echo "=== AUTOMATIC UNIFORM REGION DETECTOR INSTALLED ==="
echo "Existing permissions and corporate connector restrictions preserved."
echo "Authenticated conversation acceptance testing remains pending."
python3 "$ROOT/controller.py" status

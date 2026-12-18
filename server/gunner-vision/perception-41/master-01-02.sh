#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

REV="${1:?Supply the reviewed GitHub commit SHA}"
[[ "$REV" =~ ^[0-9a-f]{40}$ ]]
BASE=/opt/blackcell/gunner-vision
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
LAB="$BASE/perception-lab/$STAMP-$$"
IMAGE="blackcell-gunner-perception:master-01-02-$STAMP"
TEST="gunner-perception-lab-$$"
mkdir -p "$LAB"/{source,models,input,results}

exec > >(tee "$LAB/master-01-02.log") 2>&1
PASS=0
RESULT=FAILED
pass(){ PASS=$((PASS+1)); echo "[PASS] $*"; }
finish(){
    local rc=$?
    trap - EXIT
    docker rm -f "$TEST" >/dev/null 2>&1 || true
    echo "=== VOSTEK 4.1 MASTER 01/02 REPORT ==="
    echo "PASSED: $PASS"
    if [[ "$rc" != 0 ]]; then echo "FAILED: 1"; else echo "FAILED: 0"; fi
    echo "RESULT: $RESULT"
    echo "Production activation: NOT PERFORMED"
    echo "Website integration: DEFERRED"
    echo "Archive photos processed: NONE"
    echo "Report: $LAB/master-01-02.log"
    echo "Candidate image: $IMAGE"
    exit "$rc"
}
trap finish EXIT
trap 'echo "[FAIL] Validation stopped at line $LINENO"' ERR

echo "=== 1. SECURITY AND RESOURCE PREFLIGHT ==="
test "$(id -u)" = 0
test -f /opt/blackcell/genesis/secrets/disabled
test -f /opt/blackcell/genesis/broker-private/disabled
systemctl is-active --quiet blackcell-gunner-vision-web
for c in blackcell-gunner-local-gunner-1 blackcell-gunner-local-ollama-1 blackcell-uniform-ai blackcell-gunner-vision-web-model; do
    [[ "$(docker inspect -f '{{.State.Running}}' "$c")" == true ]]
done
awk '/MemAvailable:/{found=1; if($2<5242880)exit 1} END{if(!found)exit 1}' /proc/meminfo
df -Pk "$BASE" | awk 'NR==2 {if($4<5242880)exit 1; found=1} END{if(!found)exit 1}'
pass "Lockdowns, existing services, memory and disk preflight"

snapshot(){
    docker inspect -f '{{.Id}} {{.State.StartedAt}} {{.State.Running}} {{.HostConfig.NanoCpus}} {{.HostConfig.Memory}} {{json .NetworkSettings.Networks}}' \
        blackcell-gunner-local-gunner-1 blackcell-gunner-local-ollama-1 blackcell-uniform-ai blackcell-gunner-vision-web-model
}
snapshot > "$LAB/production.before"
sha256sum /usr/local/lib/blackcell-gunner-vision-web/server.py > "$LAB/backend.before"

echo "=== 2. RETRIEVE REVIEWED SOURCE ==="
URL="https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/$REV/server/gunner-vision/perception-41"
for f in perception.py test_perception.py Dockerfile README.md; do
    curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --max-time 45 --max-filesize 2000000 "$URL/$f" -o "$LAB/source/$f"
done
cd "$LAB/source"
cat <<'SUMS' | sha256sum -c -
beeb08ba7880a5bdd97f1b1f45a38d70e84eaa7dba4f5cd41f4b3de113516832  perception.py
01196fba32fc171578b76301d555d815b8b7a1ebdd63558ad484dcd2dc97895b  test_perception.py
297b1bfed4b9d9ecbc4a70947a05fa755804cdf2edc5b42480d3623033d05065  Dockerfile
8a01a0c6b5cacf5619f850fc5793a091a8b4140358313d7b0d67873cf1734738  README.md
SUMS
printf '%s\n' "$REV" > "$LAB/SOURCE_REVISION"
pass "Exact candidate source"

echo "=== 3. DOWNLOAD PUBLIC MODEL ASSETS ==="
fetch(){
    curl --fail --silent --show-error --location --retry 2 --proto '=https' --proto-redir '=https' --max-time 180 --max-filesize 100000000 "$1" -o "$2"
}
fetch 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float32/1/efficientdet_lite2.tflite' "$LAB/models/person.tflite"
fetch 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite' "$LAB/models/clothing.tflite"
fetch 'https://storage.googleapis.com/mediapipe-assets/pose.jpg' "$LAB/input/public-photo.jpg"

python3 - "$LAB/models" <<'PY'
from pathlib import Path
import sys
for p in Path(sys.argv[1]).glob("*.tflite"):
    with p.open("rb") as f:
        assert f.read(8)[4:8]==b"TFL3", "Not a valid TFLite file"
    assert 10000<p.stat().st_size<100000000
print("[INFO] Both model file signatures checked")
PY
(cd "$LAB" && sha256sum models/*.tflite input/public-photo.jpg > asset-checksums.txt)
cat "$LAB/asset-checksums.txt"
chmod 755 "$LAB/models" "$LAB/input"
chmod 444 "$LAB/models/"* "$LAB/input/"*
chown 65534:65534 "$LAB/results"
chmod 700 "$LAB/results"
pass "Model assets downloaded and recorded"

echo "=== 4. ISOLATED CPU CANDIDATE BUILD ==="
timeout 900 docker build --pull -t "$IMAGE" "$LAB/source"
docker image inspect -f '{{.Id}}' "$IMAGE" > "$LAB/image-id.txt"
pass "Candidate image built"

run_lab(){
    timeout 240 docker run --name "$TEST" --rm \
        --network none --read-only --user 65534:65534 \
        --cpus 1 --memory 2g --memory-swap 2g --pids-limit 128 \
        --cap-drop ALL --security-opt no-new-privileges:true \
        --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777 \
        -v "$LAB/models:/models:ro" \
        -v "$LAB/input:/input:ro" \
        -v "$LAB/results:/results:rw" \
        "$IMAGE" "$@"
}
echo "=== 5. MASTER 01/02 SOFTWARE REGRESSION ==="
run_lab -m unittest -v test_perception
run_lab -m pip freeze > "$LAB/dependencies.txt"
pass "Ten offline software regression tests"

echo "=== 6. ACTUAL PERSON AND CLOTHING MODEL TEST ==="
run_lab /app/perception.py --benchmark --models /models --photo /input/public-photo.jpg --output /results
pass "Offline model smoke tests (blank, public photograph, two-person composite)"

echo "=== 7. PRODUCTION INTEGRITY ==="
snapshot > "$LAB/production.after"
cmp "$LAB/production.before" "$LAB/production.after"
sha256sum -c "$LAB/backend.before"
systemctl is-active --quiet blackcell-gunner-vision-web
test -f /opt/blackcell/genesis/secrets/disabled
test -f /opt/blackcell/genesis/broker-private/disabled
pass "Existing services and backend unchanged; GENESIS locked down"

RESULT="ISOLATED PERCEPTION CANDIDATE VERIFIED"
echo "Actual archive accuracy and website integration remain deferred."

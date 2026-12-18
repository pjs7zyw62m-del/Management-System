#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

REV="${1:?Supply the corrected development commit}"
OLD="${2:?Supply the existing failed candidate image}"
[[ "$REV" =~ ^[0-9a-f]{40}$ ]]
[[ "$OLD" =~ ^blackcell-gunner-perception:master-01-02-[0-9TZ]+$ ]]
BASE=/opt/blackcell/gunner-vision/perception-lab
ORIGINAL=22d0bcf85e2835ba357b41c337ed1e6a25ac54d6
OLD_ID=$(docker image inspect -f '{{.Id}}' "$OLD")
matches=()
for dir in "$BASE"/*; do
    if [[ -f "$dir/image-id.txt" && -f "$dir/SOURCE_REVISION" ]] &&
       [[ "$(cat "$dir/image-id.txt")" == "$OLD_ID" ]] &&
       [[ "$(cat "$dir/SOURCE_REVISION")" == "$ORIGINAL" ]]; then
        matches+=("$dir")
    fi
done
[[ ${#matches[@]} == 1 ]] || { echo "[STOP] Original laboratory not uniquely identified"; exit 1; }
LAB=${matches[0]}
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
REC="$LAB/recovery-01-02B-$STAMP-$$"
IMAGE="blackcell-gunner-perception:master-01-02B-$STAMP"
TEST="gunner-perception-recovery-$$"
mkdir -p "$REC/source" "$REC/results"
exec > >(tee "$REC/recovery.log") 2>&1
PASS=0
RESULT=FAILED
pass(){ PASS=$((PASS+1)); echo "[PASS] $*"; }
finish(){
    local rc=$?
    trap - EXIT
    docker rm -f "$TEST" >/dev/null 2>&1 || true
    echo "=== VOSTEK 4.1 MASTER 01/02B REPORT ==="
    echo "PASSED: $PASS"
    if [[ "$rc" != 0 ]]; then echo "FAILED: 1"; else echo "FAILED: 0"; fi
    echo "RESULT: $RESULT"
    echo "Production activation: NOT PERFORMED"
    echo "Website integration: DEFERRED"
    echo "Report: $REC/recovery.log"
    echo "Candidate image: $IMAGE"
    exit "$rc"
}
trap finish EXIT
trap 'echo "[FAIL] Validation stopped at line $LINENO"' ERR

echo "=== SECURITY AND VERIFIED ASSET REUSE ==="
test "$(id -u)" = 0
test -f /opt/blackcell/genesis/secrets/disabled
test -f /opt/blackcell/genesis/broker-private/disabled
systemctl is-active --quiet blackcell-gunner-vision-web
for c in blackcell-gunner-local-gunner-1 blackcell-gunner-local-ollama-1 blackcell-uniform-ai blackcell-gunner-vision-web-model; do
    [[ "$(docker inspect -f '{{.State.Running}}' "$c")" == true ]]
done
awk '/MemAvailable:/{found=1; if($2<5242880)exit 1} END{if(!found)exit 1}' /proc/meminfo
snapshot(){
    docker inspect -f '{{.Id}} {{.State.StartedAt}} {{.State.Running}} {{.HostConfig.NanoCpus}} {{.HostConfig.Memory}} {{json .NetworkSettings.Networks}}' \
        blackcell-gunner-local-gunner-1 blackcell-gunner-local-ollama-1 blackcell-uniform-ai blackcell-gunner-vision-web-model
}
snapshot > "$REC/production.before"
sha256sum /usr/local/lib/blackcell-gunner-vision-web/server.py > "$REC/backend.before"
(cd "$LAB" && sha256sum -c asset-checksums.txt)
cp "$LAB/source/perception.py" "$LAB/source/test_perception.py" "$LAB/source/README.md" "$REC/source/"
cd "$REC/source"
cat <<'SUMS' | sha256sum -c -
beeb08ba7880a5bdd97f1b1f45a38d70e84eaa7dba4f5cd41f4b3de113516832  perception.py
01196fba32fc171578b76301d555d815b8b7a1ebdd63558ad484dcd2dc97895b  test_perception.py
8a01a0c6b5cacf5619f850fc5793a091a8b4140358313d7b0d67873cf1734738  README.md
SUMS
pass "Original model assets and source checksums retained"

echo "=== CORRECTED DOCKERFILE ==="
curl -fsSL --proto '=https' --proto-redir '=https' --max-time 45 \
    "https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/$REV/server/gunner-vision/perception-41/Dockerfile" -o Dockerfile
echo '8661eec484c8d0201143ff36df0e039fae38cf887481b7cdf3ca25fe157c908a  Dockerfile' | sha256sum -c -
printf '%s\n' "$REV" > "$REC/SOURCE_REVISION"
pass "Corrected non-root source permissions"

echo "=== REBUILD WITH EXISTING LAYERS ==="
timeout 900 docker build -t "$IMAGE" "$REC/source"
docker image inspect -f '{{.Id}}' "$IMAGE" > "$REC/image-id.txt"
chown 65534:65534 "$REC/results"
chmod 700 "$REC/results"
pass "Corrected image built"
run_lab(){
    timeout 240 docker run --name "$TEST" --rm \
        --network none --read-only --user 65534:65534 \
        --cpus 1 --memory 2g --memory-swap 2g --pids-limit 128 \
        --cap-drop ALL --security-opt no-new-privileges:true \
        --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777 \
        -v "$LAB/models:/models:ro" -v "$LAB/input:/input:ro" -v "$REC/results:/results:rw" \
        "$IMAGE" "$@"
}

echo "=== NON-ROOT PERMISSIONS AND REGRESSION ==="
run_lab -c 'import os; from pathlib import Path; assert os.getuid()==65534; assert not os.access("/app/perception.py", os.W_OK); assert Path("/app/perception.py").read_bytes(); assert Path("/app/test_perception.py").read_bytes(); print("Non-root source access verified")'
pass "Non-root source read access and write protection"
run_lab -m unittest -v test_perception
run_lab -m pip freeze > "$REC/dependencies.txt"
pass "Ten offline software regression tests"

echo "=== ACTUAL PERSON AND CLOTHING INFERENCE ==="
run_lab /app/perception.py --benchmark --models /models --photo /input/public-photo.jpg --output /results
pass "Offline model smoke tests"

echo "=== PRODUCTION INTEGRITY ==="
snapshot > "$REC/production.after"
cmp "$REC/production.before" "$REC/production.after"
sha256sum -c "$REC/backend.before"
systemctl is-active --quiet blackcell-gunner-vision-web
test -f /opt/blackcell/genesis/secrets/disabled
test -f /opt/blackcell/genesis/broker-private/disabled
pass "Production services unchanged and GENESIS locked down"
RESULT="ISOLATED PERCEPTION CANDIDATE VERIFIED"

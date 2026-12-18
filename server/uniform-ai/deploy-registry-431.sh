#!/usr/bin/env bash
# Owner-operated upgrade from the verified VOSTEK 4.3 / OS 289 release.
# Builds/tests in isolation first; maintains the existing private Compose network,
# training volume, prior web release and an offline backup. No credentials printed.
set -Eeuo pipefail
umask 077
REV="${1:?Supply the exact reviewed registry release commit}"
[[ "$REV" =~ ^[a-f0-9]{40}$ ]]
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
test "$(id -u)" = 0
test "$(git -C "$ROOT" rev-parse HEAD)" = "$REV"
test -f /opt/blackcell/gunner-vision/current-master08-revision
test -f /opt/blackcell/genesis/secrets/disabled
test -f /opt/blackcell/genesis/broker-private/disabled
exec 9>/opt/blackcell/.vostek-registry-install.lock
flock -n 9
STAMP="$(date -u +%Y%m%dT%H%M%SZ)-$$"
STATE="$(mktemp -d /opt/blackcell/registry-431-deploy.XXXXXX)"
NAME=blackcell-uniform-ai
WEB=blackcell-os-web
PREVIEW="blackcell-registry-preview-$STAMP"
BACKUP_WEB="blackcell-os-web-rollback-289-$STAMP"
IMAGE="blackcell-uniform-ai:4.3.1-${REV:0:8}"
OLD_CORE="$(docker inspect -f '{{.Image}}' "$NAME")"
test "$OLD_CORE" = "$(docker image inspect -f '{{.Id}}' blackcell-uniform-ai:4.3-7be14d8)"
ROLLBACK_IMAGE="blackcell-uniform-ai:registry-rollback-$STAMP"
WEB_IMAGE="$(docker inspect -f '{{.Image}}' "$WEB")"
LIVE="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/usr/share/nginx/html"}}{{.Source}}{{end}}{{end}}' "$WEB")"
test -d "$LIVE"
grep -Fq 'content="289-vostek-multicue-43"' "$LIVE/blackcell-os.html"
test "$(git hash-object "$LIVE/blackcell-gunner-intelligence-studio.js")" = "$(git -C "$ROOT" rev-parse 7be14d8312f3088714608364787a8f25875903b9:blackcell-gunner-intelligence-studio.js)"
test "$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$WEB")" = unless-stopped
test "$(docker inspect -f '{{range $n,$v := .NetworkSettings.Networks}}{{println $n}}{{end}}' "$WEB")" = bridge
test "$(docker inspect -f '{{len .Mounts}}' "$WEB")" = 1
test "$(docker inspect -f '{{range .Mounts}}{{.RW}}{{end}}' "$WEB")" = false
test "$(docker inspect -f '{{json .HostConfig.PortBindings}}' "$WEB")" = '{"80/tcp":[{"HostIp":"127.0.0.1","HostPort":"3180"}]}'
VOLUME="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$NAME")"
test "$VOLUME" = blackcell-uniform-ai_uniform_training
DATA="$(docker volume inspect -f '{{.Mountpoint}}' "$VOLUME")"
test -d "$DATA"
docker inspect -f '{{range $n,$v := .NetworkSettings.Networks}}{{println $n}}{{end}}' "$NAME" | grep -Fxq supabase_default
export BLACKCELL_PRIVATE_NETWORK=supabase_default
PROJECT="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$NAME")"
DIR="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$NAME")"
CONFIG="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$NAME")"
test -n "$PROJECT"; test -d "$DIR"
IFS=, read -r -a FILES <<< "$CONFIG"
COMPOSE=(docker compose -p "$PROJECT" --project-directory "$DIR")
for file in "${FILES[@]}"; do test -f "$file"; COMPOSE+=(-f "$file"); done
printf 'services:\n  uniform-ai:\n    image: %s\n' "$IMAGE" > "$STATE/release.yaml"
printf 'services:\n  uniform-ai:\n    image: %s\n' "$ROLLBACK_IMAGE" > "$STATE/rollback.yaml"
"${COMPOSE[@]}" -f "$STATE/release.yaml" config --quiet
docker image tag "$OLD_CORE" "$ROLLBACK_IMAGE"
echo "=== BUILDING ISOLATED REGISTRY CORE ==="
docker build -t "$IMAGE" "$ROOT/server/uniform-ai"
docker run --rm --network none --read-only --tmpfs /tmp:rw,size=32m,mode=1777 --cap-drop ALL --security-opt no-new-privileges --memory 512m --cpus 1 --pids-limit 32 "$IMAGE" python -m unittest -v test_engine test_archive_jobs test_daily_reports
echo "=== PREPARING UI BUILD 290 ==="
STAGE="$(mktemp -d /opt/blackcell/releases/vostek-registry-431.XXXXXX)"
cp -a "$LIVE/." "$STAGE/"
chmod --reference="$LIVE" "$STAGE"
for file in blackcell-gunner-intelligence-studio.js blackcell-vostek-registry.js; do
    git -C "$ROOT" show "$REV:$file" > "$STAGE/$file"
    chmod 0644 "$STAGE/$file"
done
python3 - "$STAGE" "$REV" <<'PY'
import pathlib,sys,json,datetime
root=pathlib.Path(sys.argv[1]); revision=sys.argv[2]
for name in ["blackcell-os.html","blackcell-os.js","blackcell-global-uniform-dashboard.js"]:
    p=root/name; s=p.read_text()
    assert s.count("20261218-multicue1")==1,name
    p.write_text(s.replace("20261218-multicue1","20261218-registry1"))
p=root/"blackcell-os.html"; s=p.read_text()
assert s.count('content="289-vostek-multicue-43"')==1
p.write_text(s.replace('content="289-vostek-multicue-43"','content="290-vostek-global-registry"'))
p=root/"blackcell-site-version.json"; text=p.read_text()
data=json.loads(text[text.index("{"):text.rindex("}")+1])
assert data.get("os_build")=="289-vostek-multicue-43"
data.update({"os_build":"290-vostek-global-registry","revision":revision,
 "built":datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S"),
 "release":{"title":"VOSTEK Global Taxonomy & Reference Registry","summary":"Owner-scoped registry, real swatches, stored anchor definitions and independent photo review.","notes":["Thirty independent photos is an evidence target, not calibrated accuracy."]}})
data["fallback"]=str(data.get("fallback",""))+"-290-vostek-global-registry"
p.write_text(json.dumps(data,indent=2))
PY
if command -v node >/dev/null; then
    for file in blackcell-os.js blackcell-global-uniform-dashboard.js blackcell-gunner-intelligence-studio.js blackcell-vostek-registry.js; do node --input-type=module --check < "$STAGE/$file"; done
fi
CORE_CHANGED=0; WEB_CHANGED=0; PREVIEW_STARTED=0
finish(){
    rc=$?
    trap - EXIT
    set +e
    if ((rc)); then
        echo "Activation failed; restoring affected services." >&2
        if ((WEB_CHANGED)); then
            if docker inspect "$BACKUP_WEB" >/dev/null 2>&1; then
                docker rm -f "$WEB" >/dev/null 2>&1 || true
                docker rename "$BACKUP_WEB" "$WEB"
            fi
            docker start "$WEB"
        fi
        if ((CORE_CHANGED)); then
            "${COMPOSE[@]}" -f "$STATE/rollback.yaml" up -d --no-deps --no-build --pull never uniform-ai
        fi
    fi
    if ((PREVIEW_STARTED)); then docker stop "$PREVIEW" >/dev/null 2>&1 || true; fi
    echo "Release records: $STATE"
    exit "$rc"
}
trap finish EXIT
docker run -d --name "$PREVIEW" -p 127.0.0.1:3198:80 -v "$STAGE:/usr/share/nginx/html:ro" "$WEB_IMAGE" >/dev/null
PREVIEW_STARTED=1
verify_web(){
    local port="$1" file
    for file in blackcell-os.html blackcell-os.js blackcell-global-uniform-dashboard.js blackcell-gunner-intelligence-studio.js blackcell-vostek-registry.js blackcell-site-version.json; do
        curl --retry 8 --retry-all-errors --retry-delay 1 --max-time 15 -fsS "http://127.0.0.1:$port/$file" -o "$STATE/served"
        cmp "$STATE/served" "$STAGE/$file"
    done
}
verify_web 3198
echo "UI PREVIEW: PASS"
echo "=== BACKING UP AND ACTIVATING REGISTRY CORE ==="
CORE_CHANGED=1
docker stop "$NAME"
tar --numeric-owner -C "$DATA" -cpf "$STATE/training-backup.tar" .
tar -tf "$STATE/training-backup.tar" >/dev/null
"${COMPOSE[@]}" -f "$STATE/release.yaml" up -d --no-deps --no-build --pull never uniform-ai
curl --retry 20 --retry-all-errors --retry-delay 1 -fsS http://127.0.0.1:8765/health
test "$(docker inspect -f '{{.Image}}' "$NAME")" = "$(docker image inspect -f '{{.Id}}' "$IMAGE")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$NAME")" = "$VOLUME"
docker inspect -f '{{range $n,$v := .NetworkSettings.Networks}}{{println $n}}{{end}}' "$NAME" | grep -Fxq supabase_default
test "$(curl -sS --max-time 5 -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -d '{"action":"registry_list"}' http://127.0.0.1:8765/uniform-ai/v1)" = 403
echo "=== SWITCHING UI ==="
WEB_CHANGED=1
docker stop "$WEB"
docker rename "$WEB" "$BACKUP_WEB"
docker run -d --name "$WEB" --restart unless-stopped -p 127.0.0.1:3180:80 -v "$STAGE:/usr/share/nginx/html:ro" "$WEB_IMAGE" >/dev/null
verify_web 3180
test -f /opt/blackcell/genesis/secrets/disabled
test -f /opt/blackcell/genesis/broker-private/disabled
echo "BUILD 290 · VOSTEK REGISTRY 4.3.1: ACTIVE"
echo "Owner API protection: PASS · original training volume preserved"
echo "Training backup: $STATE/training-backup.tar · previous website: $BACKUP_WEB"
echo "Authenticated registry and real-photo validation remain required."

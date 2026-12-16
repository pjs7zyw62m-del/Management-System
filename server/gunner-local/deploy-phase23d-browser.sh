#!/usr/bin/env bash
# Phase 2.3D: administrator-run upgrade of an existing isolated browser pilot.
set -Eeuo pipefail
umask 077
PROJECT=blackcell-gunner-local
GUNNER="$PROJECT-gunner-1"
BROWSER="$PROJECT-browser-reader-1"
BROKER="$PROJECT-browser-fetch-1"
REPO=/opt/blackcell/gunner-source/repository
REV="${1:?Pass a reviewed Git commit SHA}"
[[ "$REV" =~ ^[0-9a-f]{40}$ ]]
git -C "$REPO" cat-file -e "$REV^{commit}"
STAMP=$(date +%Y%m%d-%H%M%S)
RELEASE="/opt/blackcell/gunner-releases/phase23d-$STAMP"
mkdir "$RELEASE"
exec 9>/opt/blackcell/gunner-releases/.phase23d.lock
flock -n 9
for service in "$GUNNER" "$BROWSER" "$BROKER"; do
  test "$(docker inspect -f '{{.State.Running}}' "$service")" = true
done
DIR=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$GUNNER")
COMPOSE="$DIR/compose.yaml"
SETTINGS="$DIR/.pilot-deployment.env"
test -f "$COMPOSE" && test -f "$SETTINGS"
MEMORY=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$GUNNER")
test "$MEMORY" = "${PROJECT}_memory"
docker exec "$GUNNER" python -c 'import web_research as w; from runtime import ACCESS_POLICY_VERSION; assert ACCESS_POLICY_VERSION=="gunner-access-v2.3c-browser"; assert w.browser_enabled()'
OLD_G="blackcell-gunner:rollback-23d-$STAMP"
OLD_B="blackcell-gunner-browser:rollback-23d-$STAMP"
NEW_G="blackcell-gunner:phase23d-$STAMP"
NEW_B="blackcell-gunner-browser:phase23d-$STAMP"
docker tag "$(docker inspect -f '{{.Image}}' "$GUNNER")" "$OLD_G"
docker tag "$(docker inspect -f '{{.Image}}' "$BROWSER")" "$OLD_B"
cp -p "$COMPOSE" "$RELEASE/compose.before.yaml"
for FILE in runtime.py web_research.py test_runtime.py browser_service.py browser-seccomp.json; do
  git -C "$REPO" show "$REV:server/gunner-local/$FILE" > "$RELEASE/$FILE"
done
cat > "$RELEASE/GunnerDockerfile" <<EOF
FROM $OLD_G
COPY --chown=10001:10001 --chmod=0644 runtime.py web_research.py test_runtime.py /app/
EOF
cat > "$RELEASE/BrowserDockerfile" <<EOF
FROM $OLD_B
COPY --chmod=0644 browser_service.py web_research.py /app/
EOF
echo "=== BUILD AND OFFLINE TEST ==="
docker build --network none -f "$RELEASE/GunnerDockerfile" -t "$NEW_G" "$RELEASE"
docker build --network none -f "$RELEASE/BrowserDockerfile" -t "$NEW_B" "$RELEASE"
docker run --rm --network none -w /app --entrypoint python "$NEW_G" -m unittest -v test_runtime.py
docker run --rm --init --network none --memory 1536m --memory-swap 1536m --cpus 1 --pids-limit 192 --read-only --tmpfs /tmp:rw,nosuid,nodev,size=512m,mode=1777 --shm-size 256m --cap-drop ALL --security-opt no-new-privileges --security-opt "seccomp=$RELEASE/browser-seccomp.json" "$NEW_B" --self-test
docker run --rm --network none -w /app -e GUNNER_WEB_ENABLED=1 -e GUNNER_BROWSER_ENABLED=1 -e GUNNER_BROWSER_ADVANCED=1 --entrypoint python "$NEW_G" -c 'import web_research as w; from runtime import ACCESS_POLICY_VERSION; assert ACCESS_POLICY_VERSION=="gunner-access-v2.3d-browser"; assert w.advanced_browser_enabled(); assert w.command("Take a screenshot of example.com")[0]=="internet.screenshot"; assert w.command("Take a full-page screenshot of example.com")[0]=="internet.screenshot.full"; assert w.command("Follow browser link 1")[0]=="internet.browser.follow"'
echo "=== PREPARE COMPOSE WITHOUT CHANGING ISOLATION ==="
python3 - "$COMPOSE" "$RELEASE/compose.next.yaml" "$NEW_G" "$NEW_B" <<'PY'
import re, sys
from pathlib import Path
src, out, gunner, browser = sys.argv[1:]
s = Path(src).read_text()
s, n = re.subn(r"(?m)^    image: blackcell-gunner:phase23browser-[0-9-]+$", "    image: "+gunner, s)
assert n == 1, "Unexpected Gunner image configuration"
s, n = re.subn(r"(?m)^    image: blackcell-gunner-browser:phase23c-[0-9-]+$", "    image: "+browser, s)
assert n == 1, "Unexpected browser image configuration"
assert s.count('      GUNNER_BROWSER_ENABLED: "1"') == 1
assert "GUNNER_BROWSER_ADVANCED:" not in s
s = s.replace('      GUNNER_BROWSER_ENABLED: "1"', '      GUNNER_BROWSER_ENABLED: "1"\n      GUNNER_BROWSER_ADVANCED: "1"', 1)
Path(out).write_text(s)
PY
DC=(docker compose --env-file "$SETTINGS" --project-directory "$DIR" -p "$PROJECT")
"${DC[@]}" -f "$RELEASE/compose.next.yaml" config --quiet
cat > "$RELEASE/rollback.yaml" <<EOF
services:
  gunner:
    image: $OLD_G
  browser-reader:
    image: $OLD_B
EOF
docker exec "$GUNNER" python -c 'import sqlite3; db=sqlite3.connect("/data/gunner.sqlite3"); n=db.execute("SELECT count(*) FROM jobs WHERE state IN (\x22queued\x22, \x22running\x22)").fetchone()[0]; print("Pending conversations:",n); raise SystemExit(1 if n else 0)'
ARMED=0
rollback(){
  rc=$?
  if [ "$ARMED" = 1 ] && [ "$rc" != 0 ]; then
    echo "=== RESTORING ORIGINAL BROWSER AND GUNNER ==="
    cp -p "$RELEASE/compose.before.yaml" "$COMPOSE"
    "${DC[@]}" -f "$COMPOSE" -f "$RELEASE/rollback.yaml" up -d --no-deps --no-build --force-recreate browser-reader gunner || echo "ROLLBACK NEEDS ADMIN ATTENTION"
  fi
}
trap rollback EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
ARMED=1
docker stop "$GUNNER"
mkdir "$RELEASE/backup"
docker cp -a "$GUNNER:/data/." "$RELEASE/backup/"
test -s "$RELEASE/backup/gunner.sqlite3"
cp "$RELEASE/compose.next.yaml" "$COMPOSE"
"${DC[@]}" -f "$COMPOSE" up -d --no-deps --no-build --force-recreate browser-reader
"${DC[@]}" -f "$COMPOSE" up -d --no-deps --no-build --force-recreate gunner
echo "=== VERIFY LIVE GATEWAY AND BROWSER ==="
python3 <<'PY'
import time, urllib.request, urllib.error
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
for _ in range(60):
    try:
        req=urllib.request.Request("http://127.0.0.1:8789/gunner-local/v1",data=b'{"action":"capabilities"}',headers={"Content-Type":"application/json"})
        opener.open(req,timeout=3)
        raise SystemExit("FAIL: Anonymous access accepted")
    except urllib.error.HTTPError as exc:
        if exc.code==403: break
        raise
    except OSError: time.sleep(2)
else: raise SystemExit("FAIL: Gateway unavailable")
PY
docker exec -i "$GUNNER" python -u <<'PY'
import base64, hashlib, time, socket
import web_research as w
from runtime import access_manifest
assert w.advanced_browser_enabled()
caps={x["key"]:x["state"] for x in access_manifest()["capabilities"]}
for op in ("internet.screenshot","internet.screenshot.full","internet.browser.scroll","internet.browser.links","internet.browser.follow","internet.browser.report"):
    assert caps.get(op)=="owner_delegated", op
for _ in range(30):
    try:
        with socket.create_connection(("browser-reader",8791),timeout=2): break
    except OSError: time.sleep(2)
else: raise SystemExit("Browser not ready")
for op in ("internet.screenshot","internet.screenshot.full","internet.browser.links"):
    source=w.research(op,"https://example.com/")["sources"][0]
    assert source["title"].strip().casefold()=="example domain"
    image=source["image"]
    jpeg=base64.b64decode(image["preview"],validate=True)
    assert jpeg.startswith(bytes([255,216,255])) and jpeg.endswith(bytes([255,217]))
    assert hashlib.sha256(jpeg).hexdigest()==image["sha256"]
    assert image["width"]==960 and 720<=image["height"]<=2160
    if op=="internet.screenshot": assert image["height"]==720
    print("PASS:",op)
PY
test "$(docker inspect -f '{{.Image}}' "$GUNNER")" = "$(docker image inspect -f '{{.Id}}' "$NEW_G")"
test "$(docker inspect -f '{{.Image}}' "$BROWSER")" = "$(docker image inspect -f '{{.Id}}' "$NEW_B")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$GUNNER")" = "$MEMORY"
ARMED=0
echo "PHASE 2.3D LIVE CAPTURE VERIFIED; authenticated chat acceptance tests remain."
echo "Preserved memory and saved rollback: $RELEASE"

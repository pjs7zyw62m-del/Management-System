#!/usr/bin/env bash
# Upgrade installed Phase 2.3B Routing only. Run on the VPS as an authorized administrator.
set -Eeuo pipefail
umask 077
PROJECT=blackcell-gunner-local
CONTAINER="$PROJECT-gunner-1"
REPO=/opt/blackcell/gunner-source/repository
REV="${1:?Pass the reviewed Git commit SHA}"
[[ "$REV" =~ ^[0-9a-f]{40}$ ]]
git -C "$REPO" cat-file -e "$REV^{commit}"
STAMP=$(date +%Y%m%d-%H%M%S)
DIR=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$CONTAINER")
COMPOSE="$DIR/compose.yaml"
SETTINGS="$DIR/.pilot-deployment.env"
test -f "$COMPOSE" && test -f "$SETTINGS"
MEMORY=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$CONTAINER")
test "$MEMORY" = "${PROJECT}_memory"
docker exec "$CONTAINER" python -c 'from runtime import GENERATION_VERSION; assert GENERATION_VERSION=="gunner-generation-v5", "Expected deployed Phase 2.2"; print("Phase 2.2 confirmed")'
OLD="blackcell-gunner:rollback-$STAMP"
NEW="blackcell-gunner:phase23browser-$STAMP"
BROWSER="blackcell-gunner-browser:phase23c-$STAMP"
BROKER="blackcell-gunner-browser-fetch:phase23c-$STAMP"
for NAME in "$PROJECT-browser-reader-1" "$PROJECT-browser-fetch-1"; do
  if docker inspect "$NAME" >/dev/null 2>&1; then echo "Existing browser pilot found; refusing replacement"; exit 1; fi
done
awk '/^MemAvailable:/ {if ($2 < 5*1024*1024) exit 1; found=1} END {if (!found) exit 1}' /proc/meminfo || { echo "Need at least 5 GiB available memory before deployment"; exit 1; }
docker tag "$(docker inspect -f '{{.Image}}' "$CONTAINER")" "$OLD"
RELEASE="/opt/blackcell/gunner-releases/$STAMP"
mkdir -p "$RELEASE"
cp -p "$COMPOSE" "$RELEASE/compose.before.yaml"
for FILE in runtime.py web_research.py test_runtime.py persona.txt install-pilot.py pdf_service.py browser_service.py browser_fetch.py browser-seccomp.json; do
  git -C "$REPO" show "$REV:server/gunner-local/$FILE" > "$RELEASE/$FILE"
done
cat > "$RELEASE/Dockerfile" <<EOF
FROM $OLD
COPY --chown=10001:10001 --chmod=0644 runtime.py web_research.py test_runtime.py persona.txt install-pilot.py pdf_service.py /app/
EOF
echo "=== BUILD AND OFFLINE TESTS ==="
docker build --network none -t "$NEW" "$RELEASE"
docker run --rm --network none -w /app --entrypoint python "$NEW" -m unittest -v test_runtime.py
echo "=== BUILD BROWSER AND FETCH BROKER ==="
cat > "$RELEASE/BrowserDockerfile" <<EOF
FROM mcr.microsoft.com/playwright/python:v1.66.0-noble
USER root
RUN python -m pip install --no-cache-dir playwright==1.66.0
WORKDIR /app
COPY --chmod=0644 browser_service.py web_research.py /app/
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HOME=/tmp
USER pwuser
ENTRYPOINT ["python","/app/browser_service.py"]
EOF
cat > "$RELEASE/BrokerDockerfile" <<EOF
FROM $OLD
COPY --chown=10001:10001 --chmod=0644 browser_fetch.py web_research.py /app/
ENTRYPOINT ["python","/app/browser_fetch.py"]
EOF
docker build -f "$RELEASE/BrowserDockerfile" -t "$BROWSER" "$RELEASE"
docker build --network none -f "$RELEASE/BrokerDockerfile" -t "$BROKER" "$RELEASE"
echo "=== TEST SANDBOXED BROWSER OFFLINE ==="
docker run --rm --init --network none --memory 1536m --memory-swap 1536m --cpus 1 --pids-limit 192 --read-only --tmpfs /tmp:rw,nosuid,nodev,size=512m,mode=1777 --shm-size 256m --cap-drop ALL --security-opt no-new-privileges --security-opt "seccomp=$RELEASE/browser-seccomp.json" "$BROWSER" --self-test
echo "=== PREPARE PERSISTENT COMPOSE UPDATE ==="
python3 - "$COMPOSE" "$RELEASE/compose.phase23browser.yaml" "$NEW" "$BROWSER" "$BROKER" "$RELEASE/browser-seccomp.json" <<'PY'
import sys
from pathlib import Path
src,out,image,browser,broker,profile=sys.argv[1:]
s=Path(src).read_text()
import re
s,n=re.subn(r"(?m)^    image: blackcell-gunner:phase23routing-[0-9-]+$", "    image: "+image,s)
if n!=1 or s.count('      GUNNER_IMAGE_ENABLED: "1"')!=1 or s.count("networks: [inference,auth,research_egress,pdf_internal]")!=1 or s.count("\nnetworks:\n")!=1:
    raise SystemExit("Expected Phase 2.3B routing configuration; no changes applied")
s=s.replace('      GUNNER_IMAGE_ENABLED: "1"','      GUNNER_IMAGE_ENABLED: "1"\n      GUNNER_BROWSER_ENABLED: "1"',1)
s=s.replace("networks: [inference,auth,research_egress,pdf_internal]","networks: [inference,auth,research_egress,pdf_internal,browser_rpc]",1)
services=f"""
  browser-reader:
    image: {browser}
    init: true
    read_only: true
    networks: [browser_rpc,browser_assets]
    mem_limit: 1536m
    memswap_limit: 1536m
    cpus: 1
    pids_limit: 192
    shm_size: 256m
    tmpfs:
      - /tmp:rw,nosuid,nodev,size=512m,mode=1777
    cap_drop: [ALL]
    security_opt:
      - no-new-privileges:true
      - seccomp:{profile}
    restart: unless-stopped
  browser-fetch:
    image: {broker}
    user: "10001:10001"
    read_only: true
    networks: [browser_assets,browser_fetch_egress]
    mem_limit: 256m
    memswap_limit: 256m
    cpus: 0.5
    pids_limit: 48
    cap_drop: [ALL]
    security_opt:
      - no-new-privileges:true
    restart: unless-stopped
networks:
  browser_rpc:
    internal: true
  browser_assets:
    internal: true
  browser_fetch_egress:
    driver: bridge
"""
s=s.replace("\nnetworks:\n","\n"+services.lstrip("\n"),1)
Path(out).write_text(s)
PY
DC=(docker compose --env-file "$SETTINGS" --project-directory "$DIR" -p "$PROJECT")
"${DC[@]}" -f "$RELEASE/compose.phase23browser.yaml" config --quiet
cat > "$RELEASE/rollback.yaml" <<EOF
services:
  gunner:
    image: $OLD
EOF
docker exec "$CONTAINER" python -c 'import sqlite3; db=sqlite3.connect("/data/gunner.sqlite3"); n=db.execute("SELECT count(*) FROM jobs WHERE state IN (\"queued\", \"running\")").fetchone()[0]; print("Pending conversations:",n); raise SystemExit(1 if n else 0)'
ARMED=0
rollback(){
  rc=$?
  if [ "$ARMED" = 1 ] && [ "$rc" != 0 ]; then
    echo "=== BROWSER UPGRADE FAILED; RESTORING PHASE 2.3B ==="
    "${DC[@]}" -f "$RELEASE/compose.phase23browser.yaml" rm -sf browser-reader browser-fetch || true
    cp -p "$RELEASE/compose.before.yaml" "$COMPOSE"
    "${DC[@]}" -f "$COMPOSE" -f "$RELEASE/rollback.yaml" up -d --no-deps --no-build --force-recreate gunner || echo "ROLLBACK NEEDS ADMIN ATTENTION"
  fi
}
trap rollback EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
echo "=== BACKUP AND ACTIVATE ==="
ARMED=1
docker stop "$CONTAINER"
mkdir -p "$RELEASE/backup"
docker cp -a "$CONTAINER:/data/." "$RELEASE/backup/"
test -s "$RELEASE/backup/gunner.sqlite3"
cp "$RELEASE/compose.phase23browser.yaml" "$COMPOSE"
"${DC[@]}" -f "$COMPOSE" up -d --no-deps --no-build browser-fetch browser-reader
echo "=== WAIT FOR BROWSER SERVICES ==="
docker exec -i "$PROJECT-browser-reader-1" python -u <<'PY'
import socket,time
for host,port in (("browser-fetch",8792),("127.0.0.1",8791)):
    for attempt in range(30):
        try:
            with socket.create_connection((host,port),timeout=2):
                print("PASS: browser service ready:",host,port)
                break
        except OSError:time.sleep(2)
    else:raise SystemExit("FAIL: browser service unavailable: "+host)
PY
"${DC[@]}" -f "$COMPOSE" up -d --no-deps --no-build --force-recreate gunner
echo "=== VERIFY OWNER GATEWAY ==="
python3 <<'PY'
import time,urllib.request,urllib.error
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
for _ in range(60):
    try:
        req=urllib.request.Request("http://127.0.0.1:8789/gunner-local/v1",data=b'{"action":"capabilities"}',headers={"Content-Type":"application/json"})
        opener.open(req,timeout=3)
        raise SystemExit("FAIL: Anonymous access accepted")
    except urllib.error.HTTPError as exc:
        if exc.code==403:
            print("PASS: Anonymous access blocked");break
        raise
    except OSError:time.sleep(2)
else:raise SystemExit("FAIL: Gateway unavailable")
PY
echo "=== VERIFY NATURAL RESEARCH ROUTING ==="
docker exec "$CONTAINER" python -c 'import web_research as w; from runtime import ACCESS_POLICY_VERSION; assert ACCESS_POLICY_VERSION=="gunner-access-v2.3c-browser"; assert w.command("Gunner, read https://www.google.com and report what you can retrieve.")==("internet.browse","https://www.google.com"); assert w.command("Take a screenshot of google.com")==("internet.screenshot","https://google.com"); print("PASS: screenshot request routed to dedicated browser")'
echo "=== VERIFY GENERATION UPDATE ==="
docker exec "$CONTAINER" python -c 'from runtime import GENERATION_VERSION,roadmap_count; assert GENERATION_VERSION=="gunner-generation-v5"; assert roadmap_count("List 15 capabilities")==15; print("PASS: long-form generation installed")'
echo "=== VERIFY ISOLATED PDF READER ==="
docker exec "$CONTAINER" python -c 'import time; from pdf_service import fixture; from web_research import parse_pdf,pdf_enabled; assert pdf_enabled(); r=None; exec("for _ in range(10):\n try:\n  r=parse_pdf(fixture()); break\n except Exception:\n  time.sleep(2)"); assert r and "Gunner PDF test" in r["pages"][0]["text"]; print("PASS: isolated parser and gateway connected")'
echo "=== VERIFY RESEARCH LIBRARY ==="
docker exec "$CONTAINER" python -c 'from runtime import access_manifest; m=access_manifest(); assert any(x["key"]=="research.library.read" and x["state"]=="available" for x in m["capabilities"]); print("PASS: research library capability")'
echo "=== VERIFY IMAGE PERMISSIONS ==="
docker exec "$CONTAINER" python -c 'from runtime import access_manifest; import web_research as w; assert w.image_enabled(); assert any(x["key"]=="internet.image" and x["state"]=="owner_delegated" for x in access_manifest()["capabilities"]); print("PASS: image permission enabled")'
echo "=== VERIFY LIVE BROWSER CAPTURE ==="
docker exec -i "$CONTAINER" python -u <<'PY'
import base64,hashlib
import web_research as w
from runtime import access_manifest
assert w.browser_enabled(),"Dedicated browser not enabled"
assert any(x["key"]=="internet.screenshot" and x["state"]=="owner_delegated" for x in access_manifest()["capabilities"]),"Capture permission missing"
r=w.research("internet.screenshot","https://example.com/")
source=r["sources"][0]
image=source["image"]
jpeg=base64.b64decode(image["preview"],validate=True)
print("Captured URL:",source["url"])
print("Page title:",source["title"])
print("Rendered excerpt characters:",len(source["excerpt"]))
print("Screenshot bytes:",len(jpeg))
assert source["url"].rstrip("/")=="https://example.com","Unexpected destination"
assert source["title"].strip().casefold()=="example domain","Unexpected rendered page title"
assert "This domain is for use" in source["excerpt"],"Expected rendered body text missing"
assert 0<len(jpeg)<=180000 and jpeg.startswith(bytes([255,216,255])) and jpeg.endswith(bytes([255,217])),"Invalid JPEG capture"
assert (image["width"],image["height"])==(960,720),"Unexpected screenshot dimensions"
assert hashlib.sha256(jpeg).hexdigest()==image["sha256"],"Capture integrity check failed"
print("PASS: actual public webpage rendered and screenshot returned")
PY
echo "=== LIVE PUBLIC INTERNET TESTS ==="
docker exec "$CONTAINER" python -c 'from runtime import access_manifest; import web_research as w; assert w.enabled(); a=w.research("internet.browse","https://example.com/"); assert a["sources"]; print("PASS: public HTTPS reading"); b=w.research("internet.search","History of the United States Marine Corps"); assert b["sources"]; print("PASS: live search via",b["provider"]); print("Policy:",access_manifest()["version"])'
test "$(docker inspect -f '{{.Image}}' "$CONTAINER")" = "$(docker image inspect -f '{{.Id}}' "$NEW")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$CONTAINER")" = "$MEMORY"
ARMED=0
echo "GUNNER PHASE 2.3C BROWSER INTELLIGENCE DEPLOYED — LIVE CAPTURE VERIFIED"
echo "Google screenshot and chat rendering still require an authenticated acceptance test."
echo "Memory preserved; persistent compose updated. Backup: $RELEASE"
docker ps --filter "name=blackcell-gunner"

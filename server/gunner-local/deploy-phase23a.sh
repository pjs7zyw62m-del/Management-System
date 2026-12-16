#!/usr/bin/env bash
# Existing live-response installation only. Run on the VPS as an authorized administrator.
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
NEW="blackcell-gunner:phase23a-$STAMP"
PARSER="blackcell-gunner-pdf:phase23a-$STAMP"
if docker inspect "$PROJECT-pdf-reader-1" >/dev/null 2>&1; then echo "Existing PDF parser found; refusing replacement"; exit 1; fi
docker tag "$(docker inspect -f '{{.Image}}' "$CONTAINER")" "$OLD"
RELEASE="/opt/blackcell/gunner-releases/$STAMP"
mkdir -p "$RELEASE"
cp -p "$COMPOSE" "$RELEASE/compose.before.yaml"
for FILE in runtime.py web_research.py test_runtime.py persona.txt install-pilot.py pdf_service.py; do
  git -C "$REPO" show "$REV:server/gunner-local/$FILE" > "$RELEASE/$FILE"
done
cat > "$RELEASE/Dockerfile" <<EOF
FROM $OLD
COPY --chown=10001:10001 --chmod=0644 runtime.py web_research.py test_runtime.py persona.txt install-pilot.py pdf_service.py /app/
EOF
echo "=== BUILD AND OFFLINE TESTS ==="
docker build --network none -t "$NEW" "$RELEASE"
docker run --rm --network none -w /app --entrypoint python "$NEW" -m unittest -v test_runtime.py
echo "=== BUILD ISOLATED PDF PARSER ==="
cat > "$RELEASE/PdfDockerfile" <<EOF
FROM $OLD
USER root
RUN python -m pip install --no-cache-dir --no-deps pypdf==7.4.0
COPY --chown=10001:10001 --chmod=0644 pdf_service.py /app/
USER 10001:10001
ENTRYPOINT ["python","/app/pdf_service.py"]
EOF
docker build -f "$RELEASE/PdfDockerfile" -t "$PARSER" "$RELEASE"
docker run --rm --network none --memory 512m --cpus 0.75 --read-only --cap-drop ALL --security-opt no-new-privileges "$PARSER" --self-test
echo "=== PREPARE PERSISTENT COMPOSE UPDATE ==="
python3 - "$COMPOSE" "$RELEASE/compose.phase23a.yaml" "$NEW" "$PARSER" <<'PY'
import sys
from pathlib import Path
src,out,image,parser=sys.argv[1:]
s=Path(src).read_text()
import re
s,n=re.subn(r"(?m)^    image: blackcell-gunner:phase22live-[0-9-]+$", "    image: "+image,s)
if n!=1 or 'GUNNER_WEB_ENABLED: "1"' not in s or "research_egress" not in s:
    raise SystemExit("Expected persistent live-response configuration; no changes applied")
if s.count('      GUNNER_WEB_ENABLED: "1"')!=1 or s.count("networks: [inference,auth,research_egress]")!=1 or s.count("\nnetworks:\n")!=1:
    raise SystemExit("Unexpected network layout; no changes applied")
s=s.replace('      GUNNER_WEB_ENABLED: "1"','      GUNNER_WEB_ENABLED: "1"\n      GUNNER_PDF_ENABLED: "1"',1)
s=s.replace("networks: [inference,auth,research_egress]","networks: [inference,auth,research_egress,pdf_internal]",1)
service="""
  pdf-reader:
    image: """+parser+"""
    networks: [pdf_internal]
    user: "10001:10001"
    read_only: true
    mem_limit: 512m
    memswap_limit: 512m
    cpus: 0.75
    pids_limit: 32
    cap_drop: [ALL]
    security_opt:
      - no-new-privileges:true
    restart: unless-stopped
networks:
  pdf_internal:
    internal: true
"""
s=s.replace("\nnetworks:\n","\n"+service.lstrip("\n"),1)
Path(out).write_text(s)
PY
DC=(docker compose --env-file "$SETTINGS" --project-directory "$DIR" -p "$PROJECT")
"${DC[@]}" -f "$RELEASE/compose.phase23a.yaml" config --quiet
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
    echo "=== PHASE 2.3A FAILED; RESTORING LIVE RESPONSE BUILD ==="
    "${DC[@]}" -f "$RELEASE/compose.phase23a.yaml" rm -sf pdf-reader || true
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
cp "$RELEASE/compose.phase23a.yaml" "$COMPOSE"
"${DC[@]}" -f "$COMPOSE" up -d --no-deps --no-build pdf-reader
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
echo "=== VERIFY GENERATION UPDATE ==="
docker exec "$CONTAINER" python -c 'from runtime import GENERATION_VERSION,roadmap_count; assert GENERATION_VERSION=="gunner-generation-v5"; assert roadmap_count("List 15 capabilities")==15; print("PASS: long-form generation installed")'
echo "=== VERIFY ISOLATED PDF READER ==="
docker exec "$CONTAINER" python -c 'import time; from pdf_service import fixture; from web_research import parse_pdf,pdf_enabled; assert pdf_enabled(); r=None; exec("for _ in range(10):\n try:\n  r=parse_pdf(fixture()); break\n except Exception:\n  time.sleep(2)"); assert r and "Gunner PDF test" in r["pages"][0]["text"]; print("PASS: isolated parser and gateway connected")'
echo "=== VERIFY RESEARCH LIBRARY ==="
docker exec "$CONTAINER" python -c 'from runtime import access_manifest; m=access_manifest(); assert any(x["key"]=="research.library.read" and x["state"]=="available" for x in m["capabilities"]); print("PASS: research library capability")'
echo "=== LIVE PUBLIC INTERNET TESTS ==="
docker exec "$CONTAINER" python -c 'from runtime import access_manifest; import web_research as w; assert w.enabled(); a=w.research("internet.browse","https://example.com/"); assert a["sources"]; print("PASS: public HTTPS reading"); b=w.research("internet.search","History of the United States Marine Corps"); assert b["sources"]; print("PASS: live search via",b["provider"]); print("Policy:",access_manifest()["version"])'
test "$(docker inspect -f '{{.Image}}' "$CONTAINER")" = "$(docker image inspect -f '{{.Id}}' "$NEW")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$CONTAINER")" = "$MEMORY"
ARMED=0
echo "GUNNER PHASE 2.3A DEPLOYED — PDF READER AND RESEARCH LIBRARY VERIFIED"
echo "Memory preserved; persistent compose updated. Backup: $RELEASE"
docker ps --filter "name=blackcell-gunner"

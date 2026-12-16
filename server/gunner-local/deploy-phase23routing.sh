#!/usr/bin/env bash
# Upgrade installed Phase 2.3B Visual only. Run on the VPS as an authorized administrator.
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
NEW="blackcell-gunner:phase23routing-$STAMP"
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
echo "=== PREPARE PERSISTENT COMPOSE UPDATE ==="
python3 - "$COMPOSE" "$RELEASE/compose.phase23routing.yaml" "$NEW" <<'PY'
import sys
from pathlib import Path
src,out,image=sys.argv[1:]
s=Path(src).read_text()
import re
s,n=re.subn(r"(?m)^    image: blackcell-gunner:phase23visual-[0-9-]+$", "    image: "+image,s)
if n!=1 or 'GUNNER_IMAGE_ENABLED: "1"' not in s or 'GUNNER_PDF_ENABLED: "1"' not in s or "pdf_internal" not in s or "research_egress" not in s:
    raise SystemExit("Expected Phase 2.3B visual configuration; no changes applied")
Path(out).write_text(s)
PY
DC=(docker compose --env-file "$SETTINGS" --project-directory "$DIR" -p "$PROJECT")
"${DC[@]}" -f "$RELEASE/compose.phase23routing.yaml" config --quiet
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
    echo "=== ROUTING UPGRADE FAILED; RESTORING PHASE 2.3B ==="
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
cp "$RELEASE/compose.phase23routing.yaml" "$COMPOSE"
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
docker exec "$CONTAINER" python -c 'import web_research as w; from runtime import ACCESS_POLICY_VERSION; assert ACCESS_POLICY_VERSION=="gunner-access-v2.3b-routing"; assert w.command("Gunner, read https://www.google.com and report what you can retrieve.")==("internet.browse","https://www.google.com"); assert w.command("Take a screenshot of google.com")==("internet.unsupported","screenshot"); print("PASS: natural request routed correctly; screenshot request reports unavailable")'
echo "=== VERIFY GENERATION UPDATE ==="
docker exec "$CONTAINER" python -c 'from runtime import GENERATION_VERSION,roadmap_count; assert GENERATION_VERSION=="gunner-generation-v5"; assert roadmap_count("List 15 capabilities")==15; print("PASS: long-form generation installed")'
echo "=== VERIFY ISOLATED PDF READER ==="
docker exec "$CONTAINER" python -c 'import time; from pdf_service import fixture; from web_research import parse_pdf,pdf_enabled; assert pdf_enabled(); r=None; exec("for _ in range(10):\n try:\n  r=parse_pdf(fixture()); break\n except Exception:\n  time.sleep(2)"); assert r and "Gunner PDF test" in r["pages"][0]["text"]; print("PASS: isolated parser and gateway connected")'
echo "=== VERIFY RESEARCH LIBRARY ==="
docker exec "$CONTAINER" python -c 'from runtime import access_manifest; m=access_manifest(); assert any(x["key"]=="research.library.read" and x["state"]=="available" for x in m["capabilities"]); print("PASS: research library capability")'
echo "=== VERIFY IMAGE PERMISSIONS ==="
docker exec "$CONTAINER" python -c 'from runtime import access_manifest; import web_research as w; assert w.image_enabled(); assert any(x["key"]=="internet.image" and x["state"]=="owner_delegated" for x in access_manifest()["capabilities"]); print("PASS: image permission enabled")'
echo "=== LIVE PUBLIC INTERNET TESTS ==="
docker exec "$CONTAINER" python -c 'from runtime import access_manifest; import web_research as w; assert w.enabled(); a=w.research("internet.browse","https://example.com/"); assert a["sources"]; print("PASS: public HTTPS reading"); b=w.research("internet.search","History of the United States Marine Corps"); assert b["sources"]; print("PASS: live search via",b["provider"]); print("Policy:",access_manifest()["version"])'
test "$(docker inspect -f '{{.Image}}' "$CONTAINER")" = "$(docker image inspect -f '{{.Id}}' "$NEW")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$CONTAINER")" = "$MEMORY"
ARMED=0
echo "GUNNER NATURAL RESEARCH ROUTING DEPLOYED — SERVER TESTS PASSED"
echo "Natural-language Google request still requires an authenticated chat test."
echo "Memory preserved; persistent compose updated. Backup: $RELEASE"
docker ps --filter "name=blackcell-gunner"

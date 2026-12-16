#!/usr/bin/env bash
# Existing Phase 1 installation only. Run on the VPS as an authorized administrator.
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
docker exec "$CONTAINER" python -c 'from runtime import access_manifest; assert access_manifest()["version"]=="gunner-access-v1", "Expected deployed Phase 1"; print("Phase 1 confirmed")'
OLD="blackcell-gunner:rollback-$STAMP"
NEW="blackcell-gunner:phase2-$STAMP"
docker tag "$(docker inspect -f '{{.Image}}' "$CONTAINER")" "$OLD"
RELEASE="/opt/blackcell/gunner-releases/$STAMP"
mkdir -p "$RELEASE"
cp -p "$COMPOSE" "$RELEASE/compose.before.yaml"
for FILE in runtime.py web_research.py test_runtime.py persona.txt install-pilot.py; do
  git -C "$REPO" show "$REV:server/gunner-local/$FILE" > "$RELEASE/$FILE"
done
cat > "$RELEASE/Dockerfile" <<EOF
FROM $OLD
COPY --chown=10001:10001 --chmod=0644 runtime.py web_research.py test_runtime.py persona.txt install-pilot.py /app/
EOF
echo "=== BUILD AND OFFLINE TESTS ==="
docker build --network none -t "$NEW" "$RELEASE"
docker run --rm --network none -w /app --entrypoint python "$NEW" -m unittest -v test_runtime.py
echo "=== PREPARE PERSISTENT COMPOSE UPDATE ==="
python3 - "$COMPOSE" "$RELEASE/compose.phase2.yaml" "$NEW" <<'PY'
import sys
from pathlib import Path
src,out,image=sys.argv[1:]
s=Path(src).read_text()
pairs=[
("    build:\n      context: ..\n      dockerfile: gunner-local/Dockerfile\n","    image: "+image+"\n"),
('      SUPABASE_URL: "http://supabase-envoy:8000"\n','      SUPABASE_URL: "http://supabase-envoy:8000"\n      GUNNER_WEB_ENABLED: "1"\n'),
("    networks: [inference,auth]\n","    networks: [inference,auth,research_egress]\n"),
("networks:\n  inference:\n","networks:\n  research_egress:\n    driver: bridge\n  inference:\n")]
for old,new in pairs:
    if s.count(old)!=1:raise SystemExit("Compose differs from expected pilot: no changes applied")
    s=s.replace(old,new,1)
Path(out).write_text(s)
PY
DC=(docker compose --env-file "$SETTINGS" --project-directory "$DIR" -p "$PROJECT")
"${DC[@]}" -f "$RELEASE/compose.phase2.yaml" config --quiet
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
    echo "=== PHASE 2 FAILED; RESTORING PHASE 1 ==="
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
cp "$RELEASE/compose.phase2.yaml" "$COMPOSE"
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
echo "=== LIVE PUBLIC INTERNET TESTS ==="
docker exec "$CONTAINER" python -c 'from runtime import access_manifest; import web_research as w; assert w.enabled(); a=w.research("internet.browse","https://example.com/"); assert a["sources"]; print("PASS: public HTTPS reading"); b=w.research("internet.search","History of the United States Marine Corps"); assert b["sources"]; print("PASS: live search via",b["provider"]); print("Policy:",access_manifest()["version"])'
test "$(docker inspect -f '{{.Image}}' "$CONTAINER")" = "$(docker image inspect -f '{{.Id}}' "$NEW")"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$CONTAINER")" = "$MEMORY"
ARMED=0
echo "GUNNER PHASE 2 DEPLOYED — LIVE PUBLIC WEB TESTS PASSED"
echo "Memory preserved; persistent compose updated. Backup: $RELEASE"
docker ps --filter "name=blackcell-gunner"

#!/usr/bin/env bash
# Optional owner-operated activation of the tested vision candidate only.
# Does not rebuild the uniform core, modify credentials, or touch the detector.
set -Eeuo pipefail
umask 077
REV="${1:?Supply the exact reviewed VOSTEK 4.3 repository revision}"
[[ "$REV" =~ ^[0-9a-f]{40}$ ]]
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
test "$(id -u)" = 0
test "$(git -C "$ROOT" rev-parse HEAD)" = "$REV"
BASE=/opt/blackcell/gunner-vision
APP=/usr/local/lib/blackcell-gunner-vision-web/server.py
SERVICE=blackcell-gunner-vision-web
MARKER="$BASE/current-master08-revision"
REL="$BASE/master08-releases/$(date -u +%Y%m%dT%H%M%SZ)-$$"
# Require exact Master 07 production server before touching the service.
test -f "$BASE/current-master07-revision"
test ! -e "$MARKER"
test -f /opt/blackcell/genesis/secrets/disabled
test -f /opt/blackcell/genesis/broker-private/disabled
test ! -e /etc/blackcell-gunner-vision.disabled
exec 9>"$BASE/.perception-install.lock"
flock -n 9
printf '%s  %s\n' '713f8e8c99f71117daba9c5b3cb88b0864539535a816565d4ce00f9295af891b' "$APP" | sha256sum -c -
systemctl is-active --quiet "$SERVICE"
test "$(docker inspect -f '{{.State.Running}}' blackcell-gunner-perception-web)" = true
mkdir -p "$REL"/{source,backup}
git -C "$ROOT" show "$REV:server/gunner-vision/studio_vision.py" > "$REL/source/studio_vision.py"
git -C "$ROOT" show "$REV:server/gunner-vision/test_studio_vision.py" > "$REL/source/test_studio_vision.py"
(cd "$REL/source" && python3 -m unittest -v test_studio_vision)
cp -p "$APP" "$REL/backup/server.py"
changed=0
finish(){
 local rc=$?
 trap - EXIT
 if ((rc && changed)); then
  set +e
  systemctl stop "$SERVICE"
  cp -p "$REL/backup/server.py" "$APP.restore-$$" && mv -f "$APP.restore-$$" "$APP"
  rm -f "$MARKER"
  systemctl start "$SERVICE"
  echo "Master 07 restoration attempted; verify service health." >&2
 fi
 exit "$rc"
}
trap finish EXIT
changed=1
systemctl stop "$SERVICE"
install -o root -g root -m 0644 "$REL/source/studio_vision.py" "$APP.next-$$"
mv -f "$APP.next-$$" "$APP"
systemctl start "$SERVICE"
CODE=000
for attempt in $(seq 1 30); do
 CODE=$(curl -sS --max-time 3 -o /dev/null -w '%{http_code}' -H 'Host: api.blackcellcorp.com' -H 'Content-Type: application/json' -d '{"action":"status"}' http://127.0.0.1:8081/gunner-vision/v1 || true)
 [[ "$CODE" == 403 ]] && break
 sleep 1
done
test "$CODE" = 403
systemctl is-active --quiet "$SERVICE"
cmp "$APP" "$REL/source/studio_vision.py"
test -f /opt/blackcell/genesis/secrets/disabled
test -f /opt/blackcell/genesis/broker-private/disabled
sha256sum "$APP" > "$REL/live.sha256"
printf '%s\n' "$REV" > "$MARKER"
echo "Vision candidate activated; authenticated real-photo cue validation still required."
echo "Backup: $REL/backup/server.py · Uniform core 4.3 must be deployed separately."

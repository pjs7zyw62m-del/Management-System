#!/usr/bin/env bash
# Apply disconnect reset to the existing owner-only Gecko browser, without rebuilding or changing database/tunnel.
set -Eeuo pipefail
cd "$(dirname "$0")"
name=blackcell-browser-gecko-reset
image=blackcell/browser:gecko-cloud-3
network=blackcell-browser-net
echo '=== SECURITY AND PORT CHECK ==='
iptables -C FORWARD -j DOCKER-USER
iptables -C INPUT -i bc-browser0 -m conntrack --ctstate NEW -j REJECT
for net in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16 127.0.0.0/8 100.64.0.0/10; do
  iptables -C DOCKER-USER -i bc-browser0 -d "$net" -j REJECT
done
test "$(docker network inspect "$network" --format '{{.EnableIPv6}}')" = false
test "$(docker network inspect "$network" --format '{{index .Options "com.docker.network.bridge.name"}}')" = bc-browser0
mapfile -t running < <(docker ps --filter publish=3191 --format '{{.Names}}')
if [ "${#running[@]}" -ne 1 ]; then echo 'STOP: expected exactly one active browser.'; exit 1; fi
old=${running[0]}
verify() {
  docker top "$1" -eo pid,args | grep -F '/usr/bin/firefox-esr --no-remote --profile /config/blackcell-gecko' >/dev/null &&
  docker top "$1" -eo pid,args | grep -E 'firefox(-esr)? .*[-]contentproc' >/dev/null &&
  curl -kfSs --max-time 5 https://127.0.0.1:3191/ -o /dev/null
}
if [ "$old" = "$name" ]; then verify "$name"; echo 'GECKO CLOUD BROWSER ALREADY ACTIVE'; exit 0; fi
test "$old" = blackcell-browser-gecko-cloud || { echo "STOP: expected current owner Gecko browser, found $old"; exit 1; }
test "$(docker inspect "$old" --format '{{range (index .HostConfig.PortBindings "3001/tcp")}}{{.HostIp}}:{{.HostPort}}{{end}}')" = 127.0.0.1:3191
if docker inspect "$name" >/dev/null 2>&1; then echo 'STOP: a previous Gecko container exists; inspect it before changing anything.'; exit 1; fi
echo '=== EXISTING IMAGE AND RESET SUPPORT ==='
image=$(docker inspect "$old" --format '{{.Image}}')
# Selkies 2.x is compiled. Discover flags from the installed binary, not Python files.
docker exec "$old" sh -c 'command -v pkill >/dev/null && command -v pgrep >/dev/null'
help_text="$(docker exec "$old" selkies --help 2>&1 || true)"
help_text+=$'\n'
help_text+="$(docker exec "$old" selkies session --help 2>&1 || true)"
for flag in --run-after-disconnect --app-restart; do
 if ! grep -F -- "$flag" <<<"$help_text" >/dev/null; then
  echo "STOP: installed Selkies does not advertise $flag. Existing browser unchanged."
  exit 1
 fi
done
# Verify the exact process selector without terminating the running browser.
docker exec "$old" pgrep -f '^/usr/bin/firefox-esr --no-remote --profile /config/blackcell-gecko( |$)' >/dev/null || {
 echo 'STOP: Firefox process selector did not match; existing browser unchanged.'
 exit 1
}
echo 'Installed Selkies flags and Firefox process selector verified.'
verify "$old"
rollback() {
  local code=$?
  trap - ERR
  echo "CUTOVER FAILED; restoring $old"
  docker logs --tail 45 "$name" 2>&1 || true
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker start "$old" || true
  exit "$code"
}
trap rollback ERR
echo '=== SWITCH BROWSER ONLY ==='
docker stop "$old"
docker run -d --name "$name" --network "$network" \
  --restart unless-stopped \
  -p 127.0.0.1:3191:3001 --shm-size=2g --memory=4g --memory-swap=4g --cpus=3 --cpu-shares=512 \
  -e PUID=1000 -e PGID=1000 -e TZ=America/Los_Angeles \
  -e TITLE='BLACKCELL Browser 3.0' -e HARDEN_DESKTOP=true -e HARDEN_OPENBOX=true -e HARDEN_KEYBINDS=true \
  -e START_DOCKER=false -e NO_WEBCAM=true -e NO_GAMEPAD=true \
  -e SELKIES_APP_RESTART=true \
  -e "SELKIES_RUN_AFTER_DISCONNECT=pkill -TERM -f '^/usr/bin/firefox-esr --no-remote --profile /config/blackcell-gecko( |$)'; code=\$?; echo BLACKCELL_BROWSER_DISCONNECT_RESET:\$code; test \"\$code\" -le 1" \
  -e SELKIES_COMMAND_ENABLED=false -e SELKIES_FILE_TRANSFERS=none -e SELKIES_ENABLE_CLIPBOARD=false -e SELKIES_PRINTING_ENABLED=false \
  -e SELKIES_MICROPHONE_ENABLED=false -e SELKIES_WEBCAM_ENABLED=false -e SELKIES_GAMEPAD_ENABLED=false \
  -e SELKIES_ENABLE_SHARING=false -e SELKIES_SECOND_SCREEN=false \
  -e SELKIES_UI_SHOW_SIDEBAR=true -e SELKIES_UI_SHOW_LOGO=false \
  -e SELKIES_UI_TITLE='BLACKCELL Browser 3.0' \
  -e SELKIES_UI_SIDEBAR_SHOW_KEYBOARD_BUTTON=true \
  -e SELKIES_UI_SIDEBAR_SHOW_APPS=false -e SELKIES_UI_SIDEBAR_SHOW_FILES=false \
  -e SELKIES_UI_SIDEBAR_SHOW_CLIPBOARD=false -e SELKIES_UI_SIDEBAR_SHOW_SHARING=false \
  -e SELKIES_ENCODER=h264enc,jpeg -e SELKIES_FRAMERATE=30-30 \
  -e SELKIES_RATE_CONTROL_MODE=crf -e SELKIES_VIDEO_CRF=20-20 -e SELKIES_VIDEO_BITRATE=8000,100-12000 \
  -e "SELKIES_CPU_ENCODE_THREADING=true|locked" -e SELKIES_CONGESTION_CONTROL=true \
  -e "SELKIES_MANUAL_RESOLUTION=false|locked" -e SELKIES_MANUAL_WIDTH=0 -e SELKIES_MANUAL_HEIGHT=0 \
  -e "SELKIES_ENABLE_RESIZE=true|locked" -e "SELKIES_USE_CSS_SCALING=false|locked" -e SELKIES_SCALING_DPI=96 \
  -e "SELKIES_WM_MAXIMIZE=true|locked" -e "SELKIES_WM_DECORATIONS=false|locked" \
  -e "SELKIES_FRAME_ANCESTORS='self',https://blackcellcorp.com" \
  -e SELKIES_ALLOWED_ORIGINS=https://browser.blackcellcorp.com \
  "$image"
ready=false
for i in $(seq 1 35); do
  if verify "$name"; then ready=true; break; fi
  sleep 2
done
test "$ready" = true
docker inspect "$name" --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -F 'SELKIES_RUN_AFTER_DISCONNECT='
docker inspect "$name" --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -Fx 'SELKIES_APP_RESTART=true'
trap - ERR
echo '=== BLACKCELL BROWSER DISCONNECT RESET ACTIVE (TEST REQUIRED) ==='
docker ps --filter name="^/${name}$" --format '{{.Names}} | {{.Status}} | {{.Ports}}'
echo "Rollback container retained: $old"
echo 'Startup verified. Close all connected browser displays and reopen; confirm playback stopped and only the start page remains. Check docker logs for BLACKCELL_BROWSER_DISCONNECT_RESET.'
echo 'To roll back: docker stop blackcell-browser-gecko-reset && docker start '"$old"

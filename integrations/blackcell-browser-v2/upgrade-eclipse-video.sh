#!/usr/bin/env bash
# Administrator-only cutover. Run on BLACKCELL Hostinger host as root.
set -Eeuo pipefail
name=blackcell-browser-eclipse-video
image=blackcell/browser:eclipse-hd-20261209
docker image inspect "$image" >/dev/null
iptables -C FORWARD -j DOCKER-USER
iptables -C INPUT -i bc-browser0 -m conntrack --ctstate NEW -j REJECT
for net in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16 127.0.0.0/8 100.64.0.0/10; do
  iptables -C DOCKER-USER -i bc-browser0 -d "$net" -j REJECT
done
test "$(docker network inspect blackcell-browser-net --format '{{.EnableIPv6}}')" = false
test "$(docker network inspect blackcell-browser-net --format '{{index .Options "com.docker.network.bridge.name"}}')" = bc-browser0
mapfile -t running < <(docker ps --filter publish=3191 --format '{{.Names}}')
if [ "${#running[@]}" -ne 1 ]; then
  echo "STOP: expected one active browser on port 3191."; exit 1
fi
old=${running[0]}
verify() {
  local n="$1"
  docker top "$n" -eo pid,args | grep -F '/usr/bin/python3 /opt/blackcell/browser.py' >/dev/null &&
  docker top "$n" -eo pid,comm | grep -E 'WebKitWebProces' >/dev/null &&
  curl -kfSs --max-time 5 https://127.0.0.1:3191/ -o /dev/null
}
if [ "$old" = "$name" ]; then
  verify "$name"
  echo "ACTIVE ENGINE: BLACKCELL WebKit — 1080p video pilot"; exit 0
fi
case "$old" in blackcell-browser-eclipse-hd) ;; *) echo "STOP: unexpected port owner: $old"; exit 1;; esac
if docker inspect "$name" >/dev/null 2>&1; then echo "STOP: upgraded container already exists; no changes made."; exit 1; fi
# Reuse the installed HD image, without changing the interface or downloading packages.
# Do not stop the previous container unless its binding is the expected localhost-only port.
test "$(docker inspect "$old" --format '{{range (index .HostConfig.PortBindings "3001/tcp")}}{{.HostIp}}:{{.HostPort}}{{end}}')" = 127.0.0.1:3191
rollback() {
  local code=$?
  trap - ERR
  echo "CUTOVER FAILED: restoring $old"
  docker logs --tail 25 "$name" 2>&1 || true
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker start "$old" || true
  exit "$code"
}
trap rollback ERR
docker stop "$old"
docker run -d --name "$name" --network blackcell-browser-net \
  -p 127.0.0.1:3191:3001 --shm-size=2g --memory=4g --memory-swap=4g --cpus=3 --cpu-shares=512 \
  -e PUID=1000 -e PGID=1000 -e TZ=America/Los_Angeles \
  -e TITLE='BLACKCELL Browser' -e HARDEN_DESKTOP=true -e HARDEN_OPENBOX=true \
  -e START_DOCKER=false -e SELKIES_COMMAND_ENABLED=false -e SELKIES_FILE_TRANSFERS=none \
  -e SELKIES_MICROPHONE_ENABLED=false -e SELKIES_GAMEPAD_ENABLED=false \
  -e SELKIES_UI_SHOW_SIDEBAR=false -e SELKIES_UI_SHOW_LOGO=false \
  -e SELKIES_ENCODER=h264enc -e SELKIES_FRAMERATE=30-30 \
  -e SELKIES_RATE_CONTROL_MODE=crf -e SELKIES_VIDEO_CRF=20-20 \
  -e SELKIES_VIDEO_BITRATE=10000,100-16000 \
  -e "SELKIES_CPU_ENCODE_THREADING=true|locked" \
  -e "SELKIES_VIDEO_FULLCOLOR=false|locked" -e "SELKIES_VIDEO_10BIT=false|locked" \
  -e "SELKIES_USE_PAINT_OVER_QUALITY=true|locked" -e SELKIES_VIDEO_PAINTOVER_CRF=16 \
  -e "SELKIES_VIDEO_STREAMING_MODE=false|locked" -e SELKIES_CONGESTION_CONTROL=true \
  -e "SELKIES_MANUAL_RESOLUTION=true|locked" -e SELKIES_MANUAL_WIDTH=1920 -e SELKIES_MANUAL_HEIGHT=1080 -e "SELKIES_ENABLE_RESIZE=false|locked" \
  -e "SELKIES_USE_CSS_SCALING=false|locked" -e SELKIES_SCALING_DPI=96 \
  -e "SELKIES_ENABLE_SHARING=false|locked" -e SELKIES_SECOND_SCREEN=false \
  -e "SELKIES_WM_MAXIMIZE=true|locked" -e "SELKIES_WM_DECORATIONS=false|locked" \
  -e "SELKIES_FRAME_ANCESTORS='self',https://blackcellcorp.com" \
  -e SELKIES_ALLOWED_ORIGINS=https://browser.blackcellcorp.com \
  "$image"
ready=false
for i in $(seq 1 25); do
  if verify "$name"; then ready=true; break; fi
  sleep 2
done
test "$ready" = true
trap - ERR
echo "ACTIVE ENGINE: BLACKCELL WebKit — 1080p video pilot"
docker ps --filter name="^/${name}$" --format '{{.Names}} | {{.Image}} | {{.Ports}}'
echo "Previous container retained (stopped): $old"
echo "Configured: 1920x1080, 30 FPS target, H.264, CRF 20, CPU threading, 3 CPU cores, adaptive congestion control."
echo "Local WebKit processes verified. Actual frame rate, visual quality and playback still require testing."

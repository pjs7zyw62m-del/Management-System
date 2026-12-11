#!/usr/bin/env bash
# Owner phone pilot: independent container and profile; no public route created.
# Owner browser and existing database are not modified.
set -Eeuo pipefail
name=blackcell-browser-owner-phone
owner=blackcell-browser-gecko-reset
owner_network=blackcell-browser-net
network=blackcell-browser-phone-net
bridge=bc-phone0
chain=BC-OWNER-PHONE
echo '=== VERIFY OWNER BROWSER AND EXISTING NETWORK SECURITY ==='
test "$(docker inspect "$owner" --format '{{.State.Running}}')" = true
test "$(docker inspect "$owner" --format '{{range (index .HostConfig.PortBindings "3001/tcp")}}{{.HostIp}}:{{.HostPort}}{{end}}')" = 127.0.0.1:3191
iptables -C FORWARD -j DOCKER-USER
iptables -C INPUT -i bc-browser0 -m conntrack --ctstate NEW -j REJECT
for net in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16 127.0.0.0/8 100.64.0.0/10; do
 iptables -C DOCKER-USER -i bc-browser0 -d "$net" -j REJECT
done
test "$(docker network inspect "$owner_network" --format '{{.EnableIPv6}}')" = false
test "$(docker network inspect "$owner_network" --format '{{index .Options "com.docker.network.bridge.name"}}')" = bc-browser0
base_image=$(docker inspect "$owner" --format '{{.Image}}')
ownerip=$(docker inspect "$owner" --format '{{(index .NetworkSettings.Networks "blackcell-browser-net").IPAddress}}')
test -n "$ownerip"
if docker inspect "$name" >/dev/null 2>&1; then echo 'STOP: beta container already exists; inspect it rather than replacing it.'; exit 1; fi
if ss -ltnH 'sport = :3193' | grep .; then echo 'STOP: beta port is occupied.'; exit 1; fi
# Allow at least 2 GiB available RAM for the additional beta session.
available=$(awk '/MemAvailable:/{print $2}' /proc/meminfo)
if [ "$available" -lt 2097152 ]; then echo 'STOP: insufficient available memory for another browser.'; exit 1; fi
# A distinct routed bridge avoids depending on br_netfilter for same-bridge isolation.
# Do not load kernel modules or change the existing owner's bridge.
if docker network inspect "$network" >/dev/null 2>&1 || ip link show "$bridge" >/dev/null 2>&1 || iptables -S "$chain" >/dev/null 2>&1; then
 echo 'STOP: existing beta network or firewall chain; inspect before retrying.'
 exit 1
fi
cleanup(){
 code=$?
 trap - ERR
 docker rm -fv "$name" >/dev/null 2>&1 || true
 iptables -D DOCKER-USER -i "$bridge" -j "$chain" 2>/dev/null || true
 iptables -D DOCKER-USER -o "$bridge" -m conntrack --ctstate NEW -j REJECT 2>/dev/null || true
 iptables -D INPUT -i "$bridge" -m conntrack --ctstate NEW -j REJECT 2>/dev/null || true
 iptables -F "$chain" 2>/dev/null || true
 iptables -X "$chain" 2>/dev/null || true
 docker network rm "$network" >/dev/null 2>&1 || true
 echo 'Beta setup failed; owner browser was not changed.'
 exit "$code"
}
echo '=== BUILD PHONE IMAGE FROM EXISTING FIREFOX IMAGE ==='
build_dir=$(mktemp -d)
trap 'rm -rf "$build_dir"' EXIT
mirror=/opt/blackcell/github-mirror.git
revision=4571a9a0bb4ea22c11f3a722bd9885bce15745d9
git --git-dir="$mirror" show "$revision:integrations/blackcell-browser-cloud/launch.sh" > "$build_dir/launch.sh"
sh -n "$build_dir/launch.sh"
docker tag "$base_image" blackcell/browser:phone-pilot-base
cat > "$build_dir/Dockerfile" <<'DOCKERFILE'
FROM blackcell/browser:phone-pilot-base
COPY launch.sh /opt/blackcell/cloud/launch.sh
RUN chmod 755 /opt/blackcell/cloud/launch.sh
DOCKERFILE
image=blackcell/browser:phone-pilot-v1
docker build --pull=false --network=none -t "$image" "$build_dir"
trap cleanup ERR
echo '=== CREATE DEDICATED BETA BRIDGE AND FIREWALL ==='
docker network create --driver bridge --opt com.docker.network.bridge.name="$bridge" --opt com.docker.network.bridge.enable_icc=false "$network"
test "$(docker network inspect "$network" --format '{{.EnableIPv6}}')" = false
test "$(docker network inspect "$network" --format '{{index .Options "com.docker.network.bridge.name"}}')" = "$bridge"
iptables -N "$chain"
for net in 0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.168.0.0/16 198.18.0.0/15 224.0.0.0/4 240.0.0.0/4; do
 iptables -A "$chain" -d "$net" -j REJECT
done
# Reject traffic to other local bridges/interfaces as well as private destinations.
# Docker's bridge is expected to egress via the host default-route interface.
uplink=$(ip -4 route show default | awk 'NR==1{for(i=1;i<NF;i++)if($i=="dev"){print $(i+1);exit}}')
test -n "$uplink"
iptables -A "$chain" '!' -o "$uplink" -j REJECT
iptables -A "$chain" -j RETURN
iptables -I DOCKER-USER 1 -o "$bridge" -m conntrack --ctstate NEW -j REJECT
iptables -I DOCKER-USER 1 -i "$bridge" -j "$chain"
iptables -I INPUT 1 -i "$bridge" -m conntrack --ctstate NEW -j REJECT
echo '=== START ISOLATED BETA ==='
docker run -d --name "$name" --network "$network" \
  --restart no \
  -p 127.0.0.1:3193:3001 --shm-size=2g --memory=3g --memory-swap=3g --cpus=2 --cpu-shares=256 \
  -e BLACKCELL_BROWSER_MODE=phone -e PUID=1000 -e PGID=1000 -e TZ=America/Los_Angeles \
  -e TITLE='BLACKCELL Browser Mobile' -e HARDEN_DESKTOP=true -e HARDEN_OPENBOX=true -e HARDEN_KEYBINDS=true \
  -e START_DOCKER=false -e NO_WEBCAM=true -e NO_GAMEPAD=true \
  -e SELKIES_APP_RESTART=true \
  -e "SELKIES_RUN_AFTER_DISCONNECT=pkill -TERM -f '^/usr/bin/firefox-esr --no-remote --profile /config/blackcell-gecko( |$)'; code=\$?; echo BLACKCELL_BROWSER_DISCONNECT_RESET:\$code; test \"\$code\" -le 1" \
  -e SELKIES_COMMAND_ENABLED=false -e SELKIES_FILE_TRANSFERS=none -e SELKIES_ENABLE_CLIPBOARD=false -e SELKIES_PRINTING_ENABLED=false \
  -e SELKIES_MICROPHONE_ENABLED=false -e SELKIES_WEBCAM_ENABLED=false -e SELKIES_GAMEPAD_ENABLED=false \
  -e SELKIES_ENABLE_SHARING=false -e SELKIES_SECOND_SCREEN=false \
  -e SELKIES_UI_SHOW_SIDEBAR=true -e SELKIES_UI_SHOW_LOGO=false \
  -e SELKIES_UI_TITLE='BLACKCELL Browser Mobile' \
  -e SELKIES_UI_SIDEBAR_SHOW_KEYBOARD_BUTTON=true \
  -e SELKIES_UI_SIDEBAR_SHOW_APPS=false -e SELKIES_UI_SIDEBAR_SHOW_FILES=false \
  -e SELKIES_UI_SIDEBAR_SHOW_CLIPBOARD=false -e SELKIES_UI_SIDEBAR_SHOW_SHARING=false \
  -e SELKIES_ENCODER=h264enc,jpeg -e SELKIES_FRAMERATE=30-30 \
  -e SELKIES_RATE_CONTROL_MODE=crf -e SELKIES_VIDEO_CRF=20-20 -e SELKIES_VIDEO_BITRATE=8000,100-12000 \
  -e "SELKIES_CPU_ENCODE_THREADING=true|locked" -e SELKIES_CONGESTION_CONTROL=true \
  -e "SELKIES_MANUAL_RESOLUTION=false|locked" -e SELKIES_MANUAL_WIDTH=0 -e SELKIES_MANUAL_HEIGHT=0 \
  -e "SELKIES_ENABLE_RESIZE=true|locked" -e "SELKIES_USE_CSS_SCALING=true|locked" -e SELKIES_SCALING_DPI=96 \
  -e "SELKIES_WM_MAXIMIZE=true|locked" -e "SELKIES_WM_DECORATIONS=false|locked" \
  -e "SELKIES_FRAME_ANCESTORS='self',https://blackcellcorp.com" \
  -e SELKIES_ALLOWED_ORIGINS=https://browser-session.blackcellcorp.com \
  "$image"
ready=false
for i in $(seq 1 35); do
 if docker top "$name" -eo pid,args | grep -F '/usr/bin/firefox-esr --no-remote --profile /config/blackcell-gecko' >/dev/null &&
    curl -kfSs --max-time 5 https://127.0.0.1:3193/ -o /dev/null; then ready=true;break;fi
 sleep 2
done
test "$ready" = true
docker exec "$name" sh -c 'test "$(cat /config/.blackcell-browser-mode)" = phone && grep -q "general.useragent.override" /config/blackcell-gecko/user.js'
echo 'PHONE PROFILE: VERIFIED'
# Check no profile volume is shared, and the owner browser port is unreachable from the beta.
python3 - "$owner" "$name" <<'PY'
import subprocess,json,sys
a,b=[json.loads(subprocess.check_output(['docker','inspect',n]))[0] for n in sys.argv[1:]]
assert not b['HostConfig']['Privileged']
assert b['HostConfig']['NetworkMode']=='blackcell-browser-phone-net'
assert set(b['NetworkSettings']['Networks'])=={'blackcell-browser-phone-net'}
assert b['HostConfig']['PortBindings']=={'3001/tcp':[{'HostIp':'127.0.0.1','HostPort':'3193'}]}
assert all(m['Type']=='volume' and m['Destination']=='/config' for m in b['Mounts']), 'Unexpected beta mount'
assert not ({m['Source'] for m in a['Mounts']} & {m['Source'] for m in b['Mounts']}), 'Shared storage'
PY
# Test both directions against live TCP listeners; no HTTP credentials needed.
betaip=$(docker inspect "$name" --format '{{(index .NetworkSettings.Networks "blackcell-browser-phone-net").IPAddress}}')
test -n "$betaip"
probe_blocked(){
 local source=$1 target=$2 rc=0
 docker exec "$source" sh -c 'command -v bash >/dev/null && command -v timeout >/dev/null'
 # Confirm probe runtime itself works before interpreting its exit status.
 docker exec "$source" timeout 4 bash -c 'true'
 docker exec "$source" timeout 4 bash -c 'exec 3<>/dev/tcp/"$1"/3001' _ "$target" || rc=$?
 if [ "$rc" != 1 ] && [ "$rc" != 124 ]; then
  echo "STOP: isolation probe failed or target reachable ($source, code $rc)"
  return 1
 fi
}
probe_blocked "$name" "$ownerip"
probe_blocked "$owner" "$betaip"
echo 'Cross-browser TCP isolation probes passed.'
docker inspect "$name" --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -F 'SELKIES_RUN_AFTER_DISCONNECT='
trap - ERR
echo '=== OWNER MOBILE BROWSER LOCAL READY; NOT ROUTED ==='
docker ps --filter "name=^/${name}$" --format '{{.Names}} | {{.Status}} | {{.Ports}}'
echo 'Existing desktop and Daramy sessions unchanged. Gateway activation remains required.'

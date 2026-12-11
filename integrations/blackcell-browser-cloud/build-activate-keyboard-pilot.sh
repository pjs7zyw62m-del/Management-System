#!/usr/bin/env bash
# Build only; do not modify the gateway or any active container.
set -Eeuo pipefail
umask 022
mirror=/opt/blackcell/github-mirror.git
patchrev=1c1256b2b49fe3da043e0d54661599cd69da2952
dest=/opt/blackcell/selkies-touch-client-v2
test "$(id -u)" = 0
test ! -e "$dest" || { echo 'STOP: staged client already exists; no changes made'; exit 1; }
test "$(awk '/MemAvailable:/{print $2}' /proc/meminfo)" -ge 4194304
test "$(df -Pk /opt/blackcell | awk 'END {print $4}')" -ge 4194304
work=$(mktemp -d /opt/blackcell/selkies-touch-build.XXXXXX)
trap 'rm -rf "$work"' EXIT
git clone --depth 1 --branch 2.3.0 https://github.com/selkies-project/selkies.git "$work/src"
git --git-dir="$mirror" show "$patchrev:integrations/blackcell-browser-cloud/patch-selkies-touch.py" > "$work/patch.py"
python3 "$work/patch.py" "$work/src"
git --git-dir="$mirror" show 366ad798c3080d4c7c156e9c833ece87b310154f:integrations/blackcell-browser-cloud/patch-selkies-keyboard-pilot.py > "$work/keyboard.py"
python3 "$work/keyboard.py" "$work/src"
echo '=== BUILDING CUSTOM WEB CLIENT (NO LIVE SERVICE CHANGES) ==='
docker run --rm --memory=4g --memory-swap=4g --cpus=2 \
  --cap-drop=ALL --security-opt=no-new-privileges \
  -v "$work/src:/src" -w /src node:26-bookworm \
  sh scripts/ci/build-web.sh
test -s "$work/src/dist/web/index.html"
test "$(find "$work/src/dist/web" -type f -name '*.js' | wc -l)" -gt 0
install -d -m 0755 "$dest"
cp -a "$work/src/dist/web/." "$dest/"
chmod -R a+rX "$dest"
echo 'BLACKCELL KEYBOARD PILOT BUILD: PASS'
echo 'STAGED ONLY; existing browser containers and gateway unchanged.'

git --git-dir="$mirror" show 6ffd9570bfc816c78bf8cf901ab949770117f83f:integrations/blackcell-browser-cloud/activate-keyboard-pilot.py > "$work/activate.py"
python3 "$work/activate.py"

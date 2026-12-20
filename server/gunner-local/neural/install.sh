#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $(id -u) == 0 ]] || { echo 'Run as root on the BLACKCELL VPS'; exit 1; }
base=https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/6439d7621eb86268442e8437bcaac9e28006e00c
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cd "$tmp"
echo 'Downloading and verifying Neural Core components'
while read -r sha file; do
  url="$base/server/gunner-local/neural/$file"
  [[ $file == blackcell-* ]] && url="$base/$file"
  curl --retry 3 -fsSL --max-time 60 "$url" -o "$file"
  echo "$sha  $file" | sha256sum -c -
done <<'CHECKS'
4e27e3cf1d892909eaf02eac4bde5f23a2ad68c6522a793caa34afc277bd0d0f  blackcell-gunner-core.js
a616fa2d37d7d94754a6196e53adc6169ffdf83dab14adecadafc56678219d1e  blackcell-os-obsidian.js
9f6afc6fdfd6947390eb506bb5672c60b85da22f2a7b19f8cb2d5939e9efd885  neural_core.py
e614d783a9128e2ee0735647889672fc2fad1a314981491f34f450f7fdafedcb  test_neural.py
b286983dedd7f8333f30e06d0398c92a8695438f8be6048d4b9987bce5ce2912  smoke.py
c9687622b9b0234df3a432b5f27800de0b93efea194cba2e9508a15a3bb9951c  patch.py
1298b77742796eee32c762e35f3f8e4c27eb8af3f44077cdc0b94b52f17480c7  desktop.py
8997c36a031ad921ab467a1751f04c7c38a41f78a0c1ce2b39169059c4401133  deploy.sh
CHECKS
bash "$tmp/deploy.sh"

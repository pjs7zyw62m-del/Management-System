#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $(id -u) == 0 ]] || { echo 'Run as root on the BLACKCELL VPS'; exit 1; }
base=https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/c11143769bff25be9b790fe1db3ced33b07bd047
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
3eea347513adb4b68cd3a5d4275064ed1069243918c0e685a3a9a2b87984fa61  blackcell-gunner-core.js
8ba7274f1f3dbba681acb7069013b0fbe2c3de7065422baee9478311bc6069d9  blackcell-os-obsidian.js
2cc8d5a6cfca828ac80efb1933d1a172651cb4c9731df25fd248df432bffe293  neural_core.py
6af0441260f4088c23000ac1e400294b40f56ae48126f0216d33bd63e1c464a1  test_neural.py
e5117976ad71199a247d0c534d1b9ad3ddb24bee04591cc3a41e3627e8b35f86  smoke.py
c9687622b9b0234df3a432b5f27800de0b93efea194cba2e9508a15a3bb9951c  patch.py
83d6387cb3d6f91aaa2c49cbf79d6aa2e80859d994af5a2b9d287dbd414efed0  desktop.py
6a3bfbdb38f0f4f7ab85cce16d25a3133059f7b19299ca012350e75400028986  deploy.sh
CHECKS
bash "$tmp/deploy.sh"

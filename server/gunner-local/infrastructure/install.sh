#!/usr/bin/env bash
# Install the host-side infrastructure controller without restarting Gunner.
set -Eeuo pipefail
umask 077
[[ "$(id -u)" == 0 ]] || { echo "Authorized host administrator required"; exit 1; }
SRC="$(cd "$(dirname "$0")" && pwd)"
ROOT=/opt/blackcell/gunner-infrastructure
install -d -m 0700 "$ROOT" "$ROOT/backups"
python3 -c 'import ast,sys; ast.parse(open(sys.argv[1]).read())' "$SRC/controller.py"
install -m 0700 "$SRC/controller.py" "$ROOT/controller.py"
python3 "$ROOT/controller.py" status
# Initial consistent database backup and isolated restore drill before enabling timers.
python3 "$ROOT/controller.py" backup
python3 "$ROOT/controller.py" verify-backup
for action in status backup; do
  cat > "/etc/systemd/system/blackcell-gunner-$action.service" <<EOF
[Unit]
Description=BLACKCELL Gunner infrastructure $action
After=docker.service
Requires=docker.service
[Service]
Type=oneshot
ExecStart=/usr/bin/python3 $ROOT/controller.py $action
UMask=0077
TimeoutStartSec=600
NoNewPrivileges=true
PrivateTmp=true
EOF
done
cat > /etc/systemd/system/blackcell-gunner-status.timer <<'EOF'
[Unit]
Description=Refresh private Gunner infrastructure status
[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
Unit=blackcell-gunner-status.service
[Install]
WantedBy=timers.target
EOF
cat > /etc/systemd/system/blackcell-gunner-backup.timer <<'EOF'
[Unit]
Description=Daily consistent Gunner database backup
[Timer]
OnCalendar=daily
Persistent=true
Unit=blackcell-gunner-backup.service
[Install]
WantedBy=timers.target
EOF
# Avoid unlimited unattended backup growth: no automatic deletion; operator is warned.
systemctl daemon-reload
systemctl enable --now blackcell-gunner-status.timer blackcell-gunner-backup.timer
systemctl list-timers blackcell-gunner-status.timer blackcell-gunner-backup.timer --no-pager
echo "Infrastructure monitoring and database backups enabled. Existing Gunner services were not restarted."
echo "Backups are local only; full-volume, off-site recovery and retention policy remain to be configured."

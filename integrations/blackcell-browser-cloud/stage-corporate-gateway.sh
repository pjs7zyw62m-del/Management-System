#!/usr/bin/env bash
# Install only a loopback staging gateway. No changes to existing browser,
# tunnel, database or production OS. Run as root on the existing BLACKCELL VPS.
set -Eeuo pipefail
umask 077
base=/opt/blackcell/browser-gateway
mirror=/opt/blackcell/github-mirror.git
revision=0dbab432e80b994223c0c65369d44d223dcc1bd3
service=blackcell-browser-gateway-staging
test "$(id -u)" = 0
test -d "$mirror"
test ! -e "$base"
test ! -e "/etc/systemd/system/$service.service"
if ss -ltnH 'sport = :3189' | grep -q .; then echo 'STOP: port 3189 occupied';exit 1;fi
docker inspect supabase-db >/dev/null
for port in 3191 3192; do
 curl -kfSs --max-time 8 "https://127.0.0.1:$port/" -o /dev/null
done
# Query only the two already approved identities; no database changes.
members=$(docker exec supabase-db psql -U supabase_admin -d postgres -At -v ON_ERROR_STOP=1 -c "
select coalesce(json_agg(json_build_object('id',user_id,'role',role,'level',clearance_level,'name',display_name)), '[]'::json)
from public.corp_access_members
where active is true and
((role='owner' and clearance_level=7) or
 (role='employee' and clearance_level between 1 and 6 and
 lower(btrim(display_name))='daramy' and password_activated_at is not null
 and access_scope is distinct from 'ledger_only'));")
git --git-dir="$mirror" cat-file -e "$revision^{commit}"
install -d -m 0755 "$base"
git --git-dir="$mirror" show "$revision:integrations/blackcell-browser-cloud/corporate-gateway.py" > "$base/gateway.py"
git --git-dir="$mirror" show "$revision:corp-config.js" > "$base/corp-config.tmp"
MEMBERS="$members" BASE="$base" python3 - <<'PY'
import json,os,pathlib,re,uuid
base=pathlib.Path(os.environ['BASE'])
rows=json.loads(os.environ['MEMBERS'])
owners=[x for x in rows if x['role']=='owner']
employees=[x for x in rows if x['role']=='employee']
assert len(owners)==1 and len(employees)==1, 'Expected exactly one approved owner and one approved Daramy'
owner=str(uuid.UUID(owners[0]['id']))
employee=str(uuid.UUID(employees[0]['id']))
assert owner!=employee
config=(base/'corp-config.tmp').read_text()
assert 'https://api.blackcellcorp.com' in config
key=re.search(r'publishableKey\s*:\s*"([A-Za-z0-9_.-]+)"',config)
assert key, 'Corporate public key not found'
routes=json.dumps({owner:3191,employee:3192},separators=(',',':'))
(base/'gateway.env').write_text('BLACKCELL_CORP_PUBLISHABLE_KEY='+key.group(1)+'\nBLACKCELL_BROWSER_OWNER_UID='+owner+'\nBLACKCELL_BROWSER_ROUTES=\''+routes+'\'\n')
(base/'corp-config.tmp').unlink()
PY
chmod 0600 "$base/gateway.env"
chmod 0644 "$base/gateway.py"
python3 -m venv "$base/venv"
"$base/venv/bin/pip" --disable-pip-version-check install 'aiohttp>=3.12,<4'
chmod -R a+rX "$base/venv"
"$base/venv/bin/python" -m py_compile "$base/gateway.py"
cat > "/etc/systemd/system/$service.service" <<'UNIT'
[Unit]
Description=BLACKCELL corporate browser gateway staging (loopback only)
After=network-online.target
[Service]
Type=simple
DynamicUser=yes
EnvironmentFile=/opt/blackcell/browser-gateway/gateway.env
ExecStart=/opt/blackcell/browser-gateway/venv/bin/python /opt/blackcell/browser-gateway/gateway.py
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
Restart=no
[Install]
WantedBy=multi-user.target
UNIT
chmod 0644 "/etc/systemd/system/$service.service"
systemctl daemon-reload
systemctl start "$service"
trap 'systemctl stop "$service" || true; echo "STAGING FAILED; existing browser route unchanged"' ERR
for i in $(seq 1 15); do
 if curl -s --max-time 2 http://127.0.0.1:3189/ -o /dev/null; then break;fi
 sleep 1
done
test "$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' http://127.0.0.1:3189/)" = 401
test "$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' -X POST -H 'Origin: https://blackcellcorp.com' http://127.0.0.1:3189/_bc/session)" = 401
test "$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' -X POST -H 'Origin: https://example.com' http://127.0.0.1:3189/_bc/session)" = 403
systemctl is-active --quiet "$service"
ss -ltnH 'sport = :3189'
trap - ERR
echo 'GATEWAY LOCAL STAGING READY; unauthenticated requests rejected; NOT PUBLISHED'
echo 'Existing owner and Daramy browser containers and Cloudflare routes were not changed.'
echo 'Authenticated browser streaming and revocation tests are still required before publication.'

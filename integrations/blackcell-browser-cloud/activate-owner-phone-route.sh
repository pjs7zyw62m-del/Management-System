#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
base=/opt/blackcell/browser-gateway
mirror=/opt/blackcell/github-mirror.git
service=blackcell-browser-gateway-staging
original=0dbab432e80b994223c0c65369d44d223dcc1bd3
revision=bdc37b131e4e91f3c9fec220a86f8485e62e63ae
test "$(id -u)" = 0
systemctl is-active --quiet "$service"
test "$(docker inspect blackcell-browser-owner-phone --format '{{.State.Running}}')" = true
test "$(docker inspect blackcell-browser-owner-phone --format '{{range (index .HostConfig.PortBindings "3001/tcp")}}{{.HostIp}}:{{.HostPort}}{{end}}')" = 127.0.0.1:3193
docker exec blackcell-browser-owner-phone sh -c 'test "$(cat /config/.blackcell-browser-mode)" = phone'
for port in 3191 3192 3193; do
 curl -kfSs --max-time 8 "https://127.0.0.1:$port/" -o /dev/null
done
git --git-dir="$mirror" show "$original:integrations/blackcell-browser-cloud/corporate-gateway.py" | cmp -s - "$base/gateway.py" || { echo 'STOP: original gateway differs; no changes made'; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git --git-dir="$mirror" show "$revision:integrations/blackcell-browser-cloud/corporate-gateway-mobile.py" > "$tmp/gateway.py"
"$base/venv/bin/python" -m py_compile "$tmp/gateway.py"
# Test with fictitious identities and mocked corporate verification. No real credentials.
"$base/venv/bin/python" - "$tmp/gateway.py" <<'PY'
import os,sys,runpy,json,asyncio
from aiohttp.test_utils import TestClient,TestServer
from unittest.mock import patch
owner='00000000-0000-4000-8000-000000000001'
other='00000000-0000-4000-8000-000000000002'
os.environ.update(BLACKCELL_CORP_PUBLISHABLE_KEY='test-only',BLACKCELL_BROWSER_OWNER_UID=owner,BLACKCELL_BROWSER_ROUTES=json.dumps({owner:3191,other:3192}))
m=runpy.run_path(sys.argv[1])
select=m['select_port']; allowed=m['port_allowed']
assert select(owner,'phone','')==3193
assert select(owner,'tablet','')==3191
assert select(owner,'desktop','')==3191
assert select(owner,'','iPhone')==3193
assert select(other,'phone','')==3192
assert select('unknown','phone','') is None
assert not allowed(other,3193) and not allowed(other,3191)
assert not allowed(owner,3192)
async def fake_verify(http,token):
    return {'owner-test':owner,'other-test':other}.get(token)
async def test():
    app=m['build_app']()
    async with TestClient(TestServer(app)) as client:
        origin={'Origin':'https://blackcellcorp.com'}
        with patch.dict(m['open_session'].__globals__,{'verify':fake_verify}):
            r=await client.post('/_bc/session?device=phone',headers=origin)
            assert r.status==401
            r=await client.post('/_bc/session?device=phone',headers={'Origin':'https://example.com','Authorization':'Bearer owner-test'})
            assert r.status==403
            for who,mode,expected in [('owner','phone',3193),('owner','tablet',3191),('other','phone',3192)]:
                r=await client.post('/_bc/session?device='+mode,headers={**origin,'Authorization':'Bearer '+who+'-test'})
                assert r.status==200
                sid=r.cookies[m['COOKIE']].value
                assert m['sessions'][sid].port==expected
                assert (await r.json())['mode']==('phone' if expected==3193 else 'desktop')
asyncio.run(test())
print('DEVICE ROUTING AND AUTHORIZATION TESTS: PASS')
PY
backup="$base/gateway.py.before-phone-$(date +%Y%m%d-%H%M%S)"
cp -p "$base/gateway.py" "$backup"
rollback(){
 code=$?
 trap - ERR
 cp -p "$backup" "$base/gateway.py"
 systemctl restart "$service" || true
 echo 'ACTIVATION FAILED; ORIGINAL GATEWAY RESTORED'
 exit "$code"
}
trap rollback ERR
install -m 0644 "$tmp/gateway.py" "$base/gateway.py"
systemctl restart "$service"
for i in $(seq 1 15); do
 if curl -s --max-time 2 http://127.0.0.1:3189/ -o /dev/null; then break;fi
 sleep 1
done
systemctl is-active --quiet "$service"
test "$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' http://127.0.0.1:3189/)" = 401
test "$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' -X POST -H 'Origin: https://blackcellcorp.com' 'http://127.0.0.1:3189/_bc/session?device=phone')" = 401
test "$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' -X POST -H 'Origin: https://example.com' 'http://127.0.0.1:3189/_bc/session?device=phone')" = 403
test "$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' -X OPTIONS -H 'Origin: https://blackcellcorp.com' 'http://127.0.0.1:3189/_bc/session?device=phone')" = 204
trap - ERR
echo 'OWNER MOBILE ROUTING: ACTIVE'
echo 'Live authenticated phone and desktop tests still required.'
echo "Rollback backup: $backup"

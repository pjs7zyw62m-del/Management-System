"""Staging-only BLACKCELL corporate browser gateway.

Run behind an HTTPS tunnel on a dedicated hostname. Only configured, isolated
loopback backends are routable. The owner port is reserved for the explicitly configured owner UUID.
"""
import asyncio
import contextlib
import json
import os
import re
import secrets
import time
import uuid
from dataclasses import dataclass

from aiohttp import ClientSession, ClientTimeout, WSMsgType, web

ORIGIN = "https://blackcellcorp.com"
PREVIEW_ORIGIN = "https://preview.blackcellcorp.com"
APP_ORIGINS = (ORIGIN, PREVIEW_ORIGIN)
GATEWAY_ORIGIN = os.environ.get("BLACKCELL_BROWSER_ORIGIN", "https://browser-session.blackcellcorp.com")
API = "https://api.blackcellcorp.com"
KEY = os.environ["BLACKCELL_CORP_PUBLISHABLE_KEY"]
COOKIE = "__Host-blackcell-browser"
TTL = 45 * 60
MAX_SESSIONS = 100
ROUTES = {str(uuid.UUID(k)): int(v) for k, v in json.loads(
    os.environ.get("BLACKCELL_BROWSER_ROUTES", "{}")).items()}
OWNER_UID = os.environ.get("BLACKCELL_BROWSER_OWNER_UID", "")
if OWNER_UID:
    OWNER_UID = str(uuid.UUID(OWNER_UID))
if len(set(ROUTES.values())) != len(ROUTES) or any(not 3191 <= p <= 3999 for p in ROUTES.values()):
    raise RuntimeError("Each user requires a unique loopback port")
if any(p == 3191 and uid != OWNER_UID for uid, p in ROUTES.items()):
    raise RuntimeError("Owner port requires the explicitly configured owner UUID")

# Owner-only pilot. A device hint can choose between this account's own
# routes, never grant access to another account or a client-supplied port.
PHONE_PORT = 3193
if not OWNER_UID or ROUTES.get(OWNER_UID) != 3191 or PHONE_PORT in ROUTES.values():
    raise RuntimeError("Owner phone pilot requires a unique reserved port")

def select_port(uid, device, agent):
    if uid not in ROUTES:
        return None
    agent = agent or ""
    phone = device == "phone" if device in ("phone", "tablet", "desktop") else (
        bool(re.search(r"iPhone|iPod|Android.*Mobile|Windows Phone", agent, re.I)))
    return PHONE_PORT if uid == OWNER_UID and phone else ROUTES[uid]

def port_allowed(uid, port):
    return uid in ROUTES and (port == ROUTES[uid] or
        (uid == OWNER_UID and ROUTES[uid] == 3191 and port == PHONE_PORT))

@dataclass
class Grant:
    uid: str
    token: str
    expires: float
    port: int

sessions = {}

def prune():
    for sid, grant in list(sessions.items()):
        if grant.expires <= time.monotonic():
            sessions.pop(sid, None)

async def verify(http, token):
    """The corporate API, not the OS or a client-supplied role, grants access."""
    if not isinstance(token, str) or not 20 <= len(token) <= 8192:
        return None
    headers = {"apikey": KEY, "Authorization": "Bearer " + token}
    try:
        async with http.get(API + "/auth/v1/user", headers=headers, allow_redirects=False) as r:
            if r.status != 200:
                return None
            uid = str(uuid.UUID((await r.json())["id"]))
        async with http.get(API + "/rest/v1/corp_access_members", headers=headers,
                params={"select": "user_id,role,active,clearance_level,password_activated_at,access_scope",
                        "user_id": "eq." + uid, "active": "eq.true"}, allow_redirects=False) as r:
            if r.status != 200:
                return None
            rows = await r.json()
        if len(rows) != 1:
            return None
        member = rows[0]
        level = int(member["clearance_level"])
        if member["user_id"] != uid or member["active"] is not True or member.get("access_scope") == "ledger_only":
            return None
        if not (member["role"] == "owner" and level == 7 or
                member["role"] == "employee" and 1 <= level <= 6 and member.get("password_activated_at")):
            return None
        if ROUTES.get(uid) == 3191 and not (uid == OWNER_UID and member["role"] == "owner" and level == 7):
            return None
        return uid
    except (Exception,):
        return None

def cors(request, response):
    response.headers["Access-Control-Allow-Origin"] = request.headers.get("Origin", ORIGIN)
    response.headers["Access-Control-Allow-Credentials"] = "true"
    response.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "POST, OPTIONS"
    response.headers["Cache-Control"] = "no-store"
    response.headers["Vary"] = "Origin"
    return response

async def open_session(request):
    if request.headers.get("Origin") not in APP_ORIGINS:
        raise web.HTTPForbidden()
    if request.method == "OPTIONS":
        return cors(request, web.Response(status=204))
    token = request.headers.get("Authorization", "")
    if not token.startswith("Bearer "):
        return cors(request, web.json_response({"error": "Corporate sign-in required"}, status=401))
    token = token[7:]
    uid = await verify(request.app["auth"], token)
    if uid is None:
        return cors(request, web.json_response({"error": "Corporate access denied"}, status=403))
    if request.headers.get("Origin") == PREVIEW_ORIGIN and uid != OWNER_UID:
        return cors(request, web.json_response({"error": "Owner preview only"}, status=403))
    if uid not in ROUTES:
        return cors(request, web.json_response({"error": "Isolated browser not provisioned"}, status=503))
    # The optional device hint is presentation-only; membership was verified above.
    device = request.query.get("device", "")
    port = select_port(uid, device, request.headers.get("User-Agent", ""))
    prune()
    sid = request.cookies.get(COOKIE)
    existing = sessions.get(sid)
    if existing and existing.uid == uid and existing.port == port:
        existing.token = token
        existing.expires = time.monotonic() + TTL
    else:
        if existing:
            sessions.pop(sid, None)
        if len(sessions) >= MAX_SESSIONS:
            return cors(request, web.json_response({"error": "Browser gateway busy"}, status=503))
        sid = secrets.token_urlsafe(32)
        sessions[sid] = Grant(uid, token, time.monotonic() + TTL, port)
    response = cors(request, web.json_response({"ok": True, "url": GATEWAY_ORIGIN + "/", "mode": "phone" if port == PHONE_PORT else "desktop"}))
    response.set_cookie(COOKIE, sid, secure=True, httponly=True, samesite="Strict", path="/", max_age=TTL)
    return response

async def revoke(request):
    if request.headers.get("Origin") not in APP_ORIGINS:
        raise web.HTTPForbidden()
    if request.method == "OPTIONS":
        return cors(request, web.Response(status=204))
    if request.headers.get("Origin") == PREVIEW_ORIGIN:
        grant = sessions.get(request.cookies.get(COOKIE))
        if grant and grant.uid != OWNER_UID:
            return cors(request, web.json_response({"error": "Owner preview only"}, status=403))
    sessions.pop(request.cookies.get(COOKIE), None)
    response = cors(request, web.Response(status=204))
    response.del_cookie(COOKIE, path="/", secure=True, httponly=True, samesite="Strict")
    return response

async def authorized(request):
    prune()
    sid = request.cookies.get(COOKIE)
    grant = sessions.get(sid)
    if not grant or not port_allowed(grant.uid, grant.port):
        return None, None
    if await verify(request.app["auth"], grant.token) != grant.uid or sessions.get(sid) is not grant:
        sessions.pop(sid, None)
        return None, None
    return sid, grant

def owner_frame_policy(policy, is_owner):
    """Extend only the known upstream frame-ancestors policy for the owner."""
    if not is_owner:
        return policy
    parts = policy.split(";")
    for index, part in enumerate(parts):
        if part.split() == ["frame-ancestors", "'self'", ORIGIN]:
            parts[index] = part.rstrip() + " " + PREVIEW_ORIGIN
    return ";".join(parts)


async def proxy(request):
    origin = request.headers.get("Origin")
    if origin and origin not in (*APP_ORIGINS, GATEWAY_ORIGIN):
        raise web.HTTPForbidden()
    sid, grant = await authorized(request)
    if not grant:
        raise web.HTTPUnauthorized(text="Open BLACKCELL Browser from the corporate OS.")
    if origin == PREVIEW_ORIGIN and grant.uid != OWNER_UID:
        raise web.HTTPForbidden()
    upstream = "https://127.0.0.1:" + str(grant.port) + request.rel_url.raw_path_qs
    client = request.app["proxy"]
    # Never forward the corporate bearer, gateway cookie, or identity headers.
    headers = {k: v for k, v in request.headers.items()
               if k.lower() in ("accept", "accept-language", "content-type", "range",
                                "if-modified-since", "if-none-match", "user-agent")}
    if request.headers.get("Upgrade", "").lower() == "websocket":
        if origin != GATEWAY_ORIGIN:
            raise web.HTTPForbidden()
        protocols = [p.strip() for p in request.headers.get("Sec-WebSocket-Protocol", "").split(",") if p.strip()]
        async with client.ws_connect(upstream, ssl=False, protocols=protocols,
                                     origin=("https://browser.blackcellcorp.com" if grant.port == 3191 else "https://browser-beta.blackcellcorp.com" if grant.port == 3192 else GATEWAY_ORIGIN), max_msg_size=16*1024*1024) as remote:
            ws = web.WebSocketResponse(protocols=[remote.protocol] if remote.protocol else [],
                                       max_msg_size=16*1024*1024, heartbeat=25)
            await ws.prepare(request)
            async def pipe(source, destination):
                async for msg in source:
                    if msg.type == WSMsgType.TEXT:
                        await destination.send_str(msg.data)
                    elif msg.type == WSMsgType.BINARY:
                        await destination.send_bytes(msg.data)
                    else:
                        break
            async def watch():
                while True:
                    await asyncio.sleep(15)
                    if (sessions.get(sid) is not grant or not port_allowed(grant.uid, grant.port) or grant.expires <= time.monotonic()
                            or await verify(request.app["auth"], grant.token) != grant.uid):
                        break
            tasks = [asyncio.create_task(pipe(ws, remote)), asyncio.create_task(pipe(remote, ws)),
                     asyncio.create_task(watch())]
            try:
                await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            finally:
                for t in tasks:
                    t.cancel()
                await asyncio.gather(*tasks, return_exceptions=True)
                await ws.close()
            return ws
    async with client.request(request.method, upstream, headers=headers, data=request.content,
                              ssl=False, allow_redirects=False) as remote:
        if 300 <= remote.status < 400 and remote.headers.get("Location"):
            # Never relay arbitrary redirects from a backend to the client.
            raise web.HTTPBadGateway(text="Unexpected browser backend redirect")
        response = web.StreamResponse(status=remote.status, headers={
            k: v for k, v in remote.headers.items() if k.lower() in (
                "content-type", "content-encoding", "content-length", "content-range", "accept-ranges",
                "last-modified", "etag", "x-content-type-options")})
        response.headers["Cache-Control"] = "no-store"
        is_owner = grant.uid == OWNER_UID
        for policy in remote.headers.getall("Content-Security-Policy", []):
            response.headers.add("Content-Security-Policy", owner_frame_policy(policy, is_owner))
        frame_origins = APP_ORIGINS if is_owner else (ORIGIN,)
        response.headers.add("Content-Security-Policy", "frame-ancestors 'self' " + " ".join(frame_origins))
        await response.prepare(request)
        async for chunk in remote.content.iter_chunked(65536):
            await response.write(chunk)
        await response.write_eof()
        return response

async def clients(app):
    async with ClientSession(timeout=ClientTimeout(total=8), trust_env=False) as auth, \
            ClientSession(timeout=ClientTimeout(total=None, sock_connect=8),
                          auto_decompress=False, trust_env=False) as upstream:
        app["auth"], app["proxy"] = auth, upstream
        yield

def build_app():
    app = web.Application(client_max_size=2*1024*1024)
    app.cleanup_ctx.append(clients)
    for method in ("POST", "OPTIONS"):
        app.router.add_route(method, "/_bc/session", open_session)
        app.router.add_route(method, "/_bc/close", revoke)
    app.router.add_route("*", "/{tail:.*}", proxy)
    return app

if __name__ == "__main__":
    web.run_app(build_app(), host="127.0.0.1", port=3189, access_log=None)

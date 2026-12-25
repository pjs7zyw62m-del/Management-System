# OMEGA / LEVEL 07 — production readiness
Status: NOT ARMED. This branch does not activate, deploy, or claim containment.
Scope: BLACKCELL corporate web, API, messaging, media, browser services and background workers. Preserve resident/concierge essential operations unless the owner explicitly includes them after review.

## 1. Observe the Hostinger VPS
Run from the authenticated Hostinger console, with existing administrator access. Download preflight.sh from the reviewed branch or immutable commit, inspect it, then run `bash preflight.sh`. It performs GET health probes, service status, Nginx syntax and aggregate Docker counts. It does not expose configuration or credentials, restart services, or change traffic. A PASS only means the particular observation succeeded. Do not paste secrets, full docker inspect, nginx -T, environment variables or raw logs into chat.

Privately inventory actual Cloudflare DNS/tunnel ingress, origins, direct-origin firewall, Nginx sites, Docker networks and published ports, API gateway routes, realtime/WebSocket routes, mail and push integrations, workers, cron, browser proxy, all Bunny zones and signed-token lifetimes. Record sanitized route labels, control owner and test results. Confirm which residential services share infrastructure.

## 2. Recovery before enforcement
* Verify independent Hostinger console access and an offline recovery credential with MFA, stored outside BLACKCELL and not dependent on normal site login, database, CDN or messaging.
* Keep a separate restricted management path to restore service; do not expose a public bypass or put recovery credentials in Git.
* Capture current route policies, database policy versions, CDN configuration, service state and encrypted backup; prove restore on an isolated instance. Retain protected incident logs and recovery material.
* Test console recovery with the application unavailable on staging. Never interrupt the actual management connection or SSH/firewall policy merely to test.
* Ensure restored services do not accept previously revoked or stale application sessions; require fresh authentication.

## 3. Controller contract (implementation pending topology verification)
Use one durable, server-owned source of truth with authenticated, idempotent transitions and append-only audit events. Persist across restart and deployment. No browser storage, client claim, query parameter, UI animation or cached value can authorize changes.
States: NOT_ARMED, READY, LOCKING, LOCKED, DEGRADED_LOCKDOWN, RESTORING. Readiness is computed from fresh trusted evidence. READY does not mean LOCKED. A failed containment check must report DEGRADED_LOCKDOWN, never successful containment. No automatic unlock or time-based restoration.
Require owner identity verified server-side, Level 7 and owner role, recent step-up MFA/reauthentication, CSRF protection, replay-resistant short-lived challenges, and explicit confirmation specific to activation or restoration. Deny other callers, including ordinary Level 7 users without owner role. An independent console recovery path must exist before enabling activation. Record actor ID, operation ID, timestamp, state transition, per-control outcomes and reason; never log secrets or raw content.
State unavailable or stale during an armed incident must not silently reopen ordinary access. Preserve independently authenticated management and recovery. Define tested policy for normal-operation outages before rollout. Require explicit owner approval separately for production enablement and for any actual activation.

## 4. Enforcement adapters and proof
* Cloudflare/Nginx: serve static warning for ordinary browser requests; deny ordinary API routes with 503 and no-store, not a deceptive HTML success. Gate direct origin and every alternate hostname. Independently verify permitted management route. Prevent cached application response bypass.
* Auth/API: deny ordinary sign-in, refresh, REST/RPC, edge functions, storage, uploads and browser-proxy access. Revoke supported sessions and grants; never rely only on browser logout. Service credentials remain protected.
* Database/realtime: gate ordinary application paths, close existing sockets and verify old access tokens cannot reconnect. Do not indiscriminately stop PostgreSQL or delete data. Keep protected backup/recovery access.
* Communications/background tasks: stop new ordinary sends, disconnect active streams, and pause relevant queue consumers, scheduled jobs and external notifications without dropping queued work. Preserve incident evidence.
* Bunny: deny existing and future ordinary media access, including still-valid signed URLs, cached responses and alternate pull-zone/origin paths. Token issuance alone is not sufficient. Use zone-specific reversible policies, verify against a staging zone first, never rotate production credentials blindly. Previously downloaded copies cannot be recalled.
* Essential operations: explicitly review shared concierge/emergency routes and avoid unintended service denial.
* Warning: use existing _includes/blackcell-omega-public-warning.html; distinguish rehearsal from actual server enforcement. Do not claim all communications are suspended while an adapter is unverified.

## 5. Isolated acceptance gate
Record timestamp, tested revision/environment, expected/actual outcome and evidence for each item; no self-attested PASS from a UI toggle.
- Recovery with ordinary app down; encrypted backup restore; configuration rollback.
- Non-owner, stale challenge, replay, CSRF, unauthenticated and concurrent activation/restoration attempts rejected.
- Active users on desktop/tablet/phone, new login, old access token, API direct and alternate hostnames, storage upload/download, range request, previously signed CDN URL, cached content and existing/reconnecting WebSocket tested.
- Ordinary communication and background job paused safely; incident logs and data preserved.
- Restart while locked, adapter timeout, partial failure, rollback failure, controller unavailable, and repeated command tested without silent reopening.
- Explicit owner recovery/restore; check ordinary functionality after restore and require fresh sessions.
- Review shared essential services and verify unaffected services still function.

Only after isolated evidence and production configuration review: deploy inactive controller and adapters, verify non-mutating health and recovery, then request separate owner authorization to arm. Activation is a different operation, not part of this readiness branch. If any required proof fails or is missing, keep the activation button unavailable.

## Current source evidence
- corporate-workspace-security.js: deliberate NOT ARMED readiness-only panel.
- blackcell-omega-rehearsal.js: visual rehearsal only.
- _includes/blackcell-omega-public-warning.html: static warning, not enforcement.
- Preflight is deliberately non-mutating and cannot certify isolation. Actual live configuration and independent recovery are not yet verified.

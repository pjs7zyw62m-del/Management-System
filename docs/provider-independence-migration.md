# BLACKCELL provider independence — migration gates

Status: staging only; production is not changed. This branch contains no credentials or account records.

## Target architecture
- Independent identity and session service, using server-side credential verification and explicit revocation. Preserve existing corporate IDs, access scope, owner/employee roles and clearance. Do not trust browser-supplied role or identity.
- PostgreSQL-compatible private application database to preserve transactions, constraints and stored business logic during transition. Railway is a candidate; no new service or paid plan is authorized by this document.
- Cloudflare Workers for the public gateway and D1 for suitable existing independent services. Do not treat PostgreSQL dumps as D1-compatible.
- Existing private Bunny media remains in place; migrate metadata and authorization without re-uploading files unnecessarily.
- Independent realtime service for messaging, presence, REDLINE timers and call signaling.

## Phase 1: recover identity without bypassing security
Existing cloudflare-corporate-auth-worker.js is a diagnostic comparison only: it calls Supabase Auth and membership REST and always returns access_granted:false. Existing corp-auth.js directly depends on Supabase. Do not switch production to the diagnostic Worker or accept old JWTs without independent verification.
1. Obtain encrypted, access-controlled database and storage backups outside Git; verify a restore in an isolated environment. Export auth identities through a secure server-side transfer only; never put password hashes, tokens, emails, private messages or media in source control.
2. Establish the replacement identity service with a vetted credential/auth library. Preserve UUID mapping and verify supported hash migration, or use independently verified account recovery. No plaintext password migration. Enforce rate limits, secure session cookies, revocation and MFA/recovery where required.
3. Verify owner, employees, ledger-only accounts and disabled/unapproved accounts; check logout, session expiry and privilege changes. Verify authentication and membership source without calls to Supabase.
4. Pilot on isolated hostname; no DNS or production auth changes until approved and verified. Keep maintenance mode for unreplaced application APIs; identity success alone is not full OS recovery.

## Phase 2: data and API
Inventory public tables/views/functions/triggers/RLS and non-public auth/storage dependencies. Preserve UUIDs, timestamps, relationships, private object mappings, and financial balances. Restore to a private PostgreSQL target; review Supabase-specific extensions, auth.uid(), auth.jwt(), storage and realtime references, definer functions, grants and policies. Implement explicit API authorization and test cross-account isolation. Compare exact row counts, constraints and financial reconciliation. Retain audit records and immutable payment history.

## Phase 3: application cutovers
- Corporate login, QR login, verified sessions, app catalog and workspace preferences.
- REDLINE (rooms, messages, timers, pricing, earnings, payments, consent, presence); verify atomic and idempotent writes.
- iMessage (messages, attachments, reactions, blocking, read receipts, group membership, calling signaling).
- Private drive, Photos and Uniform Dominion: secure catalog, thumbnails, upload, streaming, download, move and delete; confirm no Supabase calls from media gateway.
- Calendar, competitions, profiles, settings, administration, residential community, Nexus, AI services and all scheduled jobs.
- Reconcile existing D1 copies with source before using them. Do not assume old copies are complete.

## Production gates
Encrypted backup + successful restore; identity verification; exact data reconciliation; authorization negative tests; app smoke tests; independent realtime; no legacy network requests; rollback rehearsal; monitored cutover with agreed maintenance/write freeze. Disable old writes only after reconciliation; do not delete the legacy project until backups and independence are verified and the owner explicitly approves decommissioning. No automatic production deployment from this branch.

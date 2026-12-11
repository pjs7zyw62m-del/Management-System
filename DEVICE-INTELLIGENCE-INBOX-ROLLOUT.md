# Device Intelligence inbox — future release only
Do not merge or install while a current diagnostic run is in progress. Main and the existing app URL remain unchanged. Manual JSON export remains available.
## Staged features
- Consent-confirmed submission using the existing corporate login, including approved ledger-only members.
- Database assigns the authenticated user ID. Row-level security permits active members to insert/read their own reports and only active owners to review/delete any report.
- Per-account daily quota (10), duplicate IDs, capped payload, local retry/export.
- Owner inbox linked from both Administration pages, report history, unread count refreshed every 30 seconds while visible, metrics and JSON export. No push notification or automatic compatibility fix yet.
- The report remains client-supplied diagnostics, not authoritative evidence. Browser remote frame internals remain uninstrumented.
## Before release
1. On a separate self-hosted staging copy only, check the actual corporate membership schema, RLS policies and auth.uid() behavior. Apply device-diagnostics-report-inbox-install.sql once in a transaction. Never use the hosted legacy database.
2. Exercise signed-out, inactive, active ledger-only, active regular employee A and B, and owner accounts. Verify anonymous denial; A cannot spoof B's ID or read B's report, cannot update/delete or change ownership; revoked members cannot access; owner reads and marks reviewed/deletes. Check duplicate handling, oversize rejection, quota and concurrent requests. Run database security advisors if available. Confirm no private content in legitimate report payloads.
3. Test the standalone and site-wide paths with Android and iOS; interrupted network, no session, cancel consent, retry, legacy local JSON export and site reports after navigating. Test unread inbox and export with owner account. Verify old app remains usable with cached assets. Confirm storage/payload limits and implement an agreed retention schedule before broader rollout.
4. Only after the current employee's test is complete and staging passes: review branch diff, deploy database first, merge web code and bump site release/build manifest. Verify production with two authorized test accounts. Do not auto-enable recording or upload without user consent.
5. Rollback web release if needed. Preserve submitted reports and existing diagnostics until a reviewed retention/deletion decision. No changes to REDLINE timers, Browser gateway or production database were made in this development branch.

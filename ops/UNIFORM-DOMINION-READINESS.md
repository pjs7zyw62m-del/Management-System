# Uniform Dominion — Phase 1 release gate

Do not treat a successful source commit or browser render as a successful production release. Complete these checks on the private VPS and using authorized test accounts before starting Phase 2.

## Baseline
1. Verify the deployed site revision against the intended GitHub revision using the site's actual deployment mechanism. A staging Worker is not evidence of a VPS deployment.
2. From a trusted checkout of the committed repository on the VPS, run `bash ops/verify-dominion-server.sh`. The script is read-only and prints no account or message content. A missing table requires the corresponding reviewed schema installation, not an automatic reset.
3. If required, apply `ops/dominion-dossier-v2.sql` and/or `ops/dominion-tactical-messaging.sql` to the private database using an authorized administrator after a backup. Do not target the inactive hosted projects. Re-run the readiness diagnostic.
4. Confirm the VOSTEK service is healthy. A health endpoint is not a recognition accuracy test.

## Authenticated acceptance tests
- Owner: open the native dossier; save a harmless temporary biography change, reload on a second device, verify persistence, and restore the original value.
- Authorized member: repeat using their own account; verify that the owner's dossier records cannot be accessed or changed by the member.
- Level 0 / ledger-only account: verify denial of Dominion and communications access. Use test accounts, not modified live clearance levels.
- Tactical Messaging: enroll two authorized test members; send a clearly labeled test message in each direction, verify read receipts, and ensure the messages do not appear in iMessage. Verify a third authorized test account cannot read either direct conversation.
- Verify shared channel access as designed; verify blocking prevents new direct messages. Check that sign-out removes visible private data.
- Archive: upload a small authorized test image and video, view both on another device, and verify original media and metadata. Test a representative larger file separately. Remove only the test artifacts when finished.
- Confirm UI on desktop, tablet and phone; verify responsive profile and messenger layout, keyboard focus and scrolling.
- Verify encrypted backups for PostgreSQL, VOSTEK state and original media/metadata; restore a recent backup into an isolated environment and compare record counts and representative checksums. Never restore a test backup over production.
- Check existing historical War Room records remain readable and retained.

## Release evidence
Record date, tested revision, device classes, anonymized test account roles, pass/fail results, backup age and isolated restore result. Never include passwords, tokens, private messages or original media in diagnostic reports.

## Development sequence
1. Server stability and verification (this gate).
2. VOSTEK recognition and validation, measured against verified held-out references.
3. Archive collaboration and permission-checked media sharing.
4. Archivist progression based on verified contributions, separate from corporate clearance.
5. Military Knowledge Foundation.
6. War Room historical coverage and preservation.

The readiness script checks named policies, RLS and baseline grants; it is not a complete database security audit. The actual authenticated negative tests and restore drill are mandatory before declaring the foundation ready.

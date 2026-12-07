# REDLINE Edge Timer — installation and verification
This commit adds an optional, shared room timer. It does not modify the paid photo timer, earnings, fees, or existing room-exit controls.

## Deploy
The authenticated RPC and private tables were installed on the verified REDLINE database on 2026-12-07 via migration redline_edge_timer_custom_duration. The SQL file records the installation; do not re-run it on a live database as an upgrade. The longer starting-duration limit was installed via migration redline_edge_timer_longer_custom_duration. Initial permission assertions passed. Device and authorized two-participant integration checks remain required.

## Behavior
- Either participant may invite the other to start with a custom base of 1 second to 120 minutes. The Start Edge Timer button requests confirmation inside the existing room, without inviting anyone to a new room. Start requires the other participant's acceptance. Either can end at any remaining duration. No financial consequences. A fresh start requires new agreement.
- Each persisted photo submission (including a real resubmission) adds 30 seconds. A 4-star rating adds 15, a 5-star rating adds 30 total per submission. Each recorded trigger hit adds 30. Manual +30/+60/+300 second requests require the other participant's acceptance.
- Paid photo viewing pauses the countdown and adds only actual elapsed viewing time within the existing heartbeat lease, without counting twice on stop. Events before consent are excluded. At zero the timer stays at zero until new time is added or participants end it.
- No browser-supplied credits. Polling uses server timestamps; display interpolates for a maximum of 8 seconds. If synchronization fails, the display does not assert a current server countdown. Local withdrawal remains available.
- Rating awards are observed from the current persisted rating; rapid edits or deleted records before the next sync may not be captured. No retroactive deduction from a recorded award. This is an initial implementation, not a permanent audit ledger.

## Tests before rollout
1. Run node tests/redline-edge-timer.test.mjs. Verify SQL installation on a non-production copy of the current schema.
2. Confirm unrelated, anonymous and unverified accounts cannot read or mutate a room's Edge Timer. Verify direct private table access is denied.
3. Use two authorized test accounts: invite, decline, accept, verify clocks match; approve one manual request once and reject duplicate or self-approval; test both participants can end even while time remains.
4. Submit a photo, assign 4 stars then 5, record a trigger hit, and run/stop an existing photo timer. Confirm 30+15+15+30+elapsed seconds and no duplicate awards after refresh, tab changes or reconnect. Test archive and room reset isolation, lease expiry, no negative countdown and existing payment totals unchanged.
5. Check Android sender and landscape/portrait receiver tablet. Ensure the chat composer and photo viewer remain accessible. Live device and database verification are required before calling the feature production-ready.

## Explicit BUST gift
Receiver-only `BUST · Gift $5.00 & end` records a single 500-cent voluntary bonus on an active agreed run and ends it. No sender confirmation. Normal stop, expiration, disconnection and cancellation do not award any bonus. Existing room payment allocation includes this bonus; chat and Earnings read server history. No external payment is initiated. Verify two-account integration, duplicate requests, free stop, archive, and actual payment allocation before relying on the feature.

# BLACKCELL PIN — feature branch / staging only

Based on Build 275 (d54a0553). This is a partial implementation, not an enabled application.
The existing REDLINE app, production build marker, database and media gateway are unchanged.

## Architecture
- Boards are two-person, invitation-accepted collections independent of any room ID.
- The staging SQL uses a non-exposed schema and service-only access. No public reads, writes, encryption keys or Bunny URLs.
- The gateway must verify the real JWT and current corporate security status on every request, derive the actor from the session, and authorize both membership and asset access. Level 0 must have board-scoped access without general Photos access.
- Retain one durable encrypted original per asset. A pin must retain that original even after personal-library removal, REDLINE room deletion, or cleanup. Do not enable pins until existing Bunny deletion and reference counting are integrated. This branch intentionally does not change those deletion paths.
- REDLINE delivery must use server-authorized board assets, validate active room, peer pair, sender role and pause flag, and preserve the existing pending-price entry workflow. Persist a delivery receipt only once the entry exists. Retry ambiguous responses with the original request ID; no duplicate charges or entries. Never automatically start a paid timer or bypass receiver settings.

## Workspace adapter contract (not yet implemented)
boards() returns authorized board summaries {id,title,status,incoming}.
invite({peerId,title}) and respond(boardId,accept) require verified participants.
pins(boardId,{filter,cursor,limit}) returns {items:[{id,name,sent,favorite}],nextCursor}; paginate by created_at and id.
thumbnail(boardId,pinId) returns an authenticated, bounded image Blob, no public URLs.
chooseAndAdd(boardId) imports existing authorized assets or uploads privately; deduplicates and verifies durable retention.
favorite(boardId,pinId,value) is member-scoped.
send(boardId,pinId,{requestId}) returns {status:'sent',entryId} or {status:'room_required'}; no optimistic delivery.
onOpenRedline(boardId) resolves the same participant pair; create/reactivate a room through existing permission and consent flows.

## Release gates
1. Validate SQL on isolated self-hosted PostgreSQL; do not apply to hosted Supabase.
2. Implement gateway, authenticated participant picker (replace temporary ID prompt), member revocation, storage retention and durable delivery idempotency; connect UI.
3. Mount workspace from REDLINE and standalone OS; keep Level 0 restricted. Add invitation notifications and per-photo price/rating history.
4. Test accepted invitation across devices, rejection, unauthorized third party, revoked/expired membership, room deletion/recreation, deleting personal photo while a pin remains, duplicate upload, retry after interrupted delivery, sender pause, receiver price/rating/timers, and Android 11 thumbnail memory and latency.
5. Confirm no existing media app or REDLINE regression before publication; update build marker only after release gates pass.

Current UI supports an injected API adapter; no fake data or local storage fallback. Neither database nor gateway has been deployed or runtime-tested.

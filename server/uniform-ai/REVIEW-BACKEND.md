# BLACKCELL CORPORATION — Uniform Intelligence backend review

Staging reference implementation, not a drop-in production replacement. The supplied source ended partway through `/api/telemetry`; unseen API routes and the Jinja2 template were not available. The reference backend is committed on the development branch; no Hostinger, Bunny or live database modifications were made.

## Design

- Separate API and single Linux worker process with an exclusive worker lock.
- Owner-scoped SQLite queue with persistent job state and duplicate protection for each media ID/crop hash.
- Bounded request and image decoding. The queue stores only submitted, human-reviewed non-explicit uniform-only crops and deletes the queued crop when the job completes or fails. Original archive files remain in the existing private vault.
- Results are review-only. Similarity is not calibrated confidence. No person identification, weapons analysis, live threat scoring, automatic archive moves or model downloads.
- Authenticated results, review decisions, queue counts, purge and CSV. No public static media routes.

## Integration assumptions

Requires Python 3.10+, FastAPI, Uvicorn and Pillow. Tests additionally use HTTPX. The staged BLACKCELL Uniform Intelligence Core V1 `engine.py` and `service.py` from draft PR #317 must be available on the Python import path. The API uses its `Auth().owner` verification; the worker uses its `Store` and classifier. The Core is in the same development directory but is not deployed or validated against the real VPS. A compatible trained model must exist for each owner. The prototype does not implement a model promotion registry; establish that before production. Do not expose an unauthenticated substitute for Auth.

Review and pin dependency versions and hashes for the actual target environment before installation. Test locally using `python -m unittest -v test_app.py` with the dependencies above. Tests use synthetic images and mock authorization/predictions; they do not measure uniform accuracy.

## Staging deployment design (not performed)

Set `BLACKCELL_REVIEW_DATA` to a new, private persistent directory, and `UNIFORM_AI_DATA` to the staged Core data path. Supply the existing private-stack server authentication settings securely for the API process only. Start `python app.py api` and `python app.py worker` as separate restricted service accounts/processes with a shared private review data directory, using appropriate access permissions. The API binds to loopback port 8766. Review reverse proxy limits, auth, TLS, route mapping, rate limits, disk quota, CPU/memory limits, backups, encryption at rest, dependency security and worker supervision. Do not expose the worker or database publicly.

The API accepts `POST /api/jobs/{media_id}` with a JPEG/PNG/WebP crop (max 2 MiB) and header `X-Uniform-Only: verified-non-explicit`, in addition to the valid owner bearer token. The header is an attestation, not an image content check. The opaque ID is not a verified Bunny object lookup: validate archive ownership and provenance in the actual integration. The current implementation does not retrieve or upload originals or automatically crop uniforms. Use a deliberately reviewed crop, not an uncropped image of a person. Jobs are bounded to 5,000 and 256 MiB of pending crop bytes; disk-level quotas and SQLite WAL monitoring remain necessary. Completed/failed jobs can be purged, and failed jobs can be resubmitted after purge. The worker requeues interrupted running jobs on restart, not arbitrary failed jobs. CSV exports are paginated reads, not transactional snapshots. Job-level records do not provide a multi-batch grouping ID yet.

Before production: integrate the existing frontend, test real Level 7 authorization and Bunny ownership, add validated model promotion and rollback, real VPS telemetry and UI status, reference-library migration, durability and load tests, backups and restore, retention and access review, and independent accuracy evaluation. No neural model or automatic segmentation is implemented in this backend.

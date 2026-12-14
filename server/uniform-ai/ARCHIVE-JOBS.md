# VOSTEK archive inventory worker (phase 1)

This is a bounded, owner-only server job queue using the existing private Uniform AI SQLite database and persistent /data volume. It checks the submitted catalog's recorded hashes and byte sizes only. It does not fetch, decode, verify actual file content, classify people, or move/delete originals. Reported duplicate hashes are candidates, not verified duplicate content.

A single worker processes up to 5,000 catalog entries per job; the server accepts at most three active jobs per owner. Submission with the same ID and manifest is idempotent. Completed/failed records and state-change events are retained. Interrupted jobs restart from their immutable manifest after service restart. API list returns the latest 20 records; older records remain in SQLite.

Deployment: review and back up the existing /data volume and database, build the image using the existing Dockerfile, run both test_engine.py and test_archive_jobs.py in an isolated container, preserve the existing Compose project, volume, private auth and loopback-only binding. Verify anonymous requests still fail, and authenticated status reports archiveInventoryJobs=true. No additional model weights or resource changes are required. Do not replace or initialize the existing database. Rollback to the previous image keeps additive database tables intact.

The queue is not yet a media decoding or AI inference service. Server resource capacity and backup retention need live verification before any expansion.

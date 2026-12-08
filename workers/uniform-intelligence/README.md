# BLACKCELL Uniform Intelligence — isolated Cloudflare pilot

This directory is a development-only foundation. It does not replace the production media gateway, corporate authentication, or browser training center. No paid processing is enabled. The private Worker is not deployed; configuration contains placeholders.

## Implemented
- D1 registry for 249 countries and territories, eight service categories, verified references and metadata review jobs.
- Authenticated server-to-server API (service secret of at least 32 characters). Never put that secret in browser code. No CORS, public route, or media URL retrieval.
- Queue consumer for approved non-explicit metadata-only jobs. IDs are idempotent; results remain review-only; originals are never moved.
- Pilot target of at most 100 submissions per UTC day (a soft guard, not an atomic concurrency or Cloudflare billing limit).
- No inference model calls, no Vectorize writes, and no private media transfer.

## Deployment gates
1. Create separate staging D1 database and queues, including a dead-letter queue, in the existing Cloudflare account. Verify plan and free allowances.
2. Fill the local configuration placeholders, apply the D1 migration to the new database only, and configure ADMIN_SERVICE_TOKEN as a Worker secret. Do not add a public route; use an authenticated internal service binding for the pilot. Never put secrets in Git.
3. Test unauthorized access, counts, duplicate submission, queue failure and review-only behavior with synthetic descriptive metadata. Validate queue dead-letter and recovery handling.
4. Add verified owner authorization through an internal gateway before connecting the UI. Do not grant browser access to this service token.
5. Evaluate Workers AI multimodal embeddings on a small corpus of approved, non-explicit uniform-only crops. Confirm model entitlement, retention and pricing; use strict account-side free-plan limits and atomic per-job cost reservation before turning on inference. No paid upgrade without owner approval.
6. Add Vectorize with model-specific dimensions and versioning, verified reference provenance, and holdout accuracy validation.
7. Add server-side video frame extraction in an isolated processor only after cost and privacy review. No full-video downloads by ordinary Workers. Then replace browser inference controls with lightweight job status and review.

The schema and code are not evidence that any Cloudflare resource exists yet. No deployment credentials are present in the repository.

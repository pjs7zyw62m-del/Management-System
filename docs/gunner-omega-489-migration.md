# Gunner OMEGA 4.8.9 — local gateway integration candidate

This is a **frontend and compatibility edge-function candidate**, not a replacement for the deployed OMEGA 4.8.8 gateway image or a new foundation model. The existing local API at `https://api.blackcellcorp.com/gunner-local/v1` is the sole inference destination. The compatibility route preserves the existing browser contract, verified owner access and private archive, while translating start/status/list to the local API. The old bridge job ID column stays intact as an archive identifier; historical remote jobs are never replayed.

## Deployment gates

- Verify the exact live frontend files and resolve any merge conflict markers without replacing newer features with stale repository copies.
- Confirm the corporate Supabase client resolves to the self-hosted stack; deploy the reviewed compatibility function there, not to a retired hosted service. Verify owner access, provider, and a start/status/list round trip. Never retry an unconfirmed start automatically.
- Test Military Library, journal, collection context, executive briefing, and all entrypoints. Refresh or cache-bust their parent modules.
- Preserve the OMEGA 4.8.8 production gateway/image, DB, model inventory and network boundaries. The legacy installer and runtime in this repository are **not** the current certified production source; do not run or redeploy them. Import and validate the verified production source snapshot separately before replacing these older files.
- Retire any externally hosted legacy inference service independently after checking for remaining clients. Preserve historical archives and rollback evidence. This commit does not call or disable external services.

## Validation

Run `node --test tests/gunner-journal.test.mjs tests/gunner-vostek-briefing.test.mjs tests/gunner-local-migration.test.mjs`, then the full repository suite. The local migration tests simulate the edge handler, session checks and gateway contract; they do not establish live connectivity or production rollout.

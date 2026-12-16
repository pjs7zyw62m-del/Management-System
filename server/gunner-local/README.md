# Gunner local AI pilot — staged, not yet deployed

This is an additional, isolated candidate runtime, **not a migration or replacement of original Gunner**. The existing Dolphin 3.0/RunPod bridge, private journal and chat tables are untouched. A local Dolphin 3.0 8B model is in the same model family, not evidence that it reproduces the exact remote checkpoint, system prompt or behavior. The pilot persona is a candidate and must be approved against existing Gunner.

## Components

- Ollama with dolphin3:8b-llama3.1-q4_K_M (4.9 GB model download) and nomic-embed-text:v1.5.
- Mem0 OSS 2.2.1: local Ollama extraction and embedding, local persisted Qdrant vectors and SQLite memory history. No default OpenAI configuration.
- Single worker and private SQLite chat/job history. Every request passes the existing Level 7 owner and pass verification; every history lookup is owner-scoped. Model receives current allowlisted VOSTEK statistics and bounded prior dialogue, not raw media or bearer tokens.
- Website: Uniform Dominion → VOSTEK Intelligence → Gunner Local AI Pilot. This is a separate candidate interface. It stays unavailable until the VPS and reverse proxy are explicitly configured.
- Memory extraction is opt-in per question. Mem0 may extract, update or discard facts from the opted-in user message; extraction completion is not proof a fact was added. Current stats and model output are not automatically fed into Mem0. All pilot dialogue is stored independently of the checkbox. Model weights are not retrained.
- No tool calling, shell access, automatic server changes, paid API fallback or automatic daily model calls.

## Guarded installation

On the VPS, from an authenticated checkout of the reviewed release, run `python3 server/gunner-local/install-pilot.py` as root. It requires at least 12 GiB available RAM, four logical CPUs and 30 GiB free disk. It builds and tests only the isolated pilot, checks the reviewed Dolphin model ID, runs real synthetic inference and Mem0 tests, samples host available RAM, and checks anonymous denial. Failure stops the pilot without deleting its volumes. No proxy route or original Gunner settings are changed. The pilot remains loopback-only until authenticated website access is separately configured.

## Deployment gates

Do not run against production until staging acceptance passes. Use a clean revision checkout, a reviewed immutable Ollama image digest, and verify/pin transitive Python dependencies and model digests before promotion. Review the candidate system prompt with the owner; the original private journal/history is NOT imported by this release. If importing later, use explicit owner-reviewed excerpts with provenance, never unbounded chat logs or secrets.

1. Check RAM, CPU count, disk and existing load. Initial ceilings: Ollama 8 GiB / 3 CPUs; gateway 1.5 GiB / 1 CPU. The original CPU allocation is preserved. One request at a time, 3072-token context, 30-second idle unload, and a 3 GiB host-memory guard before inference. These are upper bounds, not benchmark results. Measure model latency, peak resident memory, memory extraction and production responsiveness before accepting limits. No GPU is assumed.
2. Identify the existing private network containing supabase-envoy and set GUNNER_AUTH_NETWORK accordingly. Set GUNNER_OLLAMA_IMAGE to a reviewed digest (not latest). The existing private uniform-ai.env is read by the gateway only, never Ollama.
3. Build the gateway and run its offline test suite with network disabled before starting the service. From this folder: docker compose build gunner; docker compose run --rm --no-deps gunner python -m unittest -v test_runtime.py. The latter only runs mock tests; it does not establish real model compatibility.
4. Provision model files in the Compose model volume with a temporary Ollama container on a download-capable network, no host port, no auth secrets; pull the two named model tags, record the actual model digests and remove the temporary container. Do not open the model port to the network. The steady-state inference network is internal; cloud inference is disabled.
5. Start the isolated Compose project with the preloaded volume. Confirm only the loopback gateway 8789 is bound and no Ollama port is published. Validate memory dependency import and actual retrieval/extraction using synthetic facts for two test owner scopes, including restart persistence and failure handling.
6. Verify existing Auth owner rejection, non-owner denial, revoked pass, malformed input, origin checks, and bounded queues. Use owner test credentials only in the approved private terminal or website. No model API or memory API should be exposed.
7. Only after verification, configure the existing authenticated API reverse proxy to forward the exact /gunner-local/v1 path to http://127.0.0.1:8789/gunner-local/v1 with POST/OPTIONS, no caching, a body limit of 8 KiB and a suitable request timeout. Do not add a wildcard proxy route. Validate proxy configuration before reload; retain prior config for rollback.
8. Test the website with current and previous VOSTEK metrics, missing evidence, character fidelity, and remembered facts after closing/reopening on another device. Benchmark against original Gunner. Do not switch the default until explicit owner acceptance.

## Storage and recovery

The model volume and memory volume are separate from VOSTEK and the existing Supabase database. The memory volume contains /data/gunner.sqlite3 plus /data/mem0/vectors and history.db. Treat it as sensitive. Stop the pilot before making a consistent encrypted backup; restore to an isolated test volume and verify. No automated backup or memory management UI is included. Use an owner-approved offline procedure to inspect/delete specific Mem0 memories and corresponding retained transcripts; deleting only a vector does not delete chat history. Do not delete the production Gunner journal or VOSTEK databases. Rollback: remove only the new proxy route and stop this Compose project without -v; original Gunner remains available.

## Upstream references

- https://docs.ollama.com/api/chat
- https://docs.ollama.com/docker
- https://ollama.com/library/dolphin3
- https://github.com/mem0ai/mem0/blob/main/docs/cookbooks/companions/local-companion-ollama.mdx

The gateway is a pilot, not a confirmed installed service. No live inference, memory extraction, persona migration or backup restore has been verified.

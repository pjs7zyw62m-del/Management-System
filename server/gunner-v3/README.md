# GUNNER V3 — cognitive intelligence candidate (not deployed)

## Audit, 2026-12-19

Audited GitHub repository `pjs7zyw62m-del/Management-System`, main revision
`64979568ee9bec0fa7ad57817448ef4e46226f84`. The Developer Control Center
connection authenticated but did not verify the repository/deployment (404,
deployment unconfigured, repository overview rejected). The actual VPS state,
model digest, CPU allocation, deployed runtime and OMEGA status were therefore
**not independently verified**. Do not treat audited repository files as proof
of the installed version.

Existing code reviewed: gunner-local runtime, benchmark, compose, persona,
learning, Jobs worker, web research, browser adapter and deployment scripts.
The runtime calls the existing Auth.owner boundary for every POST, scopes jobs
and learning by verified owner, uses explicit access rules for research, queues
one owner job at a time, and has a host RAM guard. Its source selects
dolphin3:8b-llama3.1-q4_K_M. The repository's initial pilot compose ceilings
are not necessarily what production currently uses. **Do not reinstall it.**
Existing permanent learning and Mem0 are present; V3 supplements, not replaces
them. Existing benchmark datasets, results, permissions and OMEGA/GENESIS
configuration are untouched. No model merges/weight changes, CPU reduction,
compose edits, production schema migrations, ports, proxy changes or promotion.

## Implemented

* Explicit reasoning router for bounded exact rational calculations, reviewed
  memory recall, evidence retrieval and an optional clearly unverified
  conversational draft via the current gateway. It abstains when a route lacks
  inputs. No arbitrary code evaluation, automatic tool calling or claim that
  model output is verified. The draft does NOT automatically inject retrieved
  memory or research text into the tool-capable gateway; references are returned
  separately. This avoids untrusted content driving actions.
* Durable SQLite memory proposals with provenance, explicit approval/archive,
  ranked relevant recall, private permissions and restart persistence. This is
  a separate single-operator store, not a replacement or automatic import of
  production user memory. Archived records remain for audit.
* Research queue with explicitly approved exact public URLs, due times, a single
  active job, source-level failure handling, bounded source count and captured
  excerpts, gateway job IDs, retrieval timestamps and hashes. Its only live
  adapter is the existing owner gateway, not direct networking to public sites.
  Existing gateway checks and delegation apply. Redirected results and
  nonverified operations cannot enter the evidence store. An operator invokes
  the due worker; no unattended token storage, persistent scheduler, search
  discovery or model-driven research is installed. Failed/interrupted jobs
  require a fresh reviewed task; there is no automatic retry.
* Executive decision matrix with operator-supplied criteria, weights, option
  scores and evidence IDs. Missing evidence or tied scores flag uncertainty.
  Scores are judgments, not verified predictions; no decision execution.
* Controlled learning: pending proposals cannot enter recall until approved;
  no automatic training, fine-tuning, self-modification or policy changes.
  Hash-linked event log detects changes within the chain, but is not
  cryptographically signed, append-only at the OS level or protected from
  deletion by the OS operator. SQLite online backup to a new private file.
* No web API at all. Trust is restricted to the designated VPS operator's
  private Unix account. Do not expose the CLI through a web handler or grant
  other users access. An existing verified Level 7 session is necessary for
  live gateway operations; no new identity or clearance grants.

## Local verification

On Python 3, `python3 -m unittest -v test_core.py`: **23/23 passed**.
On unchanged audited gunner-local, `python3 -m unittest -q test_runtime.py`:
**55/55 passed**. These are synthetic/offline tests. Gateway/network responses
are mocked. They do not measure real model intelligence, live authorization,
VPS load, model latency or a successful public research retrieval.
The previous production benchmark results have not been rerun or overwritten.
No improvement percentage is claimed.

## Manual VPS staging (after branch review)

Use a separate authenticated checkout of the exact reviewed candidate commit.
Do not copy the entire repository over the production release. Do not deploy
any compose files. No root installation is needed for the candidate. As the
authorized VPS operator, in that separate checkout:

    cd server/gunner-v3
    umask 077
    python3 -m unittest -v test_core.py
    DATA="$HOME/.local/share/blackcell-gunner-v3-candidate"
    python3 cli.py --data "$DATA" status
    printf '%s\n' '{"mode":"math","expression":"(15-3)/8"}' | python3 cli.py --data "$DATA" reason
    printf '%s\n' '{"name":"backup-initial.sqlite3"}' | python3 cli.py --data "$DATA" backup

Before live tests, verify actual container/model configuration locally, record
CPU quotas/cpusets, current model digest, available RAM, active jobs and current
backup status. Do not print full inspect output or credentials into chat.
Check OMEGA is in its required state and the existing anonymous gateway is
denied. Confirm the deployed gateway contract matches the reviewed source and
the current owner token is authorized. **Do not run live tests if busy, if the
approval state is uncertain, or if RAM is insufficient.** Keep the existing
CPU allocation unchanged. Only manual, single-job live tests, one at a time:

    printf '%s\n' '{"mode":"draft","question":"Explain the purpose of a unit test."}' > "$DATA/draft.json"
    python3 cli.py --data "$DATA" --input "$DATA/draft.json" reason --live-model

The command prompts for the existing Level 7 session token without echoing it
and never stores it. Do not paste tokens into a chat or use a service token.
This request uses the existing model queue and creates a regular production
job/history record, but requests no production memory write (remember=false).
The adapter is optional; the candidate can run fully offline.

To exercise learning, supply private JSON (synthetic test data at first):
`propose` with kind/body/source, then `review` with returned id and
decision=approve; `records` and `reason` mode=recall with question. To exercise
research, `schedule` with question, urls (1–3) and timezone-aware due, then
`approve-job` with id. Run `run-due --allow-network` only after separate
operator approval and only with an existing verified owner token. The worker
submits Read URL to the current gateway; source metadata must match exactly.
Use `jobs`, then `evidence` with ids from completed jobs. If interrupted,
verify the gateway job is no longer active before `recover-job` with id.
To use decision mode, send criteria object (positive weights), options list
with name, scores object matching each criterion (0–10), and evidence ID list.
All input commands accept stdin or --input FILE. No daemon is started.

## Gate before production integration

1. Verify production identity/model digest and OMEGA/access rules; test owner,
   non-owner/revoked/anonymous denial through the existing gateway.
2. Run candidate synthetic suite and restore encrypted/offline backup into a
   separate private data directory; compare audit chain and relevant recall.
3. Validate live gateway adapter with approved synthetic questions and public
   URLs, review source integrity and ensure no unintended memory write.
4. Run a fresh held-out evaluation on identical questions and settings against
   Dolphin baseline and V3; measure correctness, abstention, unsupported claims,
   latency, memory and CPU while monitoring production. Preserve historic runs;
   use new versioned run IDs. Do not compare unrelated suites. Candidate tests
   alone are not a model benchmark.
5. Obtain explicit owner/security approval before any authenticated UI/API
   integration, new runtime scheduler or model promotion. Keep prior release
   and database backup. A model merge is a separate candidate and requires
   architecture/license/digest and actual benchmark validation.

## Rollback

No service is started/modified by staging. Stop any manually running CLI,
check the existing gateway job has finished (client termination does not cancel
it), and archive the private V3 directory with restricted permissions. Keep
the separate checkout and data for review or restore its backup into a fresh
private directory, naming the copy v3.sqlite3 and setting mode 0600. Do not
delete production volumes, reset production history, or change existing routes.
Close the draft PR if rejected; do not merge until approvals are satisfied.

# GENESIS 1.4 alpha — Knowledge Acquisition & Assimilation

Status: development candidate, not activated. Built on the certified local
OMEGA 4.8.9 backend migration branch. This is knowledge acquisition, not model
weight extraction, distillation, fine-tuning, or evidence of general intelligence.

## What is implemented

- A separate, persistent, owner-scoped teacher registry, knowledge-gap queue,
  packet archive and audit history in the existing Jobs SQLite database.
- One live teacher: the existing local Qwen3 8B model, using the fixed internal
  Ollama chat route. The caller explicitly enables it for public study.
  Only the question is supplied: no conversation history, retrieved memory,
  corporate credentials, or user identifiers. One bounded non-thinking call,
  maximum 220 generated tokens, existing memory guard, no fallback.
- Owner-attested imports from named AI providers. This path does not contact
  external providers or establish output reuse rights. Only import answers
  and source material that BLACKCELL may store and reuse.
- Exact rational arithmetic checks on lessons labeled `arithmetic`. Incorrect
  or unsupported calculations are rejected. Other subjects are explicitly
  labeled owner-review-required, not automatically verified.
- Durable review queue and SHA-256 deduplication. Each accepted packet remains
  excluded from ordinary model context and historical recall until promoted.
- Owner approval with a recorded evidence description promotes one packet
  atomically into the existing reviewed Learning store. Existing conflicting
  notes cannot be overwritten. Retracted or stale notes are governed by the
  existing Learning lifecycle; a promoted packet is a historical receipt.
- Existing Level 7 authentication and access audit; separate revocable
  `genesis.acquire` policy. Disabled teachers cannot generate, import or
  promote pending packets. No extra admin or corporate write permissions.
- Per-owner caps: 20 acquisition attempts per UTC day (including failures),
  1,000 packets, 200 knowledge gaps and 20 teacher registrations. No scheduler,
  new dependencies, model downloads, external spend or cloud connection.

## Director commands

Open authenticated Gunner chat after deployment. Each command is a separate
message. The server's existing 1,000-character limit remains in effect.

```
Genesis help
Genesis status
Genesis enable local-qwen | public study
Genesis gap arithmetic | What is 17*19?
Genesis learn local-qwen | arithmetic | multiplication example | 17*19
Genesis pending
Genesis show PACKET_ID
Genesis approve PACKET_ID | calculator
Genesis recall multiplication
Genesis history
```

Replace PACKET_ID with the returned packet ID. The teacher has to answer correctly
and the owner must explicitly approve before the lesson becomes reviewed memory.
The term "calculator-match" denotes an exact calculation, not a measured model
accuracy rate. In the same way, "owner-reviewed" does not mean independently
verified. The owner may reject instead:

```
Genesis reject PACKET_ID
Genesis disable local-qwen
```

For an external teacher, the Director must possess permission to reuse the
material; the following is a manual import, not an API integration:

```
Genesis enable import-permitted | approved reuse for private knowledge
Genesis import import-permitted | astronomy | nebula | What is a nebula? | A cloud of gas and dust in space. | reviewed textbook answer
Genesis show PACKET_ID
Genesis approve PACKET_ID | checked against the cited textbook
```

Actual source authority and permission must be checked by the owner. Never paste
secrets, private data, protected model internals, or material without permission.
Sensitive-text screening is a heuristic, not a data-loss-prevention guarantee.
Use Learning show/correct/dispute/archive on the promoted note ID where required.
Use existing Reasoning and Integrity commands to assess model performance
independently from the learned material.

## Certification and rollout

Local unit and integration tests: `python3 -m unittest test_genesis_core -v`.
Full regression: `python3 -m unittest discover -p "test_*.py"` from
`server/gunner-local`. The local workspace lacks OpenCV; two existing
`test_uniform_auto` cases fail there on both untouched baseline and candidate.
Run the complete suite inside a candidate derived from the actual certified
production image, as its non-root user, with networking disabled and an
isolated temporary database. Confirm the base revision and source hashes,
back up production database/configuration, validate the model and compose
configuration, and ensure the queue is idle before any controlled activation.
Retain the prior image. After activation run authenticated GENESIS help, teacher
enable, one bounded local lesson, review, recall, and revoke checks. Never test
against another owner's data or restore over a live DB without a recovery plan.

Future phases: verified external teacher adapters with provider-specific consent
and budgets, source-grounded non-mathematical verification, evidence-based gap
prioritization, sealed holdout exams and offline training/evaluation pipelines.
These are not present or claimed in this release.

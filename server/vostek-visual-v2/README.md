# BLACKCELL VOSTEK Visual V2 — isolated evaluation (0.1)

Status: evaluation framework only. No model installed, inference API, production integration, automatic archive indexing, or deployment. This directory scores supplied rankings of synthetic non-person textile swatches and records each run separately in SQLite. The example rankings are fabricated test fixtures, not model predictions.

## Decision

Retain Core V1, the existing annotation interface, and all current server-backed reference and history data. Investigate a CPU-compatible generic textile retrieval component (Poshak or an appropriately licensed ONNX model) only after dependency and model-weight license review. OpenCV is a candidate for general image processing. No third-party runtime or weights are included in this commit. The proposed workload is restricted to authorized non-person archival textile samples; do not use it for identifying people or affiliation, surveillance, or live operational monitoring. No cloud upload.

## Isolation and budget

One opt-in container, 1 CPU maximum, 3 GiB memory limit, 64 process limit, non-root, no network, no published ports, read-only root filesystem, dedicated named history volume. No production database credentials, archive mounts, or Docker socket. These are ceilings, not dedicated CPU reservations. Inspect live VPS headroom before any execution. The base image tag must be resolved to a reviewed digest before production deployment; build requires registry access if not cached. No GPU or extra paid service is required for the fixture.

## Local checks (on reviewed source)

    cd server/vostek-visual-v2
    python3 -m unittest -v
    docker compose -p vostek-visual-v2 --profile evaluation config
    docker compose -p vostek-visual-v2 --profile evaluation build
    docker compose -p vostek-visual-v2 --profile evaluation run --rm evaluation

Expected fixture output: 3 queries, 1 top-1 hit, 2 top-5 hits, MRR 0.5. The 64 zeroes are a synthetic placeholder artifact identifier, not a verified model digest. The run writes a new record into the dedicated history volume; reruns do not overwrite prior results. Preserve and back up this volume before removal. Do not use down -v.

## Acceptance gates before adding an actual model

1. Record exact upstream revision, source and weight licenses, dependency lock and image digest, security review and offline model provenance.
2. Evaluate generic textile swatches on independent held-out sources, disjoint from any development set; record input and artifact hashes. Use opaque IDs, not names or personal images. Report sample counts, hit@1, hit@5, MRR and failure cases; similarity is not confidence.
3. Measure peak memory, CPU time and latency under the proposed ceilings and confirm no regression to production services. Stop evaluation if production health is affected. No automatic deployment or model replacement.
4. Back up and verify restoration of evaluation history separately. Obtain explicit approval before any integration; production database and current model must remain untouched.

The current executable is a scoring and persistence harness, not a trained recognition engine or background archive worker. The one-shot fixture runs only when explicitly invoked. The next step is license review and a separately approved generic textile model benchmark.

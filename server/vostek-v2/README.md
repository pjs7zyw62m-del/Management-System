# BLACKCELL VOSTEK V2 — Neural Intelligence Architecture
**Development foundation only. Not installed on the VPS, not connected to the production UI, and not a trained model.** VOSTEK V1 stays active; this folder has no live route, cron job, network acquisition, external inference or archive mutation. Keep this separate from the existing V1 SQLite volume and the private media vault.

## Scope and reference sources
Archival classification of approved uniform-only crops: country or historical territory, service, branch, style, era and pattern. No person identification, location tracking, weapons detection, unit tracking, live surveillance, or automated verification. Full-scene detection is not part of this pilot. Exclude faces, names, personal identifiers and explicit content before cropping; human checks are necessary.

Suggested reference discovery: DVIDS (https://www.dvidshub.net/), Wikimedia Commons (https://commons.wikimedia.org/), NATO Multimedia (https://www.nato.int/en/multimedia), FEMA (https://www.fema.gov/), official national and municipal archives, and owner-authorized material. These are sources to investigate, not blanket permissions. Check each asset's author, rights, license, attribution, permitted training/derivative use and restrictions; captions can be wrong or ambiguous. Do not automatically ingest from websites. Keep private media and all credentials out of Git. Respect source terms, rate limits and revocation. Future acquisition adapter must accept allowlisted source APIs, validate URLs/redirects, block private addresses, cap files and throughput, quarantine fetched files, and require human approval before indexing.

## Implementation in this branch
- `policy.py`: strict approved-reference manifest, source/rights evidence, hashes, exact duplicate protection, same-event and original-image split grouping, taxonomy version, deterministic manifest ID; review-only evidence fusion, weekly readiness policy, accuracy/coverage and candidate review criteria.
- `annotate.py`: offline manual rectangular crop from a reviewed original; re-encode without source metadata, bound file size/pixels, hash original and crop, default unapproved.
- `train_candidate.py`: CPU-only compact randomly initialized PyTorch CNN, class weighting, brightness/contrast augmentation (no directional text/flag flipping), train/val split, epoch checkpoints, resume with same frozen manifest/config, exclusive per-run lock, sealed candidate weights, one final report per candidate directory, frozen-encoder gallery generation.
- `gallery.py`: version-matched normalized embedding comparisons for human review, no probability claim. Candidate galleries can include additional reviewed training-partition references without modifying existing weights; never use held-out material.
- `test_policy.py`: synthetic tests; GitHub Actions checks Python syntax and pure-standard-library policy behavior. No actual neural training or host benchmark in this CI.

## Offline dataset workflow
Private directory separate from source, mode 0700, on an encrypted volume where feasible. A JSON array of reference metadata is supplied by an authorized operator; example below is fictional placeholder metadata, not an approved image. Annotation coordinates are on the EXIF-oriented image. `annotate.py` only prepares a crop; its output is not an approval. Never commit reference files, gallery embeddings, weights, manifests containing private source records, or checkpoints.

    {
      "country": "US",
      "category": "Fire & Rescue",
      "branch": "Municipal Fire",
      "style": "Turnout",
      "era": "Modern",
      "pattern": "Unspecified",
      "source": "government",
      "sourceUrl": "https://example.invalid/reference",
      "license": "explicit-permission",
      "rightsEvidence": "REPLACE with actual permission and attribution",
      "labelEvidence": "REPLACE with verified source evidence",
      "group": "source-event-or-photo-series-id",
      "split": "train",
      "crop": "relative-path-to-reviewed-crop.png",
      "sha256": "REPLACE with crop SHA-256",
      "sourceHash": "REPLACE with original SHA-256",
      "approved": false,
      "rightsReviewed": false,
      "uniformOnly": false,
      "nonExplicit": false,
      "noPersonalIdentifiers": false,
      "duplicateReviewed": false
    }

Review each field and only attest true after inspection. Source identifiers and groups are reviewed manually; this implementation does not automatically discover perceptual near-duplicates or verify license truth. All crops of one original, burst, event or video belong to the same partition. Use distinct events for each class and split. Target 70/15/15 train/validation/test with enough examples per class; the freeze gate requires two classes, three independent training groups per class and a separate val/test example for each class. That is a smoke-test minimum, not a production dataset. Pilot with diverse non-identifying uniforms; 300–500 verified examples per class is a planning target to adjust using learning curves. Maintain historical taxonomy versions, aliases, disputed/historical territories and provenance; don't overwrite historical classifications due to geopolitical changes.

Hard negatives need a dedicated out-of-distribution evaluation dataset: civilian outdoor clothing, unrelated high-vis apparel, confusing workwear and visually similar non-target garments. The pilot is a closed-set classifier, not a detector. It does not yet train on negatives or guarantee rejection of unknowns. Preserve direction of writing, realistic colors, challenging weather/lighting and varied camera quality. Measure performance per region/service/style/era rather than assuming universal coverage.

## Staging execution (for a future authorized deployment)
First inventory actual VPS CPU, available RAM, swap, disk space and live-service baseline. Create a separate virtual environment/container, pin and verify CPU-only PyTorch and Pillow versions with reproducible dependency hashes. No pretrained downloads or external inference at runtime. Do not run on the production VPS until an isolated synthetic smoke test passes and resource limits are enforced. Example commands are for a sandbox containing authorized inputs, not instructions to change the live VPS now:

    python3 -m unittest -v test_policy
    python3 train_candidate.py freeze --root /private/crops --references /private/reviewed.json --taxonomy taxonomy-1 --output /private/frozen.json
    python3 train_candidate.py train --root /private/crops --manifest /private/frozen.json --output /private/candidates/pilot-001 --epochs 25
    # If interrupted, run the identical command with --resume.
    python3 train_candidate.py test --root /private/crops --manifest /private/frozen.json --output /private/candidates/pilot-001
    python3 train_candidate.py gallery --root /private/crops --manifest /private/frozen.json --output /private/candidates/pilot-001 --gallery /private/gallery-001.json

A separate --additions JSON array can extend the gallery with approved train-partition crops using the same encoder, subject to exact/group leakage checks. Frozen model weights and gallery version must match. Independent test data must never become gallery additions or tuning data. Freeze final test set and restrict repeated access across candidate versions; report once per candidate is not sufficient on its own to prevent repeated test tuning.

## VOSTEK four-stage fusion roadmap
1. **Vision:** archived uniform-only region crops and non-identifying garment features. Pilot uses manual crop selection; future lightweight garment-region localization needs separately approved annotations, rights and unknown-class testing.
2. **Text:** separately reviewed non-personal institutional/archival text evidence. Add offline OCR only after testing multiple scripts/languages, redact personal identifiers; generic terms are category clues, not country or branch proof. OCR is not implemented here.
3. **Reference:** frozen-encoder embeddings, verified gallery, version binding and near-duplicate review. Gallery additions are candidates, not evidence of learned class accuracy. Compare margins and contradictory evidence; don't confuse similarity with calibrated confidence.
4. **Fusion:** policy currently accepts independent evidence labels and recommends only when country and service have corroboration and no conflict. Correlated sources may agree and still be wrong. A future calibrated fusion model must measure reliability, OOD abstention and per-source evidence lineage. No source or score automatically marks an image Verified; owner approval remains required. No 75% automatic verification rule.

## Adaptive learning and model registry
Weekly proposed check Sundays 03:00 America/Los_Angeles, accounting for DST, with at least 50 newly approved and deduplicated corrected examples since the last accepted snapshot. No cron or automatic trainer is installed. Future durable queue: pending -> rights/label review -> approved -> immutable dataset -> candidate training -> validation -> test -> eligible for owner approval -> released or rejected. Store reasons and timestamps; do not learn from predictions without independent label review. Start with 2 CPU cores, 4 GiB maximum container memory, one global job, low priority, disk-space checks and pause under live service load. Current trainer sets two torch threads and a per-run lock; these are not host-wide CPU/RAM caps. Enforce global concurrency with a separate orchestrator and OS/container limits. Benchmark training and inference on synthetic and approved datasets; no 5-second or 15-minute promise. Checkpoints are per epoch and resume only with the same manifest and config.

Each release must bind artifact SHA-256, data snapshot, taxonomy, code commit, dependency hashes, hyperparameters, validation/test report and independent reviewer approval. Keep previous candidate artifacts and production model read-only, enable atomic version-pointer rollback and verify service health after release. The staged code never writes a production pointer. Baseline comparison must include per-class regression and unknown-class metrics; an eligible closed-set report is not deployment permission. Future candidate registry and rollback UI still need implementation.

## Additional recommendations / production gates
- Report full-label and country/service accuracy separately, coverage and abstentions, confusion matrices, per-class recall, unknown-class false-accept rates, and interval estimates grouped by source/event. A 99% target is not a result; even high model confidence does not guarantee accuracy. Current metric includes abstentions as incorrect and reports an illustrative Wilson interval; correlated samples invalidate simple independence assumptions. Current pilot uses argmax closed-set predictions and needs calibration and unknown rejection.
- Establish small independently reviewed golden dataset plus new external-event challenge sets; test accuracy under domain shifts, rare classes, multilingual evidence and historical changes. Prevent evaluation-set reuse for tuning.
- Limit inputs, sanitize metadata, hash all assets, prohibit untrusted model checkpoint loading, restrict filesystem access and network egress; add authenticated Level 7 control only through the existing private gateway, no browser credentials or public static media. Validate encrypted backup and restore; retain/revoke references according to license and owner policy.
- Separate worker from web service. Expose truthful queue depth, CPU/RAM, elapsed jobs and real accuracy in VOSTEK only once data is available. Implement cancellation, failure recovery, bounded media reads, page-limited lazy thumbnails, no browser neural training or simultaneous full-archive decoding. Keep existing V1 path and uploads intact.
- Implement license revocation and deletion workflow: invalidate derived embeddings and candidate snapshots as appropriate; define model retraining requirements. Audit record without storing unnecessary personal information.
- Pilot review-only operation before any production classification. No archive move without owner approval. Deploy only after private-network/auth tests, real-data smoke test, restart persistence, measured host budget, and rollback test.

## Next delivery stages
1. Test foundation and isolated neural runtime on synthetic crops; validate actual VPS resource budget.
2. Build authenticated reference acquisition review queue, integrated annotation UI, taxonomy/dataset management and approved source adapters.
3. Train first real model, build reference gallery, benchmark and calibrate; evaluate independent known/unknown uniform sets.
4. Wire evidence fusion with reviewed text/visual data, private batch queue and owner correction workflow. Keep archive classification suggestion-only.
5. Build scheduler, global resource guard, candidate registry, promotion/rollback and telemetry. Run staging end-to-end before changing V1.
6. Expose VOSTEK V2 interface with verified metrics; promote only after approval and deployment gates.

No changes to existing V1 data, Cloudflare, Supabase, Bunny, Nginx, Docker services or production OS entry are included in this development branch.


## Expanded V2 research modules: CORE, SEGMENT, SYNTHETIC, EXPLAIN, GUARDIAN

These are **separate offline experimental components** added after the initial candidate trainer. Existing V1 and the original V2 classifier remain unchanged.

- **CORE / SEGMENT / VECTOR**: `vostek_net.py` implements a randomly initialized shared convolutional backbone, service head, binary garment-fabric segmentation head, separate style/pattern/era attribute classifiers, and normalized 128-dimensional embedding head. Its partial-annotation loss ignores missing labels and masks; pair learning requires separately reviewed garment-equivalence labels. No full-scene detector, person/rank/weapon inference, operational role identification, tracking, or surveillance use. Mask resolution is upsampled from a small feature map; pixel-accurate segmentation is not established. Vocabularies must be versioned with a frozen dataset before training. The existing 384-dimensional gallery is a different encoder and must not be mixed with the new 128-dimensional embeddings; a separately versioned gallery adapter is required.
- **SYNTHETIC**: `augmentation.py` adds deterministic mild brightness/contrast, photographic blur and JPEG compression, restricted to training. It preserves mask geometry and explicitly marks outputs synthetic and not independently verified. Do not create fake institutional insignia associations. Background variation or occlusion requires reviewed mask-preserving transforms and separate validation. Unknown-class and ordinary non-uniform hard negatives need their own reviewed annotation protocol.
- **EXPLAIN**: `garment_gradcam` produces a bounded diagnostic service-head attribution map for a reviewed crop; it leaves model state/weights unchanged. It is not proof of correctness or a localization guarantee. A future owner-only inspector can show the map on demand after resource testing; no UI or API integration is present.
- **GUARDIAN**: `guardian.py` validates identical case hashes, expected labels and source groups between candidate and baseline. It compares every archival label attribute, full-label accuracy and country/service strata. Abstentions count as incorrect. The gate rejects any observed regression and requires at least 200 independent source groups and 20 examples per stratum for review eligibility. This is a conservative policy, not statistical proof. A 200-image benchmark has 0.5 percentage-point resolution; 0.1 percentage points requires at least 1000 cases just for numerical resolution. Independent unknown-class, segmentation, embedding and absolute-accuracy gates remain necessary. No production promotion/rollback is performed by this module; keep the existing model active and require manual approval. Reports must come from a trusted evaluator with locked inputs.
- **CONTEXT / ADAPTIVE**: archival context is a reviewer note only, never an unvalidated numerical confidence boost. Conflicting or insufficient evidence, unfamiliar garment categories and missing reviewed annotations increase review priority without automatically approving a training label. No automated vehicle/scene targeting or continuous monitoring.

### Tests and integration requirements
`test_guardian.py` exercises benchmark immutability and subgroup regression safeguards; `test_multitask.py` exercises synthetic tensors, one optimization step, partial annotations, normalized embeddings, Grad-CAM state restoration and training-only augmentation. The dedicated CI installs pinned CPU PyTorch/Pillow for synthetic runtime tests; these dependencies do not change the live server. No actual uniform corpus is trained or benchmarked by CI.

The multi-task trainer orchestration, mask annotation ingestion and versioned vocabulary, new embedding gallery adapter, protected checkpoint/resume integration, paired evaluation report adapter, attribution UI, and scheduler/model registry remain staged follow-up work. Do not substitute the new model for the existing candidate until those integrations and per-head evaluation pass. The same two-core/four-GiB proposed VPS budget and independent validation gates apply. Nothing in this branch changes production service configuration.


## Build 03 — Assisted annotation, acquisition controls, registry and governor

The following **offline foundations** implement the next approved research direction. They do not install external models or launch production jobs.

- **ANNOTATE**: `assisted_annotation.py` defines bounded binary garment-mask proposals, canonical proposal hashes, correction records and manual privacy/rights approval. Masks are bound to the crop and assistant artifact hashes. Even a reviewed mask needs separate dataset eligibility checks. A future SAM 2 adapter may propose garment-only masks from already reviewed crops; no SAM download, quantization, actual segmentation assistant, Label Studio import or zero-click UI is installed. Test a tiny checkpoint on approved sample crops, verify its license and checksum, benchmark CPU memory and latency, and retain a manual fallback. Never run external models on raw private media or surveillance feeds.
- **MENTOR**: optional teacher proposals are restricted to garment appearance attributes and remain unverified; no automatic pseudo-label acceptance. `freeze_plan` describes warm-up, heads-only and joint phases, refusing early freezing of random features. No teacher weights, distillation optimizer or training integration is installed. Record external checkpoint lineage, license and teacher-assisted status; production remains free of teacher dependencies. The fully independent from-scratch model is the default. Consider actual teacher-assisted training only after owner authorization and isolated measurements.
- **ACQUIRE**: `acquisition.py` computes SHA-256 and a bounded 64-bit difference hash on offline authorized crops; exact duplicates are flagged and perceptually similar candidates are sent for review, never deleted. The deficit planner counts distinct approved training references by broad archival service category, not predicted labels or held-out examples. It performs no targeted web scraping or automatic source collection. Difference hashes are not crop-resistant guarantees; calibrate thresholds against reviewed duplicate and nonduplicate examples, and add an encoder-version-matched similarity check later. Preserve alternate views when educationally distinct; keep related source groups in one partition. Future source adapters need explicit individual rights review, request limits, SSRF protection, safe decoders, quarantine, provenance and a documented deletion/revocation process.
- **REGISTRY**: `registry.py` creates an isolated SQLite append-only candidate record plus bounded SHA-256 content-addressed artifact storage; checks metadata identity and re-hashes artifacts when retrieved. The record binds dataset, architecture, full source commit, dependency configuration, benchmark and report hashes. The caller must validate actual reports, dependency manifests and approved lineage separately. SQLite triggers deter accidental edits, not a privileged administrator; protect the directory and backups, use signed release manifests if required, and implement retention with auditable revocation rather than claiming absolute immutability. No model deserialization, production pointer, deployment, automatic promotion or rollback mechanism is installed.
- **GOVERNOR**: `governor.py` accepts trusted resource measurements and refuses new work when host CPU is busy, available memory or disk headroom is insufficient, website/backup health is unverified or another job runs. Proposed defaults: host CPU below 70%, at least 6 GiB available RAM and 10 GiB free disk, 2 CPU cores and 4 GiB candidate memory budget. Thresholds are initial policy, not measurements or enforcement. Add cgroup/container limits, global job lock, priority, cancellation/checkpointing, hysteresis and trustworthy telemetry before enabling jobs.
- **SHADOW**: evaluate candidates through isolated replay of authorized non-identifying archival crops, not duplicated live user traffic. The stability policy expects at least 48 hours of regular trusted observations (maximum 15-minute gaps), no observed health failures, RSS within 4 GiB and no more than 256 MiB peak growth relative to the initial sample. Measure warm-up, representative workload, throughput, p95/p99 latency, failures, baseline comparison and sustained memory trend separately. Passing does not prove absence of memory leaks or accuracy. It is never automatic promotion.

### Further recommendations and acceptance criteria
1. **Artifact compatibility:** record model/embedding dimensions, mask schema and taxonomy versions; refuse incompatible reference-index reuse.
2. **Storage quotas and lifecycle:** separate quarantined originals, approved crops, temporary files and candidate artifacts; reserve disk, use bounded queues, TTL for rejected proposals, deduplicated storage, and deletion/revocation impact review. Registry currently bounds individual artifacts, not total disk consumption.
3. **Privacy and provenance:** strip EXIF/GPS, avoid identifiable content, maintain source authorization and label-review history, use encrypted verified backup/restore; keep files and manifests out of Git.
4. **Staged rollout:** synthetic tests -> small manually approved archival pilot -> independent representative test -> resource-capped isolated replay -> human approval. Never silently replace V1. Maintain explicit recovery runbook and test rollback before enabling any production promotion.
5. **Measurement:** report actual resource use, annotation correction rate, duplicate false positives, per-head quality, abstentions and subgroup regression; use uncertainty intervals. No invented confidence or guaranteed timing.
6. **UI and integration:** future owner-only VOSTEK pages for acquisition review, annotation correction, training progress, candidate lineage, benchmark comparisons and resource health. Do not present proposal states as installed or connected services.

The new modules have synthetic policy tests. Runtime SAM/teacher benchmarks, external source integrations, full annotation and training UI, resource collection/enforcement, shadow runner and production release/rollback are outstanding. No production server or browser changes are made by this branch.

## Unified master architecture — VOSTEK 3.0

See [VOSTEK-3.0-MASTER.md](VOSTEK-3.0-MASTER.md) for the approved combined architecture, new knowledge registry, four-way manifest, calibration and V1/V2 compatibility plan. This supersedes earlier design priorities without deleting the tested V2 components. Development only; V1 stays live.

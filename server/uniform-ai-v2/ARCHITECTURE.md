# VOSTEK V2 — five-stage architecture and release contract

Status: design baseline; implementation tracked in PR #333. Source: owner-supplied five-stage visual designs, December 13, 2026. Scope: private Uniform Dominion archival uniform recognition, verified training and approved media review. This is the authoritative plan for subsequent V2 work, not a claim that all five stages are operational.

## Non-negotiable constraints

- GitHub is the source of code; no Forgejo changes.
- Preserve production V1, existing verified references, original media and private VPS data. Never overwrite a working model merely because training completes.
- Keep private photos, annotations, checkpoints, credentials and review logs out of GitHub and public CI. Use the existing owner authorization for future live services.
- One primary bounding box per visible uniform ensemble; label the visible portion when occluded. Garment-detail annotations are supplemental, not duplicate primary boxes. Exclude faces and personal identifiers. Record unknown branch or country rather than guess.
- Focus on archival uniform and clothing recognition. No weapon recognition, weapon-to-person association, persistent personnel tracking, armed-event triggers or automated surveillance capture. Video support is authorized archival clothing analysis, with manual review.
- No fabricated inference scores, masks, telemetry, timing, validation or promotion claims. No automatic sorting or unreviewed self-training.
- Use one unified VOSTEK workspace, pitch-black interface with six numbered panels per stage and an inspector for actual evidence and status. Keep the review workspace open when advancing to another item.

## Step 1 — Visual intelligence / processing pipeline

1. Secure ingest: verify original SHA-256, decode in a bounded private workspace, strip metadata from derived analysis images, preserve the original unmodified.
2. Multi-ensemble detection: propose visible full/partial uniform boxes, independently label each outfit.
3. Garment details: clothing, headwear, non-identifying uniform patches and pattern regions; optional independently reviewed detail annotations.
4. Camouflage segmentation and attention: show reviewed/predicted garment masks, distinguish them from attention visualizations, and identify unavailable outputs explicitly. Attention is not proof of classification.
5. Vector matching: per-outfit embedding, country/service/branch/style/pattern suggestions; abstain where evidence is inadequate or classes are unsupported. Branch certainty and historical lifecycle remain independent metadata (PR #331).
6. Final review: present evidence, proposed labels, uncertainty and manual approval; do not move media without explicit user action.

## Step 2 — Offline GrabCut and multi-task training

1. Ingest reviewed original-linked ensemble boxes with provenance and stable source identity.
2. Initialize OpenCV GrabCut on garment regions only; handle failed/degenerate rectangles explicitly.
3. Generate provisional instance masks; require human correction/approval before segmentation training. Overlapping uniforms retain independent instance masks.
4. Apply outfit-relative torso crops and bounded brightness/contrast augmentation to training only. Adjust boxes/masks consistently; avoid mirroring readable or asymmetric insignia. Do not let augmented copies cross data splits.
5. Train a from-scratch PyTorch detector, segmentation and per-outfit attribute/metric embeddings. Track measured epoch, loss, CPU, RAM and throughput. Use isolated CPU/memory limits; verify actual VPS capacity before choosing quotas. Current research detector uses RPN/ROI and supervised metric loss rather than the illustrative single-cell grid to avoid overwriting overlapping objects.
6. Save immutable candidate weights and manifest with SHA-256, dataset revision, code revision, label vocabulary and measured validation results. Integrity alone never qualifies a checkpoint for production.

## Step 3 — Golden benchmark gate and validation

1. Lock at least 100 independent positive test photographs; initial target 25 military, 25 law enforcement, 25 fire, 25 EMS, plus a separate hard-negative set. Include full and partial uniforms, group scenes, varied lighting and countries. Keep scene/session variants, near-duplicates and augmented images out of training. Exact hash checking is necessary but insufficient.
2. Compare predicted boxes with verified ground truth, one-to-one matching. Measure mAP@0.5, mAP@0.5:0.95, mean matched IoU and recall; report per-class sample counts and abstentions.
3. Audit clothing attributes independently: country, service, branch, style and camouflage, with unknown/unsupported states. Measure mask IoU on verified garment masks if segmentation is offered.
4. Measure false positives on hard negatives (civilian clothes, fashion camouflage and similar-looking workwear). Report numerator, denominator and uncertainty; choose sufficiently large negative sample.
5. Shadow/regression evaluation: compare candidate with production on compatible tasks only. V1 crop similarity and V2 detection are not directly interchangeable. Measure CPU latency and memory on the actual deployment host. Keep a separate final test set if benchmark results guide iterative model development.
6. Registry and release gate: initial proposed thresholds mean matched IoU >= 0.70, mAP@0.5 >= 0.75, hard-negative image false-positive rate < 0.03; no material regression on comparable critical tasks. Require integrity verification, owner approval, health checks and tested rollback. A candidate failing or lacking a required metric stays inactive. 99% recognition is a long-term goal, not a demonstrated result or a guarantee; report coverage and accuracy separately.

## Step 4 — Model-assisted annotation and dataset expansion

1. Queue authorized, unclassified private archive photos; limit scope and batch size.
2. Use only a validated model for suggestions, with progress, pause/cancel and resumable status.
3. Export proposed original-linked boxes/labels and provisional garment masks into a separate pending-review dataset. No proposal is training truth.
4. Rapid review: accept, edit or reject each outfit and confirm completeness. Advance to the next photo without closing the workspace; provide undo and explicit failure feedback.
5. Merge approved annotations only, deduplicate by source identity and preserve locked benchmark separation. Store provenance, reviewer and model version. Preserve original media and previous verified revisions.
6. Retrain a candidate using verified additions, rerun benchmark and await owner approval. Report actual acceptance rate and time saved; no illustrative counts or performance figures treated as facts.

## Step 5 — Production deployment and global expansion

1. Isolate V2 in a separate service with bounded CPU, memory, concurrency, authenticated API and private access. Keep V1 available; use health-checked activation and rollback. Model pointer changes alone do not guarantee zero downtime.
2. Support authorized archived video analysis for visible clothing, with sampled frames, manual review, privacy and resource controls. Do not use persistent person IDs or armed-event surveillance.
3. Store only authorized, necessary garment-analysis results and user-selected review artifacts, with explicit retention and access controls.
4. Few-shot global expansion: add verified country/pattern references to a versioned embedding index without retraining when supported. Measure open-set rejection and independent accuracy; adding three examples does not prove recognition. Preserve historical and shared-service labels.
5. Schedule isolated candidate retraining only after adequate new verified data, with locking, resource checks, logs and failure handling. No automatic model promotion. Weekly schedule is a proposal, not an installed cron job.
6. Global readiness dashboard: measured coverage by country and service, actual validation metrics, model version, service health, resource usage and review backlog. No assumed hosting specifications, inference latency or zero-cost claim; existing hosting costs continue.

## Implementation and release order

| Stage | Existing implementation | Required before release |
| --- | --- | --- |
| 1 | V1 manual crop comparison; V2 research ensemble export and detector prototype | Private V2 inference API, evidence UI, attribute evaluation, garment masks |
| 2 | Research dataset loader, outfit-relative crop, detector and metric training, candidate checkpoint | Verified masks, segmentation training, telemetry, isolated worker, registry |
| 3 | Preliminary held-out detector precision/recall | Locked benchmark, full metrics, negative test, regression and approved promotion |
| 4 | Design only | Prediction queue, reviewed drafts, resume/undo, verified dataset merge |
| 5 | V1 private service remains live | V2 isolation, authorized video clothing review, validated index expansion and candidate schedule |

Targeted JS geometry/syntax checks were previously executed. Full neural training, scanner integration, real dataset validation, deployment and benchmark results are not confirmed by this document. All future PRs must identify their stage, actual test evidence, outstanding blockers and rollback plan. 

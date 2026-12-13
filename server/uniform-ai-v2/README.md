# VOSTEK V2 — isolated uniform ensemble research

**Authoritative development plan:** [Five-stage architecture and release contract](ARCHITECTURE.md). Follow that document for scope, acceptance criteria, stage ordering and production protection. This README describes the current research prototype only.

V1 remains the production classifier. This is an offline, from-scratch detector and per-outfit embedding prototype, not a deployed replacement. Do not put private data or checkpoints into GitHub, including GitHub Actions.

## Annotation workflow

In VOSTEK, choose V2 Ensemble Annotation. Draw one box for each visible outfit, from collar/shoulders to the visible lower edge, excluding faces and personal identifiers. Mark full, upper, lower or partial visibility. Record branch only when verified. For a partially occluded uniform annotate the visible portion, not guessed hidden clothing. Do not create duplicate primary outfit boxes for shirt and trousers. Supplementary detail annotations remain in V1. Keep original photographs and exports private.

Export one JSON manifest per original. Put the exact original in a private local dataset directory as images/<SHA256>.<extension> and its manifest under annotations/<SHA256>.ensemble.json. No source image is automatically copied by the browser export. Reconcile duplicates before export. Large previews and video stills are not accepted in this first version. Negatives require explicitly reviewed empty manifests with verifiedNegative=true. All copies or variants from a single scene/session should also be kept in the same split by the dataset owner; the automated guard only detects exact original hashes.

## Research execution

Use an isolated Python environment and compatible CPU PyTorch / torchvision wheels, such as 2.6.0 / 0.21.0. Run python -m unittest -v test_v2.py, then python train.py --dataset /private/dataset --output /private/runs/new-run --epochs 5 --threads 2. Do not train on the production host without separate CPU and memory isolation; thread limits alone do not reserve resources. The output directory must not exist. No V1 tables or checkpoints are changed.

The RPN/ROI detector supports multiple overlapping uniform boxes and does not overwrite same-cell objects. Partial-view augmentation is relative to an annotated outfit, with clipped targets and bounded lighting jitter. A supervised attribute head and metric loss optimize individual outfit embeddings. Evaluation reports held-out detection precision/recall at IoU 0.5 and score threshold 0.5, not an overall accuracy claim.

## Outstanding before deployment

Pixel masks and segmentation head (requires reviewed instance masks, not unverified GrabCut outputs), calibrated open-set country/branch/attribute evaluation, sufficient diverse positives and negative examples, scene-level split audit, scanner API and permission integration, safe resource isolation, and authenticated production acceptance tests. No automatic sorting. No weapon recognition or personnel/gear association is part of this uniform detector. V1 96x96 composites cannot reconstruct original ensemble boundaries; preserve them for V1, re-annotate originals only for V2.

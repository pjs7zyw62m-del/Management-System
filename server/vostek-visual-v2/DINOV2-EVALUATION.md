# Visual V2: DINOv2 Small evaluation decision

Date: 2026-12-14
Status: candidate selected for isolated, non-person synthetic textile evaluation; runtime approval pending. This is a decision record, not an installed model or inference implementation.

## Decision

Evaluate the original general-purpose DINOv2 Small (ViT-S/14) backbone as a CPU-only candidate. Prefer ONNX Runtime CPU if a reviewed compatible artifact and reproducible dependency lock are available. OpenCV is optional for general-purpose image preprocessing, subject to dependency review. Defer larger models, segmentation, separate vector databases and GPU purchases. Preserve Core V1 and its existing data unchanged.

This evaluation is confined to synthetic non-person textile swatches with opaque identifiers. No production archive access, personal imagery, military affiliation inference, insignia/unit/equipment matching, live feeds, surveillance, or operational imagery. No external processing of private media. No changes to the existing annotation UI or production API.

## Licensing evidence

- https://github.com/facebookresearch/dinov2/blob/main/README.md#license — the original DINOv2 code and weights are described as Apache-2.0. The separate XRay-DINO and Cell-DINO variants have different restrictions and are excluded.
- https://github.com/facebookresearch/dinov2/blob/main/LICENSE
- https://github.com/facebookresearch/dinov2/blob/main/MODEL_CARD.md
- https://huggingface.co/facebook/dinov2-small — model card lists Apache-2.0; the repository includes a safetensors artifact. Prefer non-executable weight formats.
- https://onnxruntime.ai/docs/execution-providers/CPU-ExecutionProvider.html — candidate runtime documentation.

Documentation review is not a completed artifact or dependency audit. Before executing any third-party artifact, record exact reviewed revision, license/notice files, file hashes, image digest, dependency lock, vulnerability review and compatibility results. Do not treat third-party converted weights as automatically approved.

## Existing Hostinger environment

Observed VPS: 4 vCPU, approximately 15 GiB RAM (11 GiB available at preflight), no dedicated GPU. The existing opt-in evaluation compose project is limited to one CPU and 3 GiB memory, non-root, no network, no published ports, no production mounts. Keep these ceilings. No new paid service is authorized by this decision.

Existing evaluation history volume: blackcell_vostek_visual_v2_evaluation_history. Retain it; do not run down -v. Two synthetic fixture records were verified by the owner on the VPS. Local recovery copy was checked; off-server restore remains outstanding.

## Acceptance gates

1. License and dependency audit completed for the exact artifacts; no unreviewed executable model files or runtime downloads.
2. Isolated runtime smoke test on generated non-person textile samples only. Record actual elapsed time, peak resident memory, CPU limit, and artifact fingerprint. No model outputs stored as production classifications.
3. Verify benchmark results independently against the existing fixture scorecard; distinguish fabricated fixture rankings from actual model results. No accuracy claim from smoke tests or from a single sample.
4. Production Core V1 health and database integrity remain unchanged. Stop if resource limits are exceeded or service health regresses.
5. Record review decision and backup verification before any change to the experiment. No automatic production rollout or connection to operational datasets.

## Current deliverables

This decision record and candidate status manifest supplement the existing tested evaluation framework. The runtime, model weights, artifact audit, neural inference test and performance measurements are not present yet. Nothing in this commit starts containers or modifies server data.

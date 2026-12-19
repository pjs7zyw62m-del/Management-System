# GENESIS 0.8 — Neural architecture laboratory

Experimental only. Production Dolphin, Ollama, CPU quotas, permissions, Level 7 and OMEGA are unchanged. No network, downloads, paid services, gateway wiring, model promotion, or modifications to archived checkpoints. The operator supplies a trusted 0.7.x checkpoint and expected SHA-256. Original tensors load unchanged; the place embedding adds 1,152 zero-initialized parameters. Optimizer resets. Each run creates a private new directory; candidate weights cannot overwrite the source.

## Controlled comparisons

Each variant loads the same source, uses the same seed and training row budget, and retains previous skills through mixed replay. The carry objective changes target token count, so equal rows do not imply equal compute.

| Variant | Intervention |
| --- | --- |
| baseline | Existing architecture and direct answers; matched replay and gradient measurement |
| place | Add learned decimal place embedding to known prompt digits only |
| aligned | Causal attention bias for earlier prompt digits at the same decimal place |
| carry | Learn per-column result digit and carry, then final sum as generated text; no arithmetic execution in inference |
| pcgrad | Measure conflicting retention/arithmetic gradients; symmetrically project negative dot products |
| ewc | Anchor source parameters with squared minibatch-gradient importance estimated on retention training data; approximate diagonal EWC |
| combined | All five interventions |

All variants report elapsed time, per-suite median single-query inference latency, CPU process time, process peak RSS, gradient conflict frequency and mean cosine. This is profiling, not a claimed speed improvement. Use separate processes for independent peak RSS. No hardware-specific optimization has been demonstrated.

## Evaluation

- Old comparison/parity/addition/XOR and 0.7.1 extended addition: regression only.
- Fresh deterministic three-digit operands: 1,600 training / 240 validation / 240 test unique unordered pairs; disjoint splits, shared task templates. Identical direct-answer benchmarks for all seven variants. Carry trace measured separately, with exact trace and final sum.
- Four-digit stretch: 240 separate pairs, out-of-range, not trained or used for selection.
- Select the checkpoint using minimum then summed validation direct-answer accuracy; never use test errors for training or tuning. The carry trace is an auxiliary objective, not checkpoint selection criterion.
- Require >=95% exact generation including EOS, per task, not an average. Report regression, fresh required tasks, all five fresh skills and all five stretch skills separately. Direct-only variants are not expected to pass trace. No automatic promotion even if every gate passes. Repeated execution on these fixed tests becomes regression rather than new independent certification.
- A real promotion decision would additionally require multiple seeds, a newly sealed independent evaluation, broader tasks, human approval and rollback.

## Run

From the development folder and existing CPU torch environment:

    python -m unittest -v test_architecture08.py
    python architecture08.py /path/to/trusted/best.pt EXPECTED_SHA256 --variant baseline --steps 200
    python architecture08.py /path/to/trusted/best.pt EXPECTED_SHA256 --variant combined --steps 200

Run the individual variants to isolate contributions. Keep all runs on one CPU thread, lower priority, sequentially, off peak. Short trials are engineering checks; increase training only after reviewing results. Do not run if RAM is constrained. All outputs are under ~/.local/share/gunner-genesis/architecture08/ with best.pt, report.json and errors.json. The last file is audit-only; do not train on held-out errors. The previous local operator exporter is unchanged; these reports are separate and are not authenticated chat evidence.

## Verification before the commit

Python compilation and four pure-Python dataset/trace/position tests passed in the development workspace. Two PyTorch tests (migration/causality and optimization) were skipped because PyTorch was unavailable. Run them on the VPS before training. Training, timing, and any accuracy improvement are unverified until the VPS run completes.

# GENESIS 0.9.8 — Advanced Cognitive Intelligence
Status: Director approved for research. Implementation, training and certification pending. No production authorization.

## Gunner proposals
1. Logical reasoning: feedforward network, 3–5 hidden layers of 100–500 neurons, proposed 10,000 training and 5,000 test problems.
2. Language interpretation: LSTM or Transformer sequence-to-sequence semantic parser, proposed 100,000 training and 20,000 test sentences, 4–6 layers of width 512–1024.
3. Specialist coordination: centralized learned controller, proposed 50,000 training and 10,000 test scenarios, 2–3 hidden layers of width 100–200.
4. Uncertainty: Bayesian approximation with dropout, proposed 50,000 training and 20,000 test examples, 3–5 hidden layers of width 100–500.
5. Persistent learning: incremental optimization, proposed retention evaluation after 100,000 new examples.
Gunner's proposed GPU durations are 24, 48, 12 and 36 hours respectively, unverified. His original language and uncertainty targets were 90%; revised criteria below supersede these. Larger architectures and data budgets are research options, not mandatory initial configurations.

## Additional recommendations
- Compact CPU-first neural logic specialist: comparison, parity, AND, OR, XOR, NOT, NAND, NOR, implication, then nested expressions. Separate expression structures and operand groups across splits.
- Neural semantic parser: exact operation and ordered operand extraction; test subtraction direction, negation, ambiguity, malformed inputs, paraphrases and unsupported requests. No answer computation in parser.
- Extend existing 0.9.7 learned router; execute actual selected specialist, rather than merely score routing alongside oracle execution. Freeze and verify 0.9.6 arithmetic weights.
- Confidence: compare temperature scaling and Monte Carlo dropout; report Brier score, negative log likelihood, calibration error, coverage, selective risk and unsupported detection. Choose thresholds on validation only.
- Continual learning: compare replay, diagonal EWC, gradient conflict projection and rollback. L = L_new + alpha L_replay + lambda L_EWC. Preserve original checkpoints and optimizer provenance. No autonomous production updates.
- Engineering registry: index arithmetic095, arithmetic096 and coordinator097 reports with schema-aware normalization and checkpoint hash checks. Expected 24 records if all earlier records remain present. Distinguish historical consistency from authenticity.
- Authenticated read-only engineering gateway: dedicated restricted identity, explicit snapshot path, private transport, bounded requests, token rotation, audit and emergency disconnect. No Level 7 delegation.
- Training portability: document CPU and optional GPU configurations; original random weights or verified original GENESIS checkpoints only. Verify dataset licenses, provenance, privacy, split isolation and resource budget before use. No paid infrastructure or private corporate data without explicit approval.
- Independent evaluation: frozen unseen datasets, multiple seeds, adversarial paraphrases, actual end-to-end execution, report failures and confidence. No test-driven checkpoint selection.

## Acceptance
At least 95% exact accuracy per supported cognitive skill, exact semantic parsing and task routing; at least 95% unsupported detection on defined evaluation distributions; at least 95% absolute retained skill accuracy after learning. Report calibration and coverage jointly, with thresholds established on validation before testing. Require checkpoint integrity, resource checks, and no production regressions. Preserve Dolphin, existing CPU allocations, OMEGA and owner permissions. No production promotion based solely on pilot results.

## Implementation order
A: registry and provenance; B: logic and semantic parsing; C: real specialist execution and calibration; D: controlled continual learning; E: restricted gateway; F: independent certification. All remain pending until implemented and tested.

# GENESIS 1.4-B — Teacher correction and deterministic acquisition

Builds on GENESIS 1.4-A. The Director's live first cycle rejected a teacher
answer `math_result(23*17)`, then successfully verified and promoted an
explicitly imported `391`. The change addresses that failure without
relabeling an incorrect model result as correct.

- For arithmetic, validate the expression locally before inference and ask
  the teacher for a numeric answer with a constrained JSON schema; the
  independent exact rational verifier remains authoritative even if the
  provider fails to honor the schema.
- If a completed teacher answer is not exact, retain its rejected packet
  (or duplicate receipt) and attempt one bounded retry. Never include the
  correct answer or rejected model instructions in the retry prompt.
- If both completed responses fail verification, an opt-in local calculator
  can provide an independently sourced pending packet. The calculator is a
  bounded AST evaluator, never an execution environment for teacher strings.
  Invalid expressions are rejected before any model call. If the model fails
  to return a valid complete response on retry, report the failure; the
  separate calculator command remains available.
- Each call, retry, direct calculation and fallback consumes a separate
  reservation from the existing owner-specific 20-attempt daily cap.
  Revocation, storage limits and existing owner review remain in force.
- General knowledge still requires owner review; there is no automatic
  general fact checker, external provider connector, or change to weights.
- No new dependencies, schema migrations, runtime routing changes or
  automatic approval. Existing records and historical rejected packets remain.

## Live verification after deployment

Use these commands one by one in authenticated Gunner chat:

```
Genesis status
Genesis enable local-calculator | exact arithmetic
Genesis calculate multiplication 29 by 13 | 29*13
Genesis show PACKET_ID
Genesis approve PACKET_ID | calculator
Genesis recall multiplication 29 by 13
```

The direct deterministic result is 377. This path makes no model call.
For a teacher evaluation, select a fresh label/expression:

```
Genesis learn local-qwen | arithmetic | multiplication 31 by 17 | 31*17
Genesis pending
```

If teacher verification fails twice, an enabled calculator may return
its own pending packet. Review the returned ID and source before approval.
Do not confuse fallback outcomes with Qwen accuracy. The owner can disable
the calculator source with `Genesis disable local-calculator`.

## Certification

Run `python3 -m unittest test_genesis_core -v` (22 tests) and the full
regression suite. The workspace used for development lacks OpenCV, so the
two existing OpenCV-dependent tests must run in the certified VPS image.
Use the live GENESIS 1.4-A image as the base, overlay only
`genesis_core.py` and `test_genesis_core.py`, verify source, run tests
offline using isolated data, then conduct a backed-up controlled activation.
Leave the newer OMEGA 4.9.0 runtime unchanged.

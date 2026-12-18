# VOSTEK 4.3 — GUNNER Intelligence Bridge
Candidate integration contract; not a deployed service.
1. Vision engine extracts per-subject clean 32x32 and 96x96 patches, embeddings, CIELAB histograms and visible anchors after exclusion masking. Preserve crop provenance and model version.
2. Restricted backend queries verified references using pgvector cosine similarity, aggregates independent source counts per candidate and returns top three distinct uniform candidates, sample IDs and top-two margin. Missing second candidate is not proof of separation.
3. Deterministic evidence gates run independently for family, pattern, country, branch and uniform. Proposed thresholds N>=30 and margin>=0.06 require held-out validation. Textile alone cannot establish country or branch. Ambiguous candidates trigger anchor review; insufficient evidence remains proposal/uncalibrated. Never auto-approve.
4. Director explicitly approves or corrects region. Approval transaction validates authorization, crop revision, rights, duplicate content, taxonomy and provenance; inserts reference and derives counts from independent verified sources. Correction creates new mask revision and invalidates stale proposals before re-scan. Preserve history.
## Restricted tool contract
- query_uniform_candidates(embedding, lab_hist, region_id, model_version): read-only ranked evidence.
- get_disambiguation_anchors(uniform_ids): read-only verified anchors.
- get_calibration_profile(uniform_id, model_version): independent counts and held-out validation status.
- populate_region_form(region_id, taxonomy_payload, evidence_receipt): unapproved proposal only.
- inspect_region_evidence(region_id): authorized crop and evidence provenance.
- update_exclusion_mask(region_id, expected_revision, correction): explicit authorized correction; audit.
- rescan_region(region_id, expected_revision): recompute evidence.
- commit_approved_sample(region_id, uniform_id, expected_revision, approval_id): explicit human approval, single-use authorization, transactional idempotency.
## Security and UI
Use restricted service identity, existing OMEGA controls, encrypted secrets, rate limits and emergency disconnect. No unrestricted SQL or Level 7 privileges for Gunner. Server verifies authorization independently of model output. Audit receipts include sample IDs, scores, counts, model version, region revision, actor and outcome. Annotation Studio chat shows actual evidence and approval/correction/re-scan controls; registry uses the same database. No simulated telemetry in production. New references are searchable without embedding model retraining; this does not guarantee accuracy. Keep 4.2.1 operational until integration and regression tests pass.

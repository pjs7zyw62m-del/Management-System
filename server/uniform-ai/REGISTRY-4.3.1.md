# VOSTEK 4.3.1 — Global Taxonomy & Reference Registry

The registry is a dedicated owner-only workspace alongside Global Disambiguation. Its data is in the existing persistent **SQLite** uniform-core database, not PostgreSQL/pgvector. It does not invent classes, reference images, accuracy, or active country counts.

* Country/service tree uses the existing Dominion country catalog; class counts derive from current owner reference records and revisioned definitions. A definition without samples is a stub, not a trained class.
* Uniform identities use the complete six-field label tuple. Saved identities are fixed to prevent silently relabeling existing references. New identities require an explicit new definition.
* The definition journal is revisioned with optimistic concurrency; entries do not change weights, classification approvals, or existing references.
* Private swatches are paginated and SHA-256 checked on both server and client. Only verified eligible training crops are exposed, never holdouts. The chart is measured mean RGB, not illuminant-normalized CIELAB.
* The 30-independent-training-original target is provisional and does not confer calibrated status. Holdout validation remains separate.
* Reference approval accepts only the current reviewed, exact, clean 96×96 Studio archive region. The owner must confirm provenance and consent. Saving a reference invalidates the current model using the existing group-reference workflow; no automatic retraining.
* A stored registry definition and its revision are attached to an actual comparison receipt if present, displayed as unscored analyst anchors, and retained in review evidence. No fabricated independent match scores.
* JSON import handles one definition as an unsaved draft; saving requires an explicit action. No bulk import or deletes.
* The guarded installer targets the confirmed OS 289 and uniform core 4.3 deployment only. It stages and tests the candidate first, preserves the existing Compose files and training volume, makes an offline backup, verifies the private API and loopback web files, and attempts rollback if activation fails. It is not a general-purpose deployment/migration script. Authenticated device testing remains necessary.

Run tests with:
`node --test tests/vostek-registry.test.mjs tests/blackcell-gunner-intelligence-studio.test.mjs tests/vostek-master04*.test.mjs`
and from this directory `python -m unittest -v test_engine test_archive_jobs test_daily_reports`.

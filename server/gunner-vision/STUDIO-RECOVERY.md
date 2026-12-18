# Gunner Vision Studio recovery 4.0.3B

## Recovery behavior

- The private photo model now uses `qwen3-vl:2b-instruct` (the existing 2B thinking model can remain installed).
- Region mode asks for schema-constrained JSON. If it cannot complete, one bounded plain-text request is attempted, with no region proposals and `complete=false`.
- Ordinary photo questions use plain text. Results remain unverified, and neither mode approves, sorts, nor trains on archive photos.
- The API keeps the existing provider string for Studio 4.0.2 compatibility and returns the actual model name separately.
- Diagnostic logs report response type, termination reason, content length and exception class, not private image or response content.

## Deployment

The production recovery was applied to the separate vision service before this source reconciliation. Do not re-run the fresh-install script against the running backend. The installer now requires the instruction variant to be present in the existing private vision model volume; it does not download models over the internal network.

The existing owner authentication, private network, GENESIS lockdowns, original installer rollback and production Gunner resource limits are unchanged.

## Validation recorded on December 18, 2026

- The instruction model was downloaded and the original model retained.
- In the VPS synthetic image test, structured generation hit its length limit; direct text recognized the red rectangle and blue circle. The fallback produced no automatic regions.
- Anonymous access denial, private network and both GENESIS lockdown checks passed.
- The owner confirmed a real archive photo returned actual visible-color and visual observations through Ask photo. Exact person counts, camouflage and service branch accuracy remain unverified. Automatic garment boxes and learning integration are not validated.
- Source changes here preserve that working behavior; this repository commit does not change or restart the VPS.

Run the software regression tests from this directory: `python3 -m unittest -v test_studio_vision`.

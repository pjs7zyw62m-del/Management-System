# VOSTEK 4.1 perception candidate — Masters 01 and 02

This is an isolated, review-only CPU prototype. It does not modify the
existing Gunner Vision 4.0.3B service, Nginx, website, archive or training
database. It exposes no endpoint and performs no identity, gender,
country, branch, camouflage or tactical analysis.

## Models

- Google MediaPipe Object Detector with EfficientDet-Lite2 float32,
  version 1 (COCO person category only). 448×448 model input.
- Google MediaPipe Image Segmenter with SelfieMulticlass 256×256
  (class 4 is clothing; class 5 is accessories). The model card states
  Apache-2.0 licensing. This is **clothing segmentation**, not a
  shirt-versus-trouser taxonomy. Domain performance on crowded,
  occluded, prone or unusual military photos must be measured.
- Sources: https://developers.google.com/edge/mediapipe/solutions/vision/object_detector
  and https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter
  and https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Multiclass%20Segmentation.pdf

The master downloads public models and a public MediaPipe sample over
HTTPS, records their actual SHA-256 hashes, builds an isolated Python
container, and disables networking for all tests. The segmenter's
official download uses the latest alias; the exact downloaded model
hash is recorded for reproducibility. The package versions for direct
dependencies are pinned; resolved dependencies and image ID are also recorded.

## Region policy

Person boxes are independent proposals from the detector and very-high-IoU
duplicates are suppressed, not counted twice. Count is not ground truth.
For each person crop the segmenter predicts garment pixels, rejects
non-clothing categories and low-confidence pixels, erodes the boundary,
and excludes pixels covered by other person boxes. It proposes only
non-overlapping square textile crops fully inside the remaining
**predicted** clothing mask. It abstains when a sufficient crop cannot
be found. No raw image is saved in results. Mask PNGs and JSON proposals
are saved privately for explicit lab review. The selected clothing areas
may still be wrong: human review is mandatory.

The prototype uses limits of 24 people and 24 proposed regions, a 1200-pixel
maximum input side, 20 MB encoded input and 16 megapixels decoded. It
does not identify upper or lower garments and intentionally provides blank
country, branch and pattern fields. It makes no claim of calibrated
classification confidence.

## Test gate

Ten software tests cover geometry, duplicate filtering, clothing class
selection, overlap exclusions, in-mask patches, abstention and photo limits.
Master 01/02 runs those tests inside the container, then uses a blank image,
a public real photograph and a controlled two-copy composite. These are
smoke tests, not accuracy benchmarks. Actual archive-scene detection,
garment classification and VOSTEK integration remain deferred. Do not
deploy this as a production endpoint or enable automatic reference learning.

Run the exact committed master script on the VPS, passing its own commit
SHA. It creates a release directory under /opt/blackcell/gunner-vision/
perception-lab, writes test results there, and retains the candidate image
without activating any services.

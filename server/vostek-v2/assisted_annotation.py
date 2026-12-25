"""Offline review envelope for assisted garment-only annotations.
No model downloads, automatic person/gear localization, or inference service.
Assistant outputs are proposals, never verified training records.
"""
import re
from policy import HEX, digest, canonical

MAX_SIDE = 1600
MAX_RUNS = 250000

def mask_proposal(crop_sha, width, height, runs, generator, artifact_sha):
    """Canonical binary mask RLE: alternating background/foreground, starts with background."""
    for h in (crop_sha, artifact_sha):
        if not isinstance(h,str) or not HEX.fullmatch(h):
            raise ValueError("Missing artifact identity")
    if type(width) is not int or type(height) is not int or not 1 <= width <= MAX_SIDE or not 1 <= height <= MAX_SIDE:
        raise ValueError("Mask dimensions outside bounds")
    if not isinstance(runs,list) or not 2 <= len(runs) <= MAX_RUNS or any(type(n) is not int or n<0 for n in runs):
        raise ValueError("Invalid binary mask RLE")
    if any(n==0 for n in runs[1:]) or sum(runs)!=width*height:
        raise ValueError("Invalid mask run lengths")
    foreground=sum(runs[1::2])
    if not 0<foreground<width*height:
        raise ValueError("Empty or full mask requires manual annotation")
    if not isinstance(generator,str) or not re.fullmatch(r"[A-Za-z0-9_.-]{1,100}",generator):
        raise ValueError("Versioned generator required")
    body={"cropSha256":crop_sha,"width":width,"height":height,"runs":runs[:],
          "generator":generator,"generatorSha256":artifact_sha}
    return {**body,"proposalId":digest(canonical(body)),"approved":False,"trainingEligible":False}

def review_mask(proposal, corrected_runs, reviewer, *, uniform_only, no_personal_identifiers, rights_reviewed, approved):
    if not all(x is True for x in (uniform_only,no_personal_identifiers,rights_reviewed,approved)):
        raise ValueError("Manual crop, privacy and rights approval required")
    if not isinstance(reviewer,str) or not reviewer.strip() or len(reviewer)>128:
        raise ValueError("Reviewer required")
    original=mask_proposal(proposal["cropSha256"],proposal["width"],proposal["height"],proposal["runs"],
                           proposal["generator"],proposal["generatorSha256"])
    if proposal != original:
        raise ValueError("Proposal identity changed")
    corrected=mask_proposal(proposal["cropSha256"],proposal["width"],proposal["height"],corrected_runs,
                            proposal["generator"],proposal["generatorSha256"])
    body={"proposalId":original["proposalId"],"cropSha256":original["cropSha256"],
          "width":original["width"],"height":original["height"],"runs":corrected["runs"],
          "generator":original["generator"],"generatorSha256":original["generatorSha256"],
          "reviewer":reviewer.strip(),"approved":True,"rightsReviewed":True,
          "uniformOnly":True,"noPersonalIdentifiers":True}
    # Training eligibility additionally requires manifest, split and source-rights checks.
    return {**body,"reviewId":digest(canonical(body)),"trainingEligible":False}

def teacher_proposal(crop_sha, teacher_sha, attributes):
    """Optional local mentor can propose garment appearance only.
    Never propose country/individual affiliation, rank, weapons or operational roles.
    """
    if any(not isinstance(h,str) or not HEX.fullmatch(h) for h in (crop_sha,teacher_sha)):
        raise ValueError("Versioned crop and teacher required")
    if not isinstance(attributes,dict) or not attributes or set(attributes)-{"style","pattern","era","fabric","color"}:
        raise ValueError("Unsupported garment attribute")
    if any(not isinstance(v,str) or not v.strip() or len(v)>128 for v in attributes.values()):
        raise ValueError("Invalid attribute proposal")
    body={"cropSha256":crop_sha,"teacherSha256":teacher_sha,"attributes":dict(attributes)}
    return {**body,"proposalId":digest(canonical(body)),"verified":False,"trainingEligible":False}

def freeze_plan(*, pretrained_backbone_verified, phase):
    """Planning only; random initialization must not freeze unlearned features."""
    if phase not in ("warmup","heads","joint"):
        raise ValueError("Invalid training phase")
    return {"phase":phase,"freezeBackbone":phase=="heads" and pretrained_backbone_verified is True,
            "requirePerHeadEvaluation":True,"autoDeploy":False}

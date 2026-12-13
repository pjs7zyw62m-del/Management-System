"""VOSTEK 3.0 four-partition archival dataset manifest.
Separate format from V1/V2. Does not migrate or mutate existing reference data.
"""
from collections import Counter, defaultdict
from policy import validate_row, canonical, digest, label, MAX_REFS, HEX

SPLITS={"train","val","calibration","test"}

def freeze_unified(rows,root,knowledge_id):
    if not isinstance(knowledge_id,str) or not HEX.fullmatch(knowledge_id):
        raise ValueError("Knowledge snapshot identity required")
    clean=[]
    groups,originals={},{}
    hashes=set()
    partition_classes=defaultdict(Counter)
    training_groups=defaultdict(set)
    for raw in rows:
        if len(clean)>=MAX_REFS:
            raise ValueError("Dataset capacity exceeded")
        split=raw.get("split")
        if split not in SPLITS:
            raise ValueError("Unknown partition")
        # V2 reference validation intentionally supports only three splits.
        r=validate_row({**raw,"split":"val" if split=="calibration" else split},root)
        r["split"]=split
        for table,key in ((groups,r["group"]),(originals,r["sourceHash"])):
            if table.setdefault(key,split)!=split:
                raise ValueError("Related source crosses partitions")
        if r["sha256"] in hashes:
            raise ValueError("Duplicate crop")
        hashes.add(r["sha256"])
        partition_classes[split][label(r)]+=1
        if split=="train":
            training_groups[label(r)].add(r["group"])
        clean.append(r)
    classes=partition_classes["train"]
    if len(classes)<2 or any(len(training_groups[k])<3 for k in classes):
        raise ValueError("At least two classes and three independent training groups per class required")
    for split in ("val","calibration","test"):
        if set(partition_classes[split])!=set(classes):
            raise ValueError("Every trained class requires separate validation, calibration and test references")
    clean.sort(key=lambda r:r["sha256"])
    golden=[r for r in clean if r["split"]=="test"]
    body={"schema":"vostek-3.0-four-partitions","knowledgeId":knowledge_id,"rows":clean,
          "counts":dict(Counter(r["split"] for r in clean)),"goldenId":digest(canonical(golden))}
    return {**body,"datasetId":digest(canonical(body))}

def verify_unified(manifest,root,locked_golden_id):
    """Check content and a separately retained golden-set identity."""
    if manifest.get("schema")!="vostek-3.0-four-partitions":
        raise ValueError("Unified manifest required")
    fresh=freeze_unified(manifest["rows"],root,manifest["knowledgeId"])
    if fresh!=manifest or fresh["goldenId"]!=locked_golden_id:
        raise ValueError("Dataset or locked Golden Benchmark changed")
    return fresh

def engine_plan(*, neural_ready, neural_compatible, resources_ok, knowledge_ready):
    """Routing policy only; V1 suggestions are never calibrated V2 predictions."""
    if not knowledge_ready:
        return {"engine":"none","status":"needs_review","autoSort":False}
    if all(v is True for v in (neural_ready,neural_compatible,resources_ok)):
        return {"engine":"v2-candidate","status":"review_only","autoSort":False}
    return {"engine":"v1-lightweight","status":"review_only","autoSort":False,
            "note":"Use existing V1 only if its separately verified service is available; no V2 confidence claims."}

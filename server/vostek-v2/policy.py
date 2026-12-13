"""VOSTEK V2 offline archival dataset and release policy (no live API).
No web scraping, media movement, automatic verification or model deployment.
All inputs are reviewed, non-identifying, non-explicit uniform-only crops.
"""
import hashlib
import json
import math
import os
import re
import tempfile
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlsplit

SCHEMA = 2
SERVICES = {"Military", "Law Enforcement", "Fire & Rescue", "EMS", "Aviation", "Corrections", "Security", "Other Uniforms"}
SPLITS = {"train", "val", "test"}
FIELDS = ("country", "category", "branch", "style", "era", "pattern")
MAX_REFS = 100_000
MAX_BYTES = 8 * 1024 * 1024
MAX_MANIFEST = 128 * 1024 * 1024
HEX = re.compile(r"^[0-9a-f]{64}$")
LICENSES = {"public-domain", "cc0", "cc-by", "cc-by-sa", "explicit-permission", "owner-authorized"}
# Source identity is provenance, not a blanket license or proof of classification.
SOURCE_CATALOG = {
    "dvids": "https://www.dvidshub.net/",
    "commons": "https://commons.wikimedia.org/",
    "nato": "https://www.nato.int/en/multimedia",
    "fema": "https://www.fema.gov/",
    "government": "Official government archive (individually reviewed)",
    "owner": "Owner-authorized archive",
}

def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False).encode()

def digest(value):
    return hashlib.sha256(value).hexdigest()

def label(row):
    return tuple(row[k] for k in FIELDS)

def string(row, key, limit=512):
    value = row.get(key)
    if not isinstance(value, str) or len(value) > limit or not value.strip():
        raise ValueError("Invalid or missing " + key)
    return value.strip()

def https_url(value):
    try:
        p = urlsplit(value)
        return p.scheme == "https" and bool(p.hostname) and not p.username and not p.password
    except ValueError:
        return False

def checked_file(root, relative):
    root = Path(root).resolve()
    p = Path(relative)
    if p.is_absolute() or ".." in p.parts:
        raise ValueError("Crop must be inside the private dataset directory")
    f = (root / p).resolve()
    if not f.is_relative_to(root) or not f.is_file() or f.stat().st_size > MAX_BYTES or f.stat().st_size == 0:
        raise ValueError("Crop missing, outside dataset, empty or too large")
    return f

def validate_row(row, root):
    if not isinstance(row, dict):
        raise ValueError("Invalid reference")
    for k in ("approved", "rightsReviewed", "uniformOnly", "nonExplicit", "noPersonalIdentifiers", "duplicateReviewed"):
        if row.get(k) is not True:
            raise ValueError("Required manual approval: " + k)
    result = {}
    for k in ("country", "category", "branch", "style", "era", "pattern", "source", "license", "rightsEvidence", "labelEvidence", "group", "split", "crop", "sha256", "sourceHash"):
        result[k] = string(row, k, 1500 if k.endswith("Evidence") else 512)
    if not re.fullmatch(r"[A-Z]{2}", result["country"]) or result["country"] == "ZZ" or result["category"] not in SERVICES:
        raise ValueError("Unsupported country or service")
    if result["source"] not in SOURCE_CATALOG or result["license"] not in LICENSES or result["split"] not in SPLITS:
        raise ValueError("Invalid source, reviewed license or split")
    if result["source"] != "owner" and result["license"] == "owner-authorized":
        raise ValueError("External material requires reviewed external rights")
    result["sourceUrl"] = row.get("sourceUrl", "")
    if not isinstance(result["sourceUrl"], str) or len(result["sourceUrl"]) > 2048:
        raise ValueError("Invalid source URL")
    if result["source"] != "owner" and not https_url(result["sourceUrl"]):
        raise ValueError("External source page is required")
    if result["source"] == "owner" and result["sourceUrl"] and not https_url(result["sourceUrl"]):
        raise ValueError("Invalid source URL")
    if not HEX.fullmatch(result["sha256"]) or not HEX.fullmatch(result["sourceHash"]):
        raise ValueError("Invalid content hashes")
    file = checked_file(root, result["crop"])
    if digest(file.read_bytes()) != result["sha256"]:
        raise ValueError("Crop content changed")
    for k in ("approved", "rightsReviewed", "uniformOnly", "nonExplicit", "noPersonalIdentifiers", "duplicateReviewed"):
        result[k] = True
    return result

def freeze(rows, root, taxonomy_version):
    if not isinstance(taxonomy_version, str) or not re.fullmatch(r"[A-Za-z0-9_.-]{1,80}", taxonomy_version):
        raise ValueError("Version the country and historical taxonomy")
    groups, originals, crops = {}, {}, set()
    clean = []
    for row in rows:
        if len(clean) >= MAX_REFS:
            raise ValueError("Dataset capacity exceeded")
        r = validate_row(row, root)
        split = r["split"]
        for table, key in ((groups, r["group"]), (originals, r["sourceHash"])):
            if table.setdefault(key, split) != split:
                raise ValueError("Dataset leakage: related images cross partitions")
        if r["sha256"] in crops:
            raise ValueError("Duplicate crop")
        crops.add(r["sha256"])
        clean.append(r)
    if not clean:
        raise ValueError("No approved references")
    clean.sort(key=lambda r: r["sha256"])
    counts = Counter(r["split"] for r in clean)
    classes = {s: Counter(label(r) for r in clean if r["split"] == s) for s in SPLITS}
    if len(classes["train"]) < 2 or any(n < 3 for n in classes["train"].values()):
        raise ValueError("Pilot requires two classes and at least three training examples per class")
    train_groups = defaultdict(set)
    for r in clean:
        if r["split"] == "train":
            train_groups[label(r)].add(r["group"])
    if any(len(gs) < 3 for gs in train_groups.values()):
        raise ValueError("At least three independent training groups per pilot class are required")
    if any(set(classes[s]) != set(classes["train"]) for s in ("val", "test")):
        raise ValueError("Each trained class requires separate validation and test examples")
    body = {"schema": SCHEMA, "taxonomy": taxonomy_version, "rows": clean, "counts": dict(counts)}
    return {**body, "datasetId": digest(canonical(body))}

def read_manifest(path, root):
    p = Path(path)
    if p.stat().st_size > MAX_MANIFEST:
        raise ValueError("Manifest too large")
    m = json.loads(p.read_text())
    if m.get("schema") != SCHEMA:
        raise ValueError("Wrong manifest schema")
    check = freeze(m["rows"], root, m["taxonomy"])
    if check != m:
        raise ValueError("Manifest identity or content changed")
    return check

def weekly_ready(approved_new, running, disk_ok, load_ok, backup_ok):
    """Planning gate only: no cron, model load, process launch or auto promotion."""
    return type(approved_new) is int and approved_new >= 50 and not running and disk_ok is True and load_ok is True and backup_ok is True

def fuse(candidates):
    """Combine non-personal archival label evidence. Scores are NOT probabilities.
    A source can abstain by returning None. All results require owner review.
    """
    allowed = {"visual", "text", "reference"}
    if not isinstance(candidates, dict) or set(candidates) - allowed:
        raise ValueError("Unknown evidence source")
    votes = defaultdict(list)
    for source, item in candidates.items():
        if item is None:
            continue
        if not isinstance(item, dict):
            raise ValueError("Invalid evidence")
        country, service = item.get("country"), item.get("category")
        if country is not None and (not isinstance(country, str) or not re.fullmatch(r"[A-Z]{2}", country) or country == "ZZ"):
            raise ValueError("Invalid candidate country")
        if service is not None and service not in SERVICES:
            raise ValueError("Invalid candidate service")
        if country:
            votes["country"].append((source, country))
        if service:
            votes["category"].append((source, service))
    conflict = any(len({v for _, v in vals}) > 1 for vals in votes.values())
    result = {}
    for k in ("country", "category"):
        vals = votes[k]
        unique = {v for _, v in vals}
        result[k] = next(iter(unique)) if len(unique) == 1 else None
    supported = not conflict and all(len(votes[k]) >= 2 and result[k] for k in ("country", "category"))
    return {"candidate": result, "evidence": dict(votes), "conflict": conflict,
            "status": "suggested" if supported else "needs_review", "verified": False, "autoSort": False}

def evaluation(expected, predictions):
    """Abstention counts as not correct, separate accuracy from coverage."""
    if not expected or len(expected) != len(predictions):
        raise ValueError("Independent test data required")
    totals, correct_by = Counter(), Counter()
    correct = accepted = 0
    for truth, guess in zip(expected, predictions):
        totals[tuple(truth)] += 1
        if guess is not None:
            accepted += 1
            if tuple(truth) == tuple(guess):
                correct += 1
                correct_by[tuple(truth)] += 1
    n = len(expected)
    # Wilson lower bound; the independence assumption still needs source-group review.
    p, z = correct / n, 1.959963984540054
    lower = (p + z*z/(2*n) - z*math.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n)
    return {"total": n, "correct": correct, "accepted": accepted, "accuracy": p,
            "coverage": accepted/n, "selectiveAccuracy": correct/accepted if accepted else None,
            "wilsonLower95": max(0.0, lower),
            "classes": [{"label": list(k), "total": v, "correct": correct_by[k]} for k,v in sorted(totals.items())],
            "autoSort": False}

def promotion_check(report, baseline=None):
    """Eligibility for human review only; never update a production pointer."""
    total = report.get("total", 0)
    classes = report.get("classes", [])
    # Conservative pilot gate, not a claim of global statistical independence.
    return bool(total >= 100 and classes and report.get("accuracy", 0) >= .99
                and report.get("wilsonLower95", 0) >= .95
                and all(c["total"] >= 20 and c["correct"]/c["total"] >= .95 for c in classes)
                and (baseline is None or report["accuracy"] >= baseline))

def atomic_json(path, value):
    path = Path(path)
    fd, temporary = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    tmp = Path(temporary)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(canonical(value) + b"\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            tmp.unlink()

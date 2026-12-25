"""Version-matched local reference gallery for reviewed archival labels.
The neural encoder is frozen; adding a reviewed reference does not retrain it.
Similarity is not confidence and never verifies or moves media.
"""
import math
from collections import defaultdict
from policy import HEX, FIELDS, SERVICES

DIM = 384
LIMIT = 10000

def normalized(vector):
    if not isinstance(vector, (list, tuple)) or len(vector) != DIM or any(type(v) not in (int,float) or not math.isfinite(v) for v in vector):
        raise ValueError("Invalid embedding")
    norm = math.sqrt(sum(v*v for v in vector))
    if not math.isfinite(norm) or norm < 1e-12:
        raise ValueError("Invalid embedding norm")
    return [v/norm for v in vector]

def query(gallery, vector, model_sha, limit=5):
    if not isinstance(model_sha, str) or not HEX.fullmatch(model_sha) or gallery.get("modelSha256") != model_sha:
        raise ValueError("Gallery encoder version mismatch")
    if type(limit) is not int or not 1 <= limit <= 20:
        raise ValueError("Invalid result limit")
    rows = gallery.get("rows")
    if not isinstance(rows, list) or len(rows) > LIMIT:
        raise ValueError("Invalid gallery size")
    v = normalized(vector)
    matches = defaultdict(list)
    seen = set()
    for row in rows:
        h = row.get("sha256")
        if not isinstance(h,str) or not HEX.fullmatch(h) or h in seen or row.get("approved") is not True:
            raise ValueError("Unapproved or duplicate gallery reference")
        seen.add(h)
        labels = tuple(row.get(k) for k in FIELDS)
        if any(not isinstance(k,str) or not k.strip() or len(k)>512 for k in labels) or labels[1] not in SERVICES:
            raise ValueError("Invalid gallery label")
        e = normalized(row["embedding"])
        score = sum(a*b for a,b in zip(v,e))
        matches[labels].append(score)
    ranked=[]
    for labels, scores in matches.items():
        scores.sort(reverse=True)
        # Use the best two examples; one exemplar remains an explicit weak candidate.
        ranked.append({"labels":dict(zip(FIELDS,labels)),"similarity":round(sum(scores[:2])/min(2,len(scores)),5),
                       "references":len(scores)})
    ranked.sort(key=lambda r:r["similarity"],reverse=True)
    return {"candidates":ranked[:limit],"verified":False,"autoSort":False,
            "scoreType":"uncalibrated cosine similarity","status":"needs_review"}

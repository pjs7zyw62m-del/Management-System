"""Offline acquisition planning and duplicate screening for reviewed garment crops.
No scraping, network fetches, automatic label assignment or deletion.
"""
from collections import Counter
import io
import re
from policy import HEX, SERVICES, MAX_BYTES, digest

HASH = re.compile(r"^[0-9a-f]{16}$")
MAX_INDEX = 100000

def fingerprint(raw):
    from PIL import Image, ImageOps
    if not isinstance(raw,bytes) or not 0<len(raw)<=MAX_BYTES:
        raise ValueError("Invalid crop size")
    with Image.open(io.BytesIO(raw)) as image:
        if image.format not in {"JPEG","PNG","WEBP"} or image.width*image.height>12_000_000 or getattr(image,"n_frames",1)!=1:
            raise ValueError("Unsupported crop")
        pixels=list(ImageOps.exif_transpose(image).convert("L").resize((9,8),Image.Resampling.LANCZOS).getdata())
    # Difference hash, not a guarantee of crop-resistant duplicate detection.
    value=0
    for y in range(8):
        for x in range(8):
            value=(value<<1)|int(pixels[y*9+x]>pixels[y*9+x+1])
    return {"sha256":digest(raw),"dhash":f"{value:016x}"}

def screen(candidate, index, threshold=5):
    if type(threshold) is not int or not 0<=threshold<=8:
        raise ValueError("Invalid screening threshold")
    if not isinstance(index,list) or len(index)>MAX_INDEX:
        raise ValueError("Index size outside bounds")
    def check(row):
        if not HEX.fullmatch(str(row.get("sha256",""))) or not HASH.fullmatch(str(row.get("dhash",""))):
            raise ValueError("Invalid fingerprint")
    check(candidate)
    exact=False
    matches=[]
    a=int(candidate["dhash"],16)
    for row in index:
        check(row)
        if row["sha256"]==candidate["sha256"]:
            exact=True
        else:
            distance=(a^int(row["dhash"],16)).bit_count()
            if distance<=threshold:
                matches.append((distance,row["sha256"]))
    matches.sort()
    return {"status":"exact_duplicate" if exact else "duplicate_review" if matches else "rights_and_label_review",
            "nearMatches":[{"sha256":h,"distance":d} for d,h in matches[:20]],
            "nearMatchCount":len(matches),"approved":False,"delete":False}

def gap_plan(approved_rows, category_targets):
    """Balance broad archival garment categories only; counts are not accuracy."""
    if not isinstance(approved_rows,list) or len(approved_rows)>MAX_INDEX:
        raise ValueError("Invalid approved reference list")
    if not isinstance(category_targets,dict) or set(category_targets)-SERVICES:
        raise ValueError("Unsupported service")
    if any(type(n) is not int or not 1<=n<=10000 for n in category_targets.values()):
        raise ValueError("Invalid sample target")
    counts=Counter()
    seen=set()
    for row in approved_rows:
        if row.get("approved") is not True or row.get("rightsReviewed") is not True or row.get("split")!="train":
            continue
        category=row.get("category")
        h=row.get("sha256")
        if category not in SERVICES or not isinstance(h,str) or not HEX.fullmatch(h):
            raise ValueError("Invalid approved reference")
        if h not in seen:
            counts[category]+=1
            seen.add(h)
    result=[{"category":k,"approvedTraining":counts[k],"target":v,"deficit":max(0,v-counts[k])} for k,v in category_targets.items()]
    return sorted(result,key=lambda r:(-r["deficit"],r["category"]))

"""Owner-selected uniform crops only. No arbitrary archive browsing or model inference."""
import base64
import hashlib
import math
from datetime import datetime,timezone

CROP_LENGTH=96*96*3
LABELS=("country","category","branch","style","era","pattern")
OPERATION="vostek.uniform.compare"

def compare_uniforms(token,crops,request,url):
    if not isinstance(crops,list) or not 1<=len(crops)<=4:
        raise ValueError("Select one to four independent uniform regions")
    verified=[]
    for crop in crops:
        if not isinstance(crop,str) or len(crop)!=CROP_LENGTH*4//3:
            raise ValueError("Invalid uniform crop length")
        try:raw=base64.b64decode(crop,validate=True)
        except Exception:raise ValueError("Invalid uniform crop") from None
        if len(raw)!=CROP_LENGTH:raise ValueError("Invalid uniform crop size")
        verified.append((crop,hashlib.sha256(raw).hexdigest()))
    regions=[]
    for i,(crop,digest) in enumerate(verified,1):
        data=request(url,{"action":"compare","crop":crop,"uniformOnly":True,"nonExplicit":True},token,20)
        if not isinstance(data,dict) or data.get("ok") is not True:raise ValueError("VOSTEK comparison unavailable")
        p=data.get("prediction")
        if not isinstance(p,dict) or p.get("reviewOnly") is not True:raise ValueError("Invalid prediction")
        score,margin=p.get("score"),p.get("margin")
        if any(type(v) not in (int,float) or not math.isfinite(v) or not -1<=v<=2 for v in (score,margin)):raise ValueError("Invalid similarity evidence")
        mode=p.get("mode")
        if mode not in ("reference_similarity","multi_class"):raise ValueError("Unknown comparison mode")
        labels={}
        for k in LABELS:
            v=p.get(k,"")
            if not isinstance(v,str) or len(v)>1000:raise ValueError("Invalid uniform label")
            labels[k]=v[:200]
        examples=p.get("examples")
        if type(examples) is not int or examples<1:raise ValueError("Invalid reference count")
        supported=mode=="multi_class" and p.get("supported") is True
        regions.append({"region":i,"crop_sha256":digest,"labels":labels,"score":score,"margin":margin,"examples":examples,"supported":supported,"mode":mode,"version":str(p.get("version","unknown"))[:80]})
    return {"source":"VOSTEK owner-trained uniform comparison","captured_at":datetime.now(timezone.utc).isoformat(),"regions":regions,"limitations":"Garment-only crop matches, review required; scores are not calibrated probabilities. No personal identity or archive labels inferred or changed."}

def render_uniform_report(report):
    lines=["Director, I received the following private VOSTEK uniform comparison results.","Captured: "+report["captured_at"]]
    for r in report["regions"]:
        labels=" / ".join(v for v in r["labels"].values() if v and v not in ("Unassigned","Unclassified")) or "Unknown"
        status="Supported candidate — review required" if r["supported"] else "Unconfirmed nearest reference"
        lines.extend(["",f"Region {r['region']}: {status}",labels,f"Similarity {r['score']:.3f}; margin {r['margin']:.3f}; reference examples {r['examples']}."])
        if r["mode"]=="reference_similarity":lines.append("Only one learned class is available; branch identification is not confirmed.")
    lines.extend(["",report["limitations"]])
    return "\n".join(lines)

"""Automatic uniform candidates; no verified identity or automatic sorting."""
import base64
import io
import json
import math
import re
import uuid
from contextlib import closing
from datetime import datetime,timezone
from PIL import Image
from uniform_scan_store import ScanStore,scan_query as original_query,SCAN_READ
from uniform_visual_connector import LABELS
from uniform_auto_detect import MAX_JPEG

IDENTIFY="vostek.uniform.identify"

def candidate_crops(image,record):
    raw=base64.b64decode(image,validate=True)
    if len(raw)>MAX_JPEG:raise ValueError("Preview too large")
    import hashlib
    if hashlib.sha256(raw).hexdigest()!=record["preview_hash"]:raise ValueError("Preview mismatch")
    with Image.open(io.BytesIO(raw)) as im:
        if im.format!="JPEG" or not 64<=min(im.size)<=max(im.size)<=640:raise ValueError("Invalid preview")
        w,h=im.size;rgb=im.convert("RGB")
        crops=[]
        for r in record["detection"]["regions"]:
            x,y,rw,rh=(r[k] for k in ("x","y","w","h"))
            if not all(math.isfinite(v) for v in (x,y,rw,rh)) or x<0 or y<0 or rw<=0 or rh<=0 or x+rw>1.00001 or y+rh>1.00001:raise ValueError("Invalid crop")
            box=(round(x*w),round(y*h),min(w,round((x+rw)*w)),min(h,round((y+rh)*h)))
            if box[2]<=box[0] or box[3]<=box[1]:raise ValueError("Empty crop")
            crops.append(base64.b64encode(rgb.crop(box).resize((96,96),Image.Resampling.BILINEAR).tobytes()).decode())
        return crops

def analyze(token,image,record,request,url):
    crops=candidate_crops(image,record)
    result={"regions":[],"status":"no_regions","trained_at":None,"review_required":True}
    if not crops:return result
    predictions=[];trained=None
    # One 36 KiB crop per request fits the existing VOSTEK 64 KiB proxy limit.
    for crop in crops:
        data=request(url,{"action":"compare_auto_candidates","crops":[crop],"nonExplicit":True,"automaticCropConsent":True},token,12)
        if not isinstance(data,dict) or data.get("ok") is not True or data.get("automatic") is not True or data.get("reviewRequired") is not True:raise ValueError("Automatic VOSTEK comparison unavailable")
        items=data.get("predictions");current=data.get("trainedAt")
        if not isinstance(current,str) or not 1<=len(current)<=80 or not isinstance(items,list) or len(items)!=1:raise ValueError("Invalid automatic comparison response")
        if trained is not None and current!=trained:raise ValueError("VOSTEK model changed during comparison; retry")
        trained=current;predictions.extend(items)
    for i,p in enumerate(predictions,1):
        if not isinstance(p,dict) or p.get("reviewOnly") is not True or p.get("mode") not in ("reference_similarity","multi_class"):raise ValueError("Invalid prediction")
        score,margin=p.get("score"),p.get("margin")
        if any(type(v) not in (int,float) or not math.isfinite(v) or not -1<=v<=2 for v in (score,margin)):raise ValueError("Invalid similarity")
        labels={}
        for k in LABELS:
            v=p.get(k,"")
            if not isinstance(v,str) or len(v)>1000:raise ValueError("Invalid label")
            labels[k]=v[:200]
        examples=p.get("examples")
        if type(examples) is not int or examples<1:raise ValueError("Invalid example count")
        result["regions"].append({"region":i,"labels":labels,"score":score,"margin":margin,"examples":examples,"supported":p["mode"]=="multi_class" and p.get("supported") is True,"mode":p["mode"]})
    result.update(status="candidates",trained_at=trained)
    return result

class IdentificationStore(ScanStore):
    def __init__(self,path):
        super().__init__(path)
        with closing(self.connect()) as db,db:
            db.execute("""CREATE TABLE IF NOT EXISTS uniform_auto_candidates(owner TEXT NOT NULL,id TEXT PRIMARY KEY,scan_id TEXT NOT NULL,created TEXT NOT NULL,model_key TEXT NOT NULL,payload TEXT NOT NULL,UNIQUE(owner,scan_id,model_key))""")
    def save_candidates(self,owner,scan_id,result):
        self.get(owner,scan_id)
        key=result["trained_at"] or "no-regions"
        with closing(self.connect()) as db,db:
            db.execute("INSERT OR IGNORE INTO uniform_auto_candidates VALUES(?,?,?,?,?,?)",(owner,str(uuid.uuid4()),scan_id,datetime.now(timezone.utc).isoformat(),key,json.dumps(result,allow_nan=False)))
            row=db.execute("SELECT id,created,payload FROM uniform_auto_candidates WHERE owner=? AND scan_id=? AND model_key=?",(owner,scan_id,key)).fetchone()
        return {"id":row["id"],"created":row["created"],**json.loads(row["payload"])}
    def list(self,owner,limit=100):
        rows=super().list(owner,limit)
        with closing(self.connect()) as db:
            for r in rows:
                a=db.execute("SELECT id,created,payload FROM uniform_auto_candidates WHERE owner=? AND scan_id=? ORDER BY created DESC,id DESC LIMIT 1",(owner,r["id"])).fetchone()
                if a:r["automatic"]={"id":a["id"],"created":a["created"],**json.loads(a["payload"])}
        return rows

def branch_filter(question):
    q=re.sub(r"^\s*gunner[,:]\s*","",question.strip(),flags=re.I).lower().rstrip("?.!")
    m=re.fullmatch(r"(?:show|find|list)(?: me)? (?:uniform scan (?:candidates|results) for|uniform candidates for) (marines?|marine corps|navy|army|air force|coast guard|space force)",q)
    if not m:return None
    return {"marine":"marine corps","marines":"marine corps"}.get(m[1],m[1])

def scan_query(question):
    return original_query(question) or branch_filter(question) is not None

def scan_summary(records,question=""):
    wanted=branch_filter(question)
    lines=["Director, latest archived uniform scan evidence (not a live scan)."]
    for r in records:
        evidence=r.get("comparison") or r.get("automatic")
        prefix=r["name"][:120]+" ["+r["photo_hash"][:8]+"]: "
        if not evidence:
            if not wanted:lines.append(prefix+str(len(r["detection"]["regions"]))+" torso proposals; not classified.")
            continue
        entries=[]
        for p in evidence["regions"]:
            if wanted and wanted not in p["labels"].get("branch","").lower():continue
            label=" / ".join(v for k,v in p["labels"].items() if k in ("country","branch","style","pattern") and v not in ("","Unassigned","Unclassified"))
            status="candidate; review required" if p["supported"] else "unconfirmed nearest reference"
            entries.append(f"{label or 'Unknown'} ({status}; similarity {p['score']:.3f})")
        if entries:lines.append(prefix+"; ".join(entries))
        elif not wanted:lines.append(prefix+"No candidate regions.")
    if len(lines)==1:lines.append("No matching archived evidence. Scan selected archive photos first.")
    lines.append("Automatic torso crops are not verified garment regions. Similarity is not probability. No archive labels were changed.")
    return "\n".join(lines)

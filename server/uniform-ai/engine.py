"""BLACKCELL Uniform Intelligence Core V1: owner-trained CPU classifier.
No pretrained weights, external inference, or person identity features.
Reference vectors and model are persisted on the server; only verified uniform crops.
"""
import base64
import hashlib
import json
import math
import os
import re
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path
from datetime import datetime, timezone

VERSION = "blackcell-uniform-core-v1"
SIDE = 96
BYTES = SIDE * SIDE * 3
SERVICES = {"Military", "Law Enforcement", "Fire & Rescue", "EMS", "Aviation", "Corrections", "Security", "Other Uniforms"}
MAX_REFS = 10000
LABELS = ("country", "category", "branch", "style", "era", "pattern")

def unit(v):
    n = math.sqrt(sum(x*x for x in v))
    return [x/n for x in v] if n else [0.0 for x in v]

def features(raw):
    """Spatial color statistics, color histograms and oriented luminance gradients."""
    if len(raw) != BYTES:
        raise ValueError("Expected a 96 x 96 RGB uniform crop.")
    hist = [0.0] * 64
    cells = [[0.0] * 12 for _ in range(16)]
    gray = [0.0] * (SIDE*SIDE)
    for y in range(SIDE):
        for x in range(SIDE):
            i = y*SIDE+x
            r,g,b = raw[i*3:i*3+3]
            hist[(r//64)*16+(g//64)*4+b//64] += 1
            c = cells[(y//24)*4+x//24]
            for j,v in enumerate((r,g,b)):
                c[j] += v/255
                c[j+3] += (v/255)**2
            gray[i] = (0.2126*r+0.7152*g+0.0722*b)/255
    for y in range(1,SIDE-1):
        for x in range(1,SIDE-1):
            i = y*SIDE+x
            dx = gray[i+1]-gray[i-1]
            dy = gray[i+SIDE]-gray[i-SIDE]
            a = int((math.atan2(dy,dx)%math.pi)/math.pi*6)%6
            cells[(y//24)*4+x//24][6+a] += math.hypot(dx,dy)
    color = unit(hist)
    spatial = []
    texture = []
    for c in cells:
        means = [v/576 for v in c[:3]]
        spatial.extend(means + [math.sqrt(max(0,c[j+3]/576-means[j]**2)) for j in range(3)])
        texture.extend(unit(c[6:]))
    return unit([v*0.5 for v in color]+[v*0.3 for v in unit(spatial)]+[v*0.6 for v in unit(texture)])

def label(r):
    return tuple(r[k] for k in LABELS)

def train(rows):
    groups = defaultdict(list)
    seen=set()
    holdouts={r.get("originalHash",r["hash"]) for r in rows if r["role"]=="holdout"}
    for r in rows:
        original=r.get("originalHash",r["hash"])
        key=(original,label(r))
        if r["role"] == "train" and original not in holdouts and key not in seen:
            seen.add(key)
            groups[label(r)].append(r["vector"])
    eligible = {k: vs for k,vs in groups.items() if len(vs)>=3}
    if len(eligible)<2:
        raise ValueError("Need at least two distinct uniform classes, with three verified training examples per class.")
    classes = []
    for k,vs in sorted(eligible.items()):
        centroid = unit([sum(col)/len(vs) for col in zip(*vs)])
        classes.append({"labels": dict(zip(LABELS,k)), "centroid": centroid, "examples":len(vs)})
    return {"version": VERSION, "classes": classes, "trainedAt":datetime.now(timezone.utc).isoformat()}

def predict(model, vector):
    ranked = sorted(((sum(a*b for a,b in zip(c["centroid"],vector)),i,c) for i,c in enumerate(model["classes"])), reverse=True, key=lambda x:x[0])
    score,_,best = ranked[0]
    margin = score-ranked[1][0]
    supported = score>=0.86 and margin>=0.06
    return {**best["labels"],"score":round(score,4),"margin":round(margin,4),"examples":best["examples"],"supported":supported,"reviewOnly":True,"version":VERSION}

def validate(model, rows):
    cases = [r for r in rows if r["role"]=="holdout"]
    covered = correct = correct_country_service = 0
    details=[]
    for r in cases:
        p=predict(model,r["vector"])
        covered += int(p["supported"])
        same = label(p)==label(r)
        correct += int(p["supported"] and same)
        correct_country_service += int(p["supported"] and p["country"]==r["country"] and p["category"]==r["category"])
        details.append({"name":r["name"],"expected":dict(zip(LABELS,label(r))),"prediction":p})
    return {"total":len(cases),"covered":covered,"correct":correct,"correctCountryService":correct_country_service,"details":details,"autoSort":False}

def decode_crop(encoded):
    if not isinstance(encoded,str) or len(encoded)!=BYTES*4//3:
        raise ValueError("Invalid crop length.")
    try:
        raw=base64.b64decode(encoded,validate=True)
    except Exception:
        raise ValueError("Invalid crop encoding.") from None
    if len(raw)!=BYTES:
        raise ValueError("Invalid crop size.")
    return raw

def check_reference(r):
    if not isinstance(r,dict) or r.get("verified") is not True or r.get("uniformOnly") is not True or r.get("nonExplicit") is not True:
        raise ValueError("Reference must be verified, non-explicit and uniform-only.")
    if not re.fullmatch(r"[A-Z]{2}",str(r.get("country",""))) or r["country"]=="ZZ" or r.get("category") not in SERVICES:
        raise ValueError("Invalid country or service.")
    if r.get("role") not in ("train","holdout") or r.get("source") not in ("archive","licensed"):
        raise ValueError("Invalid reference role or source.")
    if not re.fullmatch(r"[0-9a-f]{64}",str(r.get("hash",""))):
        raise ValueError("Invalid original hash.")
    for k in (*LABELS,"name","notes","sourceUrl","license"):
        if not isinstance(r.get(k),str) or len(r[k])>1000:
            raise ValueError("Invalid reference metadata.")
    if r["source"]=="licensed" and (not r["sourceUrl"].startswith("https://") or not r["license"].strip()):
        raise ValueError("Source and license are required.")
    certainty=r.get("branchStatus","unspecified")
    lifecycle=r.get("uniformStatus","unknown")
    if certainty not in ("unspecified","verified","shared","unknown"):
        raise ValueError("Invalid branch certainty.")
    if lifecycle not in ("unknown","current","historical"):
        raise ValueError("Invalid uniform lifecycle.")
    if certainty in ("shared","unknown") and r["branch"]!="Unassigned":
        raise ValueError("Shared or unknown branch must remain Unassigned.")
    if certainty=="verified" and r["branch"] in ("","Unassigned"):
        raise ValueError("Verified branch requires a branch name.")
    return {**{k:r[k] for k in (*LABELS,"name","notes","sourceUrl","license","hash","role","source","verified")},"branchStatus":certainty,"uniformStatus":lifecycle}

class Store:
    def __init__(self,root):
        os.umask(0o077)
        root=Path(root)
        root.mkdir(mode=0o700,parents=True,exist_ok=True)
        self.path=root/"uniform-ai.sqlite3"
        with self.connect() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS refs(owner TEXT NOT NULL, hash TEXT NOT NULL, crop_hash TEXT NOT NULL, metadata TEXT NOT NULL, crop BLOB NOT NULL, vector TEXT NOT NULL, PRIMARY KEY(owner,hash), UNIQUE(owner,crop_hash));
            CREATE TABLE IF NOT EXISTS models(owner TEXT PRIMARY KEY, payload TEXT NOT NULL);
            """)
    def connect(self):
        return sqlite3.connect(self.path,timeout=10)
    def rows(self,owner,include_vectors=False):
        with self.connect() as db:
            records=db.execute("SELECT metadata,vector FROM refs WHERE owner=? ORDER BY hash",(owner,)).fetchall()
        return [{**json.loads(m),**({"vector":json.loads(v)} if include_vectors else {}),"model":VERSION,"indexed":True} for m,v in records]
    def add(self,owner,r,raw):
        m=check_reference(r)
        crop_hash=hashlib.sha256(raw).hexdigest()
        m["updatedAt"]=datetime.now(timezone.utc).isoformat()
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            for (metadata,) in db.execute("SELECT metadata FROM refs WHERE owner=?",(owner,)):
                old=json.loads(metadata)
                if old.get("originalHash",old["hash"])==m["hash"]:
                    raise ValueError("Original already has a reference; use grouped classifications.")
            if db.execute("SELECT count(*) FROM refs WHERE owner=?",(owner,)).fetchone()[0]>=MAX_REFS:
                raise ValueError("Training library limit reached.")
            try:
                db.execute("INSERT INTO refs VALUES(?,?,?,?,?,?)",(owner,m["hash"],crop_hash,json.dumps(m),raw,json.dumps(features(raw))))
            except sqlite3.IntegrityError:
                raise ValueError("Original or identical crop already exists. Remove the existing reference before replacing it.") from None
            db.execute("DELETE FROM models WHERE owner=?",(owner,))
        return m
    def add_group(self,owner,r,raw):
        # Keep the original identity distinct from the group key. Same source
        # cannot cross the training/holdout boundary or inflate class counts.
        m=check_reference(r)
        original=m["hash"]
        key=hashlib.sha256(("uniform-group-v1:"+original+":"+json.dumps(label(m),ensure_ascii=False,separators=(",",":"))).encode()).hexdigest()
        crop_hash=hashlib.sha256(raw).hexdigest()
        m["originalHash"]=original
        m["hash"]=key
        m["updatedAt"]=datetime.now(timezone.utc).isoformat()
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            rows=db.execute("SELECT hash,metadata,crop_hash FROM refs WHERE owner=?",(owner,)).fetchall()
            for h,metadata,ch in rows:
                old=json.loads(metadata)
                if old.get("originalHash",h)!=original:
                    continue
                if old["role"]!=m["role"]:
                    raise ValueError("All references from one original must use the same training or validation role.")
                if h==key:
                    if ch==crop_hash and all(old.get(k)==m.get(k) for k in (*LABELS,"role","source","license","sourceUrl","notes")) and old.get("branchStatus","unspecified")==m["branchStatus"] and old.get("uniformStatus","unknown")==m["uniformStatus"]:
                        return old
                    raise ValueError("This classification already exists for the original; remove it before replacing.")
                if label(old)==label(m):
                    raise ValueError("This classification already exists for the original.")
            if len(rows)>=MAX_REFS:
                raise ValueError("Training library limit reached.")
            try:
                db.execute("INSERT INTO refs VALUES(?,?,?,?,?,?)",(owner,key,crop_hash,json.dumps(m),raw,json.dumps(features(raw))))
            except sqlite3.IntegrityError:
                raise ValueError("Identical crop already exists. No new reference saved.") from None
            db.execute("DELETE FROM models WHERE owner=?",(owner,))
        return m
    def remove(self,owner,h):
        with self.connect() as db:
            db.execute("DELETE FROM refs WHERE owner=? AND hash=?",(owner,h))
            db.execute("DELETE FROM models WHERE owner=?",(owner,))
    def train(self,owner):
        model=train(self.rows(owner,True))
        with self.connect() as db:
            db.execute("INSERT INTO models VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET payload=excluded.payload",(owner,json.dumps(model)))
        return {"version":VERSION,"classes":len(model["classes"]),"trainedAt":model["trainedAt"]}
    def model(self,owner):
        with self.connect() as db:
            row=db.execute("SELECT payload FROM models WHERE owner=?",(owner,)).fetchone()
        if not row:
            raise ValueError("Train the server model on the current references first.")
        model=json.loads(row[0])
        if model.get("version")!=VERSION:
            raise ValueError("Retrain for the current model version.")
        return model

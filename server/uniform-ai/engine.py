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
from archive_jobs import ArchiveJobs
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
    if not eligible:
        raise ValueError("Need at least one uniform class with three verified independent training photographs.")
    classes = []
    for k,vs in sorted(eligible.items()):
        centroid = unit([sum(col)/len(vs) for col in zip(*vs)])
        classes.append({"labels": dict(zip(LABELS,k)), "centroid": centroid, "examples":len(vs)})
    return {"version": VERSION, "classes": classes, "mode":"reference_similarity" if len(classes)==1 else "multi_class", "trainedAt":datetime.now(timezone.utc).isoformat()}

def ranked_classes(model, vector):
    return sorted(((sum(a*b for a,b in zip(c["centroid"],vector)),i,c) for i,c in enumerate(model["classes"])), reverse=True, key=lambda x:x[0])

def predict(model, vector):
    ranked = ranked_classes(model, vector)
    score,_,best = ranked[0]
    single = len(ranked)==1
    margin = 0.0 if single else score-ranked[1][0]
    supported = not single and score>=0.86 and margin>=0.06
    return {**best["labels"],"score":round(score,4),"margin":round(margin,4),"examples":best["examples"],"supported":supported,"reviewOnly":True,"mode":"reference_similarity" if single else "multi_class","version":VERSION}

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
    return {k:r[k] for k in (*LABELS,"name","notes","sourceUrl","license","hash","role","source","verified")}

REGISTRY_SCHEMA = "vostek-registry-v1"
REGISTRY_TARGET = 30

def registry_labels(value):
    if not isinstance(value, dict):
        raise ValueError("A uniform definition is required.")
    result = {}
    for key in LABELS:
        val = value.get(key)
        if not isinstance(val, str) or len(val) > 1000:
            raise ValueError("Invalid uniform definition field: " + key)
        result[key] = val
    if not re.fullmatch(r"[A-Z]{2}", result["country"]) or result["country"] == "ZZ" or result["category"] not in SERVICES:
        raise ValueError("Select a country and service.")
    if not result["branch"].strip() or not result["style"].strip():
        raise ValueError("Branch and uniform category are required.")
    return result

def registry_id(labels):
    return "registry-" + hashlib.sha256(json.dumps([labels[k] for k in LABELS], ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()

def registry_definition(payload):
    if not isinstance(payload, dict) or payload.get("schema") != REGISTRY_SCHEMA:
        raise ValueError("Invalid registry definition.")
    labels = registry_labels(payload.get("labels"))
    anchors = payload.get("anchors", [])
    if not isinstance(anchors, list) or len(anchors) > 32 or any(not isinstance(x,str) or not x.strip() or len(x)>160 for x in anchors):
        raise ValueError("Supply at most 32 bounded anchor descriptions.")
    notes = payload.get("notes", "")
    if not isinstance(notes, str) or len(notes)>2000:
        raise ValueError("Registry notes are too long.")
    return {"schema": REGISTRY_SCHEMA, "labels": labels, "anchors": list(dict.fromkeys(x.strip() for x in anchors)), "notes": notes}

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
            CREATE TABLE IF NOT EXISTS vostek_journal(owner TEXT NOT NULL, scope TEXT NOT NULL, record_id TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL, saved_at TEXT NOT NULL, PRIMARY KEY(owner,scope,record_id,revision));
            CREATE TABLE IF NOT EXISTS vostek_ref_history(owner TEXT NOT NULL, hash TEXT NOT NULL, crop_hash TEXT NOT NULL, metadata TEXT NOT NULL, crop BLOB NOT NULL, vector TEXT NOT NULL, archived_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS vostek_model_history(owner TEXT NOT NULL, payload TEXT NOT NULL, archived_at TEXT NOT NULL);
            CREATE TRIGGER IF NOT EXISTS vostek_refs_before_delete BEFORE DELETE ON refs BEGIN INSERT INTO vostek_ref_history VALUES(OLD.owner,OLD.hash,OLD.crop_hash,OLD.metadata,OLD.crop,OLD.vector,strftime('%Y-%m-%dT%H:%M:%fZ','now')); END;
            CREATE TRIGGER IF NOT EXISTS vostek_refs_before_update BEFORE UPDATE ON refs BEGIN INSERT INTO vostek_ref_history VALUES(OLD.owner,OLD.hash,OLD.crop_hash,OLD.metadata,OLD.crop,OLD.vector,strftime('%Y-%m-%dT%H:%M:%fZ','now')); END;
            CREATE TRIGGER IF NOT EXISTS vostek_models_before_delete BEFORE DELETE ON models BEGIN INSERT INTO vostek_model_history VALUES(OLD.owner,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now')); END;
            CREATE TRIGGER IF NOT EXISTS vostek_models_before_update BEFORE UPDATE ON models BEGIN INSERT INTO vostek_model_history VALUES(OLD.owner,OLD.payload,strftime('%Y-%m-%dT%H:%M:%fZ','now')); END;
            """)
        self.archive_jobs=ArchiveJobs(self.path)
        from daily_reports import DailyReports
        self.daily_reports=DailyReports(self.path)
    def connect(self):
        return sqlite3.connect(self.path,timeout=10)
    def journal_list(self,owner,scope):
        if scope not in ("knowledge","scanner","annotation","validation","comparison","registry"):
            raise ValueError("Invalid VOSTEK scope.")
        with self.connect() as db:
            rows=db.execute("""SELECT j.record_id,j.revision,j.payload,j.saved_at FROM vostek_journal j
                WHERE j.owner=? AND j.scope=? AND j.revision=(SELECT max(k.revision) FROM vostek_journal k
                WHERE k.owner=j.owner AND k.scope=j.scope AND k.record_id=j.record_id)
                ORDER BY j.record_id""",(owner,scope)).fetchall()
        return [{"id":i,"revision":v,"payload":json.loads(p),"savedAt":t} for i,v,p,t in rows]

    def journal_save(self,owner,scope,record_id,expected,payload):
        if scope not in ("knowledge","scanner","annotation","validation","comparison","registry") or not isinstance(payload,dict):
            raise ValueError("Invalid VOSTEK record.")
        if scope=="registry":
            payload=registry_definition(payload)
            if record_id!=registry_id(payload["labels"]):
                raise ValueError("Registry class identity does not match its definition.")
        raw=json.dumps(payload,sort_keys=True,separators=(",",":"),ensure_ascii=False,allow_nan=False)
        if len(raw.encode())>400000:
            raise ValueError("VOSTEK record too large.")
        if scope=="knowledge":
            for k in ("country","branch","uniform"):
                if not isinstance(payload.get(k),str) or not payload[k].strip():
                    raise ValueError("Knowledge record requires country, branch and uniform.")
            if not isinstance(payload.get("photos",[]),list) or len(payload.get("photos",[]))>60:
                raise ValueError("Invalid knowledge photo links.")
        # A migration ID depends on the entire original record, not on its title.
        # Repeated migration is idempotent even after a newer revision was saved.
        migrating=record_id is None
        if migrating:
            record_id=hashlib.sha256(raw.encode()).hexdigest()
            expected=0
        if not isinstance(record_id,str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,100}",record_id) or type(expected) is not int or expected<0:
            raise ValueError("Invalid VOSTEK revision.")
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            prior=db.execute("SELECT revision,payload,saved_at FROM vostek_journal WHERE owner=? AND scope=? AND record_id=? ORDER BY revision DESC LIMIT 1",(owner,scope,record_id)).fetchone()
            actual=prior[0] if prior else 0
            if prior and (migrating or prior[1]==raw):
                return {"id":record_id,"revision":actual,"payload":json.loads(prior[1]),"savedAt":prior[2]}
            if actual!=expected:
                raise ValueError("Revision conflict. Reload server records; unsaved changes were not applied.")
            stamp=datetime.now(timezone.utc).isoformat()
            db.execute("INSERT INTO vostek_journal VALUES(?,?,?,?,?,?)",(owner,scope,record_id,actual+1,raw,stamp))
        return {"id":record_id,"revision":actual+1,"payload":payload,"savedAt":stamp}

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
                    if ch==crop_hash and all(old.get(k)==m.get(k) for k in (*LABELS,"role","source","license","sourceUrl","notes")):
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
        return {"version":VERSION,"classes":len(model["classes"]),"mode":model.get("mode","multi_class"),"trainedAt":model["trainedAt"]}
    def registry_classes(self, owner):
        definitions = {r["id"]: r for r in self.journal_list(owner, "registry")}
        refs = self.rows(owner)
        held = {r.get("originalHash", r["hash"]) for r in refs if r["role"] == "holdout"}
        groups = {}
        for r in refs:
            if r.get("verified") is not True:
                continue
            labels = {k:r[k] for k in LABELS}
            key = registry_id(labels)
            c = groups.setdefault(key, {"id": key, "labels": labels, "training":set(), "holdout":set(), "swatches":0})
            original = r.get("originalHash",r["hash"])
            if r["role"] == "train" and original not in held:
                c["training"].add(original)
                c["swatches"] += 1
            elif r["role"] == "holdout":
                c["holdout"].add(original)
        for key, record in definitions.items():
            groups.setdefault(key, {"id":key,"labels":record["payload"]["labels"],"training":set(),"holdout":set(),"swatches":0})
        result=[]
        for key,c in sorted(groups.items(), key=lambda row:tuple(row[1]["labels"][k] for k in LABELS)):
            d=definitions.get(key)
            result.append({"id":key,"labels":c["labels"],"training":len(c["training"]),"holdout":len(c["holdout"]),
                           "swatches":c["swatches"],"target":REGISTRY_TARGET,"calibrated":False,
                           "revision":d["revision"] if d else 0,"savedAt":d["savedAt"] if d else None,
                           "anchors":d["payload"]["anchors"] if d else [],"notes":d["payload"]["notes"] if d else ""})
        return {"schema":REGISTRY_SCHEMA,"storage":"server-sqlite","classes":result,"referenceCount":len(refs),"calibrated":False}

    def registry_save(self, owner, expected, payload):
        item=registry_definition(payload)
        return self.journal_save(owner,"registry",registry_id(item["labels"]),expected,item)

    def registry_swatches(self, owner, class_id, page=0):
        if not isinstance(class_id,str) or not re.fullmatch(r"registry-[a-f0-9]{64}",class_id) or type(page) is not int or not 0<=page<=1000:
            raise ValueError("Invalid registry swatch request.")
        with self.connect() as db:
            db.execute("BEGIN")
            records=[(h,json.loads(m)) for h,m in db.execute("SELECT hash, metadata FROM refs WHERE owner=? ORDER BY hash",(owner,))]
            held={m.get("originalHash",m["hash"]) for _,m in records if m["role"]=="holdout"}
            eligible=[(h,m) for h,m in records if m.get("verified") is True and m["role"]=="train"
                      and m.get("originalHash",m["hash"]) not in held and registry_id(m)==class_id]
            result=[]
            for h,m in eligible[page*12:(page+1)*12]:
                row=db.execute("SELECT crop,crop_hash FROM refs WHERE owner=? AND hash=?",(owner,h)).fetchone()
                if not row or len(row[0])!=BYTES or hashlib.sha256(row[0]).hexdigest()!=row[1]:
                    continue
                raw,sha=row
                mean=[round(sum(raw[i::3])/(SIDE*SIDE),1) for i in range(3)]
                result.append({"hash":h,"name":m["name"],"originalHash":m.get("originalHash",h),"width":SIDE,"height":SIDE,
                               "rgb":base64.b64encode(raw).decode("ascii"),"sha256":sha,"meanRgb":mean,
                               "role":"train","source":"verified_training_crop"})
        return {"schema":REGISTRY_SCHEMA,"classId":class_id,"page":page,"total":len(eligible),"swatches":result}

    def compare_evidence(self, owner, vector):
        """Current owner model and nearest eligible verified training swatches.
        A representative training crop is not a visual anchor or calibrated probability.
        """
        with self.connect() as db:
            db.execute("BEGIN")
            row = db.execute("SELECT payload FROM models WHERE owner=?", (owner,)).fetchone()
            if not row:
                raise ValueError("Train the server model on the current references first.")
            model = json.loads(row[0])
            if model.get("version") != VERSION:
                raise ValueError("Retrain for the current model version.")
            candidates = []
            records = [(h, json.loads(m), json.loads(v)) for h,m,v in db.execute(
                "SELECT hash,metadata,vector FROM refs WHERE owner=? ORDER BY hash", (owner,))]
            held = {m.get("originalHash",m["hash"]) for _,m,_ in records if m["role"]=="holdout"}
            for score,_,c in ranked_classes(model, vector)[:2]:
                eligible = [(sum(a*b for a,b in zip(v,vector)),h) for h,m,v in records
                    if m.get("verified") is True and m["role"]=="train"
                    and m.get("originalHash",m["hash"]) not in held and label(m)==label(c["labels"])]
                swatch = None
                if eligible:
                    _,h = max(eligible)
                    found = db.execute("SELECT crop,crop_hash FROM refs WHERE owner=? AND hash=?", (owner,h)).fetchone()
                    if found and len(found[0])==BYTES and hashlib.sha256(found[0]).hexdigest()==found[1]:
                        swatch = {"width":SIDE,"height":SIDE,"rgb":base64.b64encode(found[0]).decode("ascii"),
                                  "sha256":found[1],"source":"verified_training_crop"}
                candidate={"label":c["labels"],"score":round(score,4),"swatch":swatch}
                key=registry_id(c["labels"])
                definition=db.execute("SELECT revision,payload FROM vostek_journal WHERE owner=? AND scope='registry' AND record_id=? ORDER BY revision DESC LIMIT 1",(owner,key)).fetchone()
                if definition:
                    candidate["registry"]={"id":key,"revision":definition[0],"anchors":json.loads(definition[1])["anchors"]}
                candidates.append(candidate)
            return {"prediction":predict(model,vector),"comparison":{
                "schema":"vostek-comparison-v1","review_only":True,"calibrated":False,"candidates":candidates}}
    def model(self,owner):
        with self.connect() as db:
            row=db.execute("SELECT payload FROM models WHERE owner=?",(owner,)).fetchone()
        if not row:
            raise ValueError("Train the server model on the current references first.")
        model=json.loads(row[0])
        if model.get("version")!=VERSION:
            raise ValueError("Retrain for the current model version.")
        return model

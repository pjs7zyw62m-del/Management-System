"""Owner-scoped persistent scan evidence. Full previews are never retained."""
import base64
import hashlib
import json
import re
import sqlite3
import uuid
from contextlib import closing
from datetime import datetime,timezone
from uniform_auto_detect import MAX_JPEG,MODEL_SHA

SCAN_READ="vostek.uniform.scan.read"
SCAN_VERSION="torso-proposals-v1:"+MODEL_SHA
HASH=re.compile(r"[0-9a-f]{64}")
ID=re.compile(r"[0-9a-f-]{36}")

def scan_query(question):
    q=re.sub(r"^\s*gunner[,:]\s*","",question.strip(),flags=re.I).lower().rstrip("?.!")
    return q in ("list uniform scans","show uniform scan results","show my uniform scan results","uniform scan status","show gunner scan history")

class ScanStore:
    def __init__(self,path):
        self.path=path
        with closing(self.connect()) as db,db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS uniform_scan_records(
                owner TEXT NOT NULL,id TEXT PRIMARY KEY,photo_hash TEXT NOT NULL,
                preview_hash TEXT NOT NULL,display_name TEXT NOT NULL,created TEXT NOT NULL,
                detector_version TEXT NOT NULL,payload TEXT NOT NULL,
                UNIQUE(owner,photo_hash,preview_hash,detector_version));
            CREATE INDEX IF NOT EXISTS uniform_scan_owner_created ON uniform_scan_records(owner,created);
            """)
    def connect(self):
        db=sqlite3.connect(self.path,timeout=10)
        db.row_factory=sqlite3.Row
        return db
    @staticmethod
    def public(row):
        return {"id":row["id"],"photo_hash":row["photo_hash"],"preview_hash":row["preview_hash"],
                "name":row["display_name"],"created":row["created"],"detector_version":row["detector_version"],
                "detection":json.loads(row["payload"])}
    def detect(self,owner,photo_hash,name,image,detector):
        if not owner or not isinstance(photo_hash,str) or not HASH.fullmatch(photo_hash):
            raise ValueError("Invalid archive photo reference")
        if not isinstance(name,str) or not 1<=len(name)<=180 or any(ord(c)<32 for c in name):
            raise ValueError("Invalid archive display name")
        if not isinstance(image,str) or not 1<=len(image)<=MAX_JPEG*4//3+4:
            raise ValueError("Invalid bounded photo preview")
        try:raw=base64.b64decode(image,validate=True)
        except Exception:raise ValueError("Invalid preview encoding") from None
        if not 1<=len(raw)<=MAX_JPEG:raise ValueError("Invalid preview size")
        digest=hashlib.sha256(raw).hexdigest()
        params=(owner,photo_hash,digest,SCAN_VERSION)
        sql="SELECT * FROM uniform_scan_records WHERE owner=? AND photo_hash=? AND preview_hash=? AND detector_version=?"
        with closing(self.connect()) as db:
            row=db.execute(sql,params).fetchone()
        if row:return {**self.public(row),"cached":True}
        result=detector(image)
        if not isinstance(result,dict) or result.get("reviewRequired") is not True or not isinstance(result.get("regions"),list) or len(result["regions"])>4:
            raise ValueError("Invalid detector response")
        with closing(self.connect()) as db,db:
            db.execute("INSERT OR IGNORE INTO uniform_scan_records VALUES(?,?,?,?,?,?,?,?)",(owner,str(uuid.uuid4()),photo_hash,digest,name,datetime.now(timezone.utc).isoformat(),SCAN_VERSION,json.dumps(result,allow_nan=False)))
            row=db.execute(sql,params).fetchone()
        return {**self.public(row),"cached":False}
    def get(self,owner,scan_id):
        if not owner or not isinstance(scan_id,str) or not ID.fullmatch(scan_id):raise ValueError("Invalid scan record")
        with closing(self.connect()) as db:
            row=db.execute("SELECT * FROM uniform_scan_records WHERE owner=? AND id=?",(owner,scan_id)).fetchone()
        if not row:raise ValueError("Scan record not found")
        return self.public(row)
    def list(self,owner,limit=100):
        if not owner or type(limit) is not int or not 1<=limit<=100:raise ValueError("Invalid scan history request")
        with closing(self.connect()) as db:
            rows=db.execute("SELECT * FROM uniform_scan_records WHERE owner=? ORDER BY created DESC,id DESC LIMIT ?",(owner,limit)).fetchall()
            out=[]
            for row in rows:
                item=self.public(row)
                # Comparison jobs are immutable historical evidence; do not replace old reports.
                j=db.execute("""SELECT id,created,snapshot FROM jobs WHERE owner=? AND state='completed' AND json_valid(snapshot)
                    AND json_extract(snapshot,'$.uniform_comparison.scan_id')=? ORDER BY created DESC,id DESC LIMIT 1""",(owner,row["id"])).fetchone()
                if j:
                    report=json.loads(j["snapshot"])["uniform_comparison"]
                    item["comparison"]={"job_id":j["id"],"created":j["created"],"regions":report["regions"]}
                out.append(item)
        return out

def scan_summary(records):
    lines=["Director, here are the latest archived Gunner uniform scan records (not a live scan)."]
    if not records:return lines[0]+"\nNo scan records saved yet. Open Compare Unknown and scan selected archive photos."
    for i,r in enumerate(records,1):
        cmp=r.get("comparison")
        prefix=f"{i}. Photo {r['photo_hash'][:12]} — "
        if cmp:
            labels=[]
            for region in cmp["regions"]:
                label=" / ".join(v for k,v in region["labels"].items() if k in ("country","branch","style","pattern") and v and v not in ("Unassigned","Unclassified"))
                labels.append((label or "Unknown")+(" (review required)" if region["supported"] else " (unconfirmed nearest reference)"))
            lines.append(prefix+"; ".join(labels))
        else:
            lines.append(prefix+str(len(r["detection"]["regions"]))+" proposed torso region(s); no reviewed classification yet.")
    lines.append("No archive labels or files were changed. These are saved observations, not verified military affiliation.")
    return "\n".join(lines)

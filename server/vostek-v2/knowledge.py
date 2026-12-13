"""VOSTEK 3.0 offline knowledge core for historical garment cataloging.

Versioned, sourced records; no live personnel, weapons, operational roles,
surveillance, or automated archive mutations. No database migration of V1.
"""
import json
import re
import sqlite3
from contextlib import contextmanager
from datetime import date
from pathlib import Path
from policy import canonical, digest, https_url, HEX

KINDS={"territory","service","branch","garment","pattern","fabric"}
STATUSES={"confirmed","disputed","historical","unverified"}
ID=re.compile(r"^[a-zA-Z0-9_.-]{1,100}$")
PARENTS={"territory":set(),"service":{"territory"},"branch":{"service"},
         "garment":{"service","branch"},"pattern":{"garment"},"fabric":{"garment"}}
MAX_RECORD=65536

def valid_id(value):
    if not isinstance(value,str) or not ID.fullmatch(value):
        raise ValueError("Invalid stable knowledge ID")
    return value

def text(value,limit=1000):
    if not isinstance(value,str) or not value.strip() or len(value)>limit:
        raise ValueError("Invalid knowledge text")
    return value.strip()

def date_bound(value,upper=False):
    """Year, month, day or unknown. Never manufacture a precise historical date."""
    if value is None:
        return None
    if not isinstance(value,str) or not re.fullmatch(r"\d{4}(-\d{2}(-\d{2})?)?",value):
        raise ValueError("Use YYYY, YYYY-MM, YYYY-MM-DD, or null")
    import calendar
    parts=list(map(int,value.split("-")))
    y=parts[0]
    m=parts[1] if len(parts)>1 else (12 if upper else 1)
    d=parts[2] if len(parts)>2 else (calendar.monthrange(y,m)[1] if upper else 1)
    return date(y,m,d)

def normalized_record(record):
    required={"entityId","kind","name","aliases","parentId","validFrom","validTo","status","sources","reviewer","reason","priorRevision"}
    if not isinstance(record,dict) or set(record)!=required:
        raise ValueError("Complete knowledge revision required")
    r=dict(record)
    valid_id(r["entityId"])
    if r["kind"] not in KINDS or r["status"] not in STATUSES:
        raise ValueError("Invalid archival kind or status")
    r["name"]=text(r["name"],200)
    if not isinstance(r["aliases"],list) or len(r["aliases"])>50:
        raise ValueError("Invalid aliases")
    r["aliases"]=sorted(set(text(a,200) for a in r["aliases"]))
    if r["parentId"] is not None:
        valid_id(r["parentId"])
        if r["parentId"]==r["entityId"]:
            raise ValueError("Self parent not allowed")
    elif r["kind"]!="territory":
        raise ValueError("Parent required")
    if r["kind"]=="territory" and r["parentId"] is not None:
        raise ValueError("Territory is a root")
    lo,hi=date_bound(r["validFrom"]),date_bound(r["validTo"],True)
    if lo and hi and lo>hi:
        raise ValueError("Invalid historical date range")
    if not isinstance(r["sources"],list) or not 1<=len(r["sources"])<=32:
        raise ValueError("Source citations required")
    sources=[]
    for source in r["sources"]:
        if not isinstance(source,dict) or set(source)!={"url","citation","claim","stance"}:
            raise ValueError("Explicit sourced claim required")
        if not isinstance(source["url"],str) or len(source["url"])>2048 or not https_url(source["url"]):
            raise ValueError("HTTPS citation required")
        if source["stance"] not in ("supports","contradicts","context"):
            raise ValueError("Invalid source stance")
        sources.append({"url":source["url"],"citation":text(source["citation"]),
                        "claim":text(source["claim"],2000),"stance":source["stance"]})
    if r["status"]=="disputed" and not {"supports","contradicts"}<={s["stance"] for s in sources}:
        raise ValueError("Keep both sides of disputed attributions")
    if r["status"] in ("confirmed","historical") and ("contradicts" in {s["stance"] for s in sources} or "supports" not in {s["stance"] for s in sources}):
        raise ValueError("Contradictory or unsupported record requires review")
    r["sources"]=sources
    r["reviewer"]=text(r["reviewer"],128)
    r["reason"]=text(r["reason"],1000)
    prior=r["priorRevision"]
    if prior is not None and (not isinstance(prior,str) or not HEX.fullmatch(prior)):
        raise ValueError("Invalid prior revision")
    if len(canonical(r))>MAX_RECORD:
        raise ValueError("Knowledge record too large")
    return r

class Knowledge:
    def __init__(self,root):
        root=Path(root)
        root.mkdir(parents=True,exist_ok=True,mode=0o700)
        self.path=root/"knowledge.sqlite3"
        with self.db() as c:
            c.executescript("""
              CREATE TABLE IF NOT EXISTS revisions(
                seq INTEGER PRIMARY KEY, entity TEXT NOT NULL, revision TEXT UNIQUE NOT NULL,
                kind TEXT NOT NULL, record TEXT NOT NULL);
              CREATE INDEX IF NOT EXISTS by_entity ON revisions(entity,seq);
              CREATE TRIGGER IF NOT EXISTS no_revision_update BEFORE UPDATE ON revisions
                BEGIN SELECT RAISE(ABORT,'Append a revision'); END;
              CREATE TRIGGER IF NOT EXISTS no_revision_delete BEFORE DELETE ON revisions
                BEGIN SELECT RAISE(ABORT,'Append a revision'); END;
            """)
        self.path.chmod(0o600)

    @contextmanager
    def db(self):
        c=sqlite3.connect(self.path,timeout=10)
        try:
            yield c
            c.commit()
        except BaseException:
            c.rollback()
            raise
        finally:
            c.close()

    @staticmethod
    def _latest(c,entity):
        row=c.execute("SELECT revision,record FROM revisions WHERE entity=? ORDER BY seq DESC LIMIT 1",(entity,)).fetchone()
        if row is None:
            return None
        r=json.loads(row[1])
        if digest(canonical(r))!=row[0]:
            raise ValueError("Knowledge integrity failure")
        return {"revisionId":row[0],**r}

    def append(self,record):
        r=normalized_record(record)
        revision=digest(canonical(r))
        with self.db() as c:
            c.execute("BEGIN IMMEDIATE")
            old=self._latest(c,r["entityId"])
            if old and old["revisionId"]==revision:
                return old
            if old:
                if old["kind"]!=r["kind"] or r["priorRevision"]!=old["revisionId"]:
                    raise ValueError("Stale prior revision or changed entity kind")
            elif r["priorRevision"] is not None:
                raise ValueError("Unknown prior revision")
            if r["parentId"]:
                parent=self._latest(c,r["parentId"])
                if not parent or parent["kind"] not in PARENTS[r["kind"]]:
                    raise ValueError("Incompatible historical parent")
                # Fixed hierarchy is acyclic by kind; preserve old relations in old revisions.
            c.execute("INSERT INTO revisions(entity,revision,kind,record) VALUES(?,?,?,?)",
                      (r["entityId"],revision,r["kind"],canonical(r).decode()))
        return {"revisionId":revision,**r}

    def history(self,entity):
        valid_id(entity)
        with self.db() as c:
            rows=c.execute("SELECT revision,record FROM revisions WHERE entity=? ORDER BY seq",(entity,)).fetchall()
        out=[]
        for rev,raw in rows:
            r=json.loads(raw)
            if digest(canonical(r))!=rev:
                raise ValueError("Knowledge integrity failure")
            out.append({"revisionId":rev,**r})
        return out

    def snapshot(self):
        """Hash of current revision heads; use exact IDs to reproduce historical knowledge."""
        with self.db() as c:
            rows=c.execute("""SELECT entity,revision FROM revisions WHERE seq IN
              (SELECT MAX(seq) FROM revisions GROUP BY entity) ORDER BY entity""").fetchall()
        heads={k:v for k,v in rows}
        return {"heads":heads,"snapshotId":digest(canonical(heads))}

    def evidence(self,entity,snapshot,as_of=None):
        valid_id(entity)
        if not isinstance(snapshot,dict) or not isinstance(snapshot.get("heads"),dict) or digest(canonical(snapshot["heads"]))!=snapshot.get("snapshotId"):
            raise ValueError("Knowledge snapshot identity mismatch")
        revision=snapshot["heads"].get(entity)
        if revision is None:
            return {"status":"unknown","verified":False,"autoSort":False,"records":[]}
        when=date_bound(as_of) if as_of is not None else None
        if as_of is not None and len(as_of)!=10:
            raise ValueError("Query date must be a specific day or null")
        records=[]
        with self.db() as c:
            while entity is not None:
                rev=snapshot["heads"].get(entity)
                row=c.execute("SELECT record FROM revisions WHERE entity=? AND revision=?",(entity,rev)).fetchone()
                if row is None:
                    raise ValueError("Snapshot revision missing")
                r=json.loads(row[0])
                if digest(canonical(r))!=rev:
                    raise ValueError("Knowledge integrity failure")
                records.append({"revisionId":rev,**r})
                entity=r["parentId"]
                if len(records)>6:
                    raise ValueError("Invalid hierarchy")
        issues=[]
        for r in records:
            if r["status"] in ("disputed","unverified"):
                issues.append(r["entityId"]+": "+r["status"])
            lo,hi=date_bound(r["validFrom"]),date_bound(r["validTo"],True)
            if when and ((lo and when<lo) or (hi and when>hi)):
                issues.append(r["entityId"]+": outside recorded date range")
            if when and (lo is None or hi is None or len(r["validFrom"] or "")!=10 or len(r["validTo"] or "")!=10):
                issues.append(r["entityId"]+": date bounds uncertain")
        return {"status":"needs_review" if issues else "documented_candidate","issues":issues,
                "snapshotId":snapshot["snapshotId"],"records":records,"verified":False,"autoSort":False}

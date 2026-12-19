"""Local operator knowledge core; no network, execution or production permissions."""
import argparse, hashlib, json, os, sqlite3
from datetime import datetime, timezone
from pathlib import Path
from engineering09 import ROOT, records
def canonical(d):return json.dumps(d,sort_keys=True,separators=(",",":"),allow_nan=False)
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def connect(path):
    if path.is_symlink():raise ValueError("database symlink")
    db=sqlite3.connect(path)
    db.executescript("""
    CREATE TABLE IF NOT EXISTS evidence(hash TEXT PRIMARY KEY, record TEXT, body TEXT);
    CREATE TABLE IF NOT EXISTS proposals(id TEXT, revision INTEGER, body TEXT, status TEXT, PRIMARY KEY(id,revision));
    CREATE TABLE IF NOT EXISTS audit(seq INTEGER PRIMARY KEY, previous TEXT, body TEXT, hash TEXT);
    """)
    return db
def verify(db):
    prev="0"*64
    for p,b,h in db.execute("SELECT previous,body,hash FROM audit ORDER BY seq"):
        if p!=prev or sha(p+b)!=h:return False
        prev=h
    return True
def event(db,body):
    if not verify(db):raise ValueError("audit integrity failure")
    row=db.execute("SELECT hash FROM audit ORDER BY seq DESC LIMIT 1").fetchone()
    prev=row[0] if row else "0"*64
    body=canonical(dict(time=datetime.now(timezone.utc).isoformat(),event=body))
    db.execute("INSERT INTO audit(previous,body,hash) VALUES(?,?,?)",(prev,body,sha(prev+body)))
def refresh(db):
    with db:
        db.execute("BEGIN IMMEDIATE")
        if not verify(db):raise ValueError("audit integrity failure")
        for r in records():
            body=canonical(r)
            key=sha(body)
            if db.execute("INSERT OR IGNORE INTO evidence VALUES(?,?,?)",(key,r["record"],body)).rowcount:
                event(db,dict(action="index",hash=key))
def proposal(db,doc):
    fields=("hypothesis","algorithm","acceptance_criteria","failure_conditions","resource_budget","evidence_sha256")
    if not isinstance(doc,dict) or any(not isinstance(doc.get(k),str) or not doc[k].strip() for k in fields):raise ValueError("missing fields")
    body={k:doc[k] for k in fields}
    if not any(r["report_sha256"]==body["evidence_sha256"] and r["checkpoint_hash_matches"] for r in records()):raise ValueError("no current matching evidence")
    ident=doc.get("id",sha(canonical(body)))
    if not isinstance(ident,str) or len(ident)!=64 or any(c not in "0123456789abcdef" for c in ident):raise ValueError("invalid id")
    with db:
        db.execute("BEGIN IMMEDIATE")
        if not verify(db):raise ValueError("audit integrity failure")
        old=db.execute("SELECT revision,body FROM proposals WHERE id=? ORDER BY revision DESC LIMIT 1",(ident,)).fetchone()
        if old and old[1]==canonical(body):return ident,old[0]
        if "id" in doc and not old:raise ValueError("unknown proposal")
        rev=old[0]+1 if old else 1
        db.execute("INSERT INTO proposals VALUES(?,?,?,?)",(ident,rev,canonical(body),"pending"))
        event(db,dict(action="proposal",id=ident,revision=rev,body_sha256=sha(canonical(body))))
    return ident,rev
def review(db,ident,revision,status):
    if status not in ("approved","rejected"):raise ValueError("invalid review")
    with db:
        db.execute("BEGIN IMMEDIATE")
        if not verify(db):raise ValueError("audit integrity failure")
        if db.execute("UPDATE proposals SET status=? WHERE id=? AND revision=? AND status='pending' AND revision=(SELECT MAX(revision) FROM proposals WHERE id=?)",(status,ident,revision,ident)).rowcount!=1:raise ValueError("not latest pending revision")
        event(db,dict(action="review",id=ident,revision=revision,status=status))
def main():
    os.umask(0o077)
    p=argparse.ArgumentParser()
    p.add_argument("action",choices=("refresh","search","weaknesses","registry","proposals","submit","review","audit"))
    p.add_argument("--query",default="")
    p.add_argument("--file",type=Path)
    p.add_argument("--id");p.add_argument("--revision",type=int);p.add_argument("--status")
    a=p.parse_args()
    root=ROOT/"knowledge091"
    if root.is_symlink():raise ValueError("archive symlink")
    root.mkdir(mode=0o700,parents=True,exist_ok=True)
    db=connect(root/"knowledge.sqlite3")
    if a.action=="refresh":refresh(db);out={"indexed":db.execute("SELECT COUNT(*) FROM evidence").fetchone()[0]}
    elif a.action=="audit":out={"chain_valid":verify(db),"limitation":"local hash chain, not externally anchored"}
    elif a.action=="submit":
        if not a.file or a.file.stat().st_size>32768:raise ValueError("invalid proposal file")
        ident,rev=proposal(db,json.loads(a.file.read_text()));out={"id":ident,"revision":rev}
    elif a.action=="review":review(db,a.id,a.revision,a.status);out={"review":a.status}
    elif a.action=="proposals":out=[dict(id=i,revision=r,proposal=json.loads(b),status=s) for i,r,b,s in db.execute("SELECT * FROM proposals ORDER BY id,revision")]
    else:
        rows=[json.loads(b) for (b,) in db.execute("SELECT body FROM evidence ORDER BY rowid")]
        if a.action=="search":out=[r for r in rows if a.query.casefold() in canonical(r).casefold()]
        elif a.action=="weaknesses":out=[dict(record=r["record"],report_sha256=r["report_sha256"],weak_skills=r["weak_skills"]) for r in rows if r["weak_skills"]]
        else:out=[dict(record=r["record"],report_sha256=r["report_sha256"],checkpoint_hash_matched_at_index=r["checkpoint_hash_matches"]) for r in rows]
    print(json.dumps(dict(result=out,execution_authorized=False,source="local operator database; not authenticated gateway"),indent=2))
    db.close()
if __name__=="__main__":main()

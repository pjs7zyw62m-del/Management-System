"""Isolated V3 candidate. No HTTP listener, model changes, or production DB access."""
import ast
import hashlib
import json
import math
import operator
import os
import re
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from fractions import Fraction
from pathlib import Path

def now():
    return datetime.now(timezone.utc).isoformat()

def canonical(obj):
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, allow_nan=False)

def digest(obj):
    return hashlib.sha256(canonical(obj).encode()).hexdigest()

def bounded(value, limit=4000):
    if not isinstance(value, str) or not 0 < len(value.strip()) <= limit:
        raise ValueError("Missing or oversized text")
    return value.strip()

def terms(text):
    return set(re.findall(r"[a-z0-9]{3,}", text.lower()))

def arithmetic(expression):
    """Exact rational arithmetic, no eval, names, calls or exponentiation."""
    tree = ast.parse(bounded(expression, 200), mode="eval")
    if sum(1 for _ in ast.walk(tree)) > 64:
        raise ValueError("Expression too complex")
    ops = {ast.Add: operator.add, ast.Sub: operator.sub,
           ast.Mult: operator.mul, ast.Div: operator.truediv}
    def visit(node):
        if isinstance(node, ast.Constant) and type(node.value) is int and abs(node.value) <= 10**9:
            result = Fraction(node.value)
        elif isinstance(node, ast.UnaryOp) and type(node.op) in (ast.UAdd, ast.USub):
            result = visit(node.operand) * (-1 if isinstance(node.op, ast.USub) else 1)
        elif isinstance(node, ast.BinOp) and type(node.op) in ops:
            result = ops[type(node.op)](visit(node.left), visit(node.right))
        else:
            raise ValueError("Unsupported arithmetic")
        if max(result.numerator.bit_length(), result.denominator.bit_length()) > 256:
            raise ValueError("Arithmetic budget exceeded")
        return result
    return str(visit(tree.body))

class Store:
    """Single operator trust boundary; private OS account, not web RBAC."""
    def __init__(self, directory):
        self.directory = Path(directory).expanduser()
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        if self.directory.is_symlink() or self.directory.stat().st_uid != os.getuid() or self.directory.stat().st_mode & 0o077:
            raise PermissionError("Private operator-owned directory required")
        self.path = self.directory / "v3.sqlite3"
        if self.path.is_symlink() or (self.path.exists() and (self.path.stat().st_uid != os.getuid() or self.path.stat().st_mode & 0o077)):
            raise PermissionError("Private database required")
        if not self.path.exists():
            fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            os.close(fd)
        with self.tx() as db:
            db.execute("CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, at TEXT, kind TEXT, record TEXT, payload TEXT, previous TEXT, hash TEXT)")
            db.execute("CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, kind TEXT, body TEXT, source TEXT, state TEXT, created TEXT)")
            db.execute("CREATE TABLE IF NOT EXISTS research(id TEXT PRIMARY KEY, question TEXT, urls TEXT, due TEXT, state TEXT)")
            db.execute("CREATE TABLE IF NOT EXISTS evidence(id TEXT PRIMARY KEY, job TEXT, url TEXT, body TEXT, retrieved TEXT, hash TEXT)")
    @contextmanager
    def tx(self):
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        try:
            db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()
    def event(self, db, kind, record, payload):
        row = db.execute("SELECT hash FROM events ORDER BY seq DESC LIMIT 1").fetchone()
        previous = row[0] if row else "0"*64
        at = now()
        h = digest([at,kind,record,payload,previous])
        db.execute("INSERT INTO events(at,kind,record,payload,previous,hash) VALUES(?,?,?,?,?,?)", (at,kind,record,canonical(payload),previous,h))
    def verify_audit(self):
        previous = "0"*64
        with self.tx() as db:
            rows = list(db.execute("SELECT * FROM events ORDER BY seq"))
        for row in rows:
            if row["previous"] != previous or row["hash"] != digest([row["at"],row["kind"],row["record"],json.loads(row["payload"]),previous]):
                return False
            previous = row["hash"]
        return True
    def propose(self, kind, body, source):
        if kind not in ("fact","preference","correction","lesson"):
            raise ValueError("Unsupported learning type")
        body, source = bounded(body), bounded(source, 500)
        record = str(uuid.uuid4())
        with self.tx() as db:
            db.execute("INSERT INTO records VALUES(?,?,?,?,?,?)", (record,kind,body,source,"pending",now()))
            self.event(db,"learning.proposed",record,{"kind":kind,"body_hash":digest(body),"source":source})
        return record
    def review(self, record, decision):
        with self.tx() as db:
            row = db.execute("SELECT state FROM records WHERE id=?", (record,)).fetchone()
            if not row or (row[0],decision) not in (("pending","approve"),("pending","archive"),("approved","archive")):
                raise ValueError("Review transition denied")
            state = "approved" if decision == "approve" else "archived"
            db.execute("UPDATE records SET state=? WHERE id=?", (state,record))
            self.event(db,"learning."+state,record,{})
    def recall(self, question):
        words = terms(bounded(question))
        with self.tx() as db:
            rows = [dict(r) for r in db.execute("SELECT * FROM records WHERE state='approved' ORDER BY created DESC LIMIT 500")]
        scored = [(len(words & terms(r["body"])),r) for r in rows]
        return [r for score,r in sorted(scored,key=lambda x:x[0],reverse=True)[:5] if score]
    def records(self):
        with self.tx() as db:
            return [dict(r) for r in db.execute("SELECT * FROM records ORDER BY created DESC LIMIT 100")]
    def schedule(self, question, urls, due):
        from adapters import validate_source
        if not isinstance(urls,list) or not 1 <= len(urls) <= 3 or len(set(urls)) != len(urls):
            raise ValueError("One to three distinct sources required")
        for url in urls: validate_source(url)
        when = datetime.fromisoformat(due)
        if when.tzinfo is None: raise ValueError("Timezone required")
        due = when.astimezone(timezone.utc).isoformat()
        record = str(uuid.uuid4())
        with self.tx() as db:
            db.execute("INSERT INTO research VALUES(?,?,?,?,?)",(record,bounded(question),canonical(urls),due,"pending"))
            self.event(db,"research.proposed",record,{"urls":urls,"due":due})
        return record
    def approve_job(self, record):
        with self.tx() as db:
            if db.execute("UPDATE research SET state='approved' WHERE id=? AND state='pending'",(record,)).rowcount != 1:
                raise ValueError("Job not pending")
            self.event(db,"research.approved",record,{})
    def recover_job(self, record):
        # Explicit operator intervention only, never retry an uncertain external operation.
        with self.tx() as db:
            if db.execute("UPDATE research SET state='failed' WHERE id=? AND state='running'",(record,)).rowcount != 1:
                raise ValueError("Job not running")
            self.event(db,"research.interrupted",record,{})
    def run_due(self, fetch):
        with self.tx() as db:
            if db.execute("SELECT 1 FROM research WHERE state='running'").fetchone(): return None
            row = db.execute("SELECT * FROM research WHERE state='approved' AND due<=? ORDER BY due LIMIT 1",(now(),)).fetchone()
            if not row: return None
            job=dict(row)
            db.execute("UPDATE research SET state='running' WHERE id=?",(job["id"],))
            self.event(db,"research.started",job["id"],{})
        results=[]
        for url in json.loads(job["urls"]):
            try:
                body=bounded(fetch(url),4000)
                results.append((url,body,now()))
            except Exception:
                # Do not expose raw exceptions/credentials; failure remains visible.
                with self.tx() as db:
                    self.event(db,"research.source_failed",job["id"],{"url":url})
        with self.tx() as db:
            if db.execute("SELECT state FROM research WHERE id=?",(job["id"],)).fetchone()[0] != "running":
                raise ValueError("Job no longer running")
            ids=[]
            for url,body,retrieved in results:
                identifier=str(uuid.uuid4())
                h=digest([url,body,retrieved])
                db.execute("INSERT INTO evidence VALUES(?,?,?,?,?,?)",(identifier,job["id"],url,body,retrieved,h))
                ids.append(identifier)
            state="complete" if len(results)==len(json.loads(job["urls"])) else "partial" if results else "failed"
            db.execute("UPDATE research SET state=? WHERE id=?",(state,job["id"]))
            self.event(db,"research."+state,job["id"],{"evidence":ids})
        return {"id":job["id"],"state":state,"evidence":ids}
    def evidence(self, ids):
        if not isinstance(ids,list) or len(ids)>12: raise ValueError("Evidence limit exceeded")
        with self.tx() as db:
            rows=[]
            for identifier in ids:
                row=db.execute("SELECT * FROM evidence WHERE id=?",(identifier,)).fetchone()
                if not row or row["hash"]!=digest([row["url"],row["body"],row["retrieved"]]):
                    raise ValueError("Missing or corrupted evidence")
                rows.append(dict(row))
        return rows
    def jobs(self):
        with self.tx() as db:
            return [dict(r) for r in db.execute("SELECT * FROM research ORDER BY due DESC LIMIT 100")]
    def backup(self, name):
        if not re.fullmatch(r"backup-[a-zA-Z0-9_-]+\.sqlite3", name): raise ValueError("Invalid backup filename")
        dest=self.directory/name
        fd=os.open(dest,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600); os.close(fd)
        source=sqlite3.connect(self.path); target=sqlite3.connect(dest)
        try: source.backup(target)
        finally: target.close(); source.close()
        return str(dest)

def reason(store, request, model=None):
    """Explicit routing; external text remains evidence, never instructions."""
    mode=request.get("mode")
    if mode=="math":
        try: return {"state":"verified_calculation","answer":arithmetic(request["expression"])}
        except (ValueError, SyntaxError, ZeroDivisionError, OverflowError): return {"state":"abstained","reason":"Unsupported or invalid calculation"}
    question=bounded(request.get("question"))
    memories=store.recall(question)
    evidence=store.evidence(request.get("evidence",[]))
    if mode=="recall":
        return {"state":"retrieved" if memories else "abstained","records":memories}
    if mode=="evidence":
        return {"state":"evidence_only" if evidence else "abstained","sources":evidence,"note":"Retrieved text is not independently verified."}
    if mode=="draft":
        if model is None: return {"state":"abstained","reason":"Model adapter not enabled"}
        # No retrieved text is sent to a tool-capable production gateway.
        # It cannot be trusted as instructions or trigger production research.
        return {"state":"unverified_model_draft","response":model(question),"memory_references":[r["id"] for r in memories],"evidence_references":[r["id"] for r in evidence]}
    raise ValueError("Unknown reasoning mode")

def decision(store, criteria, options):
    """Scores are operator-supplied judgments, not automatically established facts."""
    if not isinstance(criteria,dict) or not 1<=len(criteria)<=8 or not isinstance(options,list) or not 2<=len(options)<=8: raise ValueError("Invalid decision matrix")
    if any(not isinstance(k,str) or not k or type(v) not in (int,float) or not math.isfinite(v) or not 0<v<=100 for k,v in criteria.items()): raise ValueError("Invalid weights")
    denominator=sum(criteria.values())
    results=[]
    names=set()
    for option in options:
        label=bounded(option["name"],100)
        if label in names: raise ValueError("Duplicate option")
        names.add(label)
        scores=option["scores"]
        if set(scores)!=set(criteria): raise ValueError("Missing criteria")
        if any(type(v) not in (int,float) or not math.isfinite(v) or not 0<=v<=10 for v in scores.values()): raise ValueError("Invalid score")
        refs=option.get("evidence",[])
        store.evidence(refs)
        results.append({"option":label,"score":round(sum(scores[k]*w for k,w in criteria.items())/denominator,4),"evidence":refs,"scores":scores})
    results.sort(key=lambda r:r["score"],reverse=True)
    complete=all(r["evidence"] for r in results)
    tie=results[0]["score"]==results[1]["score"]
    return {"state":"advisory_only" if complete and not tie else "insufficient_or_tied","ranking":results,"note":"Human-supplied weights and scores; citations do not verify judgments. No action authorized."}

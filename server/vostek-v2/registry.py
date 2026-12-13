"""Private offline candidate registry. Immutable records and content-addressed artifacts.
No checkpoint deserialization, automatic deployment or production pointer.
"""
import hashlib
import json
import os
import sqlite3
import tempfile
from contextlib import contextmanager
from pathlib import Path
from policy import canonical, digest, HEX

MAX_ARTIFACT=512*1024*1024
MAX_RECORD=1024*1024

def file_digest(path):
    h=hashlib.sha256()
    size=0
    with open(path,"rb") as f:
        while chunk:=f.read(1024*1024):
            size+=len(chunk)
            if size>MAX_ARTIFACT:
                raise ValueError("Artifact too large")
            h.update(chunk)
    if not size:
        raise ValueError("Empty artifact")
    return h.hexdigest()

class Registry:
    def __init__(self, root):
        self.root=Path(root).resolve()
        self.root.mkdir(parents=True,exist_ok=True,mode=0o700)
        self.artifacts=self.root/"artifacts"
        self.artifacts.mkdir(exist_ok=True,mode=0o700)
        self.path=self.root/"registry.sqlite3"
        with self.db() as c:
            c.executescript("""
            CREATE TABLE IF NOT EXISTS candidates(
                id TEXT PRIMARY KEY, artifact TEXT NOT NULL, record TEXT NOT NULL
            );
            CREATE TRIGGER IF NOT EXISTS immutable_update BEFORE UPDATE ON candidates
                BEGIN SELECT RAISE(ABORT,'Immutable candidate'); END;
            CREATE TRIGGER IF NOT EXISTS immutable_delete BEFORE DELETE ON candidates
                BEGIN SELECT RAISE(ABORT,'Immutable candidate'); END;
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

    def register(self, artifact, metadata):
        required={"datasetId","architecture","codeCommit","dependenciesSha256","config","benchmarkId","reportSha256"}
        if not isinstance(metadata,dict) or set(metadata)!=required:
            raise ValueError("Complete candidate lineage required")
        for k in ("datasetId","dependenciesSha256","benchmarkId","reportSha256"):
            if not isinstance(metadata[k],str) or not HEX.fullmatch(metadata[k]):
                raise ValueError("Invalid lineage hash")
        if not isinstance(metadata["architecture"],str) or not 1<=len(metadata["architecture"])<=128:
            raise ValueError("Architecture required")
        commit=metadata["codeCommit"]
        if not isinstance(commit,str) or len(commit) not in (40,64) or any(ch not in "0123456789abcdef" for ch in commit):
            raise ValueError("Full source commit required")
        if not isinstance(metadata["config"],dict):
            raise ValueError("Training configuration required")
        encoded=canonical(metadata)
        if len(encoded)>MAX_RECORD:
            raise ValueError("Candidate metadata too large")
        fd,name=tempfile.mkstemp(prefix=".incoming-",dir=self.artifacts)
        temp=Path(name)
        try:
            h=hashlib.sha256()
            total=0
            with os.fdopen(fd,"wb") as out, open(artifact,"rb") as src:
                while chunk:=src.read(1024*1024):
                    total+=len(chunk)
                    if total>MAX_ARTIFACT:
                        raise ValueError("Artifact too large")
                    h.update(chunk)
                    out.write(chunk)
                if not total:
                    raise ValueError("Empty artifact")
                out.flush()
                os.fsync(out.fileno())
            sha=h.hexdigest()
            target=self.artifacts/sha
            try:
                os.link(temp,target)
            except FileExistsError:
                if file_digest(target)!=sha:
                    raise ValueError("Existing artifact integrity failure")
            record={**json.loads(encoded),"artifactSha256":sha,"bytes":total,
                    "status":"candidate_only","autoDeploy":False}
            ident=digest(canonical(record))
            with self.db() as c:
                c.execute("INSERT OR IGNORE INTO candidates VALUES(?,?,?)",(ident,sha,canonical(record).decode()))
            return {"candidateId":ident,**record}
        finally:
            temp.unlink(missing_ok=True)

    def get(self, candidate_id):
        if not isinstance(candidate_id,str) or not HEX.fullmatch(candidate_id):
            raise ValueError("Invalid candidate ID")
        with self.db() as c:
            row=c.execute("SELECT artifact,record FROM candidates WHERE id=?",(candidate_id,)).fetchone()
        if row is None:
            raise ValueError("Unknown candidate")
        sha,raw=row
        record=json.loads(raw)
        if digest(canonical(record))!=candidate_id or record["artifactSha256"]!=sha or file_digest(self.artifacts/sha)!=sha:
            raise ValueError("Candidate integrity failure")
        return {"candidateId":candidate_id,**record}

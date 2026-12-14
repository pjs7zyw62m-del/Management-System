"""Owner-scoped durable inventory audit jobs. No media access or inference."""
import json
import re
import sqlite3
import time
from contextlib import closing
from datetime import datetime, timezone

MAX_ITEMS = 5000
MAX_PENDING = 3
VERSION = "archive-inventory-v1"

def stamp():
    return datetime.now(timezone.utc).isoformat()

def manifest(value):
    if not isinstance(value, list) or not 1 <= len(value) <= MAX_ITEMS:
        raise ValueError("Submit 1–5000 catalog entries.")
    clean = []
    for item in value:
        if not isinstance(item, list) or len(item) != 2:
            raise ValueError("Invalid catalog entry.")
        h, size = item
        if not isinstance(h, str) or (h != "" and not re.fullmatch(r"[a-f0-9]{64}", h)):
            raise ValueError("Invalid recorded SHA-256.")
        if type(size) is not int or not 0 <= size <= 2**53-1:
            raise ValueError("Invalid recorded size.")
        clean.append([h, size])
    return clean

class ArchiveJobs:
    def __init__(self, path):
        self.path = path
        with closing(self.connect()) as db, db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS archive_jobs(
                owner TEXT NOT NULL, id TEXT NOT NULL, version TEXT NOT NULL,
                state TEXT NOT NULL, manifest TEXT NOT NULL, total INTEGER NOT NULL,
                processed INTEGER NOT NULL DEFAULT 0, result TEXT, error TEXT,
                created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
                PRIMARY KEY(owner,id));
            CREATE INDEX IF NOT EXISTS archive_jobs_queue ON archive_jobs(state,created_at);
            CREATE TABLE IF NOT EXISTS archive_job_events(
                seq INTEGER PRIMARY KEY, owner TEXT NOT NULL, id TEXT NOT NULL,
                state TEXT NOT NULL, at TEXT NOT NULL);
            """)
    def connect(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        return db
    def event(self, db, owner, job, state):
        db.execute("INSERT INTO archive_job_events(owner,id,state,at) VALUES(?,?,?,?)",
                   (owner, job, state, stamp()))
    def public(self, row):
        return dict(id=row["id"], version=row["version"], state=row["state"],
                    total=row["total"], processed=row["processed"],
                    result=json.loads(row["result"]) if row["result"] else None,
                    error=row["error"], createdAt=row["created_at"], updatedAt=row["updated_at"])
    def submit(self, owner, job, items):
        if not isinstance(job, str) or not re.fullmatch(r"[a-f0-9-]{36}",job):
            raise ValueError("Invalid job ID.")
        items = manifest(items)
        raw = json.dumps(items, separators=(",",":"))
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            prior = db.execute("SELECT * FROM archive_jobs WHERE owner=? AND id=?",(owner,job)).fetchone()
            if prior:
                if prior["manifest"] != raw:
                    raise ValueError("Job ID already belongs to another manifest.")
                return self.public(prior)
            pending = db.execute("SELECT count(*) FROM archive_jobs WHERE owner=? AND state IN ('queued','running')",(owner,)).fetchone()[0]
            if pending >= MAX_PENDING:
                raise ValueError("Archive queue full. Wait for an existing job to finish.")
            now = stamp()
            db.execute("INSERT INTO archive_jobs(owner,id,version,state,manifest,total,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
                       (owner,job,VERSION,"queued",raw,len(items),now,now))
            self.event(db,owner,job,"queued")
            return self.public(db.execute("SELECT * FROM archive_jobs WHERE owner=? AND id=?",(owner,job)).fetchone())
    def list(self, owner):
        with closing(self.connect()) as db:
            return [self.public(r) for r in db.execute("SELECT * FROM archive_jobs WHERE owner=? ORDER BY created_at DESC,id DESC LIMIT 20",(owner,))]
    def recover(self):
        # Service has one worker; restart any interrupted audit from its immutable manifest.
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            for row in db.execute("SELECT owner,id FROM archive_jobs WHERE state='running'").fetchall():
                db.execute("UPDATE archive_jobs SET state='queued',processed=0,updated_at=? WHERE owner=? AND id=?",(stamp(),row["owner"],row["id"]))
                self.event(db,row["owner"],row["id"],"recovered")
    def run_one(self):
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT * FROM archive_jobs WHERE state='queued' ORDER BY created_at,id LIMIT 1").fetchone()
            if not row:
                return False
            owner, job = row["owner"], row["id"]
            db.execute("UPDATE archive_jobs SET state='running',updated_at=? WHERE owner=? AND id=?",(stamp(),owner,job))
            self.event(db,owner,job,"running")
        try:
            seen = {}
            missing = repeats = conflicts = zero = 0
            items = manifest(json.loads(row["manifest"]))
            total_bytes = 0
            for i,(h,size) in enumerate(items,1):
                total_bytes += size
                zero += int(size == 0)
                if not h:
                    missing += 1
                elif h in seen:
                    repeats += 1
                    conflicts += int(seen[h] != size)
                else:
                    seen[h] = size
                if i % 100 == 0:
                    with closing(self.connect()) as db, db:
                        db.execute("UPDATE archive_jobs SET processed=?,updated_at=? WHERE owner=? AND id=?",(i,stamp(),owner,job))
            result = dict(recordedBytes=str(total_bytes), uniqueRecordedHashes=len(seen),
                          repeatedRecordedHashes=repeats, conflictingRecordedSizes=conflicts,
                          missingRecordedHashes=missing, zeroRecordedSizes=zero,
                          contentVerified=False, originalsChanged=False)
            with closing(self.connect()) as db, db:
                db.execute("UPDATE archive_jobs SET state='completed',processed=total,result=?,updated_at=? WHERE owner=? AND id=?",
                           (json.dumps(result),stamp(),owner,job))
                self.event(db,owner,job,"completed")
        except Exception:
            with closing(self.connect()) as db, db:
                db.execute("UPDATE archive_jobs SET state='failed',error=?,updated_at=? WHERE owner=? AND id=?",
                           ("Inventory audit failed; submit a new audit.",stamp(),owner,job))
                self.event(db,owner,job,"failed")
        return True
    def work(self):
        while True:
            try:
                if not self.run_one():
                    time.sleep(2)
            except sqlite3.Error:
                time.sleep(3)

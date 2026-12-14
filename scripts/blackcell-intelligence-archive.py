#!/usr/bin/env python3
"""BLACKCELL private public-source intelligence archive (Linux/Python 3.10+).

Run on the private VPS, not on GitHub Actions or in the website document root.
The database stores complete normalized source snapshots, not licensed full
articles, original upstream datasets, private media or operational telemetry.
"""
import argparse
import contextlib
import datetime as dt
import fcntl
import hashlib
import html
import importlib.util
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {
    "fatalities": (None, None, "records", "updatedAt", "Reviewed fatality figures"),
    "casualty-source-checks": ("refresh-war-room-casualty-sources.py", "main", "checks", "updatedAt", "Casualty source metadata checks"),
    "feed": ("refresh-war-room.py", "refresh", "reports", "updatedAt", "UN News"),
    "research": ("refresh-war-room-research.py", "main", "countries", "checkedAt", "UCDP candidate release"),
    "cfr": ("refresh-war-room-cfr.py", "main", "theaters", "checkedAt", "CFR assessment"),
    "history": ("refresh-war-room-history.py", "main", "rows", "checkedAt", "UCDP annual release"),
}
LIMIT = 64 * 1024 * 1024
SCHEMA = """
CREATE TABLE IF NOT EXISTS snapshots (
 source TEXT NOT NULL, digest TEXT NOT NULL, captured_at TEXT NOT NULL,
 source_time TEXT NOT NULL, payload BLOB NOT NULL,
 PRIMARY KEY(source,digest)
);
CREATE TABLE IF NOT EXISTS observations (
 source TEXT NOT NULL, digest TEXT NOT NULL, day TEXT NOT NULL,
 observed_at TEXT NOT NULL,
 PRIMARY KEY(source,digest,day),
 FOREIGN KEY(source,digest) REFERENCES snapshots(source,digest)
);
"""
def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()

def connect(directory):
    directory = directory.resolve()
    if directory == ROOT or ROOT in directory.parents:
        raise ValueError("Archive directory must be outside repository")
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    if directory.stat().st_uid != os.getuid() or directory.stat().st_mode & 0o077:
        raise PermissionError("Archive directory must be owned by current account, mode 0700")
    db = sqlite3.connect(directory / "archive.sqlite3", timeout=30)
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA synchronous=FULL")
    db.executescript(SCHEMA)
    for table in ("snapshots", "observations"):
        for operation in ("UPDATE", "DELETE"):
            db.execute(f"CREATE TRIGGER IF NOT EXISTS protect_{table}_{operation.lower()} "
                       f"BEFORE {operation} ON {table} BEGIN "
                       "SELECT RAISE(ABORT, 'Append-only archive'); END")
    return db

@contextlib.contextmanager
def opened(directory):
    db = connect(directory)
    try:
        yield db
    finally:
        db.close()

def archive(db, source, path):
    _, _, field, time_field, _ = SOURCES[source]
    with path.open("rb") as stream:
        raw = stream.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError("Snapshot exceeds archive limit")
    data = json.loads(raw)
    expected = dict if source == "cfr" else list
    if not isinstance(data, dict) or not isinstance(data.get(field), expected):
        raise ValueError("Invalid source snapshot")
    if source == "fatalities":
        for row in data[field]:
            if not isinstance(row, dict) or type(row.get("count")) is not int or row["count"] < 0 or row.get("group") not in ("military", "civilian") or row.get("sex") not in ("men", "all") or row.get("status") not in ("verified minimum", "confirmed", "estimate", "official claim"):
                raise ValueError("Invalid fatality record")
            if not all(isinstance(row.get(k), str) and row[k].strip() for k in ("theater", "population", "source", "note", "url", "from", "through")) or not row["url"].startswith("https://"):
                raise ValueError("Missing fatality provenance")
            start, end = dt.date.fromisoformat(row["from"]), dt.date.fromisoformat(row["through"])
            if start > end or end > dt.datetime.now(dt.timezone.utc).date():
                raise ValueError("Invalid fatality reporting period")
    stamp = data.get(time_field)
    if not isinstance(stamp, str):
        raise ValueError("Missing source timestamp")
    parsed = dt.datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("Source timestamp requires timezone")
    digest = hashlib.sha256(raw).hexdigest()
    captured = now()
    with db:
        db.execute("INSERT OR IGNORE INTO snapshots VALUES (?,?,?,?,?)",
                   (source, digest, captured, stamp, raw))
        db.execute("INSERT OR IGNORE INTO observations VALUES (?,?,?,?)",
                   (source, digest, captured[:10], captured))
    return digest

def copy_atomic(source, destination):
    with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as out:
        temp = Path(out.name)
        try:
            with source.open("rb") as stream:
                raw = stream.read(LIMIT + 1)
            if len(raw) > LIMIT:
                raise ValueError("Snapshot exceeds archive limit")
            out.write(raw)
            out.flush()
            os.fsync(out.fileno())
            os.replace(temp, destination)
        finally:
            temp.unlink(missing_ok=True)

def refresh(db, directory, selected):
    cache = directory / "current"
    cache.mkdir(mode=0o700, exist_ok=True)
    failures = []
    with (directory / "refresh.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        for source in selected:
            script, method, _, _, _ = SOURCES[source]
            destination = cache / (source + ".json")
            try:
                # Preserve existing local snapshot before any new import.
                if destination.exists():
                    archive(db, source, destination)
                seed = ROOT / "assets" / "war-room" / (source + ".json")
                if seed.exists():
                    try:
                        archive(db, source, seed)
                    except (ValueError, TypeError):
                        print(source, "ignoring invalid initial public snapshot", file=sys.stderr)
                    else:
                        if not destination.exists():
                            copy_atomic(seed, destination)
                if script is None:
                    if not seed.exists():
                        raise FileNotFoundError("Reviewed fatality snapshot missing")
                    digest = archive(db, source, seed)
                    copy_atomic(seed, destination)
                    print(source, "archived reviewed snapshot", digest)
                    continue
                spec = importlib.util.spec_from_file_location("bc_source_" + source, ROOT / "scripts" / script)
                module = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(module)
                # Work on an isolated candidate so failed refreshes never overwrite
                # the previously archived version.
                with tempfile.TemporaryDirectory(dir=directory) as scratch:
                    candidate = Path(scratch) / destination.name
                    if destination.exists():
                        copy_atomic(destination, candidate)
                    module.DEST = candidate
                    getattr(module, method)()
                    digest = archive(db, source, candidate)
                    copy_atomic(candidate, destination)
                    print(source, "archived", digest)
            except Exception as exc:
                failures.append(source)
                print(source, "refresh/archive failed:", type(exc).__name__, file=sys.stderr)
    return 1 if failures else 0

def records(db, source=None, query="", day=None):
    sql = """SELECT s.source,s.digest,s.captured_at,s.source_time,s.payload
      FROM snapshots s WHERE (? IS NULL OR s.source=?)
      AND (? IS NULL OR EXISTS (SELECT 1 FROM observations o WHERE
       o.source=s.source AND o.digest=s.digest AND o.day=?))
      ORDER BY s.captured_at DESC"""
    for row in db.execute(sql, (source, source, day, day)):
        if not query or query.casefold() in row[4].decode("utf-8").casefold():
            yield row

def render(db, directory, source, query, day):
    # Private, self-contained HTML index. No external network, scripts or credentials.
    escape = lambda value: html.escape(str(value), quote=True)
    parts = ["""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>BLACKCELL Intelligence Archive</title><style>
body{background:#08080a;color:#eee;font:15px system-ui;margin:0;padding:32px}
main{max-width:1150px;margin:auto}header,article{background:#151518;border:1px solid #333;border-radius:14px;padding:18px;margin-bottom:12px}
h1{font-size:32px;margin:8px 0}small,p{color:#aaa}summary{cursor:pointer}
pre{white-space:pre-wrap;overflow-wrap:anywhere;color:#ccc}
</style><main><header><small>BLACKCELL CORPORATION / UNIFORM DOMINION</small>
<h1>Intelligence Archive</h1><p>Private historical snapshots · append-only retention</p>
<p>Source references and normalized research, not verified live battlefield reporting.</p></header>"""]
    count = 0
    for name, digest, captured, stamp, raw in records(db, source, query, day):
        count += 1
        parts.append("<article><strong>" + escape(SOURCES[name][4]) + "</strong><p>Captured "
                     + escape(captured) + " · Source " + escape(stamp)
                     + "</p><small>SHA-256 " + escape(digest)
                     + "</small><details><summary>View archived snapshot</summary><pre>"
                     + escape(raw.decode("utf-8")) + "</pre></details></article>")
    parts.append("<p>" + str(count) + " matching snapshots</p></main></html>")
    destination = directory / "archive-index.html"
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=directory, delete=False) as out:
        temp = Path(out.name)
        try:
            out.write("\n".join(parts))
            out.flush()
            os.fsync(out.fileno())
            os.replace(temp, destination)
        finally:
            temp.unlink(missing_ok=True)
    print(destination)

def verify(db):
    if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise ValueError("Database integrity check failed")
    if db.execute("PRAGMA foreign_key_check").fetchone():
        raise ValueError("Foreign key integrity check failed")
    count = 0
    for _, digest, _, _, raw in records(db):
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError("Snapshot checksum mismatch")
        count += 1
    print("Verified", count, "archived snapshots")

def main():
    os.umask(0o077)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--directory", type=Path, required=True)
    commands = p.add_subparsers(dest="command", required=True)
    r = commands.add_parser("refresh")
    r.add_argument("--source", choices=SOURCES, action="append")
    c = commands.add_parser("capture")
    c.add_argument("source", choices=SOURCES)
    c.add_argument("path", type=Path)
    for command in ("list", "render"):
        s = commands.add_parser(command)
        s.add_argument("--source", choices=SOURCES)
        s.add_argument("--query", default="")
        s.add_argument("--day", type=dt.date.fromisoformat)
    commands.add_parser("verify")
    e = commands.add_parser("export")
    e.add_argument("source", choices=SOURCES)
    e.add_argument("digest")
    commands.add_parser("backup")
    a = p.parse_args()
    directory = a.directory.resolve()
    with opened(directory) as db:
        if a.command == "refresh":
            return refresh(db, directory, a.source or list(SOURCES))
        if a.command == "capture":
            print(archive(db, a.source, a.path))
        if a.command == "verify":
            verify(db)
        if a.command in ("list", "render"):
            day = a.day.isoformat() if a.day else None
            if a.command == "render":
                render(db, directory, a.source, a.query, day)
            else:
                for row in records(db, a.source, a.query, day):
                    print(*row[:4], sep="\t")
        if a.command == "export":
            row = db.execute("SELECT payload FROM snapshots WHERE source=? AND digest=?",
                             (a.source, a.digest)).fetchone()
            if not row:
                p.error("Snapshot not found")
            sys.stdout.buffer.write(row[0])
        if a.command == "backup":
            # SQLite online backup; encrypt and transfer separately using approved
            # corporate backup tooling. Never upload to a public bucket.
            destination = directory / ("backup-" + now().replace(":", "-") + ".sqlite3")
            with contextlib.closing(sqlite3.connect(destination)) as target:
                db.backup(target)
            print(destination)
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

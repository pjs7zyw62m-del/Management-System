"""Offline retrieval scorecard for synthetic, non-person textile swatches.
No model inference, archive access, network calls, or production writes.
"""
import argparse
import hashlib
import json
import re
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path

VERSION = "vostek-visual-v2-evaluation-0.1"
MAX_INPUT = 1024 * 1024
MAX_ROWS = 2000
MAX_RANK = 100
ID = re.compile(r"[a-zA-Z0-9_.-]{1,80}")
SHA = re.compile(r"[a-f0-9]{64}")


def identifier(value):
    if not isinstance(value, str) or not ID.fullmatch(value):
        raise ValueError("Invalid opaque swatch identifier")
    return value


def score(document):
    if not isinstance(document, dict) or document.get("scope") != "synthetic-textile-swatches":
        raise ValueError("Only synthetic textile swatch evaluation is supported")
    engine = identifier(document.get("engine"))
    digest = document.get("artifact_sha256")
    if not isinstance(digest, str) or not SHA.fullmatch(digest):
        raise ValueError("Expected SHA-256 artifact identifier")
    rows = document.get("queries")
    if not isinstance(rows, list) or not 1 <= len(rows) <= MAX_ROWS:
        raise ValueError("Invalid query count")
    seen = set()
    hits1 = hits5 = 0
    reciprocal = 0.0
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("Invalid query")
        q = identifier(row.get("query"))
        if q in seen:
            raise ValueError("Repeated query")
        seen.add(q)
        expected = row.get("relevant")
        ranking = row.get("ranked")
        if not isinstance(expected, list) or not 1 <= len(expected) <= MAX_RANK:
            raise ValueError("Invalid relevant IDs")
        if not isinstance(ranking, list) or len(ranking) > MAX_RANK:
            raise ValueError("Invalid ranked IDs")
        relevant = {identifier(v) for v in expected}
        ranked = [identifier(v) for v in ranking]
        if len(relevant) != len(expected) or len(set(ranked)) != len(ranked):
            raise ValueError("Repeated candidate IDs")
        if q in relevant or q in ranked:
            raise ValueError("Query cannot be its own candidate")
        first = next((i for i, item in enumerate(ranked, 1) if item in relevant), None)
        hits1 += first == 1
        hits5 += first is not None and first <= 5
        reciprocal += 0 if first is None else 1 / first
    n = len(rows)
    return {"framework": VERSION, "scope": document["scope"], "engine": engine,
            "artifact_sha256": digest, "queries": n, "hits_at_1": hits1,
            "hits_at_5": hits5, "hit_rate_at_1": hits1 / n,
            "hit_rate_at_5": hits5 / n, "mean_reciprocal_rank": reciprocal / n,
            "interpretation": "Retrieval metrics only; not classification accuracy or calibrated confidence"}


def persist(db_path, result, input_sha256):
    record = {**result, "run_id": str(uuid.uuid4()),
              "recorded_at": datetime.now(timezone.utc).isoformat(),
              "input_sha256": input_sha256}
    with sqlite3.connect(db_path, timeout=10) as db:
        db.execute("CREATE TABLE IF NOT EXISTS evaluation_runs (run_id TEXT PRIMARY KEY, recorded_at TEXT NOT NULL, input_sha256 TEXT NOT NULL, result_json TEXT NOT NULL)")
        db.execute("INSERT INTO evaluation_runs VALUES (?, ?, ?, ?)",
                   (record["run_id"], record["recorded_at"], input_sha256,
                    json.dumps(record, sort_keys=True)))
    return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--db", default=Path("/data/evaluations.sqlite3"), type=Path)
    args = parser.parse_args()
    with args.input.open("rb") as f:
        raw = f.read(MAX_INPUT + 1)
    if len(raw) > MAX_INPUT:
        parser.error("Input exceeds 1 MiB")
    result = score(json.loads(raw))
    print(json.dumps(persist(args.db, result, hashlib.sha256(raw).hexdigest()), indent=2))


if __name__ == "__main__":
    main()

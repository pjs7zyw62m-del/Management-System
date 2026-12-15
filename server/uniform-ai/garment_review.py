"""Owner-only garment records. Accept scalar measurements, never media or vectors."""
from datetime import datetime, timezone
import json
import math
import re
import sqlite3
import uuid

LABELS = ("country", "organization", "branch", "uniformType")
FIELDS = LABELS + ("fabric", "color", "pattern", "characteristics")
REGION = {"id", "box", "verified", "textileOnly", "sample", *FIELDS}
SAMPLES = 64 * 64
PAIRS = 2 * 63 * 64


def require(ok, message="Invalid garment record."):
    if not ok:
        raise ValueError(message)


def integer(value, low, high):
    return type(value) is int and low <= value <= high


def evaluate(stats):
    """Summarize a fixed 64x64 sample using only six non-spatial totals."""
    require(type(stats) is dict and set(stats) == {"red", "green", "blue", "light", "squared", "edges"})
    for key in ("red", "green", "blue", "light"):
        require(integer(stats[key], 0, SAMPLES * 255))
    light = stats["light"]
    squared = stats["squared"]
    require(integer(squared, 0, light * 255) and squared * SAMPLES >= light * light)
    require(integer(stats["edges"], 0, PAIRS * 255))
    weighted = 299 * stats["red"] + 587 * stats["green"] + 114 * stats["blue"]
    require(abs(weighted - 1000 * light) <= SAMPLES * 500)
    rgb = [round(stats[key] / SAMPLES) for key in ("red", "green", "blue")]
    return {
        "method": "textile-summary-64-v1",
        "averageColor": "#%02x%02x%02x" % tuple(rgb),
        "lumaDeviation": round(math.sqrt(squared / SAMPLES - (light / SAMPLES) ** 2), 2),
        "neighborDifference": round(stats["edges"] / PAIRS, 2),
    }


def clean_region(region):
    require(type(region) is dict and set(region) == REGION)
    rid = region["id"]
    require(isinstance(rid, str) and str(uuid.UUID(rid)) == rid)
    box = region["box"]
    require(isinstance(box, list) and len(box) == 4 and all(integer(n, 0, 10000) for n in box))
    x, y, width, height = box
    require(width >= 10 and height >= 10 and x + width <= 10000 and y + height <= 10000,
            "Region must be inside the photograph.")
    require(region["textileOnly"] is True, "Confirm a garment-only region first.")
    require(type(region["verified"]) is bool)
    for field in FIELDS:
        value = region[field]
        require(isinstance(value, str) and len(value) <= (240 if field == "characteristics" else 96))
        require(value == value.strip() and value.isprintable() and "://" not in value)
    require(not region["country"] or re.fullmatch("[A-Z]{2}", region["country"]) and region["country"] != "ZZ")
    if region["verified"]:
        require(all(region[k] for k in LABELS), "Complete all classification fields before verification.")
    result = {k: v for k, v in region.items() if k != "sample"}
    result["evaluation"] = evaluate(region["sample"])
    return result


def dispatch_review(store, owner, body):
    action = body.get("action")
    require(action in ("garment_read", "garment_save") and body.get("scope") == "scanner")
    keys = {"action", "scope", "photo"}
    if action == "garment_save":
        keys.update(("expectedRevision", "dimensions", "regions", "confirmVerified"))
    if action == "garment_read" and "revision" in body:
        require(integer(body["revision"], 1, 2**53-1), "Invalid revision.")
        keys.add("revision")
    require(set(body) == keys)
    photo = body["photo"]
    require(isinstance(photo, str) and re.fullmatch("[0-9a-f]{64}", photo))
    if action == "garment_save":
        expected = body["expectedRevision"]
        require(integer(expected, 0, 2**53-2))
        dimensions = body["dimensions"]
        require(isinstance(dimensions, list) and len(dimensions) == 2)
        require(all(integer(n, 1, 65535) for n in dimensions))
        regions = body["regions"]
        require(isinstance(regions, list) and len(regions) <= 64)
        clean = [clean_region(r) for r in regions]
        require(len(set(r["id"] for r in clean)) == len(clean), "Duplicate region.")
        confirmed = body["confirmVerified"]
        require(isinstance(confirmed, list) and all(isinstance(k, str) for k in confirmed))
        require(sorted(confirmed) == sorted(r["id"] for r in clean if r["verified"]),
                "Confirm each verified classification.")
    # Deliberately use a different file in the existing persistent volume.
    db = sqlite3.connect(store.path.with_name("garment-reviews.sqlite3"), timeout=5)
    try:
        with db:
            db.execute("""CREATE TABLE IF NOT EXISTS garment_reviews (
                owner TEXT NOT NULL, photo TEXT NOT NULL, rev INTEGER NOT NULL,
                document TEXT NOT NULL, PRIMARY KEY(owner,photo,rev))""")
            if "revision" in body:
                row = db.execute("""SELECT document FROM garment_reviews
                    WHERE owner=? AND photo=? AND rev=?""", (owner, photo, body["revision"])).fetchone()
                require(row is not None, "Revision unavailable.")
                return {"record": json.loads(row[0])}
            if action == "garment_save":
                db.execute("BEGIN IMMEDIATE")
            row = db.execute("""SELECT document FROM garment_reviews
                WHERE owner=? AND photo=? ORDER BY rev DESC LIMIT 1""", (owner, photo)).fetchone()
            old = json.loads(row[0]) if row else {"photo": photo, "revision": 0, "regions": []}
            if action == "garment_read":
                return {"record": old}
            require(expected == old["revision"], "Revision conflict. Reload before saving again.")
            require(not row or old["dimensions"] == dimensions, "Original dimensions changed.")
            now = datetime.now(timezone.utc).isoformat()
            prior = {r["id"]: r for r in old["regions"]}
            for region in clean:
                previous = prior.get(region["id"], {})
                if region["verified"]:
                    unchanged = all(region[k] == previous.get(k) for k in (*FIELDS, "box", "verified"))
                    region["verifiedAt"] = previous["verifiedAt"] if unchanged else now
            record = {"photo": photo, "revision": expected + 1, "savedAt": now,
                      "dimensions": dimensions, "regions": clean}
            db.execute("INSERT INTO garment_reviews VALUES(?,?,?,?)",
                       (owner, photo, expected + 1, json.dumps(record, ensure_ascii=False)))
            return {"record": record}
    finally:
        db.close()

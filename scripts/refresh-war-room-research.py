#!/usr/bin/env python3
"""Sync public monthly UCDP Candidate releases; publish country aggregates only."""
import csv
import datetime as dt
import io
import json
import os
import re
import tempfile
import urllib.request
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

INDEX = "https://ucdp.uu.se/downloads/"
DEST = Path(__file__).resolve().parents[1] / "assets/war-room/research.json"
PATTERN = re.compile(r"^/downloads/candidateged/GEDEvent_v(\d{2})_0_(\d{1,2})\.csv$", re.I)

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            href = dict(attrs).get("href")
            if href:
                self.urls.append(urljoin(INDEX, href))

def fetch(url, cap):
    parsed = urlsplit(url)
    if parsed.scheme != "https" or parsed.hostname != "ucdp.uu.se":
        raise ValueError("Unexpected source URL")
    request = urllib.request.Request(url, headers={"User-Agent": "BLACKCELL-Conflict-Research/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        final = urlsplit(response.geturl())
        if final.scheme != "https" or final.hostname != "ucdp.uu.se":
            raise ValueError("Unexpected redirect")
        data = response.read(cap + 1)
    if len(data) > cap:
        raise ValueError("Source exceeded limit")
    return data

def latest_release(html):
    parser = Links()
    parser.feed(html)
    candidates = []
    for url in parser.urls:
        p = urlsplit(url)
        m = PATTERN.fullmatch(p.path)
        if p.scheme == "https" and p.hostname == "ucdp.uu.se" and m:
            year, month = map(int, m.groups())
            if 1 <= month <= 12:
                candidates.append((year, month, url))
    if not candidates:
        raise ValueError("No official monthly release found")
    return max(candidates)

def aggregate(raw):
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")), delimiter=",")
    if not reader.fieldnames or not {"id", "country", "region"}.issubset(reader.fieldnames):
        raise ValueError("Unexpected candidate CSV schema")
    countries, regions, seen = Counter(), Counter(), set()
    for row in reader:
        key = (row.get("id") or "").strip()
        country = (row.get("country") or "").strip()
        region = (row.get("region") or "").strip()
        if not key or not country or not region or key in seen:
            continue
        seen.add(key)
        countries[(country, region)] += 1
        regions[region] += 1
    if not seen:
        raise ValueError("No valid candidate records")
    return {
        "countryCount": len({c for c, r in countries}),
        "eventCount": len(seen),
        "countries": [{"country": c, "region": r, "events": n} for (c,r),n in sorted(countries.items())],
        "regions": [{"region": r, "events": n} for r,n in sorted(regions.items())],
    }

def main():
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    y, m, url = latest_release(fetch(INDEX, 3_000_000).decode("utf-8"))
    version = f"{y:02}.0.{m}"
    try:
        previous = json.loads(DEST.read_text())
    except (OSError, ValueError):
        previous = {}
    if previous.get("version") == version and previous.get("eventCount", 0) > 0:
        data = {**previous, "checkedAt": now}
    else:
        data = {"version": version, "period": f"20{y:02}-{m:02}", "source": url,
                "updatedAt": now, "checkedAt": now, **aggregate(fetch(url, 50_000_000))}
    DEST.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=DEST.parent, delete=False) as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
        temp = f.name
    os.chmod(temp, 0o644)
    os.replace(temp, DEST)
    print(f"UCDP {version}: {data['countryCount']} countries, monthly aggregate")

if __name__ == "__main__":
    main()

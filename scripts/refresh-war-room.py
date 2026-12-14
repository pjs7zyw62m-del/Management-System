#!/usr/bin/env python3
"""Refresh public UN News headlines. No private records or battlefield telemetry."""
import datetime as dt
import email.utils
import json
import os
import re
import tempfile
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path

URL = "https://news.un.org/feed/subscribe/en/news/all/rss.xml"
DEST = Path(__file__).resolve().parents[1] / "assets" / "war-room" / "feed.json"
KEYWORDS = re.compile(r"ukrain|russia|gaza|palestin|israel|sudan|myanmar|burma|congo|armenia|azerbaijan|haiti|yemen|red sea|conflict|humanitarian|displaced|refugee|ceasefire", re.I)

def refresh():
    req = urllib.request.Request(URL, headers={"User-Agent": "BLACKCELL-Conflict-Research/1.0"})
    with urllib.request.urlopen(req, timeout=25) as response:
        raw = response.read(3_000_001)
    if len(raw) > 3_000_000:
        raise ValueError("Source exceeded size limit")
    root = ET.fromstring(raw)
    items = root.findall("./channel/item")
    if not items:
        raise ValueError("Source returned no RSS items")
    reports, seen = [], set()
    for item in items:
        title = " ".join((item.findtext("title") or "").split())
        url = (item.findtext("link") or "").strip()
        parsed = urllib.parse.urlsplit(url)
        if parsed.scheme != "https" or parsed.hostname != "news.un.org" or url in seen or not KEYWORDS.search(title):
            continue
        try:
            published = email.utils.parsedate_to_datetime(item.findtext("pubDate") or "")
            if published.tzinfo is None:
                continue
        except (ValueError, TypeError):
            continue
        seen.add(url)
        reports.append({"title": title[:300], "url": url, "published": published.astimezone(dt.timezone.utc).isoformat()})
    reports.sort(key=lambda item: item["published"], reverse=True)
    data = {"updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(), "source": URL, "reports": reports[:100]}
    DEST.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=DEST.parent, delete=False) as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
        temp = f.name
    os.chmod(temp, 0o644)
    os.replace(temp, DEST)
    print(f"Saved {len(data['reports'])} public report references")

if __name__ == "__main__":
    refresh()

#!/usr/bin/env python3
"""Check public source metadata; never scrape personal records or publish figures.

A changed ETag or Last-Modified value is a review signal, not evidence of a
new fatality figure. Providers without usable metadata need manual review.
"""
import datetime as dt
import json
import os
from pathlib import Path
import tempfile
import urllib.error
import urllib.request
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "assets/war-room/casualty-sources.json"
DEST = ROOT / "assets/war-room/casualty-source-checks.json"
ALLOWED = {"en.zona.media", "meduza.io", "ualosses.org", "www.csis.org", "acleddata.com", "ukraine.ohchr.org", "everycasualty.org"}

def safe_url(url):
    u = urlsplit(url)
    return u.scheme == "https" and u.hostname in ALLOWED and not u.username and not u.password and u.port in (None, 443)

class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not safe_url(newurl):
            raise ValueError("Unapproved redirect")
        return urllib.request.Request(newurl, method="HEAD", headers={"User-Agent": "BLACKCELL-Public-Research/1.0"})

def main():
    registry = json.loads(REGISTRY.read_text(encoding="utf-8"))
    previous = {}
    if DEST.exists():
        previous = {r["id"]: r for r in json.loads(DEST.read_text(encoding="utf-8"))["checks"]}
    now = dt.datetime.now(dt.timezone.utc)
    checks = []
    opener = urllib.request.build_opener(Redirect())
    for source in registry["sources"]:
        sid, url = source["id"], source["url"]
        old = previous.get(sid, {})
        try:
            checked = dt.datetime.fromisoformat(old.get("checkedAt", ""))
            if (now - checked).total_seconds() < source["intervalMinutes"] * 60:
                checks.append(old)
                continue
        except (ValueError, TypeError):
            pass
        record = {"id": sid, "checkedAt": now.isoformat(), "url": url,
                  "status": "unavailable", "reviewPending": bool(old.get("reviewPending")),
                  "lastSuccessful": old.get("lastSuccessful"),
                  "etag": old.get("etag"), "lastModified": old.get("lastModified")}
        try:
            if not safe_url(url):
                raise ValueError("Unapproved source")
            request = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "BLACKCELL-Public-Research/1.0"})
            with opener.open(request, timeout=12) as response:
                if not safe_url(response.geturl()):
                    raise ValueError("Unapproved response")
                etag = response.headers.get("ETag")
                modified = response.headers.get("Last-Modified")
                baseline = bool(old.get("etag") or old.get("lastModified"))
                changed = baseline and (etag, modified) != (old.get("etag"), old.get("lastModified"))
                record.update(status="metadata changed" if changed else "metadata unchanged" if baseline and (etag or modified) else "baseline recorded" if etag or modified else "manual review required",
                              etag=etag, lastModified=modified, lastSuccessful=now.isoformat(),
                              reviewPending=record["reviewPending"] or changed or not baseline or not (etag or modified))
        except (OSError, ValueError, urllib.error.URLError):
            record["reviewPending"] = True
        checks.append(record)
    DEST.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=DEST.parent, delete=False) as out:
        temp = Path(out.name)
        try:
            json.dump({"updatedAt": now.isoformat(), "checks": checks}, out, indent=2)
            out.write("\n")
            out.flush()
            os.fsync(out.fileno())
            os.replace(temp, DEST)
        finally:
            temp.unlink(missing_ok=True)
    print("Checked registry metadata; no casualty totals changed.")

if __name__ == "__main__":
    main()

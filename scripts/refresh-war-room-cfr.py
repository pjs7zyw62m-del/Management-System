#!/usr/bin/env python3
"""Import CFR editorial statuses only, retaining last verified values on failure."""
import datetime as dt
import json
import os
import re
import tempfile
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

BASE = "https://www.cfr.org/global-conflict-tracker/conflict/"
SLUGS = {"ukraine":"conflict-ukraine","israel-palestine":"israeli-palestinian-conflict","sudan":"power-struggle-sudan","myanmar":"rohingya-crisis-myanmar","drc":"violence-democratic-republic-congo","armenia":"nagorno-karabakh-conflict","haiti":"instability-haiti","yemen":"war-yemen"}
DEST = Path(__file__).resolve().parents[1] / "assets/war-room/cfr.json"
class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = 0
    def handle_starttag(self, tag, attrs):
        if tag in ("script","style"): self.skip += 1
    def handle_endtag(self, tag):
        if tag in ("script","style") and self.skip: self.skip -= 1
    def handle_data(self, data):
        if not self.skip and data.strip(): self.parts.append(data.strip())

def get(item):
    key, slug = item
    url = BASE + slug
    try:
        req = urllib.request.Request(url, headers={"User-Agent":"BLACKCELL-Public-Research/1.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            if r.geturl().split("?")[0].rstrip("/") != url: raise ValueError("Unexpected redirect")
            raw = r.read(4_000_001)
        if len(raw)>4_000_000: raise ValueError("Response too large")
        p=Text(); p.feed(raw.decode("utf-8", errors="replace"))
        matches = re.findall(r"\bSTATUS\s+(Worsening|Unchanging|Improving|Developing)\b", " ".join(p.parts), re.I)
        values={x.title() for x in matches}
        if len(values)!=1: raise ValueError("Editorial status not uniquely identified")
        return key, {"status":values.pop(),"url":url,"checkedAt":dt.datetime.now(dt.timezone.utc).isoformat()}
    except Exception as exc:
        print(key, type(exc).__name__, str(exc)[:120])
        return key, None

def main():
    try: previous=json.loads(DEST.read_text())
    except (OSError,ValueError): previous={}
    with ThreadPoolExecutor(max_workers=3) as pool: results=dict(pool.map(get,SLUGS.items()))
    ok={k:v for k,v in results.items() if v}
    if not ok: raise RuntimeError("No CFR editorial statuses verified")
    data={"checkedAt":dt.datetime.now(dt.timezone.utc).isoformat(),"theaters":{**previous.get("theaters",{}),**ok},"failed":[k for k,v in results.items() if not v]}
    with tempfile.NamedTemporaryFile("w",encoding="utf-8",dir=DEST.parent,delete=False) as f:
        json.dump(data,f,indent=2); f.write("\n"); tmp=f.name
    os.chmod(tmp,0o644); os.replace(tmp,DEST)
    print("Verified CFR statuses:",len(ok),"of",len(SLUGS))
    if len(ok)!=len(SLUGS): raise RuntimeError("Partial CFR sync; previous values retained")
if __name__=="__main__": main()

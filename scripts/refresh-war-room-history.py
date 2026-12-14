#!/usr/bin/env python3
"""Import annual country-level UCDP historical aggregates (no incident coordinates)."""
import csv, datetime as dt, io, json, os, re, tempfile, urllib.request, urllib.parse, zipfile
from pathlib import Path

INDEX="https://ucdp.uu.se/downloads/"
DEST=Path(__file__).resolve().parents[1]/"assets/war-room/history.json"
NAMES={"Ukraine","Russia","Russia (Soviet Union)","Israel","Palestine","Palestinian territories","Sudan","Myanmar","Myanmar (Burma)","DR Congo","DR Congo (Zaire)","Congo, Democratic Republic of","Democratic Republic of the Congo","Congo (Kinshasa)","Armenia","Azerbaijan","Haiti","Yemen","Yemen (North Yemen)","Yemen (South Yemen)"}
def get(url,headers=None,limit=20_000_000):
    req=urllib.request.Request(url,headers={"User-Agent":"BLACKCELL-Public-Research/1.0",**(headers or {})})
    with urllib.request.urlopen(req,timeout=45) as r:
        if urllib.parse.urlsplit(r.geturl()).hostname!=urllib.parse.urlsplit(url).hostname: raise ValueError("Unexpected redirect")
        raw=r.read(limit+1)
    if len(raw)>limit: raise ValueError("Response too large")
    return raw
def rows_csv(url):
    with zipfile.ZipFile(io.BytesIO(get(url))) as z:
        members=[i for i in z.infolist() if i.filename.lower().endswith(".csv") and i.file_size<30_000_000]
        if len(members)!=1: raise ValueError("Unexpected archive")
        return list(csv.DictReader(io.StringIO(z.read(members[0]).decode("utf-8-sig"))))
def rows_api(version,token):
    out=[]
    for page in range(1,51):
        qs=urllib.parse.urlencode({"pagesize":1000,"page":page})
        url=f"https://ucdpapi.pcr.uu.se/api/organizedviolencecy/{version}?{qs}"
        d=json.loads(get(url,{"x-ucdp-access-token":token}))
        if not isinstance(d.get("Result"),list): raise ValueError("Invalid API response")
        out.extend(d["Result"])
        if page>=int(d["TotalPages"]): return out
    raise ValueError("Incomplete annual API result")
def field(r,key):
    v=r.get(key,r.get(key+"_cy"))
    if v is None or v=="": raise ValueError("Missing field "+key)
    return v
def main():
    html=get(INDEX,limit=3_000_000).decode()
    hits=re.findall(r'(?:https://ucdp\.uu\.se)?(/downloads/organizedviolencecy/organizedviolencecy-(\d{2})(\d)-csv\.zip)',html,re.I)
    if not hits: raise ValueError("No official country-year release found")
    path,y,m=max(hits,key=lambda a:(int(a[1]),int(a[2])))
    version=f"{y}.{m}";url="https://ucdp.uu.se"+path
    token=os.environ.get("UCDP_ACCESS_TOKEN","").strip()
    source=url
    if token:
        try: rows=rows_api(version,token);source=f"https://ucdpapi.pcr.uu.se/api/organizedviolencecy/{version}"
        except Exception: rows=rows_csv(url)
    else: rows=rows_csv(url)
    data=[]
    for r in rows:
        name=str(r.get("country",r.get("country_cy","")))
        if name not in NAMES: continue
        year=int(field(r,"year"))
        if year<1989 or year>=dt.datetime.now(dt.timezone.utc).year: continue
        counts={k:int(float(field(r,k+"_total_deaths_best"))) for k in ("sb","ns","os")}
        if any(v<0 for v in counts.values()): raise ValueError("Negative annual estimate")
        data.append({"country":name,"year":year,"stateBased":counts["sb"],"nonState":counts["ns"],"oneSided":counts["os"]})
    if len(data)<100 or len({(x["country"],x["year"]) for x in data})!=len(data): raise ValueError("Annual coverage failed validation")
    now=dt.datetime.now(dt.timezone.utc).isoformat()
    result={"version":version,"checkedAt":now,"source":source,"rows":sorted(data,key=lambda x:(x["country"],x["year"]))}
    with tempfile.NamedTemporaryFile("w",encoding="utf-8",dir=DEST.parent,delete=False) as f:
        json.dump(result,f,indent=2);f.write("\n");tmp=f.name
    os.chmod(tmp,0o644);os.replace(tmp,DEST)
    print("Verified annual country-year rows:",len(data))
if __name__=="__main__":main()

"""Build patched copies from the installed Gunner runtime and web connector."""
import ast
from pathlib import Path
import sys

DESK = r'''
def desk_request(question):
    q=re.sub(r"^gunner[,:]\s*", "", question.strip(), flags=re.I).lower().rstrip(".?!")
    if "which of your current capabilities are operational" in q and q.startswith("which of"):return "show capability status",None
    if q in ("show my research collection","list my research schedules","show capability status","show my capability status","which of your current capabilities are operational partially operational or not connected"):
        return q,None
    m=re.fullmatch(r"(save research|schedule daily research|cancel daily research) ([a-f0-9-]{36})",q)
    return m.groups() if m else None

def desk_answer(jobs,owner,command):
    action,record=command
    if "capabilit" in action:
        def report():
            manifest=jobs.access.manifest(owner) if hasattr(jobs.access,"manifest") else access_manifest()
            states={x["key"]:x["state"] for x in manifest["capabilities"]}
            return "Director, configured permissions only. Live availability is unverified.\n"+"\n".join(k+": "+v for k,v in sorted(states.items()))
        return jobs.access.invoke(owner,"capabilities.read",report)
    op="research.schedule" if "schedule" in action or "daily" in action else "collection.write" if record else "research.library.read"
    def handle():
        with closing(jobs.connect()) as db,db:
            db.execute("BEGIN IMMEDIATE")
            if not record:
                daily=op=="research.schedule"
                rows=db.execute("SELECT d.record,d.due,j.question FROM gunner_desk d JOIN jobs j ON j.owner=d.owner AND j.id=d.record WHERE d.owner=? AND d.desk=? ORDER BY d.rowid DESC LIMIT 50",(owner,"daily" if daily else "saved")).fetchall()
                return ("Daily searches (UTC, run on authenticated refresh)" if daily else "Private research collection")+"\n"+("\n".join(r["record"]+" "+(datetime.fromtimestamp(r["due"],timezone.utc).isoformat()+" " if daily else "")+r["question"][:150] for r in rows) or "Empty")
            if action=="cancel daily research":
                n=db.execute("DELETE FROM gunner_desk WHERE owner=? AND record=? AND desk='daily'",(owner,record)).rowcount
                return "Future runs cancelled." if n else "No matching schedule."
            row=db.execute("SELECT question,snapshot FROM jobs WHERE owner=? AND id=? AND state='completed'",(owner,record)).fetchone()
            data=json.loads(row["snapshot"]).get("public_research",{}) if row else {}
            if not data.get("sources"):return "No matching completed research with sources."
            daily=action=="schedule daily research"
            if daily:
                route=web_research.command(row["question"])
                if not route or route[0]!="internet.search" or data.get("operation")!="internet.search" or not web_research.enabled():
                    return "Only a completed public text search can be scheduled."
                if hasattr(jobs.access,"overrides") and not jobs.access.overrides(owner).get("internet.search",True):
                    return "Search is disabled by owner policy."
            desk="daily" if daily else "saved"
            if db.execute("SELECT count(*) FROM gunner_desk WHERE owner=? AND desk=?",(owner,desk)).fetchone()[0]>=(3 if daily else 50):
                return "Desk limit reached."
            n=db.execute("INSERT OR IGNORE INTO gunner_desk VALUES(?,?,?,?)",(owner,record,desk,int(time.time())+86400 if daily else 0)).rowcount
            if not n:return "Already on file."
            return "Daily search scheduled on authenticated refresh. Cancel daily research "+record if daily else "Saved. Open research "+record
    return jobs.access.invoke(owner,op,handle)

def queue_due_research(jobs,owner):
    # No credentials retained. Trigger only on authenticated history refresh.
    if not owner or not web_research.enabled():return
    if hasattr(jobs.access,"overrides") and not jobs.access.overrides(owner).get("internet.search",True):return
    now=int(time.time())
    with closing(jobs.connect()) as db,db:
        db.execute("BEGIN IMMEDIATE")
        row=db.execute("SELECT d.record,j.question FROM gunner_desk d JOIN jobs j ON j.owner=d.owner AND j.id=d.record WHERE d.owner=? AND d.desk='daily' AND d.due<=? ORDER BY d.due LIMIT 1",(owner,now)).fetchone()
        if not row or db.execute("SELECT 1 FROM jobs WHERE state IN ('queued','running')").fetchone():return
        route=web_research.command(row["question"])
        if not route or route[0]!="internet.search":return
        db.execute("INSERT INTO jobs(owner,id,created,state,question,snapshot,remember,mode) VALUES(?,?,?,'queued',?,'{}',0,'chat')",(owner,str(uuid.uuid4()),datetime.now(timezone.utc).isoformat(),row["question"]))
        db.execute("UPDATE gunner_desk SET due=? WHERE owner=? AND desk='daily' AND record=?",(now+86400,owner,row["record"]))
    jobs.access.record(owner,"research.schedule","queued")

'''

def change(s,old,new):
    if s.count(old)!=1:raise ValueError("Unexpected source: "+old[:70])
    return s.replace(old,new,1)

def patch(s):
    s=change(s,'def library_command(question):',DESK+'def library_command(question):')
    s=change(s,'    ("collection.write","not_connected","No personal collection connector"),','    ("collection.write","available","Explicit owner bookmarks for completed research only"),')
    s=change(s,'    ("research.schedule","not_connected","No autonomous research scheduler"),','    ("research.schedule","available","Opt-in daily public text search on authenticated refresh only"),')
    s=change(s,'def access_rules():','ACCESS_DISPATCH=ACCESS_DISPATCH.union(("collection.write","research.schedule"))\n\ndef access_rules():')
    anchor='            db.execute("""CREATE TABLE IF NOT EXISTS jobs('
    s=change(s,anchor,'            db.execute("CREATE TABLE IF NOT EXISTS gunner_desk(owner TEXT, record TEXT, desk TEXT, due INTEGER, PRIMARY KEY(owner,record,desk))")\n'+anchor)
    anchor='            library=library_command(job["question"]) if job["mode"]=="chat" else None'
    s=change(s,anchor,anchor+'\n            desk=desk_request(job["question"]) if job["mode"]=="chat" else None\n            if desk:\n                factual=True\n                library=("",None)')
    line='                answer=self.access.invoke(job["owner"],"capabilities.read",lambda:factual)'
    s=change(s,line,'                answer=desk_answer(self,job["owner"],desk) if desk else '+line.strip()[7:])
    s=change(s,'if action=="list":data={"jobs":jobs.list(owner)}','if action=="list":\n                    queue_due_research(jobs,owner)\n                    data={"jobs":jobs.list(owner)}')
    ast.parse(s)
    return s

def patch_web(s):
    if "Wikimedia Commons search is temporarily busy" in s:raise ValueError("Already patched")
    start=s.index('    kind,body,truncated=fetch(endpoint)',s.index('def image_search('))
    end=s.index('    sources=[];attempts=0',start)
    s=s[:start]+'''    for attempt in range(2):
        kind,body,truncated=fetch(endpoint)
        if kind!="application/json" or truncated:raise ResearchError("Image search response unavailable")
        payload=json.loads(body)
        if "error" not in payload:break
        if payload["error"].get("code")!="cirrussearch-too-busy-error":
            raise ResearchError("Wikimedia Commons returned a search error")
        if attempt:raise ResearchError("Wikimedia Commons search is temporarily busy. Try again later")
        time.sleep(2)
    rows=payload.get("query",{}).get("pages",[])
'''+s[end:]
    ast.parse(s)
    return s

if __name__=="__main__":
    src,out=map(Path,sys.argv[1:])
    files={"runtime.py":patch((src/"runtime.py").read_text()),"web_research.py":patch_web((src/"web_research.py").read_text())}
    out.mkdir(exist_ok=False)
    for name,body in files.items():(out/name).write_text(body)

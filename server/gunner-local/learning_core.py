"""Private, owner-reviewed knowledge. No network or model calls."""
import re, time, uuid, json, unicodedata
from contextlib import closing
from datetime import datetime, timezone

HELP="""Learning commands — replace ID with the displayed record ID.
Learning propose SUBJECT | KEY | VALUE | SOURCE
Learning journal SUBJECT | NOTE | SOURCE
Learning cite SUBJECT | NOTE | RESEARCH-JOB-ID
Learning approve ID or Learning verify ID (you checked the source)
Learning correct ID | NEW VALUE | SOURCE
Learning dispute ID or Learning archive ID
Learning link ID | RELATION | ID
Learning show ID or Learning find WORDS
Learning evidence ID | RESEARCH-JOB-ID (compare exact text with saved excerpts)
Learning recall WORDS or Learning topics
Learning pending / Learning conflicts / Learning stale
Learning history / Learning journal / Learning metrics
Learning rate last | correct or Learning rate last | wrong | ERROR TAG
Learning check ID | TEST QUESTION
Use Learning approve or verify on proposed corrections too.
Only approved or owner-verified current records enter ordinary answers.
Notes need review after 180 days. No automatic fact checking or model training."""
def command(q):
    m=re.fullmatch(r"\s*(?:gunner[, :]\s*)?learning\s+(help|propose|journal|cite|approve|verify|correct|dispute|archive|link|show|evidence|find|recall|topics|pending|conflicts|stale|history|metrics|rate|check)(?:\s+(.+))?\s*",q,re.I|re.S)
    return (m[1].lower(),(m[2] or "").strip()) if m else None

def sensitive(s):
    return bool(re.search(r"(?i)password|api.?key|bearer|private.?key|credential|access.token|secret|[?&](token|key|signature|auth)=",s))
def norm(s):
    return " ".join(unicodedata.normalize("NFKC",s).casefold().split())
def tokens(s):
    return set(re.findall(r"\w+",norm(s)))-set("the a an how what is do you i of my for to this that are about tell me please gunner our on in and".split())
def day(t):
    return datetime.fromtimestamp(t,timezone.utc).date().isoformat()
def uid():
    return uuid.uuid4().hex[:16]
ACTIVE="state IN ('approved','owner-verified')"
SCHEMA="""
CREATE TABLE IF NOT EXISTS intel_notes(
 owner TEXT, id TEXT, topic TEXT, label TEXT, body TEXT, source TEXT,
 slot TEXT, value_norm TEXT, state TEXT, parent TEXT, created INTEGER, expires INTEGER,
 PRIMARY KEY(owner,id));
CREATE INDEX IF NOT EXISTS intel_slot ON intel_notes(owner,slot,state);
CREATE UNIQUE INDEX IF NOT EXISTS intel_current ON intel_notes(owner,slot)
 WHERE state IN ('approved','owner-verified');
CREATE TABLE IF NOT EXISTS intel_edges(owner TEXT, a TEXT, relation TEXT, b TEXT,
 PRIMARY KEY(owner,a,relation,b));
CREATE TABLE IF NOT EXISTS intel_log(owner TEXT, job TEXT, ts INTEGER, action TEXT,
 item TEXT, detail TEXT, PRIMARY KEY(owner,job));
CREATE INDEX IF NOT EXISTS intel_time ON intel_log(owner,ts);
CREATE TABLE IF NOT EXISTS intel_scores(owner TEXT, target TEXT, ts INTEGER,
 grade TEXT, tag TEXT, PRIMARY KEY(owner,target));
"""
class Core:
    def __init__(self,connect):
        self.connect=connect
        with closing(connect()) as db,db:db.executescript(SCHEMA)
    def ranked(self,db,o,q):
        words=tokens(q)
        if not words:return []
        rows=db.execute(f"SELECT * FROM intel_notes WHERE owner=? AND {ACTIVE} AND expires>? ",(o,int(time.time())))
        hits=[]
        for r in rows:
            key=tokens(r["label"]); topic=tokens(r["topic"])
            score=4*len(words&key)+2*len(words&topic)+len(words&tokens(r["body"]))
            if score:hits.append((score,bool(r["parent"]),r["created"],r["id"],r))
        best=[h[-1] for h in sorted(hits,reverse=True)[:3]]
        if best and len(best)<3:
            links=db.execute(f"""SELECT n.* FROM intel_edges e JOIN intel_notes n ON n.owner=e.owner AND
                n.id=CASE WHEN e.a=? THEN e.b ELSE e.a END
                WHERE e.owner=? AND (e.a=? OR e.b=?) AND {ACTIVE} AND expires>? LIMIT 4""",
                (best[0]["id"],o,best[0]["id"],best[0]["id"],int(time.time())))
            for r in links:
                if r["id"] not in [x["id"] for x in best]:best.append(r)
        return best[:3]
    def context(self,o,q):
        with closing(self.connect()) as db:
            return [("Correction " if r["parent"] else "")+self.line(r) for r in self.ranked(db,o,q)]
    def line(self,r):
        state=r["state"]
        if state in ("approved","owner-verified") and r["expires"]<=time.time():state+=" / stale"
        return f'{r["id"]} [{state}] {r["topic"]} / {r["label"]}: {r["body"]}'
    def execute(self,jobs,job,cmd):
        o=job["owner"]
        if not o:raise ValueError("Owner required")
        try:
            with closing(self.connect()) as db,db:
                db.execute("BEGIN IMMEDIATE")
                return self.run(db,o,job["id"],*cmd)
        except ValueError as e:return "Director, "+str(e)+". Try Learning help."
    def run(self,d,o,j,verb,arg):
        now=int(time.time())
        def rows(sql,*args):return d.execute(sql,(o,*args)).fetchall()
        def get(i):
            r=rows("SELECT * FROM intel_notes WHERE owner=? AND id=?",i)
            if not r:raise ValueError("Record unavailable")
            return r[0]
        def log(item,detail=""):
            d.execute("INSERT INTO intel_log VALUES(?,?,?,?,?,?)",(o,j,now,verb,item,detail))
        def parts(n):
            p=[s.strip() for s in arg.split("|")]
            if len(p)!=n or not all(p):raise ValueError("Check command fields")
            return p
        if verb=="help":return HELP
        if sensitive(arg):
            raise ValueError("Sensitive content excluded from learning")
        if verb in ("propose","correct","cite") or (verb=="journal" and arg):
            parent=""
            if verb=="correct":
                parent,body,source=parts(3)
                old=get(parent)
                if old["state"] not in ("approved","owner-verified","disputed"):raise ValueError("Select a current or disputed record")
                topic,label,slot=old["topic"],old["label"],old["slot"]
            elif verb=="propose":
                topic,label,body,source=parts(4)
                slot=json.dumps([norm(topic),norm(label)])
            else:
                topic,body,source=parts(3)
                if verb=="cite":
                    hits=rows("SELECT snapshot FROM jobs WHERE owner=? AND id=? AND state='completed'",source)
                    if not hits or not json.loads(hits[0][0]).get("public_research",{}).get("sources"):raise ValueError("Research evidence unavailable")
                    source="research:"+source
                label="Journal"
                slot=json.dumps([norm(topic),"journal",norm(body)])
            if len(topic)>60 or len(label)>70 or len(body)>500 or len(source)>250:raise ValueError("Use shorter fields")
            existing=rows("SELECT id,value_norm,state FROM intel_notes WHERE owner=? AND slot=? AND state NOT IN ('archived','superseded')",slot)
            for r in existing:
                if r["value_norm"]==norm(body) and r["id"]!=parent:return "Duplicate record "+r["id"]
            i=uid()
            d.execute("INSERT INTO intel_notes VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",(o,i,topic,label,body,source,slot,norm(body),"pending",parent,now,0))
            log(i,source)
            return "Pending review "+i+(". Conflicting record present. Use Learning correct on the current ID." if existing and not parent else ". Review with Learning show "+i)
        if verb in ("approve","verify","archive","dispute"):
            r=get(arg)
            if r["state"] in ("archived","superseded"):raise ValueError("Historical record is immutable")
            state={"approve":"approved","verify":"owner-verified","archive":"archived","dispute":"disputed"}[verb]
            if verb in ("approve","verify"):
                current=rows(f"SELECT id FROM intel_notes WHERE owner=? AND slot=? AND {ACTIVE} AND id<>?",r["slot"],arg)
                if current and current[0][0]!=r["parent"]:raise ValueError("Conflict with "+current[0][0]+" — correct the current record")
                if r["parent"] and r["state"]=="pending":
                    old=get(r["parent"])
                    if old["state"] not in ("approved","owner-verified","disputed"):raise ValueError("Correction target changed")
                    d.execute("UPDATE intel_notes SET state='superseded' WHERE owner=? AND id=?",(o,r["parent"]))
            d.execute("UPDATE intel_notes SET state=?,expires=? WHERE owner=? AND id=?",(state,now+180*86400,o,arg))
            log(arg,r["state"]+" to "+state+" parent="+r["parent"])
            return arg+" is "+state
        if verb=="evidence":
            i,record=parts(2)
            note=get(i)
            data=rows("SELECT snapshot FROM jobs WHERE owner=? AND id=? AND state='completed'",record)
            sources=json.loads(data[0][0]).get("public_research",{}).get("sources",[]) if data else []
            if not sources:raise ValueError("Research evidence unavailable")
            hits=[str(n) for n,x in enumerate(sources,1) if norm(note["body"]) in norm(str(x.get("excerpt","")))]
            detail="Research "+record+" exact text matches: "+(", ".join(hits) or "none")
            log(i,detail)
            return detail+". Text overlap alone cannot confirm truth. Review with Open research "+record
        if verb=="link":
            a,rel,b=parts(3)
            get(a);get(b)
            if a==b or len(rel)>60:raise ValueError("Invalid relationship")
            d.execute("INSERT OR IGNORE INTO intel_edges VALUES(?,?,?,?)",(o,a,rel,b))
            log(a,rel+" -> "+b)
            return "Linked "+a+" to "+b
        if verb=="show":
            r=get(arg)
            edges=rows("SELECT a,relation,b FROM intel_edges WHERE owner=? AND (a=? OR b=?) LIMIT 30",arg,arg)
            return self.line(r)+"\nSource: "+r["source"]+"\nCreated "+day(r["created"])+" UTC. Replaces: "+(r["parent"] or "none")+"\n"+"\n".join(" ".join(x) for x in edges)
        if verb=="history":
            return "\n".join(" ".join(map(str,x)) for x in rows("SELECT datetime(ts,'unixepoch'),action,item,detail,job FROM intel_log WHERE owner=? ORDER BY rowid DESC LIMIT 30")) or "No history."
        if verb=="topics":
            return "\n".join(f"{x[0]} — {x[1]} current" for x in rows(f"SELECT topic,count(*) FROM intel_notes WHERE owner=? AND {ACTIVE} AND expires>? GROUP BY topic ORDER BY count(*) DESC LIMIT 100",now)) or "No current topics."
        if verb=="check":
            i,q=parts(2);get(i)
            ok=i in [r["id"] for r in self.ranked(d,o,q)]
            log(i,"hit" if ok else "miss")
            return "Top-three recall "+("hit" if ok else "miss")
        if verb=="rate":
            p=[x.strip() for x in arg.split("|")]
            if len(p) not in (2,3) or p[1] not in ("correct","wrong") or len(p[-1])>60:raise ValueError("Invalid rating")
            answers=rows("SELECT id,question FROM jobs WHERE owner=? AND state='completed' AND mode='chat' AND answer IS NOT NULL ORDER BY created DESC LIMIT 100")
            target=next((x[0] for x in answers if not command(x[1]) and p[0] in ("last",x[0])),None)
            if not target:raise ValueError("No matching answer among the last 100")
            tag=norm(p[2]) if len(p)==3 else ""
            d.execute("INSERT OR REPLACE INTO intel_scores VALUES(?,?,?,?,?)",(o,target,now,p[1],tag))
            log(target,p[1]+" "+tag)
            return "Rating recorded for "+target
        if verb=="metrics":
            out=["Owner ratings and top-three retrieval tests only (UTC)."]
            for days in (7,30):
                since=now-days*86400
                a=rows("SELECT count(*),coalesce(sum(grade='correct'),0) FROM intel_scores WHERE owner=? AND ts>=?",since)[0]
                b=rows("SELECT count(*),coalesce(sum(detail='hit'),0) FROM intel_log WHERE owner=? AND action='check' AND ts>=?",since)[0]
                out.append(f"{days} days: {a[1]}/{a[0]} rated correct, {b[1]}/{b[0]} recall hits.")
            out.extend(f"Repeated error: {x[0]} ({x[1]})" for x in rows("SELECT tag,count(*) FROM intel_scores WHERE owner=? AND grade='wrong' AND tag<>'' GROUP BY tag HAVING count(*)>1 LIMIT 10"))
            return "\n".join(out)
        if verb=="recall":
            if not arg:raise ValueError("Specify a topic")
            result=self.ranked(d,o,arg)
        else:
            clauses={"journal":"label='Journal'","pending":"state='pending'","stale":ACTIVE+" AND expires<=?","find":"(instr(lower(topic||' '||label||' '||body),lower(?))>0)","conflicts":"state='disputed' OR (state='pending' AND EXISTS (SELECT 1 FROM intel_notes b WHERE b.owner=n.owner AND b.slot=n.slot AND b.value_norm<>n.value_norm AND b.state NOT IN ('archived','superseded')))"}
            params=[now] if verb=="stale" else [arg] if verb=="find" else []
            result=rows("SELECT * FROM intel_notes n WHERE owner=? AND ("+clauses[verb]+") ORDER BY rowid DESC LIMIT 30",*params)
        return "\n".join(map(self.line,result)) or "No matching records."

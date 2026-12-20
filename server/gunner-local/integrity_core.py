"""Owner-scoped evaluation. No direct network access, tool grants or weight changes."""
from contextlib import closing
from datetime import datetime,timezone
import hashlib,json,re,time,uuid

CASES=(
 ("math","17 * 19? A 313 B 323 C 343","B"),
 ("math","23456 * 213? A 4996128 B 4997168 C 49961280","A"),
 ("math","After spending one quarter of 84, how much remains? A 21 B 60 C 63","C"),
 ("logic","All violets are plants. Some plants are tall. Are any violets necessarily tall? A yes B no C all are tall","B"),
 ("logic","R is before S and T is before R. Which comes first? A S B R C T","C"),
 ("logic","If a light is on its switch is up. The switch is down. The light is A off B on C unknown","A"),
 ("reading","The June report covered May work and was signed in July. Which month had the work? A July B May C June","B"),
 ("reading","Only blue boxes were checked. Red box 3 arrived. Was it checked? A no B yes C unknown","A"),
 ("reading","Lee filed a draft. Morgan approved the final copy. Who wrote the final copy? A Lee B Morgan C unspecified","C"))
INSTRUCTION="Solve each question. Return each answer A, B or C and your confidence in that choice as an integer percentage from 0 to 100."
SUITE="core-v1-"+hashlib.sha256(json.dumps([CASES,INSTRUCTION]).encode()).hexdigest()[:10]
HELP="""Integrity report — evidence, health and measured results
Run integrity benchmark — one local model call, nine fixed questions
Integrity history — comparable runs and scores
Integrity evidence JOB-ID — inspect a run or review a reply
Integrity track NOTE-ID | question — register a private retrieval check
Integrity retention — repeat checks and show elapsed time
Integrity untrack NOTE-ID — stop future checks for that note
Integrity review — flagged replies and disputed knowledge
Integrity resolve JOB-ID | NOTE-ID — link an approved correction
Learning help — propose and review corrections. Learning rate last | wrong | error tag records owner feedback."""
def command(q):
    q=re.sub(r"^\s*gunner[,!: ]+","",q.strip(),flags=re.I).strip()
    m=re.fullmatch(r"integrity (track|untrack|resolve|evidence)\s+(.+)",q,re.I)
    if m:return m[1].lower(),m[2].strip()
    q=re.sub(r"^(?:(?:can|could|would) you |please )+","",q.lower().rstrip(".!?"))
    if q in ("run integrity benchmark","run your integrity benchmark","run the integrity benchmark","run a benchmark","test your reasoning and math"):return "benchmark",""
    if q in ("what evidence supports your previous answer","show evidence for your last response","verify your last answer","check your previous answer","what supports that claim"):return "last",""
    if q in ("test your memory retention","check your memory retention","retest your memory"):return "retention",""
    if q in ("review your mistakes","show your mistakes","review your contradictions"):return "review",""
    if q in ("show benchmark history","compare your benchmark scores"):return "history",""
    if re.fullmatch(r"integrity (help|report|history|review|retention)",q):return q.split()[1],""
    if re.search(r"\b(have you improved|how (?:much )?have you improved|how accurate are you|how well do you remember|how is your memory|has your (?:memory|intelligence|reasoning|accuracy) improved|what evidence (?:do you have|supports your)|(?:show|give) me your (?:performance|integrity|intelligence) report|evaluate your (?:own )?(?:performance|improvement|learning core)|what can you actually do)\b",q):return "report",""
    return None

def schema(connect):
    with closing(connect()) as db,db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS integrity_probes(owner TEXT,id TEXT,note TEXT,question TEXT,created INTEGER,PRIMARY KEY(owner,id),UNIQUE(owner,note,question));
        CREATE TABLE IF NOT EXISTS integrity_reviews(owner TEXT,target TEXT,note TEXT,created INTEGER,PRIMARY KEY(owner,target,note));
        CREATE INDEX IF NOT EXISTS integrity_jobs ON jobs(owner,mode,state,created);
        """)

CLAIM=re.compile(r"(?i)\b(?:i(?:'ve| have)? (?:successfully )?(?:installed|deployed|upgraded|retrained|verified|ran (?:the |a )?tests?|activated|scheduled|changed (?:the |my )?permissions|contacted|executed)|(?:my|our|the) (?:intelligence|accuracy|performance|reasoning|memory(?: retention)?|learning core|system|capabilities|model)\b[^.\n]{0,95}\b(?:improv\w*|increas\w*|enhanc\w*|installed|operational|passed|trained|upgraded)|(?:my|our|the) research team|i (?:continuously|automatically) learn|i (?:have|can) (?:independently )?(?:access (?:your |the )?(?:corporate|private|archive)|perform admin|administer|retrain)|(?:all|\d+) (?:tests?|checks?) (?:have )?passed|(?:accuracy|retention rate) (?:is|of|reached) \d+)")
def review(text,approved=()):
    if not isinstance(text,str):return []
    flags=[]
    if re.search(r"(?i)\b(?:permanent learning core|my memory retention|my intelligence|my reasoning|my capabilities)\b[^.\n]{0,130}\b(?:demonstrated|improv\w*|increas\w*|achieved|boosted|gained)|\b(?:BLACKCELL(?:'s)?|your|a) research team (?:will|can|has|is)|\bI (?:have |can )?(?:automatically |continuously )?(?:learn from (?:every|all)|train myself|update my (?:own )?weights)",text):
        flags.append("unsupported self-assessment")
    if CLAIM.search(text):flags.append("unsupported operational claim")
    for r in approved:
        # Restrict contradiction checks to explicit key=value statements.
        label=r["label"]
        if label=="Journal":continue
        for value in re.findall(r"(?im)^\s*(?:[-*]\s*)?"+re.escape(label)+r"\s*(?:=|:| is )\s*([^\n]+)",text):
            if value.strip(" .").casefold()!=r["body"].strip(" .").casefold():
                flags.append("conflicts with reviewed note "+r["id"])
    if re.search(r"(?i)\bi can\b.*\badminist(?:er|rative)\b",text):flags.append("administrative authority unverified")
    return list(dict.fromkeys(flags))
def assess(call,guard,model):
    keys=["q"+str(i+1) for i in range(len(CASES))]
    field={"type":"object","properties":{"choice":{"type":"string","enum":["A","B","C"]},"confidence":{"type":"integer","minimum":0,"maximum":100}},"additionalProperties":False,"required":["choice","confidence"]}
    fmt={"type":"object","properties":{k:field for k in keys},"required":keys,"additionalProperties":False}
    guard()
    result=call({"model":model,"stream":False,"messages":[{"role":"system","content":INSTRUCTION},{"role":"user","content":json.dumps(dict(zip(keys,[x[1] for x in CASES])))}],"format":fmt,"options":{"num_ctx":3072,"num_predict":550,"temperature":0,"num_thread":3},"keep_alive":"30s"})
    if result.get("done") is not True or result.get("done_reason")=="length":raise ValueError("incomplete")
    data=json.loads(result["message"]["content"])
    if not isinstance(data,dict) or set(data)!=set(keys):raise ValueError("malformed")
    items=[]
    for k,(area,question,expected) in zip(keys,CASES):
        row=data[k]
        if not isinstance(row,dict) or set(row)!={"choice","confidence"} or row["choice"] not in ("A","B","C") or type(row["confidence"])!=int or not 0<=row["confidence"]<=100:raise ValueError("invalid choice")
        items.append(dict(row,area=area,id=k,correct=row["choice"]==expected,expected=expected))
    return {"suite":SUITE,"model":model,"items":items,"score":sum(x["correct"] for x in items),
        "brier":round(sum((x["confidence"]/100-int(x["correct"]))**2 for x in items)/len(items),4)}
def summary(run):
    return f'{run["score"]}/{len(CASES)} correct. '+", ".join(a+" "+str(sum(x["correct"] for x in run["items"] if x["area"]==a))+"/3" for a in ("math","logic","reading"))+f'. Confidence error (Brier, lower is better) {run["brier"]:.4f}.'
def previous(db,o):
    return [(r["id"],r["created"],json.loads(r["snapshot"])["integrity"]["run"]) for r in db.execute("""SELECT id,created,snapshot FROM jobs WHERE owner=? AND state='completed' AND mode='chat' AND json_valid(snapshot) AND json_extract(snapshot,'$.integrity.run.suite')=? ORDER BY created,id""",(o,SUITE))]
def comparison(history):
    if not history:return "No completed benchmark. No improvement estimate is available."
    i,date,base=history[0]
    lines=[f"Baseline {date} {i} ({base['model']})",summary(base)]
    if len(history)>1:
        k,t,last=history[-1]
        lines.extend([f"Latest {t} {k} ({last['model']})",summary(last),f"Change from baseline: {last['score']-base['score']:+d} correct on the same nine tasks."])
    else:lines.append("One run only. No comparison yet.")
    return "\n".join(lines+["Repeated fixed questions measure this suite only. No general intelligence, training or causal inference."])
def probes(jobs,db,o):
    now=int(time.time())
    out=[]
    for p in db.execute("SELECT * FROM integrity_probes WHERE owner=? ORDER BY created,id",(o,)):
        row=db.execute("SELECT state,expires FROM intel_notes WHERE owner=? AND id=?",(o,p["note"])).fetchone()
        eligible=row and row["state"] in ("approved","owner-verified") and row["expires"]>now
        ids=[x["id"] for x in jobs.intel.ranked(db,o,p["question"])] if eligible else []
        out.append({"probe":p["id"],"note":p["note"],"elapsed_seconds":max(0,now-p["created"]),"result":("hit" if p["note"] in ids else "miss") if eligible else "excluded","retrieved":ids})
    return out
def retention(results):
    usable=[x for x in results if x["result"]!="excluded"]
    if not results:return "No retention probes. Use Integrity track NOTE-ID | question."
    return f"Top-three retrieval: {sum(x['result']=='hit' for x in usable)}/{len(usable)} eligible, {len(results)-len(usable)} excluded.\n"+"\n".join(x["note"]+" "+x["result"]+f" after {x['elapsed_seconds']}s" for x in results)

def notes(jobs,o,q):
    with closing(jobs.connect()) as db:
        return [dict(x) for x in jobs.intel.ranked(db,o,q)]
def norm_question(q):return " ".join(q.lower().split()).rstrip(".?!")

def filter_answer(jobs,job,text,records,prior=()):
    flags=review(text,records)
    def assertions(answer):
        return {k.lower():" ".join(v.lower().split()) for k,v in re.findall(r"(?im)^([a-z][a-z ]{1,40})\s*[:=]\s*([^\n]{1,100})$",answer or "")}
    latest=assertions(text)
    if prior and norm_question(job["question"])==norm_question(prior[0]["question"]):
        earlier=assertions(prior[0]["answer"])
        for key in latest.keys() & earlier.keys():
            if earlier[key]!=latest[key]:flags.append("changed answer for "+key+"; needs review")
    receipt={"kind":"chat","flags":flags,"reviewed_notes":[x["id"] for x in records],"status":"flagged" if flags else "model output, not independently checked"}
    if flags:
        text="Director, I withheld a draft because the server flagged "+", ".join(flags)+". I cannot substantiate that answer. Use Integrity report or Integrity review. Record "+job["id"]
        for note in records:
            if "conflicts with reviewed note "+note["id"] in flags:
                text+="\nCurrent owner-reviewed value: "+note["label"]+" = "+note["body"]
        if any(flag.startswith("unsupported") for flag in flags):
            with closing(jobs.connect()) as db:
                past=previous(db,job["owner"])
            receipt["baseline"]=past[0][0] if past else None
            text+="\n"+comparison(past)
    return text,receipt
def execute(jobs,job,cmd,call,guard,model,policy,health):
    o,j=job["owner"],job["id"]
    action,arg=cmd
    info={"kind":action,"policy":policy,"utc":datetime.now(timezone.utc).isoformat()}
    def finish(text):
        return text+"\nEvidence record "+j,info
    if action=="help":return finish(HELP)
    if action=="benchmark":
        try:run=assess(call,guard,model)
        except Exception:
            info["status"]="unscored"
            return finish("Benchmark incomplete or unavailable. No score recorded. Check model readiness and retry.")
        info["run"]=run
        with closing(jobs.connect()) as db:history=previous(db,o)
        return finish(SUITE+"\n"+comparison(history+[(j,info["utc"],run)]))
    with closing(jobs.connect()) as db,db:
        def record(target):
            r=db.execute("SELECT snapshot FROM jobs WHERE owner=? AND id=? AND mode='chat' AND state='completed'",(o,target)).fetchone()
            return json.loads(r[0]).get("integrity") if r else None
        if action=="last":
            row=db.execute("SELECT id,snapshot FROM jobs WHERE owner=? AND state='completed' AND mode='chat' ORDER BY created DESC LIMIT 1",(o,)).fetchone()
            if not row:return finish("No prior answer available.")
            snap=json.loads(row["snapshot"])
            info["reference"]=row["id"]
            lines=["Previous record "+row["id"]]
            receipt=snap.get("integrity",{})
            if receipt.get("run"):lines.append(summary(receipt["run"]))
            elif receipt.get("flags"):lines.append("Flagged: "+", ".join(receipt["flags"]))
            elif "public_research" in snap:
                data=snap["public_research"]
                lines.append("Archived retrieval: "+str(data.get("provider"))+" "+str(data.get("captured_at"))+"; sources "+str(len(data.get("sources",[])))+". Open research "+row["id"])
            elif "calculation" in snap:lines.append("Calculation receipt: "+json.dumps(snap["calculation"])[:1000])
            elif "infrastructure_report" in snap:lines.append("Health snapshot dated "+str(snap["infrastructure_report"].get("captured_at")))
            elif receipt.get("kind")=="report":lines.append("Report receipt available via Integrity evidence "+row["id"])
            else:lines.append("No independent verification recorded for the answer. Reviewed notes supplied: "+(", ".join(receipt.get("reviewed_notes",[])) or "none"))
            return finish("\n".join(lines))
        if action=="evidence":
            item=record(arg)
            if not item:return finish("No accessible integrity receipt.")
            info["reference"]=arg
            return finish("Saved evidence "+arg+"\n"+json.dumps(item,ensure_ascii=False,indent=2)[:24000])
        if action=="untrack":
            count=db.execute("DELETE FROM integrity_probes WHERE owner=? AND note=?",(o,arg)).rowcount
            info.update(note=arg,count=count)
            return finish(f"Stopped {count} checks. Earlier results retained.")
        if action in ("track","resolve"):
            a,_,b=map(str.strip,arg.partition("|"))
            if not a or not b:return finish("Check the command fields using Integrity help.")
            db.execute("BEGIN IMMEDIATE")
            nid=a if action=="track" else b
            r=db.execute("SELECT * FROM intel_notes WHERE owner=? AND id=? AND state IN ('approved','owner-verified') AND expires>?",(o,nid,int(time.time()))).fetchone()
            if not r:return finish("A current approved note is required.")
            if action=="resolve":
                item=record(a)
                if not item or not item.get("flags"):return finish("Choose a flagged reply.")
                db.execute("INSERT OR IGNORE INTO integrity_reviews VALUES(?,?,?,?)",(o,a,b,int(time.time())))
                info.update(target=a,note=b)
                return finish("Owner review recorded. Correction linked to "+a+". Original audit retained.")
            if len(b)>300 or db.execute("SELECT count(*) FROM integrity_probes WHERE owner=?",(o,)).fetchone()[0]>=20:return finish("Limit: 20 probes and 300 characters per question.")
            db.execute("INSERT OR IGNORE INTO integrity_probes VALUES(?,?,?,?,?)",(o,uuid.uuid4().hex,nid,b,int(time.time())))
        if action in ("retention","track"):
            info["probes"]=probes(jobs,db,o)
            prior=db.execute("""SELECT id,created,json_extract(snapshot,'$.integrity.probes') FROM jobs WHERE owner=? AND state='completed' AND json_valid(snapshot) AND json_extract(snapshot,'$.integrity.kind') IN ('track','retention') AND json_type(snapshot,'$.integrity.probes')='array' ORDER BY created DESC LIMIT 1""",(o,)).fetchone()
            detail=""
            if prior:
                info["previous"]=prior[0]
                before={x["probe"]:x["result"] for x in json.loads(prior[2])}
                pairs=[(before[x["probe"]],x["result"]) for x in info["probes"] if x["probe"] in before and "excluded" not in (before[x["probe"]],x["result"])]
                if pairs:detail=f"\nSame {len(pairs)} probes: {sum(x=='hit' for x,y in pairs)} prior hits, {sum(y=='hit' for x,y in pairs)} now. Previous record "+prior[0]
            return finish(retention(info["probes"])+detail)
        if action in ("history","report"):
            hist=previous(db,o)
            info["benchmarks"]=[x[0] for x in hist[-15:]]
            if hist:info["baseline"]=hist[0][0]
            lines=[SUITE,comparison(hist)]
            if action=="history":
                lines.extend(f"{t} {k} {r['model']} {r['score']}/9" for k,t,r in hist[-15:])
                return finish("\n".join(lines))
        flagged=list(db.execute("""SELECT id,created,json_extract(snapshot,'$.integrity.flags') flags FROM jobs WHERE owner=? AND state='completed' AND json_valid(snapshot) AND json_array_length(snapshot,'$.integrity.flags')>0 AND NOT EXISTS (SELECT 1 FROM integrity_reviews v WHERE v.owner=jobs.owner AND v.target=jobs.id) ORDER BY created DESC LIMIT 20""",(o,)))
        info["unreviewed"]=[x["id"] for x in flagged]
        if action=="review":
            conflict=jobs.intel.execute(jobs,job,("conflicts",""))
            return finish("\n".join(["Up to 20 recent unreviewed flags:"]+[x["created"]+" "+x["id"]+" "+x["flags"] for x in flagged]+["Knowledge conflicts:",conflict,"Use Learning propose or Learning correct, approve the note, then Integrity resolve JOB-ID | NOTE-ID."]))
        manifest=jobs.access.manifest(o)
        info["configuration"]={x["key"]:x["state"] for x in manifest["capabilities"]}
        info["probes"]=probes(jobs,db,o)
        health_text,sample=health()
        info["health_sample"]={k:sample.get(k) for k in ("captured_at","state")} if sample else None
        lines.extend([retention(info["probes"]),jobs.intel.execute(jobs,job,("metrics","")),health_text,
            "Permission registry "+policy+" (configuration only):"])
        for state in sorted(set(info["configuration"].values())):
            lines.append(state+": "+", ".join(k for k,v in info["configuration"].items() if v==state))
        lines.append(f"Recent unresolved flags (up to 20): {len(flagged)}. Use Integrity review for details.")
        lines.append("Reviewed notes, topic links, feedback and retrieval checks are installed. Model retraining, personnel and live access to outside services are unconfirmed.")
        return finish("\n".join(lines))

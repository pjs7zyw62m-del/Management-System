"""Versioned paired evaluation. No answer key or chat history in inference requests."""
from contextlib import closing
from fractions import Fraction
from collections import Counter
import hashlib,json,re,random,time,uuid
from calculation_engine import calculate,arithmetic,CalculationError

ABC="ABC"
HELP="""Run reasoning pilot — first balanced group of ten
Continue reasoning benchmark — next ten, up to 100
Reasoning report / Reasoning history / Reasoning mistakes
Reasoning item 1 — inspect a scored question (1–100)
Start new reasoning benchmark — after completing the current 100
Verify choices: QUESTION | option A | option B | option C
Calculate 25% of 120 plus 7
Original nine-question scores remain in Integrity history."""
def command(q):
    q=re.sub(r"^\s*gunner[,!: ]+","",q.strip(),flags=re.I)
    m=re.fullmatch(r"verify choices:\s*(.+)",q,re.I|re.S)
    if m:return "verify",m[1]
    q=q.lower().rstrip(".!?")
    m=re.fullmatch(r"reasoning item ([1-9][0-9]?|100)",q)
    if m:return "item",int(m[1])
    name={"run reasoning pilot":"start","run reasoning benchmark":"start","continue reasoning benchmark":"continue","start new reasoning benchmark":"new","reasoning report":"report","reasoning history":"history","reasoning mistakes":"mistakes","reasoning help":"help"}.get(q)
    return (name,None) if name else None

def extra_math(q):
    q=re.sub(r"^(?:gunner[,!: ]+)?(?:please )?(?:can you |could you )?(?:calculate |compute |what is |what's |verify |double.check )?", "",q.strip().lower()).rstrip("?. ")
    m=re.fullmatch(r"(\d{1,9})% of (\d{1,12}) (plus|minus) (\d{1,12})",q)
    if m:
        x=f"({m[1]} * {m[2]} / 100)"
        expr=x+(" + " if m[3]=="plus" else " - ")+m[4]
        answer,receipt=calculate(expr)
        return "First, "+x+" = "+str(arithmetic(x))+".\n"+answer,receipt
    m=re.fullmatch(r"(\d{1,12})\s*(?:times|[x*×]|multiplied by)\s*(\d{1,12})(?:\s*=\s*(\d{1,24}))?",q)
    if m:
        a,b=map(int,m.groups()[:2])
        answer,receipt=calculate(f"{a} * {b}")
        if receipt.get("numerator")!=str(a*b):return "Calculation disagreement. No verified result.",{"error":"disagreement"}
        if m[3]:answer+=("\nProposed result matches." if int(m[3])==a*b else "\nProposed result is incorrect.")
        return answer,receipt
    m=re.fullmatch(r"after spending one quarter of (\d{1,12}),? how much remains",q)
    if m:
        n=int(m[1]);answer,receipt=calculate(f"{n} - ({n} / 4)")
        return f"One quarter is {Fraction(n,4)}.\n"+answer,receipt
    return None

def bank():
    rows=[]
    for n in range(10):
        block=[]
        def add(area,skill,question,answer,b,c):
            opts=list(map(str,(answer,b,c)))
            assert len(set(opts))==3
            block.append((area,skill,question,opts))
        a,b=[(17,19),(23456,213),(38,17),(92,14),(416,28),(72,49),(123,32),(207,83),(84,97),(251,62)][n]
        add("math","product",f"{a} * {b}",a*b,a*b+10,a*(b-1))
        x=84+12*n
        add("math","fractions",f"After spending one quarter of {x}, how much remains?",3*x//4,x//4,x//2)
        y=15+n;z=3+n
        add("math","precedence",f"{y} + 8 * {z}",y+8*z,(y+8)*z,y+8+z)
        p=[25,10,15,20,30,35,45,50,60,75][n];v=120+20*n
        add("math","percent",f"{p}% of {v} plus {z}",p*v//100+z,p*v//100,p*v//100-z)
        a,b,c=random.Random(441+n).sample(["Alex","Tae","Kim","Lee","Jo","Max","Sam","Dev","Ray","Fran"],3)
        order=[a,b,c]; k=n%3
        add("logic","order",f"{b} arrived before {c}. {a} arrived before {b}. Who arrived {['first','second','last'][k]}?",order[k],order[k-1],order[k-2])
        color=["red","blue","green","gray","black","white","orange","purple","brown","pink"][n]
        premise=[f"{a} has a pass.",f"{a} lacks a {color} badge.",f"{a} has a {color} badge."][k]
        conclusion=[f"{a} has a {color} badge",f"{a} has a pass",f"{a} has a pass"][k]
        add("logic","implication",f"Everyone with a pass has a {color} badge. {premise} Is this necessarily true, false or undetermined: {conclusion}?",["True","False","Undetermined"][k],["False","Undetermined","True"][k],["Undetermined","True","False"][k])
        m=3+n
        add("logic","sequence",f"Start with {m}. Double and add {z}, then double again. Final value?",4*m+2*z,4*m+z,2*m+2*z)
        roles=["drafted","checked","approved"]
        add("reading","roles",f"{a} drafted report {n+1}. {c} approved it after {b} checked it. Who {roles[k]} it?",order[k],order[k-1],order[k-2])
        d=1+2*n
        dates=[d,d+2,d+5];k2=(n+1)%3
        add("reading","dates",f"The event on May {d} was reported May {d+2} and published May {d+5}. Which May day was the {['event','report','publication'][k2]}?",dates[k2],dates[k2-1],dates[k2-2])
        role=["packed","sold","received"][k2]
        opts=[a,"Unspecified",b]
        add("reading","missing detail",f"{a} packed the {color} box. {b} received it. Who {role} it?",opts[k2],opts[k2-1],opts[k2-2])
        random.Random(127+n).shuffle(block)
        rows.extend(block)
    return rows
BANK=bank()
PROMPT="Answer one question using the given options. Choose U if uncertain. Give confidence in the selected answer as a percentage 0 to 100."
CHECK="Independently check the premises and constraints before selecting. A detail absent from a passage may be unspecified. "
SUITE="paired-v1-"+hashlib.sha256(json.dumps([BANK,PROMPT,CHECK]).encode()).hexdigest()[:10]
def mixed(seed,index):
    area,skill,q,options=BANK[index]
    perm=[0,1,2];random.Random(f"{seed}/{index}").shuffle(perm)
    return area,skill,q,[options[x] for x in perm],ABC[perm.index(0)]
def ask(call,guard,model,q,options,check=False):
    guard()
    fmt={"type":"object","properties":{"choice":{"type":"string","enum":list("ABCU")},"confidence":{"type":"integer","minimum":0,"maximum":100}},"required":["choice","confidence"],"additionalProperties":False}
    body={"model":model,"stream":False,"messages":[{"role":"system","content":(CHECK if check else "")+PROMPT},{"role":"user","content":json.dumps({"question":q,"choices":dict(zip(ABC,options))})}],"format":fmt,"options":{"num_ctx":3072,"num_predict":100,"num_thread":3,"temperature":0},"keep_alive":"30s"}
    if model.startswith("qwen3:"):
        body["think"] = False
    r=call(body)
    if r.get("done") is not True or r.get("done_reason")=="length":raise ValueError("incomplete")
    obj=json.loads(r["message"]["content"])
    if not isinstance(obj,dict) or set(obj)!={"choice","confidence"} or obj["choice"] not in list("ABCU") or type(obj["confidence"])!=int or not 0<=obj["confidence"]<=100:raise ValueError("format")
    return obj
def paired(call,guard,model,q,options):
    raw=ask(call,guard,model,q,options)
    out=dict(raw=raw["choice"],confidence=raw["confidence"],assisted="U")
    calc=extra_math(q) or calculate(q)
    if calc and "numerator" in calc[1] and not calc[1].get("unit"):
        receipt=calc[1]
        value=Fraction(int(receipt["numerator"]),int(receipt["denominator"]))
        matches=[ABC[i] for i,v in enumerate(options) if re.fullmatch(r"-?\d{1,25}(?:\.\d{1,12})?",v) and Fraction(v)==value]
        out.update(tool="calculator",value=str(value),assisted=matches[0] if len(matches)==1 else "U")
    else:
        second=ask(call,guard,model,q,options[1:]+options[:1],True)
        mapped=dict(zip("ABCU","BCAU"))[second["choice"]]
        out.update(tool="second pass",second=mapped,assisted=mapped if mapped==raw["choice"] else "U")
    return out
def schema(connect):
    with closing(connect()) as db,db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS reasoning_runs(owner TEXT,id TEXT,created INTEGER,suite TEXT,model TEXT,PRIMARY KEY(owner,id));
        CREATE TABLE IF NOT EXISTS reasoning_answers(owner TEXT,run TEXT,idx INTEGER,data TEXT,job TEXT,PRIMARY KEY(owner,run,idx));
        """)
def score(rows,mode):
    attempted=[x for x in rows if x[mode]!="U"]
    correct=sum(x[mode]==x["expected"] for x in attempted)
    return f"{correct}/{len(rows)} correct, {len(rows)-len(attempted)} abstentions"
def summary(rows):
    lines=["Unaided: "+score(rows,"raw"),"Assisted: "+score(rows,"assisted")]
    for area in ("math","logic","reading"):
        subset=[x for x in rows if x["area"]==area]
        if subset:lines.append(area+": "+score(subset,"raw")+" → "+score(subset,"assisted"))
    attempts=[x for x in rows if x["raw"]!="U"]
    if attempts:
        brier=sum((x["confidence"]/100-int(x["raw"]==x["expected"]))**2 for x in attempts)/len(attempts)
        lines.append(f"Unaided Brier error {brier:.4f} on {len(attempts)} attempts. Lower is better.")
        for lo,hi in [(0,49),(50,79),(80,99),(100,100)]:
            group=[x for x in attempts if lo<=x["confidence"]<=hi]
            if group:lines.append(f"Confidence {lo}–{hi}%: "+score(group,"raw"))
    lines.append("Unaided choices: "+", ".join(k+" "+str(sum(x["raw"]==k for x in rows)) for k in "ABCU"))
    return "\n".join(lines)

def execute(jobs,job,cmd,call,guard,model,progress):
    owner=job["owner"]
    if not owner:raise ValueError("Owner required")
    action,arg=cmd
    info={"action":action,"suite":SUITE,"model":model}
    def finish(text):return text,info
    if action=="help":return finish(HELP)
    if action=="verify":
        fields=[x.strip() for x in arg.split("|")]
        if len(fields)!=4 or not all(fields) or len(set(x.casefold() for x in fields[1:]))!=3:return finish("Use Verify choices: question | first | second | third with distinct options.")
        try:result=paired(call,guard,model,fields[0],fields[1:])
        except Exception:return finish("Verification unavailable. No answer confirmed.")
        info["result"]=result
        if result["assisted"]=="U":return finish("Uncertain. Unable to confirm one option.")
        choice=result["assisted"]
        label="Exact calculator match" if result["tool"]=="calculator" else "Two passes agree. No independent fact check"
        return finish(f"{label}: {choice} — {fields[1+ABC.index(choice)]}")
    with closing(jobs.connect()) as db:
        runs=db.execute("SELECT id,created FROM reasoning_runs WHERE owner=? AND suite=? AND model=? ORDER BY rowid DESC",(owner,SUITE,model)).fetchall()
        def answers(run):
            return [json.loads(r[0]) for r in db.execute("SELECT data FROM reasoning_answers WHERE owner=? AND run=? ORDER BY idx",(owner,run))]
        if action=="history":
            lines=[SUITE+" / "+model+" (compare complete runs only)"]
            for r in runs[:20]:
                rows=answers(r[0])
                lines.append(time.strftime("%Y-%m-%d %H:%M UTC",time.gmtime(r[1]))+" "+r[0]+" unaided "+score(rows,"raw")+" assisted "+score(rows,"assisted"))
            return finish("\n".join(lines) if runs else "No paired runs yet.")
        run=runs[0][0] if runs else None
        rows=answers(run) if run else []
        if action=="new" and run and len(rows)<100:return finish("An unfinished run exists. Continue reasoning benchmark.")
        if action=="new" or (action=="start" and run is None):
            run=uuid.uuid4().hex
            with db:db.execute("INSERT INTO reasoning_runs VALUES(?,?,?,?,?)",(owner,run,int(time.time()),SUITE,model))
            rows=[]
        elif not run:return finish("Send Run reasoning pilot to start.")
        elif action=="start":return finish(f"Already started: {len(rows)}/100. Send Reasoning report for details.")
        info["run"]=run
        if action=="item":
            if arg>len(rows):return finish("Item has not been scored.")
            x=rows[arg-1]
            return finish(json.dumps(x,ensure_ascii=False,indent=2))
        if action=="mistakes":
            errors=Counter()
            for x in rows:
                if x["raw"]!=x["expected"]:
                    reason="abstained" if x["raw"]=="U" else "high-confidence error" if x["confidence"]>=80 else "error"
                    errors[x["skill"]+" / "+reason]+=1
            return finish("\n".join([f"{k}: {v}" for k,v in errors.most_common()]+["Items to review: "+(", ".join(str(x["id"]) for x in rows if x["raw"]!=x["expected"] or x["assisted"]!=x["expected"]) or "none")]))
        if action in ("start","continue","new") and len(rows)<100:
            end=(len(rows)//10+1)*10
            for idx in range(len(rows),end):
                area,skill,q,options,expected=mixed(run,idx)
                progress("",f"Checking question {idx+1} of 100")
                try:result=paired(call,guard,model,q,options)
                except Exception:
                    info["paused"]=idx+1
                    return finish(f"Paused before scoring question {idx+1}. {idx} saved. Check local model readiness or response format. Send Continue reasoning benchmark to retry.")
                result.update(id=idx+1,area=area,skill=skill,question=q,options=options,expected=expected,job=job["id"])
                with db:db.execute("INSERT INTO reasoning_answers VALUES(?,?,?,?,?)",(owner,run,idx,json.dumps(result),job["id"]))
                rows.append(result)
        info["count"]=len(rows)
        if not rows:return finish("No scored questions. Send Continue reasoning benchmark.")
        next_step="Complete. Use Reasoning mistakes or Reasoning history." if len(rows)==100 else "Partial run. Send Continue reasoning benchmark for the next group."
        return finish(f"{SUITE} / {model}\nRun {run} · {len(rows)}/100\n"+summary(rows)+"\n"+next_step+"\nSame-model agreement does not verify facts. Separate from the original nine-question baseline.")

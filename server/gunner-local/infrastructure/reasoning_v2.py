"""Narrow offline verifiers. Never pass a key, skill or score to a verifier."""
import json, random, re, time, uuid
from collections import Counter
from contextlib import closing
from fractions import Fraction
from itertools import permutations, product
import reasoning_core as v1
from calculation_engine import calculate

schema = v1.schema
ABC = "ABC"
SUITE = "transfer-v2.0"
HELP = """Run reasoning V2 / Continue reasoning V2 / New reasoning V2
Reasoning V2 report / Reasoning V2 history / Reasoning V2 mistakes
Reasoning V2 item 1 / Reasoning V2 audit (saved V1)
Verify choices: question | first | second | third"""

def command(q):
    s = re.sub(r"^gunner[,!: ]+", "", q.strip().lower()).rstrip(".!?")
    m = re.fullmatch(r"reasoning v2 item ([1-9]\d?|100)", s)
    if m:
        return "v2item", int(m[1])
    for key in ("report", "mistakes", "history", "help", "audit"):
        if s == "reasoning v2 "+key:
            return "v2"+key, None
    for key in ("run", "continue", "new"):
        if s in (key+" reasoning v2", key+" reasoning v2 benchmark"):
            return "v2"+key, None
    return v1.command(q)

def infer(q):
    """Return value, evidence. Only full matches are accepted."""
    q = " ".join(q.split())
    m = re.fullmatch(r"Everyone with (an? \w+) has (an? [\w ]{1,35})\. (\w+) (has|lacks) (an? [\w ]{1,35})\. Is this necessarily true, false or undetermined: (\w+) (has|lacks) (an? [\w ]{1,35})\?", q)
    if m:
        p, r, name, sign, known, who, op, target = m.groups()
        if name != who or p == r or {known,target} - {p,r}:
            return
        worlds = [dict(zip((p,r),pair)) for pair in product((False,True), repeat=2)
                  if not pair[0] or pair[1]]
        outcomes = {w[target] == (op=="has") for w in worlds if w[known] == (sign=="has")}
        return ("Undetermined" if len(outcomes)>1 else str(next(iter(outcomes)))), f"{p} implies {r}. Checked all consistent cases for {name}."
    m = re.fullmatch(r"((?:[A-Z][a-z]+ arrived (?:before|after) [A-Z][a-z]+\. ){2,6})Who arrived (first|second|last)\?",q)
    if m:
        edges = [(a,b) if rel=="before" else (b,a) for a,rel,b in
                 re.findall(r"(\w+) arrived (\w+) (\w+)\.",m[1])]
        names = set(sum(edges,()))
        if 2 <= len(names) <= 6:
            pos = {"first":0,"second":1,"last":-1}[m[2]]
            answers = {order[pos] for order in permutations(names)
                       if all(order.index(a)<order.index(b) for a,b in edges)}
            if len(answers)==1:
                return answers.pop(), m[1].strip()
            return None, "Order inconsistent or ambiguous"
        return
    m = re.fullmatch(r"Start with (\d{1,9})\. (Double|Triple) and (add|subtract) (\d{1,9}), then (double|triple)(?: again)?\. Final value\?",q)
    if m:
        scale = {"double":2,"triple":3}
        x = int(m[1])*scale[m[2].lower()] + int(m[4])*(1 if m[3]=="add" else -1)
        return str(x*scale[m[5]]), f"Intermediate value {x}, then {m[5]}."
    m = re.fullmatch(r"The event on ([A-Z][a-z]+) (\d\d?) was reported \1 (\d\d?) and published \1 (\d\d?)\. Which \1 day was the (event|report|publication)\?",q)
    if m:
        return m[{"event":2,"report":3,"publication":4}[m[5]]], q.split(".")[0]
    m = re.fullmatch(r"(.+)\. Who ([a-z]+) it\?",q)
    if m:
        clauses = re.split(r"\. | after | and then ",m[1])
        evidence = {}
        if not 1 <= len(clauses) <= 6:
            return
        for i,c in enumerate(clauses):
            part = re.fullmatch(r"([A-Z][a-z]+) ([a-z]+ed) "+(r"(?:report \d+|the [a-z]+ [a-z]+)" if not i else "it"), c)
            if not part or part[2] in evidence:
                return
            evidence[part[2]] = (part[1],c)
        if m[2] in evidence:
            return evidence[m[2]]
        if m[2]=="sold" and set(evidence)=={"packed","received"}:
            return "Unspecified", "Only packing and receipt are stated."

def expanded(q):
    m = re.fullmatch(r"(?:calculate |what is )?(\d{1,8})/([1-9]\d{0,7}) of (\d{1,10})[?]?",q.strip(),re.I)
    if m:
        return calculate(f"({m[1]} * {m[3]}) / {m[2]}")
    return v1.extra_math(q)

def extra_math(q):
    result = expanded(q)
    if result:
        return result
    answer = infer(q)
    if answer:
        value, evidence = answer
        return (value or "Uncertain")+". "+evidence, dict(engine=SUITE,evidence=evidence,value=value)

def check(q,opts):
    rule = infer(q)
    if rule:
        value, proof = rule
        matches = [i for i,x in enumerate(opts) if value and x.casefold()==value.casefold()]
        tool = "Rule match"
    else:
        calc = expanded(q) or calculate(q)
        if not calc:
            return
        rec = calc[1]
        if "numerator" not in rec or rec.get("unit"):
            return "U","Calculation unavailable",calc[0]
        value = Fraction(int(rec["numerator"]),int(rec["denominator"]))
        matches = [i for i,x in enumerate(opts) if re.fullmatch(r"-?\d{1,25}(?:\.\d{1,12}|/[1-9]\d{0,11})?",x) and Fraction(x)==value]
        proof,tool = str(value),"Exact calculator match"
    return (ABC[matches[0]] if len(matches)==1 else "U"),tool,proof

def fresh(run):
    rng = random.Random(run)
    rows = []
    seen = set()
    for i in range(10):
        block = []
        def add(area,skill,q,key,b,c):
            values = list(map(str,(key,b,c)))
            assert len(set(values))==3
            rng.shuffle(values)
            block.append((area,skill,q,values,ABC[values.index(str(key))]))
        a,b,c = rng.sample(["Ida","Bo","Luna","Uma","Ted","Faye","Otto","Nina","Ruth","Hugo"],3)
        x,y,z = 100+90*i+rng.randrange(90),rng.randint(4,22),rng.randint(2,9)
        add("math","product",f"{x} times {y}",x*y,x*(y+1),x*y+1)
        add("math","fractions",f"({x} + {y}) / {z}",Fraction(x+y,z),Fraction(x+y+1,z),x+y)
        add("math","precedence",f"{x} - {y} * {z}",x-y*z,(x-y)*z,x-y-z)
        add("math","percent",f"{y}% of {100*x} minus {z}",x*y-z,x*y,x*y+z)
        k = i%3
        if i%2:
            add("logic","transfer",f"{b} is taller than {a}. {c} is shorter than {a}. Who is tallest?",b,c,a)
        else:
            add("logic","order",f"{c} arrived after {b}. {a} arrived before {b}. Who arrived {['first','second','last'][k]}?",*[a,b,c][k:],*[a,b,c][:k])
        item = rng.choice(["permit","ticket","voucher"])
        token = rng.choice(["silver","copper","brass","gold"])+" token"
        fact = [f"has a {item}",f"lacks a {token}",f"has a {token}"][k]
        ask = token if k==0 else item
        labels = ["True","False","Undetermined"]
        add("logic","implication",f"Everyone with a {item} has a {token}. {a} {fact}. Is this necessarily true, false or undetermined: {a} has a {ask}?",*(labels[k:]+labels[:k]))
        if i%2:
            add("logic","sequence",f"Start with {x}. Triple and subtract {y}, then double. Final value?",6*x-2*y,6*x-y,3*x-y)
        else:
            add("logic","transfer",f"{a} has {x} coins. {b} has {y} fewer than {a}. {c} has {z} fewer than {b}. Who has the fewest?",c,b,a)
        if i%2:
            add("reading","transfer",f"Order {x} names {a} as buyer and {b} as seller. Which person shipped it?", "Unspecified",a,b)
        else:
            add("reading","roles",f"{a} edited report {x}. {b} mailed it after {c} signed it. Who signed it?",c,b,a)
        day = i+1
        role = rng.choice(["event","publication","report"])
        dates = [day,day+3,day+7]
        j = ["event","report","publication"].index(role)
        if i%2:
            add("reading","transfer",f"On July {day}, {a} scheduled a meeting for July {day+7}. It moved to July {day+3}. What was the original meeting day?",day+7,day,day+3)
        else:
            add("reading","dates",f"The event on June {day} was reported June {day+3} and published June {day+7}. Which June day was the {role}?",*(dates[j:]+dates[:j]))
        add("reading","transfer",f"{a} handed folder {x} to {b}, who passed it to {c}. Who held it immediately before {c}?",b,c,a)
        if any(r[2] in seen for r in block):
            return fresh(run+"+")
        seen.update(r[2] for r in block)
        rng.shuffle(block)
        rows.extend(block)
    return rows

def bucket(conf):
    return "100" if conf==100 else "80-99" if conf>=80 else "50-79" if conf>=50 else "0-49"

def calibration(rows):
    bins = {}
    for r in rows:
        if r["raw"]!="U":
            group = bins.setdefault(bucket(r["confidence"]),[0,0])
            group[0] += int(r["raw"]==r["expected"])
            group[1] += 1
    return {name:(good+1)/(n+2) for name,(good,n) in bins.items() if n>=10}

def augment(r, rates):
    decision = check(r["question"],r["options"])
    if decision:
        choice,method,proof = decision
    else:
        choice,method,proof = r["assisted"],"model","V1 decision retained. Agreement is unverified."
    rate = rates.get(bucket(r["confidence"])) if r["raw"]!="U" else None
    def state(x):
        return "skip" if x=="U" else "correct" if x==r["expected"] else "wrong"
    return dict(r,v2=choice,method=method,evidence=proof,raw_estimate=rate,
                transition=state(r["assisted"])+" -> "+state(choice))

def metrics(rows,mode):
    wrong = sum(r[mode] not in ("U",r["expected"]) for r in rows)
    return v1.score(rows,mode)+f", {wrong} wrong"

def report(rows):
    lines = [label+" "+metrics(rows,mode) for label,mode in
             [("Raw","raw"),("V1","assisted"),("V2","v2")]]
    for name in ("math","logic","reading","model"):
        group = [r for r in rows if name in (r["method"],r["area"])]
        if group:
            lines.append(name+" V2 "+metrics(group,"v2"))
    attempted = [r for r in rows if r["raw"]!="U"]
    for letter in ABC:
        n = sum(r["raw"]==letter for r in attempted)
        k = sum(r["expected"]==letter for r in attempted)
        flag = len(attempted)>=30 and abs(n-k)>=0.15*len(attempted)
        lines.append(f"{letter} selected/key on attempts {n}/{k}"+(" — review imbalance" if flag else ""))
    rated = [r for r in attempted if r["raw_estimate"] is not None]
    if rated:
        lines.append("Estimated raw accuracy by confidence bin "+", ".join(f"{key}% → {value:.1%}" for key,value in rated[0]["rates"].items()))
        def loss(key,scale):
            return sum((r[key]/scale-int(r["raw"]==r["expected"]))**2 for r in rated)/len(rated)
        lines.append(f"Raw Brier / adjusted {loss('confidence',100):.4f} / {loss('raw_estimate',1):.4f} on {len(rated)}. Lower is better.")
    else:
        lines.append("No eligible earlier calibration bin.")
    return "\n".join(lines)

def review(rows):
    changes = Counter(r["transition"] for r in rows)
    lines = [f"{k}  {v}" for k,v in sorted(changes.items())]
    for mode in ("raw","v2"):
        misses = Counter((r["skill"],"skip" if r[mode]=="U" else "wrong")
                         for r in rows if r[mode]!=r["expected"])
        lines.append(mode+" misses "+", ".join(f"{s} {t} {v}" for (s,t),v in misses.most_common()))
    lines.append("V2 review IDs "+", ".join(str(r["id"]) for r in rows if r["v2"]!=r["expected"]))
    return "\n".join(lines)

def execute(jobs,job,cmd,call,guard,model,progress):
    action,arg = cmd
    owner = job["owner"]
    if not owner:
        raise ValueError("Owner required")
    if not action.startswith("v2"):
        if action=="verify":
            fields = [s.strip() for s in arg.split("|")]
            if len(fields)==4 and all(fields) and len(set(s.casefold() for s in fields[1:]))==3:
                guard()
                decision = check(fields[0],fields[1:])
                if decision:
                    letter,tool,proof = decision
                    text = "Uncertain. No unique verified match." if letter=="U" else f"{tool}: {letter} — {fields[1+ABC.index(letter)]}"
                    return text+"\n"+proof,dict(action=action,suite=SUITE,decision=decision)
        text,info = v1.execute(jobs,job,cmd,call,guard,model,progress)
        return text+("\n"+HELP if action=="help" else ""),info
    info = dict(action=action,suite=SUITE,model=model)
    if action=="v2help":
        return HELP,info
    with closing(jobs.connect()) as db:
        def runs(suite):
            return [r[0] for r in db.execute("SELECT id FROM reasoning_runs WHERE owner=? AND model=? AND suite=? ORDER BY rowid DESC LIMIT 20",(owner,model,suite))]
        def answers(run):
            return [json.loads(x[0]) for x in db.execute("SELECT data FROM reasoning_answers WHERE owner=? AND run=? ORDER BY idx",(owner,run))]
        if action=="v2audit":
            for run in runs(v1.SUITE):
                old = answers(run)
                if len(old)==100:
                    info["source_run"] = run
                    replay = [augment(r,{}) for r in old]
                    return "Offline replay of V1 "+run+". Familiar questions only.\n"+report(replay)+"\n"+review(replay),info
            return "No complete V1 run among latest 20.",info
        ids = runs(SUITE)
        if action=="v2history":
            return "\n".join(i+" V2 "+metrics(answers(i),"v2") for i in ids) or "No V2 runs.",info
        run = ids[0] if ids else None
        rows = answers(run) if run else []
        if action=="v2new" and run and len(rows)<100:
            return "Continue reasoning V2 to finish the active run.",info
        if action=="v2new" or (not run and action=="v2run"):
            run,rows = uuid.uuid4().hex,[]
            with db:
                db.execute("INSERT INTO reasoning_runs VALUES(?,?,?,?,?)",(owner,run,int(time.time()),SUITE,model))
        elif not run:
            return "Send Run reasoning V2.",info
        info["run"] = run
        if action=="v2item":
            return json.dumps(rows[arg-1],indent=2) if arg<=len(rows) else "Item pending.",info
        if action=="v2mistakes":
            return review(rows),info
        if action in ("v2continue","v2new","v2run") and len(rows)<100 and (not rows or action!="v2run"):
            source = rows[0]["calibration_run"] if rows else None
            if rows:
                rates = rows[0]["rates"]
            else:
                rates = {}
                for prior in runs(v1.SUITE):
                    baseline = answers(prior)
                    if len(baseline)==100:
                        rates,source = calibration(baseline),prior
                        break
            bank = fresh(run)
            for idx in range(len(rows),10*(1+len(rows)//10)):
                area,skill,q,opts,key = bank[idx]
                progress("",f"V2 question {idx+1} of 100")
                try:
                    raw = v1.paired(call,guard,model,q,opts)
                except Exception as exc:
                    info["failure"] = type(exc).__name__
                    return f"Paused at {idx+1}. {idx} saved. Check model and send Continue reasoning V2.",info
                row = augment(dict(raw,area=area,skill=skill,question=q,options=opts,expected=key,
                                   id=idx+1,job=job["id"],rates=rates,calibration_run=source),rates)
                with db:
                    db.execute("INSERT INTO reasoning_answers VALUES(?,?,?,?,?)",(owner,run,idx,json.dumps(row),job["id"]))
                rows.append(row)
        info["count"] = len(rows)
        next_step = "Complete. Reasoning V2 mistakes" if len(rows)==100 else "Continue reasoning V2"
        return f"{SUITE} / {model}\n{run} · {len(rows)}/100\n"+report(rows)+"\n"+next_step+"\nGenerated templates only. Model agreement is unverified.",info

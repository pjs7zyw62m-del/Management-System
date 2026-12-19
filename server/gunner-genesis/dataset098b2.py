"""Synthetic semantic dataset pilot; no model training or production access."""
import argparse, hashlib, json, os, random, tempfile, re
from pathlib import Path
OPS=("add","subtract","greater","less","equal","parity","and","or","xor","not","nand","nor","implies","unsupported","ambiguous")
# Each row contains disjoint core template families for train, validation, test.
FORMS=(
(("add @ and #","@ plus #","sum @ with #"),("combine @ with #",),("what is the total of @ and #",)),
(("subtract # from @","@ minus #","deduct # from @"),("reduce @ by #",),("take # away from @",)),
(("is @ greater than #","does @ exceed #","is @ larger than #"),("is @ above #",),("which is true: @ is more than #",)),
(("is @ less than #","is @ smaller than #","does @ fall below #"),("is @ below #",),("is @ fewer than #",)),
(("is @ equal to #","does @ equal #","are @ and # equal"),("does @ match #",),("is @ identical to #",)),
(("is @ even","check parity of @","even number @"),("test evenness of @",),("is @ divisible by two",)),
(("logical and of @ and #","@ AND #","conjunction of @ and #"),("are both @ and # true",),("boolean conjunction between @ and #",)),
(("logical or of @ and #","@ OR #","disjunction of @ and #"),("is either @ or # true",),("inclusive disjunction between @ and #",)),
(("exclusive or of @ and #","@ XOR #","xor between @ and #"),("are @ and # different truth values",),("exclusive disjunction between @ and #",)),
(("not @","negate @","logical not of @"),("invert @",),("boolean complement of @",)),
(("logical nand of @ and #","@ NAND #","nand between @ and #"),("negated conjunction of @ and #",),("negate the logical and of @ and #",)),
(("logical nor of @ and #","@ NOR #","nor between @ and #"),("negated disjunction of @ and #",),("negate the logical or of @ and #",)),
(("if @ then #","@ implies #","does @ imply #"),("implication from @ to #",),("material implication between @ and #",)),
(("write a story about @","weather for @","translate @"),("draw a picture of @",),("book a flight to @",)),
(("calculate @","compare @","add @"),("subtract @",),("which operation for @ and #",)))
PREFIX=(("","please ","gunner "),("could you ",),("kindly ",))
def render(form,a,b):
    out="";spans=[]
    for c in form:
        if c in "@#":
            value=str(a if c=="@" else b);start=len(out);out+=value;spans.append([c,start,len(out)])
        else:out+=c
    return out,spans
def normalize(s):return " ".join(s.lower().split())
def generate(split,target):
    rng=random.Random(98220+split);seen=set();rows=[]
    # Boolean truth tables are deliberately bounded, not inflated by duplication.
    for op,groups in zip(OPS,FORMS):
        forms=groups[split];quota=target//len(OPS)
        boolean=op in OPS[6:13]
        unary=op in ("parity","not","unsupported","ambiguous")
        attempts=0;made=0
        while made<quota and attempts<max(100,quota*20):
            attempts+=1
            a,b=(rng.randrange(2),rng.randrange(2)) if boolean else (rng.randrange(10**(split+2),10**(split+3)),rng.randrange(10**(split+2),10**(split+3)))
            form=rng.choice(forms);prefix=rng.choice(PREFIX[split])
            prompt,spans=render(prefix+form,a,b)
            key=normalize(prompt)
            if key in seen:continue
            seen.add(key);reject=op in ("unsupported","ambiguous")
            roles={} if reject else {("a" if c=="@" else "b"):[start,end] for c,start,end in spans}
            operands={k:int(prompt[s:e]) for k,(s,e) in roles.items()}
            rows.append(dict(prompt=prompt,operation=op,operands=operands,spans=roles,template=form,split=split));made+=1
            if boolean and made>=len(forms)*len(PREFIX[split])*(2 if unary else 4):break
    rng.shuffle(rows);return rows
def validate(sets):
    seen=set();templates=set();counts={}
    for split,rows in enumerate(sets):
        local=set();counts[str(split)]={op:0 for op in OPS}
        for r in rows:
            key=normalize(r["prompt"])
            if key in seen:raise ValueError("duplicate prompt")
            seen.add(key);local.add(r["template"]);counts[str(split)][r["operation"]]+=1
            expected=set() if r["operation"] in ("unsupported","ambiguous") else {"a"} if r["operation"] in ("parity","not") else {"a","b"}
            if set(r["spans"])!=expected or set(r["operands"])!=expected:raise ValueError("operand roles")
            for k,(s,e) in r["spans"].items():
                if int(r["prompt"][s:e])!=r["operands"][k]:raise ValueError("span mismatch")
        if templates&local:raise ValueError("template leakage")
        templates|=local
        if not all(counts[str(split)].values()):raise ValueError("missing class")
    return counts
def main():
    p=argparse.ArgumentParser();p.add_argument("--train",type=int,default=100000);p.add_argument("--validation",type=int,default=10000);p.add_argument("--test",type=int,default=20000);a=p.parse_args()
    targets=[a.train,a.validation,a.test]
    if any(not 150<=n<=100000 for n in targets):raise ValueError("dataset budget")
    os.umask(0o077)
    sets=[]
    for i,n in enumerate(targets):
        print("Generating split",i,"target",n,flush=True);sets.append(generate(i,n));print("Actual unique rows:",len(sets[-1]),flush=True)
    counts=validate(sets)
    root=Path.home()/".local/share/gunner-genesis/dataset098b2";root.mkdir(parents=True,exist_ok=True);out=Path(tempfile.mkdtemp(prefix="corpus-",dir=root));files={}
    for name,rows in zip(("train","validation","test"),sets):
        path=out/(name+".jsonl")
        with path.open("w") as f:
            for r in rows:f.write(json.dumps(r,sort_keys=True)+"\n")
        files[name]=dict(count=len(rows),sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    report=dict(version="0.9.8B.2A",targets=targets,files=files,class_counts=counts,integrity_passed=True,promotion_eligible=False,limitations=["synthetic pilot with only 3 training templates per class","Boolean truth tables repeat across splits by design","class imbalance and shortfalls are reported rather than padded with duplicates","template separation is not independent human-authored language certification","numeric lengths differ across splits","no adversarial benchmark or model training"])
    (out/"report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2));print("Archive:",out)
if __name__=="__main__":main()

"""Resume trusted local 0.6 checkpoint; train and assess exact answers."""
import argparse, hashlib, json, random, tempfile
from pathlib import Path
import torch
from model import Gunner
from curriculum import CFG,ROOT

def dataset():
    out={}
    for task in ("order","parity","addition","logic"):
        groups=[[],[],[]]
        for a in range(40):
            for b in range(40):
                k=(a*41+b)
                if task=="order": q=f"{a}>{b}?"; y=str(int(a>b))
                elif task=="parity": q=f"even {a+b}? [{a},{b}]"; y=str(int((a+b)%2==0))
                elif task=="addition": q=f"{a}+{b}="; y=str(a+b)
                else: q=f"{a%2} XOR {b%2}? [{a},{b}]"; y=str((a%2)^(b%2))
                groups[0].append((q,y))
        # Stratify each binary label; addition uses shuffled unique prompts.
        source=groups[0];groups=[[],[],[]]
        rng=random.Random(71)
        buckets={}
        for row in source:buckets.setdefault(row[1] if task!="addition" else "all",[]).append(row)
        for bucket in buckets.values():
            rng.shuffle(bucket);n=len(bucket)
            for dest,part in zip(groups,[bucket[:int(.7*n)],bucket[int(.7*n):int(.85*n)],bucket[int(.85*n):]]):dest.extend(part)
        for g in groups:rng.shuffle(g)
        assert all(not set(groups[i])&set(groups[j]) for i in range(3) for j in range(i+1,3))
        assert min(map(len,groups))>=200
        out[task]=groups
    return out

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--checkpoint",required=True,type=Path)
    p.add_argument("--sha256",required=True)
    p.add_argument("--steps",type=int,default=1200)
    args=p.parse_args()
    assert 1<=args.steps<=5000
    assert hashlib.sha256(args.checkpoint.read_bytes()).hexdigest()==args.sha256
    torch.set_num_threads(1);torch.manual_seed(71)
    rng=random.Random(71)
    state=torch.load(args.checkpoint,weights_only=True,map_location="cpu")
    assert state["config"]==CFG
    m=Gunner(**CFG);m.load_state_dict(state["model"])
    opt=torch.optim.AdamW(m.parameters(),lr=.0005)
    data=dataset()
    root=ROOT/"mastery";root.mkdir(parents=True,exist_ok=True,mode=0o700)
    run=Path(tempfile.mkdtemp(prefix="mastery-",dir=root))
    def batch(items):
        seq=[[257,*q.encode(),*a.encode(),258] for q,a in items]
        n=max(map(len,seq))
        x=torch.tensor([s+[256]*(n-len(s)) for s in seq])
        y=x[:,1:].clone()
        for i,(q,a) in enumerate(items):y[i,:len(q.encode())]=-100
        y[y==256]=-100
        return x[:,:-1],y
    def assess(items):
        m.eval();correct=0
        with torch.no_grad():
            for q,a in items:
                ids=[257,*q.encode()];generated=[]
                for _ in range(4):
                    token=int(m(torch.tensor([ids]))[0,-1].argmax())
                    if token==258:break
                    generated.append(token);ids.append(token)
                correct+=generated==list(a.encode()) and token==258
        m.train()
        return dict(count=len(items),correct=correct,accuracy=correct/len(items))
    best=(-1.,-1.);history=[]
    for step in range(args.steps+1):
        if step%200==0 or step==args.steps:
            scores={t:assess(s[1]) for t,s in data.items()}
            key=(min(v["accuracy"] for v in scores.values()),sum(v["accuracy"] for v in scores.values()))
            history.append(dict(step=step,validation=scores))
            if key>best:
                best=key
                torch.save(dict(config=CFG,model=m.state_dict(),optimizer=opt.state_dict(),step=step,rng=torch.get_rng_state(),python_rng=rng.getstate()),run/"best.tmp")
                (run/"best.tmp").replace(run/"best.pt")
            if key[0]>=.95:break
        if step==args.steps:break
        items=[rng.choice(data[t][0]) for t in data for _ in range(8)]
        x,y=batch(items);opt.zero_grad()
        torch.nn.functional.cross_entropy(m(x).flatten(0,1),y.flatten()).backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1.);opt.step()
    m.load_state_dict(torch.load(run/"best.pt",weights_only=True,map_location="cpu")["model"])
    test={t:assess(s[2]) for t,s in data.items()}
    passed=best[0]>=.95 and all(v["correct"]*100>=95*v["count"] for v in test.values())
    report=dict(run=str(run),parameters=sum(p.numel() for p in m.parameters()),source_sha256=args.sha256,history=history,test=test,promotion_eligible=passed,checkpoint_sha256=hashlib.sha256((run/"best.pt").read_bytes()).hexdigest(),limitations="Single seed, synthetic templates, prior checkpoint may have seen some prompts; no claim of independent lifelong holdout. Optimizer reset deliberately. No production promotion.")
    (run/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
if __name__=="__main__":main()

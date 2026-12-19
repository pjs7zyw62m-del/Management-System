"""Experimental neural arithmetic; no calculator at inference."""
import argparse,hashlib,json,random,tempfile
from pathlib import Path
import torch
from model import Gunner
from curriculum import CFG,ROOT
from mastery import dataset

def main():
    p=argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("sha256")
    p.add_argument("--steps",type=int,default=5000)
    args=p.parse_args()
    assert 1<=args.steps<=5000
    assert hashlib.sha256(args.checkpoint.read_bytes()).hexdigest()==args.sha256
    torch.set_num_threads(1);torch.manual_seed(73)
    rng=random.Random(73)
    state=torch.load(args.checkpoint,weights_only=True,map_location="cpu")
    assert state["config"]==CFG
    m=Gunner(**CFG);m.load_state_dict(state["model"])
    opt=torch.optim.AdamW(m.parameters(),lr=.0007)
    old=dataset()
    # New operands, disjoint unordered pairs across splits.
    pairs=[(a,b) for a in range(100) for b in range(a,100) if b>=40]
    rng.shuffle(pairs)
    n=len(pairs)
    splits=[pairs[:int(.7*n)],pairs[int(.7*n):int(.85*n)],pairs[int(.85*n):]]
    def arithmetic(pair):
        a,b=pair
        return (f"{a}+{b}=",str(a+b))
    def worked(pair):
        a,b=pair;u=a%10+b%10
        return (f"work {a}+{b}=",f"u{u%10}c{u//10}t{a//10+b//10+u//10}={a+b}")
    train=[arithmetic(x) for x in splits[0]]
    val=[arithmetic(x) for x in splits[1]]
    test=[arithmetic(x) for x in splits[2]]
    digits=[(f"{a}+{b}=",str(a+b)) for a in range(10) for b in range(10)]
    basics=[(f"units {a}?",str(a%10)) for a in range(100)]+[(f"tens {a}?",str(a//10)) for a in range(100)]+[(f"carry {a}+{b}?",str((a+b)//10)) for a in range(10) for b in range(10)]
    root=ROOT/"arithmetic";root.mkdir(parents=True,exist_ok=True,mode=0o700)
    run=Path(tempfile.mkdtemp(prefix="arithmetic-",dir=root))
    def batch(items):
        seq=[[257,*q.encode(),*a.encode(),258] for q,a in items]
        n=max(map(len,seq));assert n<=64
        x=torch.tensor([s+[256]*(n-len(s)) for s in seq])
        y=x[:,1:].clone()
        for i,(q,a) in enumerate(items):y[i,:len(q.encode())]=-100
        y[y==256]=-100
        return x[:,:-1],y
    def assess(items):
        m.eval();correct=0
        with torch.no_grad():
            for q,a in items:
                ids=[257,*q.encode()];gen=[]
                for _ in range(4):
                    token=int(m(torch.tensor([ids]))[0,-1].argmax())
                    if token==258:break
                    gen.append(token);ids.append(token)
                correct+=gen==list(a.encode()) and token==258
        m.train()
        return dict(count=len(items),correct=correct,accuracy=correct/len(items))
    def scores(index):
        return {**{t:assess(old[t][index]) for t in ("order","parity","logic","addition")},"new_addition":assess(val if index==1 else test)}
    history=[];best=(-1.,-1.)
    for step in range(args.steps+1):
        if step%500==0 or step==args.steps:
            s=scores(1);key=(min(v["accuracy"] for v in s.values()),sum(v["accuracy"] for v in s.values()))
            history.append(dict(step=step,validation=s))
            if key>best:
                best=key
                torch.save(dict(config=CFG,model=m.state_dict(),optimizer=opt.state_dict(),step=step),run/"best.tmp")
                (run/"best.tmp").replace(run/"best.pt")
            if key[0]>=.95:break
        if step==args.steps:break
        items=[rng.choice(old[t][0]) for t in old for _ in range(4)]
        items+=rng.choices(digits+basics,k=8)
        items+=rng.choices(train,k=16)
        if step>=500:items += [worked(rng.choice(splits[0])) for _ in range(8)]
        x,y=batch(items);opt.zero_grad()
        torch.nn.functional.cross_entropy(m(x).flatten(0,1),y.flatten()).backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1.);opt.step()
    m.load_state_dict(torch.load(run/"best.pt",weights_only=True,map_location="cpu")["model"])
    result=scores(2)
    report=dict(version="0.7.1",run=str(run),source_sha256=args.sha256,parameters=sum(p.numel() for p in m.parameters()),history=history,test=result,promotion_eligible=best[0]>=.95 and all(v["correct"]*100>=95*v["count"] for v in result.values()),checkpoint_sha256=hashlib.sha256((run/"best.pt").read_bytes()).hexdigest(),limitations="Synthetic single seed; old tests reused for retention, not fresh evidence. New addition unordered pairs disjoint; auxiliary skills not separately certified. Optimizer reset. No production promotion.")
    (run/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
if __name__=="__main__":main()

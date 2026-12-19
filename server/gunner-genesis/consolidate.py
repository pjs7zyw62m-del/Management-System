"""Resume 0.7.1 with adaptive replay; preserve existing benchmark splits."""
import argparse,hashlib,json,random,tempfile
from pathlib import Path
import torch
from model import Gunner
from curriculum import CFG,ROOT
from mastery import dataset

def main():
    p=argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path);p.add_argument("sha256")
    p.add_argument("--steps",type=int,default=5000)
    args=p.parse_args()
    assert 1<=args.steps<=5000
    assert hashlib.sha256(args.checkpoint.read_bytes()).hexdigest()==args.sha256
    torch.set_num_threads(1);torch.manual_seed(74)
    rng=random.Random(74)
    state=torch.load(args.checkpoint,weights_only=True,map_location="cpu")
    assert state["config"]==CFG
    m=Gunner(**CFG);m.load_state_dict(state["model"])
    opt=torch.optim.AdamW(m.parameters(),lr=.0003)
    data=dataset()
    pairs=[(a,b) for a in range(100) for b in range(a,100) if b>=40]
    random.Random(73).shuffle(pairs)
    n=len(pairs)
    data["new_addition"]=[[(f"{a}+{b}=",str(a+b)) for a,b in s] for s in (pairs[:int(.7*n)],pairs[int(.7*n):int(.85*n)],pairs[int(.85*n):])]
    root=ROOT/"consolidation";root.mkdir(parents=True,exist_ok=True,mode=0o700)
    run=Path(tempfile.mkdtemp(prefix="consolidation-",dir=root))
    def batch(items):
        seq=[[257,*q.encode(),*a.encode(),258] for q,a in items]
        n=max(map(len,seq));assert n<=64
        x=torch.tensor([s+[256]*(n-len(s)) for s in seq])
        y=x[:,1:].clone()
        for i,(q,a) in enumerate(items):y[i,:len(q.encode())]=-100
        y[y==256]=-100
        return x[:,:-1],y
    def assess(items):
        m.eval();errors=[]
        with torch.no_grad():
            for q,a in items:
                ids=[257,*q.encode()];gen=[]
                for _ in range(4):
                    token=int(m(torch.tensor([ids]))[0,-1].argmax())
                    if token==258:break
                    gen.append(token);ids.append(token)
                if gen!=list(a.encode()) or token!=258:
                    errors.append(dict(question=q,expected=a,predicted_tokens=gen,terminated=token==258))
        m.train()
        return dict(count=len(items),correct=len(items)-len(errors),accuracy=1-len(errors)/len(items)),errors
    best=(-1,-1.,-1.);history=[];stale=0;hard={}
    for step in range(args.steps+1):
        if step%250==0 or step==args.steps:
            scores={t:assess(s[1])[0] for t,s in data.items()}
            floor=min(v["accuracy"] for v in scores.values())
            retention=min(scores[t]["accuracy"] for t in ("order","parity","logic"))
            key=(int(retention>=.95),floor,sum(v["accuracy"] for v in scores.values()))
            history.append(dict(step=step,validation=scores,lr=opt.param_groups[0]["lr"]))
            if key>best:
                best=key;stale=0
                torch.save(dict(config=CFG,model=m.state_dict(),optimizer=opt.state_dict(),step=step),run/"best.tmp")
                (run/"best.tmp").replace(run/"best.pt")
            else:
                stale+=1
                if stale%2==0:
                    for g in opt.param_groups:g["lr"]=max(.00005,g["lr"]*.7)
            if floor>=.95:break
            for t in data:
                sample=rng.sample(data[t][0],min(128,len(data[t][0])))
                _,errors=assess(sample)
                hard[t]=[(e["question"],e["expected"]) for e in errors]
        if step==args.steps:break
        items=[]
        for t,s in data.items():
            k=16 if "addition" in t else 6
            items+=rng.choices(s[0],k=k//2)
            items+=rng.choices(hard.get(t) or s[0],k=k-k//2)
        x,y=batch(items);opt.zero_grad()
        torch.nn.functional.cross_entropy(m(x).flatten(0,1),y.flatten()).backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1.);opt.step()
    state=torch.load(run/"best.pt",weights_only=True,map_location="cpu")
    m.load_state_dict(state["model"])
    results={t:assess(s[2]) for t,s in data.items()}
    test={t:v[0] for t,v in results.items()}
    (run/"errors.json").write_text(json.dumps({t:v[1] for t,v in results.items()},indent=2))
    # Reused benchmarks are regression checks, not independent promotion evidence.
    report=dict(version="0.7.2",run=str(run),parameters=sum(p.numel() for p in m.parameters()),source_sha256=args.sha256,best_step=state["step"],history=history,test=test,regression_gate_passed=best[1]>=.95 and all(v["correct"]*100>=95*v["count"] for v in test.values()),promotion_eligible=False,checkpoint_sha256=hashlib.sha256((run/"best.pt").read_bytes()).hexdigest(),limitations="Repeated synthetic benchmarks; fresh independent certification required. Hard examples selected only from training. Optimizer reset. No production promotion.")
    (run/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
if __name__=="__main__":main()

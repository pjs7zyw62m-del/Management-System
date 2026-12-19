"""CPU curriculum with persistent compatible weights and bounded local report reader."""
import argparse, hashlib, json, random, tempfile
from pathlib import Path
import torch
from model import Gunner

ROOT=Path.home()/".local/share/gunner-genesis"
CFG=dict(vocab=259,width=128,layers=2,heads=4,context=64)
TASKS=("order","parity","addition","logic")
def rows(task):
    result=[]
    for a in range(20):
        for b in range(20):
            if task=="order": q,y=f"{a}>{b}?",str(int(a>b))
            elif task=="parity": q,y=f"even {a}?",str(int(a%2==0))
            elif task=="addition": q,y=f"{a}+{b}=",str(a+b)
            else: q,y=f"{a%2} XOR {b%2}?",str((a%2)^(b%2))
            result.append((q,y))
    result=sorted(set(result))
    random.Random(61).shuffle(result)
    n=len(result)
    return result[:int(n*.7)],result[int(n*.7):int(n*.85)],result[int(n*.85):]

def main():
    torch.set_num_threads(1)
    torch.manual_seed(42)
    rng=random.Random(42)
    data={t:rows(t) for t in TASKS}
    for splits in data.values():
        assert all(not set(splits[i])&set(splits[j]) for i in range(3) for j in range(i+1,3))
    m=Gunner(**CFG)
    opt=torch.optim.AdamW(m.parameters(),lr=.001)
    root=ROOT/"curriculum";root.mkdir(parents=True,exist_ok=True,mode=0o700)
    run=Path(tempfile.mkdtemp(prefix="curriculum-",dir=root))
    def batch(items):
        seq=[[257,*q.encode(),*a.encode(),258] for q,a in items]
        n=max(map(len,seq))
        x=torch.tensor([s+[256]*(n-len(s)) for s in seq])
        y=x[:,1:].clone()
        for i,(q,a) in enumerate(items): y[i,:len(q.encode())]=-100
        y[y==256]=-100
        return x[:,:-1],y
    def assess(items):
        m.eval()
        correct=0
        with torch.no_grad():
            for q,a in items:
                ids=[257,*q.encode()]
                generated=[]
                for _ in range(4):
                    token=int(m(torch.tensor([ids]))[0,-1].argmax())
                    if token==258:break
                    generated.append(token);ids.append(token)
                correct+=generated==list(a.encode()) and token==258
        m.train()
        return dict(count=len(items),correct=correct,accuracy=correct/len(items))
    history=[]; replay=[]
    for stage,t in enumerate(TASKS):
        train,val,test=data[t]
        pool=replay+train
        initial=assess(val)
        best=-1.; best_path=run/f"{t}.pt"
        for step in range(201):
            if step%50==0:
                scores={k:assess(data[k][1]) for k in TASKS[:stage+1]}
                score=sum(v["accuracy"] for v in scores.values())/len(scores)
                if score>best:
                    best=score
                    torch.save(dict(config=CFG,model=m.state_dict(),optimizer=opt.state_dict(),rng=torch.get_rng_state(),python_rng=rng.getstate(),stage=stage,step=step),best_path)
            if step==200:break
            items=rng.choices(pool,k=16)
            x,y=batch(items)
            opt.zero_grad()
            torch.nn.functional.cross_entropy(m(x).flatten(0,1),y.flatten()).backward()
            torch.nn.utils.clip_grad_norm_(m.parameters(),1.)
            opt.step()
        state=torch.load(best_path,weights_only=True,map_location="cpu")
        m.load_state_dict(state["model"]);opt.load_state_dict(state["optimizer"])
        torch.set_rng_state(state["rng"]);rng.setstate(state["python_rng"])
        scores={k:assess(data[k][1]) for k in TASKS[:stage+1]}
        history.append(dict(task=t,initial=initial,validation=scores,checkpoint_sha256=hashlib.sha256(best_path.read_bytes()).hexdigest(),gate_passed=all(v["accuracy"]>=.8 for v in scores.values())))
        replay.extend(train)
        # Diagnostic run proceeds even on failed gate; no promotion.
    report=dict(run=str(run),parameters=sum(p.numel() for p in m.parameters()),history=history,test={t:assess(data[t][2]) for t in TASKS},limitations="Synthetic exact-answer generation; one seed; shared templates; fresh initial model, cumulative within run only. Failed gates block promotion, not diagnostic stages.")
    (run/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))

def records():
    """Local operator CLI only; never reads checkpoints, private photos or arbitrary paths."""
    output=[]
    for category in ("adaptive","reasoning","reasoning-balanced","curriculum"):
        base=ROOT/category
        if base.is_symlink():continue
        for p in sorted(base.glob("*/report.json"))[-10:]:
            if p.is_symlink() or p.parent.is_symlink() or not p.is_file() or p.stat().st_size>262144:continue
            try:
                d=json.loads(p.read_text())
                output.append(dict(category=category,record=p.parent.name,parameters=d.get("parameters"),best_step=d.get("best_step"),test=d.get("test"),test_loss=d.get("test_loss"),limitations=d.get("limitations"),sha256=hashlib.sha256(p.read_bytes()).hexdigest()))
            except (ValueError,OSError):continue
    print(json.dumps(output,indent=2))

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("mode",choices=["train","records"])
    args=parser.parse_args()
    if args.mode=="train":main()
    else:records()

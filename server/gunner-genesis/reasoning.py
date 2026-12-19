"""Original-weight neural classification experiment; no production access."""
import hashlib,json,tempfile,random
from pathlib import Path
import torch
from model import Gunner
from tokenizer import ByteTokenizer

def examples():
    rows=[]
    for a in range(10):
        for b in range(10):
            rows.extend([("arithmetic",f"{a}+{b} even?",int((a+b)%2==0),a,b),
                         ("logic",f"{a%2} AND {b%2} [{a},{b}]",int(bool(a%2 and b%2)),a,b),
                         ("pattern",f"{a},{a+1},{a+2},{b} next?",int(b==a+3),a,b)])
    splits=[[],[],[]]
    for row in rows:
        a,b=row[-2:]
        k=(a*7+b*3)%10
        splits[2 if k==0 else 1 if k==1 else 0].append(row)
    assert not(set(r[1] for r in splits[0])&set(r[1] for r in splits[2]))
    return splits

def main():
    torch.set_num_threads(1)
    torch.manual_seed(42)
    random.seed(42)
    t=ByteTokenizer()
    train,val,test=examples()
    cfg=dict(vocab=259,width=64,layers=2,heads=4,context=64)
    m=Gunner(**cfg)
    o=torch.optim.AdamW(m.parameters(),lr=.002,weight_decay=.03)
    def batch(rows):
        seq=[t.encode(r[1]) for r in rows]
        n=max(map(len,seq))
        return torch.tensor([s+[256]*(n-len(s)) for s in seq]),torch.tensor([len(s)-1 for s in seq]),torch.tensor([r[2] for r in rows])
    def logits(rows):
        x,pos,y=batch(rows)
        return m(x)[torch.arange(len(rows)),pos][:,[48,49]],y
    def evaluate(rows):
        m.eval()
        with torch.no_grad():
            z,y=logits(rows)
            p=z.softmax(-1)
            pred=p.argmax(-1)
            result=dict(count=len(rows),accuracy=(pred==y).float().mean().item(),majority_baseline=max(y.float().mean().item(),1-y.float().mean().item()),loss=torch.nn.functional.cross_entropy(z,y).item(),brier=((p[:,1]-y.float())**2).mean().item())
        m.train()
        return result
    root=Path.home()/".local/share/gunner-genesis/reasoning"
    root.mkdir(parents=True,exist_ok=True,mode=0o700)
    run=Path(tempfile.mkdtemp(prefix="reasoning-",dir=root))
    history=[]; best=float("inf"); best_step=0; stale=0
    for step in range(201):
        if step%20==0:
            v=evaluate(val)
            history.append(dict(step=step,validation=v))
            if v["loss"]<best-1e-5:
                best=v["loss"];best_step=step;stale=0
                torch.save(dict(config=cfg,model=m.state_dict(),optimizer=o.state_dict(),step=step,rng=torch.get_rng_state()),run/"best.tmp")
                (run/"best.tmp").replace(run/"best.pt")
            else:
                stale+=1
                if stale>=3:break
        if step==200:break
        rows=random.sample(train,16)
        o.zero_grad()
        z,y=logits(rows)
        torch.nn.functional.cross_entropy(z,y).backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1.)
        o.step()
    state=torch.load(run/"best.pt",weights_only=True,map_location="cpu")
    m.load_state_dict(state["model"])
    assert abs(evaluate(val)["loss"]-best)<1e-6
    result=dict(run=str(run),parameters=sum(p.numel() for p in m.parameters()),counts=[len(train),len(val),len(test)],best_step=best_step,history=history,test=evaluate(test),categories={c:evaluate([r for r in test if r[0]==c]) for c in ("arithmetic","logic","pattern")},checkpoint_sha256=hashlib.sha256((run/"best.pt").read_bytes()).hexdigest(),limitations="Binary classification of synthetic templates; not open-ended reasoning. Fresh random weights; restricted answer logits. Operand-pair holdout, shared templates.")
    (run/"dataset.json").write_text(json.dumps([train,val,test]))
    (run/"report.json").write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))
if __name__=="__main__":main()

"""Balanced synthetic binary reasoning benchmark, fresh weights, CPU only."""
import hashlib,json,random,tempfile
from pathlib import Path
import torch
from model import Gunner
from tokenizer import ByteTokenizer

def datasets():
    rng=random.Random(42)
    pairs=[(a,b) for a in range(20) for b in range(20)]
    rng.shuffle(pairs)
    groups=[pairs[:280],pairs[280:340],pairs[340:]]
    out=[]
    for group in groups:
        rows=[]
        for a,b in group:
            for cat,expr,answer in [
                ("addition",f"{a}+{b}",a+b),
                ("subtraction",f"{a}-{b}",a-b),
                ("multiplication",f"{a}*{b}",a*b),
                ("parity",f"even({a}+{b})",int((a+b)%2==0)),
                ("and",f"{a%2} AND {b%2}",(a%2)&(b%2)),
                ("or",f"{a%2} OR {b%2}",(a%2)|(b%2)),
                ("xor",f"{a%2} XOR {b%2}",(a%2)^(b%2)),
                ("pattern",f"{a},{a+b+1},{a+2*(b+1)} next",a+3*(b+1))]:
                wrong=1-answer if cat in ("parity","and","or","xor") else answer+rng.choice([-2,-1,1,2])
                # Operand identifiers distinguish held-out pairs for Boolean tasks.
                prefix=f"{cat} [{a},{b}] {expr} = "
                rows.extend([(cat,prefix+str(answer),1),(cat,prefix+str(wrong),0)])
        rng.shuffle(rows)
        out.append(rows)
    sets=[set(r[1] for r in rows) for rows in out]
    assert all(not sets[i]&sets[j] for i in range(3) for j in range(i+1,3))
    for rows in out:
        for cat in set(r[0] for r in rows):
            labels=[r[2] for r in rows if r[0]==cat]
            assert sum(labels)*2==len(labels)
    return out

def main():
    torch.set_num_threads(1)
    torch.manual_seed(42)
    rng=random.Random(42)
    train,val,test=datasets()
    t=ByteTokenizer()
    cfg=dict(vocab=259,width=128,layers=2,heads=4,context=64)
    m=Gunner(**cfg)
    o=torch.optim.AdamW(m.parameters(),lr=.001,weight_decay=.03)
    def logits(rows):
        seq=[t.encode(r[1]) for r in rows]
        n=max(map(len,seq))
        assert n<=64
        x=torch.tensor([s+[256]*(n-len(s)) for s in seq])
        pos=torch.tensor([len(s)-1 for s in seq])
        y=torch.tensor([r[2] for r in rows])
        return m(x)[torch.arange(len(rows)),pos][:,[48,49]],y
    def evaluate(rows):
        m.eval()
        ps=[];ys=[];total=0.
        with torch.no_grad():
            for i in range(0,len(rows),32):
                z,y=logits(rows[i:i+32])
                total+=torch.nn.functional.cross_entropy(z,y,reduction="sum").item()
                ps.append(z.softmax(-1)[:,1]);ys.append(y)
        p=torch.cat(ps);y=torch.cat(ys)
        pred=(p>=.5).long()
        confidence=torch.maximum(p,1-p)
        mask=confidence>=.8
        result=dict(count=len(rows),accuracy=(pred==y).float().mean().item(),majority_baseline=.5,loss=total/len(rows),brier=((p-y.float())**2).mean().item(),high_confidence_count=int(mask.sum()),high_confidence_accuracy=(pred[mask]==y[mask]).float().mean().item() if mask.any() else None)
        m.train()
        return result
    root=Path.home()/".local/share/gunner-genesis/reasoning-balanced"
    root.mkdir(parents=True,exist_ok=True,mode=0o700)
    run=Path(tempfile.mkdtemp(prefix="balanced-",dir=root))
    history=[];best=float("inf");stale=0;best_step=0
    for step in range(301):
        if step%50==0:
            v=evaluate(val)
            history.append(dict(step=step,validation=v))
            if v["loss"]<best-1e-5:
                best=v["loss"];best_step=step;stale=0
                torch.save(dict(config=cfg,model=m.state_dict(),optimizer=o.state_dict(),step=step,rng=torch.get_rng_state()),run/"best.tmp")
                (run/"best.tmp").replace(run/"best.pt")
            else:
                stale+=1
                if stale>=3:break
        if step==300:break
        o.zero_grad()
        z,y=logits(rng.sample(train,16))
        torch.nn.functional.cross_entropy(z,y).backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1.)
        o.step()
    state=torch.load(run/"best.pt",weights_only=True,map_location="cpu")
    m.load_state_dict(state["model"])
    assert abs(evaluate(val)["loss"]-best)<1e-6
    categories={c:evaluate([r for r in test if r[0]==c]) for c in sorted(set(r[0] for r in test))}
    result=dict(run=str(run),parameters=sum(p.numel() for p in m.parameters()),counts=list(map(len,[train,val,test])),balanced=True,best_step=best_step,history=history,test=evaluate(test),categories=categories,checkpoint_sha256=hashlib.sha256((run/"best.pt").read_bytes()).hexdigest(),limitations="Synthetic binary verification, shared templates and Boolean truth tables, not open-ended reasoning; fresh weights; one held-out split.")
    (run/"dataset.json").write_text(json.dumps([train,val,test]))
    (run/"report.json").write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))
if __name__=="__main__":main()

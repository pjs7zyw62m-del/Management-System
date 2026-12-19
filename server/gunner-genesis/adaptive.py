"""Bounded original-text experiment with learned byte-pair vocabulary."""
import hashlib,json,math,tempfile,time
from pathlib import Path
import torch
from model import Gunner

def corpus():
    subjects=["Gunner","The researcher","The engineer","The archivist"]
    objects=["a report","a record","a note","a design"]
    verbs=["reads","checks","writes","reviews"]
    train=[]; val=[]; test=[]
    for i,s in enumerate(subjects):
        for j,v in enumerate(verbs):
            for k,o in enumerate(objects):
                line=f"{s} {v} {o}.\n"
                split=(i+j+k)%8
                (test if split==0 else val if split==1 else train).append(line)
    assert not(set(train)&set(val) or set(train)&set(test) or set(val)&set(test))
    return train,val,test

def merge(seq,pair,new):
    out=[]; i=0
    while i<len(seq):
        if i+1<len(seq) and tuple(seq[i:i+2])==pair:
            out.append(new); i+=2
        else: out.append(seq[i]); i+=1
    return out

def main():
    torch.set_num_threads(1)
    torch.manual_seed(42)
    train,val,test=corpus()
    seqs=[list(s.encode()) for s in train]
    merges=[]
    for new in range(259,323):
        counts={}
        for seq in seqs:
            for pair in zip(seq,seq[1:]): counts[pair]=counts.get(pair,0)+1
        if not counts: break
        pair=max(sorted(counts),key=counts.get)
        if counts[pair]<2: break
        merges.append(pair)
        seqs=[merge(s,pair,new) for s in seqs]
    vocab=259+len(merges)
    def encode(s):
        ids=list(s.encode())
        for new,pair in enumerate(merges,259): ids=merge(ids,pair,new)
        return [257,*ids,258]
    def expand(i):
        if i<256:return bytes([i])
        if i<259:return b""
        a,b=merges[i-259]
        return expand(a)+expand(b)
    for s in train+val+test:
        assert b"".join(expand(i) for i in encode(s)).decode()==s
    def batch(lines):
        rows=[encode(s) for s in lines]
        n=max(map(len,rows))
        z=torch.tensor([r+[256]*(n-len(r)) for r in rows])
        return z[:,:-1],z[:,1:]
    x,y=batch(train); vx,vy=batch(val); tx,ty=batch(test)
    cfg=dict(vocab=vocab,width=128,layers=2,heads=4,context=64)
    m=Gunner(**cfg)
    o=torch.optim.AdamW(m.parameters(),lr=.002,weight_decay=.05)
    def loss(a,b):
        return torch.nn.functional.cross_entropy(m(a).flatten(0,1),b.flatten(),ignore_index=256)
    def evaluate(a,b):
        m.eval()
        with torch.no_grad(): result=loss(a,b).item()
        m.train()
        return result
    root=Path.home()/".local/share/gunner-genesis/adaptive"
    root.mkdir(parents=True,exist_ok=True,mode=0o700)
    run=Path(tempfile.mkdtemp(prefix="adaptive-",dir=root))
    (run/"tokenizer.json").write_text(json.dumps(merges))
    (run/"corpus.json").write_text(json.dumps(dict(train=train,validation=val,test=test)))
    start=time.monotonic()
    history=[]
    best=float("inf"); best_step=0; stale=0
    for step in range(121):
        if step%10==0:
            tr=evaluate(x,y); v=evaluate(vx,vy)
            history.append(dict(step=step,train=tr,validation=v,lr=o.param_groups[0]["lr"]))
            if v<best-0.0001:
                best=v; best_step=step; stale=0
                p=run/"best.tmp"
                torch.save(dict(config=cfg,model=m.state_dict(),optimizer=o.state_dict(),step=step,rng=torch.get_rng_state()),p)
                p.replace(run/"best.pt")
            else:
                stale+=1
                if stale%2==0:
                    for g in o.param_groups:g["lr"]*=.5
                if stale>=5:break
        if step==120:break
        idx=torch.randint(len(x),(8,))
        o.zero_grad()
        loss(x[idx],y[idx]).backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1.)
        o.step()
    state=torch.load(run/"best.pt",weights_only=True,map_location="cpu")
    m.load_state_dict(state["model"])
    assert abs(evaluate(vx,vy)-best)<1e-6
    heldout=evaluate(tx,ty)
    report=dict(run=str(run),parameters=sum(p.numel() for p in m.parameters()),vocab=vocab,counts=[len(train),len(val),len(test)],best_step=best_step,best_validation=best,test_loss=heldout,test_perplexity=math.exp(heldout),history=history,seconds=time.monotonic()-start,checkpoint_sha256=hashlib.sha256((run/"best.pt").read_bytes()).hexdigest())
    (run/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
if __name__=="__main__":main()

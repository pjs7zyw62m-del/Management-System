import hashlib,json,os,random,tempfile
from pathlib import Path
import torch
from torch import nn
from logic098 import Logic,rows,score
import argparse
def dataset(split,n,count):
    rng=random.Random(98100+split*100+n);xs=[];ys=[];seen=set()
    while len(xs)<count:
        k=len(xs)%3
        a=rng.randrange(10**(n-1),10**n)
        if k==1:b=a
        else:
            b=a+rng.choice([-1,1])*rng.randrange(1,10**max(1,n//2)) if rng.random()<.5 else rng.randrange(10**(n-1),10**n)
            if not 10**(n-1)<=b<10**n or a==b:continue
            a,b=sorted((a,b),reverse=k==2)
        key=(min(a,b),max(a,b))
        bucket=int.from_bytes(hashlib.sha256(str(key).encode()).digest()[:4],"big")%10
        if (0 if bucket<7 else 1 if bucket==7 else 2)!=split or (a,b) in seen:continue
        seen.add((a,b));xs.append(list(zip(map(int,str(a)[::-1]),map(int,str(b)[::-1]))));ys.append(k)
    return torch.tensor(xs),torch.tensor(ys)
class Compare(nn.Module):
    def __init__(self):
        super().__init__();self.emb=nn.Embedding(10,16);self.gru=nn.GRU(32,64,batch_first=True);self.head=nn.Linear(64,3)
    def forward(self,x):
        return self.head(self.gru(self.emb(x).flatten(2))[0][:,-1])
def evaluate(m,sets):
    out={}
    with torch.no_grad():
        for n,(x,y) in sets.items():
            p=m(x).argmax(1)
            for k,name in enumerate(("less","equal","greater")):
                mask=y==k;out[f"{n}digit_{name}"]=dict(count=int(mask.sum()),accuracy=float((p[mask]==y[mask]).float().mean()))
    return out
def main():
    p=argparse.ArgumentParser();p.add_argument("checkpoint");p.add_argument("sha256");p.add_argument("--seed",type=int,default=981);a=p.parse_args()
    os.umask(0o077);torch.set_num_threads(1);torch.manual_seed(a.seed)
    path=Path(a.checkpoint)
    if hashlib.sha256(path.read_bytes()).hexdigest()!=a.sha256:raise ValueError("logic checkpoint mismatch")
    old=Logic();old.load_state_dict(torch.load(path,map_location="cpu",weights_only=True));old.eval()
    x,y=rows(2,600);retention=score(old,x,y);retention.pop("greater")
    # One- and two-digit equality sets are too small for this unique-pair protocol.
    train={n:dataset(0,n,1200) for n in range(4,7)}
    val={n:dataset(1,n,300) for n in range(4,7)}
    m=Compare();opt=torch.optim.AdamW(m.parameters(),lr=.002);best=(-1,-1)
    for step in range(1,4001):
        x,y=train[4+step%3];i=torch.randint(len(x),(64,));loss=nn.functional.cross_entropy(m(x[i]),y[i]);opt.zero_grad();loss.backward();opt.step()
        if step%200==0:
            s=evaluate(m,val);v=[r["accuracy"] for r in s.values()];key=(min(v),sum(v))
            if key>best:best=key;state={k:t.clone() for k,t in m.state_dict().items()};selected=step
    m.load_state_dict(state);test=evaluate(m,{n:dataset(2,n,600) for n in range(4,9)})
    root=Path.home()/".local/share/gunner-genesis/compare098";root.mkdir(parents=True,exist_ok=True);out=Path(tempfile.mkdtemp(prefix=f"seed{a.seed}-",dir=root));torch.save(state,out/"best.pt")
    report=dict(version="0.9.8A.1",seed=a.seed,best_step=selected,parameters=sum(p.numel() for p in m.parameters()),test=test,retention=retention,gate_passed=all(r["accuracy"]>=.95 for r in [*test.values(),*retention.values()]),checkpoint_sha256=hashlib.sha256((out/"best.pt").read_bytes()).hexdigest(),source_sha256=a.sha256,promotion_eligible=False,limitations=["same-length positive operands only","4–6 digit training; 7–8 digit stretch","shared test sets across seeds","old logic retention reuses prior test","arithmetic retention not rerun","no router integration"])
    (out/"report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
if __name__=="__main__":main()

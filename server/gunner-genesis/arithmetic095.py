"""Research pilot, not integrated with existing GENESIS weights."""
import argparse, json, os, random, resource, tempfile, time, hashlib
from pathlib import Path
import torch
from torch import nn
import torch.nn.functional as F

def labels(a,b,n):
    x=[int(c) for c in str(a).zfill(n)[::-1]]
    y=[int(c) for c in str(b).zfill(n)[::-1]]
    carry=0; digits=[]; carries=[]
    for u,v in zip(x,y):
        carry,digit=divmod(u+v+carry,10)
        digits.append(digit); carries.append(carry)
    assert sum(d*10**i for i,d in enumerate(digits+[carry]))==a+b
    return list(zip(x,y)),digits+[carry],carries

def dataset(seed=9501):
    rng=random.Random(seed)
    pairs=[(a,b) for a in range(100,1000) for b in range(a,1000)]
    rng.shuffle(pairs)
    return pairs[:12000],pairs[12000:13000],pairs[13000:14000]

def tensors(pairs,n):
    rows=[labels(a,b,n) for a,b in pairs]
    return tuple(torch.tensor(v,dtype=torch.long) for v in zip(*rows))

class Column(nn.Module):
    def __init__(self,recurrent=True):
        super().__init__()
        self.embedding=nn.Embedding(10,16)
        self.recurrent=recurrent
        self.gru=nn.GRU(32,64,batch_first=True)
        self.local=nn.Sequential(nn.Linear(32,64),nn.Tanh())
        self.digit=nn.Linear(64,10)
        self.carry=nn.Linear(64,2)
        self.overflow=nn.Linear(64,10)
    def forward(self,x):
        z=self.embedding(x).flatten(2)
        h=self.gru(z)[0] if self.recurrent else self.local(z)
        return torch.cat((self.digit(h),self.overflow(h[:,-1:])) ,1),self.carry(h)

@torch.no_grad()
def assess(model,data):
    x,y,c=data
    pred,carry=model(x)
    return dict(count=len(x),accuracy=(pred.argmax(-1)==y).all(1).float().mean().item(),carry_accuracy=(carry.argmax(-1)==c).float().mean().item())

def run(variant,seed,steps):
    torch.manual_seed(seed)
    rng=random.Random(seed)
    train,val,test=dataset()
    x,y,c=tensors(train,3)
    validation=tensors(val,3)
    model=Column(variant!="local")
    opt=torch.optim.AdamW(model.parameters(),lr=.002)
    weights=torch.ones(len(train))
    best=-1; state=None; best_step=0
    start=time.monotonic()
    for step in range(1,steps+1):
        idx=torch.multinomial(weights,64,replacement=False) if variant=="adaptive" else torch.randperm(len(train))[:64]
        p,q=model(x[idx])
        errors=F.cross_entropy(p.transpose(1,2),y[idx],reduction="none").mean(1)
        loss=errors.mean()
        if variant in ("carry","adaptive"):
            loss=loss+.5*F.cross_entropy(q.transpose(1,2),c[idx])
        opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(model.parameters(),1);opt.step()
        if variant=="adaptive":
            weights[idx]=(.9*weights[idx]+.1*(.2+errors.detach())).clamp(.2,5)
        if step%100==0 or step==steps:
            score=assess(model,validation)["accuracy"]
            if score>best:
                best=score;best_step=step;state={k:v.detach().clone() for k,v in model.state_dict().items()}
    model.load_state_dict(state)
    stretch=[(rng.randrange(1000,10000),rng.randrange(1000,10000)) for _ in range(1000)]
    result=dict(version="0.9.5",variant=variant,seed=seed,steps=steps,best_step=best_step,validation_accuracy=best,test=assess(model,tensors(test,3)),stretch=assess(model,tensors(stretch,4)),parameters=sum(p.numel() for p in model.parameters() if p.requires_grad),elapsed_seconds=time.monotonic()-start,peak_process_rss_mib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,promotion_eligible=False,limitations=["standalone fresh weights","no prior skill replay or retention certification","pilot split not independently certified against historical data","local baseline not compute matched","carry head unsupervised in local and recurrent variants"])
    root=Path.home()/".local/share/gunner-genesis/arithmetic095";root.mkdir(parents=True,exist_ok=True)
    out=Path(tempfile.mkdtemp(prefix=variant+"-",dir=root))
    torch.save(state,out/"best.pt")
    result["checkpoint_sha256"]=hashlib.sha256((out/"best.pt").read_bytes()).hexdigest()
    (out/"report.json").write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2),flush=True)

def main():
    os.umask(0o077)
    p=argparse.ArgumentParser();p.add_argument("--variant",choices=["local","recurrent","carry","adaptive"],required=True);p.add_argument("--seed",type=int,default=95);p.add_argument("--steps",type=int,default=1000);a=p.parse_args()
    if not 1<=a.steps<=5000:p.error("steps out of bounds")
    torch.set_num_threads(1);torch.set_num_interop_threads(1)
    run(a.variant,a.seed,a.steps)
if __name__=="__main__":main()

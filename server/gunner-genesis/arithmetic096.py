"""Standalone multi-operation research; no production integration."""
import argparse, hashlib, json, os, random, resource, tempfile, time
from pathlib import Path
import torch
from torch import nn
import torch.nn.functional as F

def example(a,b,n,op):
    if op==1 and a<b:a,b=b,a
    x=list(zip(map(int,str(a).zfill(n)[::-1]),map(int,str(b).zfill(n)[::-1])))
    state=0; digits=[]; states=[]
    for u,v in x:
        z=u+v+state if op==0 else u-v-state
        state=int(z>=10) if op==0 else int(z<0)
        digits.append(z%10);states.append(state)
    digits.append(state if op==0 else 0)
    assert sum(d*10**i for i,d in enumerate(digits))==(a+b if op==0 else a-b)
    return x,digits,states

def data(n,op,split,count):
    # Disjoint unordered operand pairs by stable hash, independent of operation.
    rng=random.Random(96000+n*100+op*10+split)
    seen=set(); rows=[]
    while len(rows)<count:
        a,b=sorted((rng.randrange(10**(n-1),10**n),rng.randrange(10**(n-1),10**n)))
        key=(a,b)
        if key in seen:continue
        bucket=int.from_bytes(hashlib.sha256(f"{a}:{b}".encode()).digest()[:4],"big")%10
        if (0 if bucket<7 else 1 if bucket<8 else 2)!=split:continue
        seen.add(key);rows.append(example(a,b,n,op))
    return tuple(torch.tensor(v,dtype=torch.long) for v in zip(*rows))

class Brain(nn.Module):
    def __init__(self):
        super().__init__()
        self.digit=nn.Embedding(10,16);self.operation=nn.Embedding(2,8)
        self.gru=nn.GRU(40,64,batch_first=True)
        self.answer=nn.Linear(64,10);self.state=nn.Linear(64,2);self.final=nn.Linear(64,10)
    def forward(self,x,op):
        z=self.digit(x).flatten(2)
        o=self.operation(torch.full(x.shape[:2],op,dtype=torch.long,device=x.device))
        h=self.gru(torch.cat((z,o),-1))[0]
        return torch.cat((self.answer(h),self.final(h[:,-1:])),1),self.state(h)

@torch.no_grad()
def evaluate(model,sets):
    out={}
    for (n,op),(x,y,c) in sets.items():
        p,q=model(x,op)
        out[f"{n}digit_{'add' if op==0 else 'subtract'}"]=dict(count=len(x),accuracy=(p.argmax(-1)==y).all(1).float().mean().item(),state_accuracy=(q.argmax(-1)==c).float().mean().item())
    return out

def run(seed,steps):
    torch.manual_seed(seed);rng=random.Random(seed)
    tasks=[(n,o) for n in range(3,7) for o in range(2)]
    train={k:data(*k,0,4000) for k in tasks}
    val={k:data(*k,1,500) for k in tasks}
    model=Brain();opt=torch.optim.AdamW(model.parameters(),lr=.002)
    best=(-1,-1);state=None;best_step=0;start=time.monotonic()
    for step in range(1,steps+1):
        n,o=tasks[(step-1)%len(tasks)]
        x,y,c=train[n,o];idx=torch.randint(len(x),(64,))
        p,q=model(x[idx],o)
        loss=F.cross_entropy(p.transpose(1,2),y[idx])+.5*F.cross_entropy(q.transpose(1,2),c[idx])
        opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(model.parameters(),1);opt.step()
        if step%400==0 or step==steps:
            scores=evaluate(model,val);acc=[v["accuracy"] for v in scores.values()]
            key=(min(acc),sum(acc))
            if key>best:
                best=key;best_step=step;state={k:v.detach().clone() for k,v in model.state_dict().items()}
            print(json.dumps(dict(step=step,validation=scores)),flush=True)
    model.load_state_dict(state)
    test=evaluate(model,{k:data(*k,2,1000) for k in tasks})
    stretch=evaluate(model,{(n,o):data(n,o,2,1000) for n in (7,8) for o in range(2)})
    root=Path.home()/".local/share/gunner-genesis/arithmetic096";root.mkdir(parents=True,exist_ok=True)
    out=Path(tempfile.mkdtemp(prefix=f"seed{seed}-",dir=root));torch.save(state,out/"best.pt")
    report=dict(version="0.9.6",seed=seed,steps=steps,best_step=best_step,parameters=sum(p.numel() for p in model.parameters()),test=test,stretch=stretch,arithmetic_gate_passed=all(v["accuracy"]>=.95 and v["state_accuracy"]>=.95 for v in test.values()),promotion_eligible=False,elapsed_seconds=time.monotonic()-start,peak_process_rss_mib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,checkpoint_sha256=hashlib.sha256((out/"best.pt").read_bytes()).hexdigest(),limitations=["fresh standalone weights","nonnegative subtraction only","historical split overlap not audited","prior cognitive skill retention not tested","shared test sets across seeds"])
    (out/"report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2),flush=True)

def main():
    os.umask(0o077);p=argparse.ArgumentParser();p.add_argument("--seed",type=int,required=True);p.add_argument("--steps",type=int,default=4000);a=p.parse_args()
    if not 1<=a.steps<=8000:p.error("invalid steps")
    torch.set_num_threads(1);torch.set_num_interop_threads(1)
    run(a.seed,a.steps)
if __name__=="__main__":main()

import argparse,hashlib,json,os,re,time,tempfile,random
from pathlib import Path
import torch
from torch import nn
from dataset098b2 import OPS
ROOT=Path.home()/".local/share/gunner-genesis"
REJECT={"unsupported","ambiguous"}
def available():
    return int(next(s.split()[1] for s in Path("/proc/meminfo").read_text().splitlines() if s.startswith("MemAvailable:")))
def guard():
    if available()<4194304:raise RuntimeError("Available RAM below 4 GiB; experiment stopped")
def load(path):
    report=json.loads((path/"report.json").read_text());sets=[]
    for name in ("train","validation","test"):
        raw=(path/(name+".jsonl")).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=report["files"][name]["sha256"]:raise ValueError("dataset hash mismatch")
        rows=[json.loads(s) for s in raw.splitlines()]
        if len(rows)!=report["files"][name]["count"]:raise ValueError("dataset count mismatch")
        sets.append(rows)
    return sets
def tokenize(s):
    return list(re.finditer(r"[a-zA-Z]+|[0-9]+|[^\w\s]",s))
def features(rows,vocab):
    xs=[];ns=[];ys=[];es=[];orders=[];rs=[]
    for r in rows:
        ts=tokenize(r["prompt"])
        if len(ts)>32:raise ValueError("prompt too long")
        x=[vocab.get(t.group().lower(),1) if not t.group().isdigit() else 2 for t in ts]
        nums=[i for i,t in enumerate(ts) if t.group().isdigit()]
        spans=r["spans"];positions=[]
        for k in ("a","b"):
            if k in spans:
                positions.append(next(i for i,t in enumerate(ts) if list(t.span())==spans[k]))
        mask=[int(i in positions) for i in range(len(ts))]
        xs.append(x+[0]*(32-len(x)));ns.append([int(i in nums) for i in range(32)])
        ys.append(OPS.index(r["operation"]));es.append(mask+[0]*(32-len(mask)))
        orders.append(int(len(positions)==2 and positions[0]>positions[1]) if len(positions)==2 else -100)
        rs.append(int(r["operation"] in REJECT))
    return tuple(torch.tensor(v) for v in (xs,ns,ys,es,orders,rs))
class Net(nn.Module):
    def __init__(self,vocab,task):
        super().__init__();self.task=task;self.emb=nn.Embedding(vocab,32,padding_idx=0);self.rnn=nn.GRU(32,32,batch_first=True,bidirectional=True);self.head=nn.Linear(64, len(OPS) if task==0 else 2)
    def forward(self,x):
        h=self.rnn(self.emb(x))[0]
        if self.task==1:return self.head(h)
        return self.head(h.masked_fill((x==0).unsqueeze(-1),-1e4).amax(1))
def predict(m,data):
    m.eval();x,n,*_=data;out=[]
    with torch.no_grad():
        for i in range(0,len(x),256):
            p=m(x[i:i+256]).argmax(-1)
            if m.task==1:p=p*n[i:i+256]
            out.append(p)
    return torch.cat(out)
def metric(m,d):
    p=predict(m,d);x,n,y,e,o,r=d
    if m.task==0:ok=p==y;valid=torch.ones_like(y,dtype=torch.bool)
    elif m.task==1:ok=(p==e).all(1);valid=torch.ones_like(y,dtype=torch.bool)
    elif m.task==2:ok=p==o;valid=o!=-100
    else:ok=p==r;valid=torch.ones_like(y,dtype=torch.bool)
    vals=[float(ok[(y==k)&valid].float().mean()) for k in range(len(OPS)) if ((y==k)&valid).any()]
    return min(vals),sum(vals)/len(vals)
def main():
    p=argparse.ArgumentParser();p.add_argument("corpus",type=Path);p.add_argument("--seed",type=int,default=991);p.add_argument("--steps",type=int,default=600);a=p.parse_args()
    if not 100<=a.steps<=3000:raise ValueError("step budget")
    os.umask(0o077);torch.set_num_threads(1);torch.manual_seed(a.seed);guard();rows=load(a.corpus)
    words=sorted({t.group().lower() for r in rows[0] for t in tokenize(r["prompt"]) if not t.group().isdigit()});vocab={w:i+3 for i,w in enumerate(words)}
    train,val,test=[features(r,vocab) for r in rows];x,n,y,e,o,r=train
    models=[];summaries=[];start=time.monotonic()
    for task,name in enumerate(("intent","extraction","ordering","rejection")):
        m=Net(len(vocab)+3,task);opt=torch.optim.AdamW(m.parameters(),lr=.002);best=(-1,-1)
        groups=[torch.where((y==k)&((o!=-100) if task==2 else torch.ones_like(y,dtype=torch.bool)))[0] for k in range(len(OPS))]
        groups=[g for g in groups if len(g)]
        for step in range(1,a.steps+1):
            m.train();idx=torch.cat([g[torch.randint(len(g),(4,))] for g in groups]);z=m(x[idx]);target=(y,e,o,r)[task][idx]
            if task==1:
                mask=n[idx].bool();loss=nn.functional.cross_entropy(z[mask],target[mask])
            else:loss=nn.functional.cross_entropy(z,target,ignore_index=-100)
            opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(m.parameters(),1);opt.step()
            if step%50==0 or step==a.steps:
                guard();key=metric(m,val)
                if key>best:best=key;state={k:v.clone() for k,v in m.state_dict().items()};selected=step
                print(f"{name} {step}/{a.steps} loss={loss.item():.4f} val_min={key[0]:.3f} elapsed={time.monotonic()-start:.1f}s",flush=True)
        m.load_state_dict(state);models.append(m);summaries.append(dict(task=name,best_step=selected,validation_min=best[0],parameters=sum(p.numel() for p in m.parameters())))
    pi,pe,po,pr=[predict(m,test) for m in models];x,n,y,e,o,r=test
    intent=pi==y;extract=(pe==e).all(1);order=(po==o)|(o==-100);reject=pr==r
    exact=intent&extract&order&reject
    scores={}
    for k,name in enumerate(OPS):
        mask=y==k;scores[name]=dict(count=int(mask.sum()),intent=float(intent[mask].float().mean()),extraction=float(extract[mask].float().mean()),ordering=float(order[mask].float().mean()),rejection=float(reject[mask].float().mean()),accuracy=float(exact[mask].float().mean()))
    root=ROOT/"alpha098b2";root.mkdir(parents=True,exist_ok=True);out=Path(tempfile.mkdtemp(prefix=f"seed{a.seed}-",dir=root))
    torch.save({str(i):m.state_dict() for i,m in enumerate(models)},out/"best.pt");(out/"vocab.json").write_text(json.dumps(vocab,sort_keys=True))
    report=dict(version="0.9.8B.2B",seed=a.seed,modules=summaries,test=scores,gate_passed=all(v["accuracy"]>=.95 and v["extraction"]>=.98 and v["ordering"]>=.98 for v in scores.values()),checkpoint_sha256=hashlib.sha256((out/"best.pt").read_bytes()).hexdigest(),vocab_sha256=hashlib.sha256((out/"vocab.json").read_bytes()).hexdigest(),promotion_eligible=False,limitations=["synthetic corpus with sparse Boolean classes and held-out templates","deterministic tokenization locates digit spans; neural extraction selects them","ordering metric counts nonapplicable examples as correct","unknown words share a token","no specialist execution, calibration or retention certification"])
    (out/"report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2));print("Archive:",out)
if __name__=="__main__":main()

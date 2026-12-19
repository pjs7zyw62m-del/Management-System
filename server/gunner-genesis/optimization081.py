"""Isolated architecture ablations. Only trusted local GENESIS 0.7.x weights."""
import argparse
import hashlib
import json
import os
import random
import resource
import statistics
import tempfile
import time
from pathlib import Path

import torch
from torch import nn
from model import Gunner
from curriculum import CFG, ROOT
from mastery import dataset
from data08 import TASKS, RETENTION, build_fresh, old_addition, place_ids

VARIANTS = {
    "baseline": (),
    "place": ("place",),
    "aligned": ("aligned",),
    "carry": ("carry",),
    "pcgrad": ("pcgrad",),
    "ewc": ("ewc",),
    "combined": ("place","aligned","carry","pcgrad","ewc"),
}

class Candidate(Gunner):
    def __init__(self, features, place_dim=128, attention_bias=.5):
        super().__init__(**CFG)
        self.features = tuple(features)
        self.attention_bias = attention_bias
        if "place" in features:
            self.places = nn.Embedding(9, place_dim, padding_idx=0)
            self.place_projection = nn.Identity() if place_dim == CFG["width"] else nn.Linear(place_dim, CFG["width"], bias=False)
            nn.init.zeros_(self.places.weight)

    def forward(self, ids, places=None):
        if not ({"place","aligned"} & set(self.features)):
            return super().forward(ids)
        n = ids.shape[1]
        if not 0<n<=self.context or places is None or places.shape!=ids.shape:
            raise ValueError("invalid prompt positions")
        x = self.tokens(ids) + self.positions(torch.arange(n,device=ids.device))
        if "place" in self.features:
            x = x + self.place_projection(self.places(places))
        future = torch.ones(n,n,device=ids.device,dtype=torch.bool).triu(1)
        if "aligned" in self.features:
            # Bias earlier prompt digits at the same decimal place; causal mask wins.
            same = (places[:,:,None] == places[:,None,:]) & (places[:,:,None]>0)
            mask = same.to(x.dtype).mul(self.attention_bias).masked_fill(future,float("-inf"))
            mask = mask.repeat_interleave(CFG["heads"],dim=0)
        else:
            mask = future
        return self.output(self.blocks(x,mask=mask))

def batch(items):
    seq = [[257,*q.encode(),*a.encode(),258] for q,a in items]
    n = max(map(len,seq))
    if n-1>CFG["context"]:
        raise ValueError("context exceeded")
    ids = torch.tensor([s+[256]*(n-len(s)) for s in seq])
    y = ids[:,1:].clone()
    for i,(q,_) in enumerate(items):
        y[i,:len(q.encode())] = -100
    y[y==256] = -100
    p = torch.tensor([place_ids(q,n-1) for q,_ in items])
    return ids[:,:-1], y, p

def loss(model, rows):
    x,y,p = batch(rows)
    return nn.functional.cross_entropy(model(x,p).flatten(0,1),y.flatten())

def gradients(value, params):
    grads = torch.autograd.grad(value,params,allow_unused=True)
    return [torch.zeros_like(p) if g is None else g.detach() for p,g in zip(params,grads)]

def merge_grads(a,b,project):
    dot = sum((x*y).sum() for x,y in zip(a,b))
    aa = sum(x.square().sum() for x in a)
    bb = sum(y.square().sum() for y in b)
    cos = float(dot / (aa*bb).sqrt().clamp_min(1e-20))
    # Symmetric two-task PCGrad, using original gradients for both projections.
    if project and float(dot)<0 and float(aa)>0 and float(bb)>0:
        return [(x+y-dot/bb*y-dot/aa*x)*.5 for x,y in zip(a,b)],cos
    return [(x+y)*.5 for x,y in zip(a,b)],cos

def importance(model, params, rows, rng):
    """Diagonal squared minibatch-gradient approximation, retention data only."""
    anchor = [p.detach().clone() for p in params]
    diag = [torch.zeros_like(p) for p in params]
    for _ in range(16):
        gs = gradients(loss(model,rng.choices(rows,k=8)),params)
        for d,g in zip(diag,gs):
            d.add_(g.square()/16)
    return anchor,diag

def predict(model, q, cap):
    ids = [257,*q.encode()]
    generated = []
    for _ in range(cap):
        x = torch.tensor([ids])
        p = torch.tensor([place_ids(q,len(ids))])
        tok = int(model(x,p)[0,-1].argmax())
        if tok==258:
            return generated,True
        generated.append(tok)
        ids.append(tok)
        if len(ids)>=CFG["context"]:
            break
    return generated,False

def assess(model, items, trace_task=False):
    model.eval()
    errors=[]
    durations=[]
    answer_correct=0
    started=time.process_time()
    with torch.no_grad():
        for q,a in items:
            t=time.perf_counter()
            out,end=predict(model,q,24 if trace_task else 7)
            durations.append((time.perf_counter()-t)*1000)
            ok=end and out==list(a.encode())
            if not ok:
                errors.append(dict(question=q,expected=a,predicted_tokens=out,terminated=end))
            if trace_task and end:
                try:
                    text=bytes(out).decode("ascii")
                    answer_correct+=text.count(";")==1 and text.split(";")[1]==a.split(";")[1]
                except (UnicodeError,ValueError):
                    pass
    model.train()
    result=dict(count=len(items),correct=len(items)-len(errors),
                accuracy=(len(items)-len(errors))/len(items),
                median_ms=statistics.median(durations),
                cpu_seconds=time.process_time()-started)
    if trace_task:
        result["final_sum_accuracy"]=answer_correct/len(items)
    return result,errors

def digest(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda:f.read(1024*1024),b""):
            h.update(block)
    return h.hexdigest()

def passed(scores):
    return bool(scores) and all(v["count"]>0 and v["correct"]*100>=95*v["count"] for v in scores.values())

def main():
    p=argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("sha256")
    p.add_argument("--variant",choices=VARIANTS,required=True)
    p.add_argument("--steps",type=int,default=200)
    p.add_argument("--seed",type=int,default=81)
    p.add_argument("--place-dim",type=int,choices=[32,64,128],default=128)
    p.add_argument("--attention-bias",type=float,choices=[.25,.5,1.0],default=.5)
    p.add_argument("--lr",type=float,choices=[.0001,.0003,.0007],default=.0003)
    p.add_argument("--robust",action="store_true")
    a=p.parse_args()
    if not 1<=a.steps<=5000:
        p.error("steps must be 1..5000")
    os.umask(0o077)
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    # Disable eval attention fastpaths for consistent 3-D masks and CPU comparison.
    if hasattr(torch.backends,"mha"):
        torch.backends.mha.set_fastpath_enabled(False)
    torch.manual_seed(a.seed)
    if not a.checkpoint.is_file() or digest(a.checkpoint)!=a.sha256:
        raise SystemExit("checkpoint hash mismatch")
    state=torch.load(a.checkpoint,map_location="cpu",weights_only=True)
    if state["config"]!=CFG or "architecture08_features" in state:
        raise SystemExit("expected compatible 0.7.x checkpoint")
    features=VARIANTS[a.variant]
    m=Candidate(features,a.place_dim,a.attention_bias)
    missing,unexpected=m.load_state_dict(state["model"],strict=False)
    expected_missing={k for k in m.state_dict() if k.startswith(("places.","place_projection."))}
    if set(missing)!=expected_missing or unexpected:
        raise SystemExit("incompatible weights")
    del state
    params=list(m.parameters())
    opt=torch.optim.AdamW(params,lr=a.lr)
    old=dataset()
    old["new_addition"]=old_addition()
    fresh,stretch,data_sha=build_fresh()
    retain=[r for t in RETENTION for r in old[t][0]+fresh[t][0]]
    ewc=importance(m,params,retain,random.Random(a.seed+1)) if "ewc" in features else None
    rng=random.Random(a.seed)
    root=ROOT/"optimization081"
    root.mkdir(parents=True,exist_ok=True,mode=0o700)
    run=Path(tempfile.mkdtemp(prefix=a.variant+"-",dir=root))
    history=[]; diagnostics=[]; weights={t:1. for t in TASKS}; conflicts=0; cosine_sum=0.; best=(-1.,-1.); best_step=0
    start=time.perf_counter()
    def scores(index):
        groups={f"old_{t}":s[index] for t,s in old.items()}
        groups.update({f"fresh_{t}":fresh[t][index] for t in TASKS})
        # Every ablation is evaluated on identical direct-answer objectives.
        return {t:assess(m,rows)[0] for t,rows in groups.items()}

    for step in range(a.steps+1):
        if step==0 or step==a.steps or step%200==0:
            v=scores(1)
            weights={t:1.+3*(1-v["fresh_"+t]["accuracy"]) for t in TASKS}
            key=(min(s["accuracy"] for s in v.values()),sum(s["accuracy"] for s in v.values()))
            history.append(dict(step=step,validation=v))
            if key>best:
                best=key;best_step=step
                torch.save(dict(config=CFG,architecture08_features=features,place_dim=a.place_dim,attention_bias=a.attention_bias,model=m.state_dict(),
                                optimizer=opt.state_dict(),step=step,seed=a.seed,
                                source_sha256=a.sha256,torch_rng=torch.get_rng_state(),
                                python_rng=rng.getstate()),run/"best.tmp")
                (run/"best.tmp").replace(run/"best.pt")
        if step==a.steps:
            break
        # Fixed number of rows from old/new skills; only carry intervention changes
        # four arithmetic rows to worked trace targets. Same RNG draws per variant.
        r=[rng.choice(s) for t in RETENTION for s in (old[t][0],fresh[t][0]) for _ in range(2)]
        ar=[rng.choice(s) for s in (old["addition"][0],old["new_addition"][0],fresh["addition"][0]) for _ in range(4)]
        idx=[rng.randrange(len(fresh["addition"][0])) for _ in range(4)]
        ar.extend(fresh["carry" if "carry" in features else "addition"][0][i] for i in idx)
        # Validation-driven replay, never sample held-out rows.
        for t in RETENTION:
            r.extend(rng.choices(fresh[t][0],k=round(weights[t])))
        ar.extend(rng.choices(fresh["addition"][0],k=round(weights["addition"])))
        if a.robust:
            # Meaning-preserving whitespace perturbation, training prompts only.
            ar=[(q.replace("+"," + ").replace("="," = ") if rng.random()<.5 else q,y) for q,y in ar]
        l1=loss(m,r);l2=loss(m,ar)
        g1=gradients(l1,params)
        g2=gradients(l2,params)
        if step%50==0:
            diagnostics.append(dict(step=step,retention_loss=float(l1.detach()),arithmetic_loss=float(l2.detach()),retention_gradient_norm=float(sum(g.square().sum() for g in g1).sqrt()),arithmetic_gradient_norm=float(sum(g.square().sum() for g in g2).sqrt()),replay_weights=weights.copy()))
        if not all(torch.isfinite(g).all() for g in g1+g2):
            raise RuntimeError("nonfinite gradient")
        merged,cos=merge_grads(g1,g2,"pcgrad" in features)
        conflicts+=cos<0;cosine_sum+=cos
        opt.zero_grad(set_to_none=True)
        for i,(param,g) in enumerate(zip(params,merged)):
            if ewc is not None:
                anchor,diag=ewc
                g=g+10*diag[i]*(param.detach()-anchor[i])
            param.grad=g
        torch.nn.utils.clip_grad_norm_(params,1.)
        opt.step()

    checkpoint=run/"best.pt"
    m.load_state_dict(torch.load(checkpoint,weights_only=True,map_location="cpu")["model"])
    regression={}; fresh_test={}; errors={}
    for t,s in old.items():
        regression[t],errors["regression_"+t]=assess(m,s[2])
    for t in (*TASKS,"carry"):
        fresh_test[t],errors["fresh_"+t]=assess(m,fresh[t][2],t=="carry")
    stress={}
    for t,rows in stretch.items():
        stress[t],errors["stretch_"+t]=assess(m,rows,t=="carry")
    robust_test,_=assess(m,[(q.replace("+"," + ").replace("="," = "),y) for q,y in fresh["addition"][2]])
    chosen=fresh_test if "carry" in features else {t:fresh_test[t] for t in TASKS}
    report=dict(version="0.8.1",configuration=dict(place_dim=a.place_dim,attention_bias=a.attention_bias,lr=a.lr,robust=a.robust),diagnostics=diagnostics,variant=a.variant,features=features,run=str(run),seed=a.seed,
        parameters=sum(x.numel() for x in params),source_sha256=a.sha256,
        dataset_sha256=data_sha,steps=a.steps,best_step=best_step,history=history,
        regression=regression,test=fresh_test,stretch=stress,robust_test=robust_test,
        fresh_required_tasks=list(chosen),regression_gate_passed=passed(regression),
        fresh_gate_passed=passed(chosen),all_five_fresh_gate_passed=passed(fresh_test),
        all_five_stretch_gate_passed=passed(stress),promotion_eligible=False,
        gradient_conflict_fraction=conflicts/a.steps,mean_gradient_cosine=cosine_sum/a.steps,
        ewc_strength=10 if ewc is not None else None,elapsed_seconds=time.perf_counter()-start,
        peak_process_rss_mib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,
        checkpoint_sha256=digest(checkpoint),torch_version=str(torch.__version__),
        limitations="Synthetic tasks only; old regression reused; fresh three-digit pairs disjoint; four-digit stretch out of training range; repeated future runs on fixed tests are not fresh certification. Optimizer reset, equal row budgets not equal token budgets. No production promotion.")
    (run/"errors.json").write_text(json.dumps(errors,indent=2))
    (run/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps({k:v for k,v in report.items() if k!="history"},indent=2))

if __name__=="__main__":
    main()

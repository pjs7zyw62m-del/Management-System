"""GENESIS BETA: isolated shared language encoder, trained from random weights.

The frozen 0.9.8B.2A benchmark stays intact. Authored augmentation is train-only.
No calculator, model APIs, previous checkpoint mutation or production integration.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import random
import re
import resource
import tempfile
import time
import unittest
from collections import Counter

from dataset098b2 import OPS, FORMS, normalize, render, validate

ROOT = Path.home() / ".local/share/gunner-genesis"
REJECT = {"unsupported", "ambiguous"}
UNARY = {"parity", "not"}
MAX_TOKENS = 32
MAX_BYTES = 24
# Authored independently of the held-out prompts; many lexical variants and
# directional forms. @ is operand a, # operand b, including reversed surfaces.
EXTRA = (
    ("add together @ and #", "find @ + #", "increase @ by #", "compute the sum of @ plus #",
     "how much is @ plus #", "calculate @ added to #", "addition of @ with #", "combine the numbers @ and #"),
    ("compute @ - #", "remove # from @", "what remains of @ after removing #", "difference of @ minus #",
     "decrease @ by #", "subtract an amount of # from @", "calculate @ minus an amount of #", "minus # from @"),
    ("check whether @ exceeds #", "is @ bigger than #", "compare whether @ > #", "does @ outrank #",
     "does @ have a higher value than #", "test if @ surpasses #", "determine whether @ is greater than #", "greater comparison of @ versus #"),
    ("check whether @ is smaller than #", "is @ under #", "compare whether @ < #", "does @ have a lower value than #",
     "does @ have a smaller magnitude than #", "test if @ is beneath #", "determine whether @ is less than #", "less comparison of @ versus #"),
    ("check if @ equals #", "are @ and # the same number", "compare equality of @ and #",
     "test @ = #", "do @ and # have the same value", "are @ and # numerically equivalent", "check whether @ resembles # exactly",
     "equality check for @ and #"),
    ("determine if @ is even", "does @ have even parity", "check whether @ is divisible by 2",
     "is @ an even integer", "even or odd check for @", "test whether @ has even parity", "evaluate parity for @",
     "can @ be split into pairs"),
    ("compute @ and # as logic", "evaluate @ && #", "test both @ and #", "boolean AND applied to @ and #",
     "do both truth values @ and # hold", "evaluate conjunction of @ with #", "perform AND on @ and #",
     "are @ and # simultaneously true"),
    ("compute @ or # as logic", "evaluate @ || #", "test at least one of @ and #", "boolean OR applied to @ and #",
     "is at least one among @ and # true", "evaluate disjunction of @ with #", "perform OR on @ and #",
     "check nonexclusive OR for @ and #"),
    ("compute @ exclusive OR #", "evaluate @ ^ #", "do exactly one of @ and # hold", "boolean XOR applied to @ and #",
     "is exactly one among @ and # true", "evaluate exclusive OR of @ with #", "perform XOR on @ and #",
     "check whether the truth values @ and # differ"),
    ("compute NOT of @", "evaluate ! @", "flip the truth value @", "boolean NOT applied to @",
     "give the logical negation of @", "evaluate complement of @", "perform NOT on @", "reverse the boolean @"),
    ("compute @ NAND #", "evaluate NOT AND for @ and #", "not both @ and #", "boolean NAND applied to @ and #",
     "negate the conjunction of @ and #", "evaluate the negation of @ AND #", "perform NAND on @ and #",
     "check incompatibility of both truth values @ and #"),
    ("compute @ NOR #", "evaluate NOT OR for @ and #", "neither @ nor #", "boolean NOR applied to @ and #",
     "negate the disjunction of @ and #", "evaluate the negation of @ OR #", "perform NOR on @ and #",
     "test that neither of @ and # holds"),
    ("compute implication @ to #", "evaluate @ => #", "is # a consequence of @", "boolean implication applied to @ and #",
     "does @ entail #", "evaluate the conditional from @ to #", "perform implies on @ and #",
     "given @ does # necessarily follow"),
    ("compose a poem about @", "schedule a meeting at @", "find a recipe with @", "describe the city numbered @",
     "design logo number @", "tell a joke about @", "look up document @", "make a calendar entry for @",
     "tell me whether the weather forecast for @ is sunny", "compare the photos numbered @ and #",
     "write a story where @ and # are characters", "show me a map of district @"),
    ("compute the result for @", "give me a number based on @", "what should I do with @ and #",
     "perform an operation on @", "solve @", "calculate something with @ and #",
     "what is the answer for @", "use @ to calculate", "apply AND to @", "choose an operation on @ and #",
     "add or subtract @ and #", "compare these values @ and #"),
)
WRAPPERS = ("", "please evaluate: ", "question: ", "give the result: ", "check this: ",
            "for this exercise, ", "answer this request: ", "gunner, ", "return the result: ")
PATTERN = re.compile(r"[a-zA-Z]+|[0-9]+|[^\w\s]|[^\x00-\x7f]")

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def guard():
    line = next(s for s in Path("/proc/meminfo").read_text().splitlines() if s.startswith("MemAvailable:"))
    if int(line.split()[1]) < 4 * 1024 * 1024:
        raise RuntimeError("Available RAM below 4 GiB; experiment stopped.")

def load_corpus(path):
    report = json.loads((path / "report.json").read_text())
    sets = []
    for i, name in enumerate(("train", "validation", "test")):
        f = path / (name + ".jsonl")
        entry = report["files"][name]
        raw = f.read_bytes()
        if hashlib.sha256(raw).hexdigest() != entry["sha256"]:
            raise ValueError("dataset hash mismatch: " + name)
        rows = [json.loads(s) for s in raw.splitlines()]
        if len(rows) != entry["count"] or any(r["split"] != i for r in rows):
            raise ValueError("dataset count or split mismatch")
        sets.append(rows)
    validate(sets)
    return sets, report["files"]

def augment(base, seed, quota=1000):
    """Generate new training rows only; does not inspect held-out rows."""
    rng = random.Random(seed)
    seen = {normalize(r["prompt"]) for r in base}
    rows = []
    for op, forms in zip(OPS, EXTRA):
        # Enumerate Boolean surface forms instead of repeating identical rows.
        boolean = op in OPS[6:13]
        for form in forms:
            for prefix in WRAPPERS:
                pairs = ([(a,b) for a in range(2) for b in range(2)] if boolean
                         else [(rng.randrange(100,1000), rng.randrange(100,1000))
                               for _ in range(max(1, quota // (len(forms)*len(WRAPPERS))))])
                for a,b in pairs:
                    prompt, spans = render(prefix + form, a, b)
                    key = normalize(prompt)
                    if key in seen:
                        continue
                    seen.add(key)
                    roles = {} if op in REJECT else {
                        "a" if c == "@" else "b": [s,e] for c,s,e in spans}
                    operands = {k: int(prompt[s:e]) for k,(s,e) in roles.items()}
                    rows.append(dict(prompt=prompt, operation=op, operands=operands,
                                     spans=roles, template=form, split=0))
    return rows

def tokenize(s):
    return list(PATTERN.finditer(s))

def words_of(s):
    return ["<num>" if t.group().isascii() and t.group().isdigit() else t.group().lower()
            for t in tokenize(s)]

def build_vocab(rows):
    return {w: i+3 for i,w in enumerate(sorted({w for r in rows for w in words_of(r["prompt"])
                                               if w != "<num>"}))}

def byte_ids(word):
    b = list(word.encode("utf-8"))
    # Character positions survive the projection; retain suffix on long words.
    if len(b) > MAX_BYTES:
        b = b[:MAX_BYTES//2] + b[-MAX_BYTES//2:]
    return tuple([x+1 for x in b] + [0]*(MAX_BYTES-len(b)))

def encode(row, vocab):
    ts = tokenize(row["prompt"])
    if not 0 < len(ts) <= MAX_TOKENS:
        raise ValueError("unsupported prompt length")
    words = words_of(row["prompt"])
    nums = tuple(i for i,w in enumerate(words) if w == "<num>")
    positions = [next(i for i,t in enumerate(ts) if list(t.span()) == row["spans"][k])
                 for k in ("a","b") if k in row["spans"]]
    if not set(positions).issubset(nums):
        raise ValueError("operand is not a complete numeric token")
    return (tuple(2 if w == "<num>" else vocab.get(w,1) for w in words),
            tuple(byte_ids(w) for w in words), nums, OPS.index(row["operation"]),
            tuple(int(i in positions) for i in range(len(ts))),
            int(positions[0] > positions[1]) if len(positions)==2 else -100,
            int(row["operation"] in REJECT))

def decode(prompt, operation, mask, order, rejected):
    """Decode only learned selections. No arithmetic or keyword routing."""
    if rejected or operation in REJECT:
        return None
    ts = tokenize(prompt)
    vals = [int(t.group()) for i,t in enumerate(ts)
            if i < len(mask) and mask[i] and t.group().isascii() and t.group().isdigit()]
    need = 1 if operation in UNARY else 2
    if len(vals) != need:
        return None
    if need == 2 and order:
        vals.reverse()
    return (operation, dict(zip(("a","b"), vals)))

def score(rows, predictions):
    """Keep legacy exact (incl. N/A) and honest conditional ordering distinct."""
    stats = {op: Counter() for op in OPS}
    for row, (pi, pe, po, pr) in zip(rows, predictions, strict=True):
        op = row["operation"]; s = stats[op]; s["count"] += 1
        ts = tokenize(row["prompt"])
        positions = [next(i for i,t in enumerate(ts) if list(t.span()) == row["spans"][k])
                     for k in ("a","b") if k in row["spans"]]
        e = set(positions) == {i for i,v in enumerate(pe[:len(ts)]) if v}
        applicable = len(positions)==2
        o = not applicable or po == int(positions[0]>positions[1])
        i_ok = OPS[pi] == op; r_ok = bool(pr) == (op in REJECT)
        result = decode(row["prompt"], OPS[pi], pe, po, pr)
        # Reject requires the learned reject head, not an accidental decode failure.
        exact = (bool(pr) and i_ok and e) if op in REJECT else result == (op,row["operands"])
        s.update(intent=int(i_ok), extraction=int(e), ordering=int(o and applicable),
                 order_count=int(applicable), rejection=int(r_ok), accuracy=int(exact),
                 alpha_compatible_exact=int(i_ok and e and o and r_ok))
    out = {}
    for op,s in stats.items():
        if s["count"] == 0:
            raise ValueError("missing evaluation category " + op)
        out[op] = {k: s[k]/s["count"] for k in ("intent","extraction","rejection","accuracy","alpha_compatible_exact")}
        out[op].update(count=s["count"], ordering=s["ordering"]/s["order_count"] if s["order_count"] else None,
                       ordering_count=s["order_count"])
    return out

def gate(scores):
    return all(v["accuracy"] >= .95 and v["intent"] >= .95 and v["extraction"] >= .98
               and v["rejection"] >= .95 and (v["ordering"] is None or v["ordering"] >= .95)
               for v in scores.values())

def overview(scores):
    return {k: sum(v[k] for v in scores.values() if v[k] is not None) /
            sum(v[k] is not None for v in scores.values())
            for k in ("intent","extraction","ordering","rejection","accuracy","alpha_compatible_exact")}

def self_test():
    class Tests(unittest.TestCase):
        def test_forms(self):
            base = []
            extra = augment(base, 2026, 200)
            b = [[{"template": t} for t in group[j]] for j in (1,2) for group in FORMS]
            forbidden = {r["template"] for group in b for r in group}
            self.assertFalse(forbidden & {r["template"] for r in extra})
            self.assertEqual(set(OPS), {r["operation"] for r in extra})
            self.assertEqual(len(extra), len({normalize(r["prompt"]) for r in extra}))
            for r in extra:
                encode(r, {})
        def test_unseen_and_reversed(self):
            p = "remove 123 from 987"
            r = dict(prompt=p, operation="subtract", operands={"a":987,"b":123},
                     spans={"b":[7,10],"a":[16,19]})
            # "remove" / "from" can be unseen but have distinct byte inputs.
            x,c,n,y,e,o,rej = encode(r,{})
            self.assertEqual(o, 1)
            self.assertNotEqual(c[0], c[2])
            self.assertEqual(decode(p,"subtract",e,o,rej), ("subtract",r["operands"]))
            self.assertIsNone(decode(p,"subtract",e,o,1))
        def test_gates(self):
            rows = [next(r for r in augment([],1,100) if r["operation"]==op) for op in OPS]
            pred = [(x[3],x[4],x[5] if x[5]!=-100 else 0,x[6]) for x in (encode(r,{}) for r in rows)]
            scores = score(rows,pred)
            self.assertTrue(gate(scores))
            self.assertIsNone(scores["parity"]["ordering"])
            pred[0] = (13,pred[0][1],0,1)
            self.assertFalse(gate(score(rows,pred)))
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(Tests)
    if not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful():
        raise SystemExit(1)

def run(args):
    import torch
    from torch import nn
    import torch.nn.functional as F

    class Net(nn.Module):
        def __init__(self, vocab_size):
            super().__init__()
            w = args.width
            self.word = nn.Embedding(vocab_size,w,padding_idx=0)
            self.byte = nn.Embedding(257,12,padding_idx=0)
            self.char = nn.Linear(MAX_BYTES*12,w)
            self.pos = nn.Embedding(MAX_TOKENS,w)
            self.encoder = nn.TransformerEncoder(nn.TransformerEncoderLayer(
                w,args.heads,dim_feedforward=2*w,dropout=.1,batch_first=True,norm_first=True),
                args.layers,enable_nested_tensor=False)
            self.norm = nn.LayerNorm(w)
            self.intent = nn.Linear(w,len(OPS)); self.extract = nn.Linear(w,2)
            self.order = nn.Linear(w,2); self.reject = nn.Linear(w,2)

        def forward(self,x,c):
            valid = x.ne(0)
            h = self.word(x) + self.char(self.byte(c).flatten(-2)) + self.pos(torch.arange(x.shape[1]))
            h = self.norm(self.encoder(h,src_key_padding_mask=~valid))
            pooled = h.masked_fill(~valid.unsqueeze(-1),0).sum(1)/valid.sum(1,keepdim=True)
            return self.intent(pooled),self.extract(h),self.order(pooled),self.reject(pooled)

    def batch(encoded):
        length = max(len(e[0]) for e in encoded)
        xs,cs,ns,ys,es,orders,rs = [],[],[],[],[],[],[]
        for x,c,n,y,e,o,r in encoded:
            pad = length-len(x)
            xs.append(x+(0,)*pad);cs.append(c+((0,)*MAX_BYTES,)*pad)
            ns.append(tuple(i in n for i in range(length)));ys.append(y)
            es.append(e+(0,)*pad);orders.append(o);rs.append(r)
        return tuple(torch.tensor(a) for a in (xs,cs,ns,ys,es,orders,rs))

    def loss_on(model, enc, train=False):
        x,c,n,y,e,o,r = batch(enc)
        if train:
            # Train-time lexical masking forces reliance on character representation.
            drop = (torch.rand_like(x,dtype=torch.float32)<.15)&(x>2)
            x = x.masked_fill(drop,1)
        i,ex,order,reject = model(x,c)
        el = F.cross_entropy(ex[n],e[n]) if n.any() else ex.sum()*0
        ol = F.cross_entropy(order[o!=-100],o[o!=-100]) if (o!=-100).any() else order.sum()*0
        return F.cross_entropy(i,y)+el+ol+F.cross_entropy(reject,r)

    def evaluate(model, rows, enc):
        model.eval();pred = []
        with torch.no_grad():
            for offset in range(0,len(enc),128):
                x,c,n,*_ = batch(enc[offset:offset+128])
                i,e,o,r = model(x,c)
                pred.extend(zip(i.argmax(-1).tolist(),(e.argmax(-1)*n).tolist(),
                                o.argmax(-1).tolist(),r.argmax(-1).tolist()))
        return score(rows,pred)

    os.umask(0o077); guard()
    torch.set_num_threads(1);torch.set_num_interop_threads(1);torch.manual_seed(args.seed)
    rng = random.Random(args.seed)
    data, files = load_corpus(args.corpus)
    extra = augment(data[0], 98230) if args.augment else []
    train_rows = data[0]+extra
    # Check disjointness only; do not alter augmentation using held-out examples.
    counts = validate([train_rows,data[1],data[2]])
    source = args.source
    previous = json.loads((source/"report.json").read_text())
    for name,key in (("best.pt","checkpoint_sha256"),("vocab.json","vocab_sha256"),("augmentation.jsonl","augmentation_sha256")):
        if digest(source/name)!=previous[key]:raise ValueError("source integrity failure: "+name)
    if previous["benchmark_files"]!=files:raise ValueError("benchmark mismatch")
    if any(previous["config"][k]!=getattr(args,k) for k in ("width","layers","heads")):raise ValueError("architecture mismatch")
    vocab = json.loads((source/"vocab.json").read_text())
    archived = [json.loads(line) for line in (source/"augmentation.jsonl").read_text().splitlines()]
    if archived!=extra:raise ValueError("augmentation mismatch")
    print("Frozen benchmark verified; class counts:", json.dumps(counts), flush=True)
    print("Training rows:",len(train_rows),"new authored rows:",len(extra),flush=True)
    train = [encode(r,vocab) for r in train_rows]
    group_ids = [[i for i,e in enumerate(train) if e[3]==j] for j in range(len(OPS))]
    # Fixed, capped validation subset for model selection; full val report afterward.
    val_rng = random.Random(98231)
    vr = []
    for op in OPS:
        candidates = [r for r in data[1] if r["operation"]==op]
        vr.extend(val_rng.sample(candidates,min(160,len(candidates))))
    ve = [encode(r,vocab) for r in vr]
    root = ROOT/"beta098b31";root.mkdir(parents=True,exist_ok=True)
    out = Path(tempfile.mkdtemp(prefix=f"seed{args.seed}-",dir=root))
    (out/"vocab.json").write_text(json.dumps(vocab,sort_keys=True))
    with (out/"augmentation.jsonl").open("w") as f:
        for row in extra:
            f.write(json.dumps(row,sort_keys=True)+"\n")
    config = {"width":args.width,"layers":args.layers,"heads":args.heads,"seed":args.seed,
              "steps":args.steps,"augment":args.augment,"vocab_size":len(vocab)+3,
              "batch_size":4*len(OPS),"cpu_threads":1}
    (out/"config.json").write_text(json.dumps(config,indent=2))
    model = Net(len(vocab)+3)
    model.load_state_dict(torch.load(source/"best.pt",weights_only=True,map_location="cpu"))
    opt = torch.optim.AdamW(model.parameters(),lr=.0004)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=args.steps,eta_min=.00005)
    hard = [[] for _ in OPS]
    best = (-1.,-1.); start = time.monotonic(); history = []; chosen = None
    params = sum(p.numel() for p in model.parameters())
    print("Run:",out,"parameters:",params,flush=True)
    # Initial and periodic checkpoints selected only by validation.
    for step in range(args.steps+1):
        if step:
            model.train()
            if step%50==1:
                model.eval()
                with torch.no_grad():
                    for k,ids in enumerate(group_ids):
                        probe=rng.sample(ids,min(64,len(ids)))
                        xx,cc,*_=batch([train[j] for j in probe])
                        logits=model(xx,cc)[0]
                        rank=logits.softmax(-1)[:,k].argsort().tolist()
                        hard[k]=[probe[j] for j in rank[:max(1,len(rank)//4)]]
                model.train()
            subset = [train[rng.choice(pool)] for k,ids in enumerate(group_ids)
                      for pool in (ids,ids,hard[k] or ids,hard[k] or ids)]
            x,c,n,y,e,o,r=batch(subset)
            drop=(torch.rand_like(x,dtype=torch.float32)<.2)&(x>2)
            i,ex,order,reject=model(x.masked_fill(drop,1),c)
            losses=[F.cross_entropy(i,y),F.cross_entropy(ex[n],e[n]),
                    F.cross_entropy(order[o!=-100],o[o!=-100]),F.cross_entropy(reject,r)]
            # Normalize detached loss weights; project conflicting task gradients.
            weights=torch.stack([v.detach().clamp(.1,4) for v in losses])
            weights=weights/weights.mean()
            params_list=list(model.parameters())
            grads=[]
            for k,v in enumerate(losses):
                g=torch.autograd.grad(v*weights[k],params_list,retain_graph=k<3,allow_unused=True)
                grads.append(torch.cat([(z if z is not None else torch.zeros_like(p)).reshape(-1) for p,z in zip(params_list,g)]))
            projected=[]
            for k,g in enumerate(grads):
                h=g.clone();others=[j for j in range(4) if j!=k];rng.shuffle(others)
                for j in others:
                    ref=grads[j];dot=h.dot(ref)
                    if dot<0:h=h-dot/ref.dot(ref).clamp_min(1e-12)*ref
                projected.append(h)
            merged=torch.stack(projected).mean(0)
            opt.zero_grad();offset=0
            for p in params_list:
                p.grad=merged[offset:offset+p.numel()].reshape_as(p).clone();offset+=p.numel()
            loss=sum(losses)
            nn.utils.clip_grad_norm_(params_list,1.);opt.step();scheduler.step()
        if step%25==0:
            guard();print(f"step {step}/{args.steps} elapsed={time.monotonic()-start:.1f}s"+
                          (f" loss={loss.item():.4f}" if step else ""),flush=True)
        if step%200==0 or step==args.steps:
            guard();s = evaluate(model,vr,ve)
            key = (min(v["accuracy"] for v in s.values()),overview(s)["accuracy"])
            history.append(dict(step=step,validation_min=key[0],validation_macro=key[1]))
            if key>best:
                best=key;chosen=step
                # New run directory; no earlier experiment is overwritten.
                state = {k:v.detach().clone() for k,v in model.state_dict().items()}
                path = out/f"val-step-{step}.pt"
                torch.save(state,path)
                selected_path=path
            print("validation:",history[-1],flush=True)
    model.load_state_dict(torch.load(selected_path,weights_only=True,map_location="cpu"))
    torch.save(model.state_dict(),out/"best.pt")
    guard();val = evaluate(model,data[1],[encode(r,vocab) for r in data[1]])
    guard();test = evaluate(model,data[2],[encode(r,vocab) for r in data[2]])
    report = dict(version="GENESIS BETA 0.9.8B.3.1",parent_checkpoint_sha256=previous["checkpoint_sha256"],config=config,parameters=params,
                  best_step=chosen,history=history,validation=val,test=test,overall=overview(test),
                  benchmark_files=files,augmentation_sha256=digest(out/"augmentation.jsonl"),
                  checkpoint_sha256=digest(out/"best.pt"),vocab_sha256=digest(out/"vocab.json"),
                  gate_passed=gate(val) and gate(test),promotion_eligible=False,
                  seconds=time.monotonic()-start,peak_rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
                  limitations=["synthetic corpus, small Boolean evaluation counts, reused known test",
                  "authored augmentation and architecture changes are confounded; no causal comparison",
                  "deterministic digit-span tokenization; learned extraction, ordering, intent and rejection",
                  "no independent human paraphrase set, calibrated confidence, specialist execution or retention rerun",
                  "continued original BETA weights; no fresh independent certification; contrastive learning and new paraphrases deferred"])
    (out/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2),flush=True);print("Archive:",out,flush=True)
    print("PASS" if report["gate_passed"] else "FAIL","research gate; production promotion False",flush=True)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("corpus",type=Path,nargs="?")
    p.add_argument("--self-test",action="store_true")
    p.add_argument("--source",type=Path)
    p.add_argument("--seed",type=int,default=994)
    p.add_argument("--steps",type=int,default=800)
    p.add_argument("--width",type=int,choices=(64,128),default=64)
    p.add_argument("--layers",type=int,choices=(2,4),default=2)
    p.add_argument("--heads",type=int,choices=(4,8),default=4)
    p.add_argument("--augment",action=argparse.BooleanOptionalAction,default=True)
    a=p.parse_args()
    if a.self_test:
        self_test();return
    if not a.corpus or not a.source or not 1<=a.steps<=3000:
        p.error("corpus required; steps must be 1–3000")
    run(a)
if __name__=="__main__":
    main()

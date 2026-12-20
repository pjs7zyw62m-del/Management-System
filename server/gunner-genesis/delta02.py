"""GENESIS DELTA 0.2: hierarchical semantic research, isolated CPU training.

Fresh random model; original local corpus immutable; new family-disjoint synthetic
evaluation. Never modifies production, existing checkpoints, or permission systems.
"""
import argparse
import hashlib
import json
import os
import random
import re
import resource
import tempfile
import time
from collections import defaultdict
from pathlib import Path

from beta098b2 import (ROOT, OPS, REJECT, MAX_TOKENS, MAX_BYTES, build_vocab,
                      encode, load_corpus, guard, score, gate, overview)
from dataset098b2 import render, normalize, validate

GROUPS = (
    ("arithmetic", ("add", "subtract")),
    ("comparison", ("greater", "less", "equal")),
    ("number_properties", ("parity",)),
    ("boolean_logic", ("and", "or", "xor", "not", "nand", "nor", "implies")),
    ("rejection", ("unsupported", "ambiguous")),
)
GROUP_OF = {op: i for i, (_, ops) in enumerate(GROUPS) for op in ops}
# Each entry has training, validation and test families. No generated wrappers
# counted as extra families. All data are authored synthetic examples.
FORMS = {
"add": (
 ("increase the starting amount @ by an additional #", "return the combined count of @ with #", "merge two quantities @ plus #", "how large is the sum when @ receives # more", "work out the sum with first term @ and second term #", "the account has @ units and gains # units"),
 ("a quantity of @ grows by #; report the result", "put # additional units onto an initial @"),
 ("report the total after joining @ units to # units", "start at @ and move forward by #")),
"subtract": (
 ("starting with @ discard # units", "an account holds @ and loses #; report the remainder", "take off # from the starting amount @", "compute the residual after @ loses #", "how many remain when # out of @ are removed", "reduce the initial balance of @ by a withdrawal of #"),
 ("remove a quantity of # from the stock of @", "find the remainder when @ is decreased by #"),
 ("start at @ and move backward by #", "the stock begins at @; withdraw # and return the balance")),
"greater": (
 ("does the first value @ outnumber the second #", "test whether @ is strictly higher in value than #", "is # strictly exceeded by @", "check if @ has more units than #", "does @ rank ahead of # numerically", "report whether @ is strictly above the threshold #"),
 ("is the amount @ in excess of the amount #", "determine whether # is strictly smaller than @"),
 ("does @ have a strictly larger numerical value than #", "is the limit # crossed upward by @")),
"less": (
 ("does the first value @ trail the second # numerically", "test whether @ is strictly lower in value than #", "is # strictly greater in value than @", "check if @ has fewer units than #", "does @ rank behind # numerically", "report whether @ is strictly under the threshold #"),
 ("is the amount @ short of the amount #", "determine whether # is strictly larger than @"),
 ("does @ have a strictly smaller numerical value than #", "is @ strictly under the numerical limit #")),
"equal": (
 ("test whether @ and # represent one identical quantity", "do the two amounts @ and # coincide exactly", "is there zero numerical difference between @ and #", "are the counts @ and # identical", "check whether @ and # have equal magnitude", "do the values @ and # match exactly"),
 ("are the quantities @ and # interchangeable in value", "is @ the exact same integer as #"),
 ("do @ and # represent matching numerical amounts", "test whether the two numbers @ and # are identical")),
"parity": (
 ("does @ leave zero remainder on division by two", "is @ a multiple of two", "determine whether @ can be paired without leftovers", "return whether the integer @ has even parity", "does @ contain an even count of units", "classify @ as even or not even"),
 ("can the units of @ be grouped into pairs exactly", "is the remainder of @ divided by two zero"),
 ("test whether @ divides evenly into two groups", "check whether the integer @ has an even count")),
"and": (
 ("return true only when both inputs @ and # hold", "are the two bits @ and # both set", "evaluate the statement that @ and # are jointly true", "use conjunction on the truth bits @ and #", "require both propositions @ and # to hold", "test simultaneous truth of inputs @ and #"),
 ("should the output be true when both @ and # are true", "evaluate joint truth of propositions @ and #"),
 ("assert that both of the two bits @ and # hold", "do the inputs @ and # satisfy a joint truth condition")),
"or": (
 ("return true when either input @ or # holds or both hold", "is at least one bit among @ and # set", "evaluate inclusive truth of @ or #", "use disjunction on the truth bits @ and #", "require one or both propositions @ and # to hold", "test whether @ and # include any true input"),
 ("accept if one or both of the bits @ and # hold", "evaluate the inclusive choice of propositions @ and #"),
 ("is any input true among the two bits @ and #", "test whether at least one of the propositions @ or # holds")),
"xor": (
 ("return true only if precisely one of @ and # holds", "is one bit set but not the other for @ and #", "evaluate exclusive disjunction on truth bits @ and #", "check whether @ differs in truth from #", "require one and only one proposition among @ and #", "test for differing bits @ and #"),
 ("accept if exactly one of the bits @ and # is set", "evaluate the exclusive choice of propositions @ and #"),
 ("do the two bits @ and # have opposite truth", "test whether one but not both of propositions @ and # holds")),
"not": (
 ("switch the bit @ to its opposite truth", "return the inverse truth value for @", "apply Boolean negation to input @", "evaluate the opposite of proposition @", "change true to false or false to true for bit @", "complement the single truth bit @"),
 ("flip the Boolean state of input @", "return the truth of the negated proposition @"),
 ("give the opposite Boolean state of @", "test the logical complement of the single bit @")),
"nand": (
 ("return false only if both @ and # hold", "negate the joint truth of inputs @ and #", "test whether it is false that both bits @ and # are set", "evaluate the complement of conjunction on @ and #", "require that not both propositions @ and # hold", "accept unless both truth bits @ and # are true"),
 ("invert the result of requiring both bits @ and #", "evaluate the opposite of joint truth of @ and #"),
 ("is at least one of the two truth bits @ and # false", "test whether the conjunction of @ and # fails")),
"nor": (
 ("return true only if both @ and # are false", "negate the inclusive choice of inputs @ and #", "test whether no bit among @ and # is set", "evaluate the complement of disjunction on @ and #", "require that neither proposition @ nor # holds", "accept only when zero truth bits among @ and # are true"),
 ("invert the result of accepting either of the bits @ and #", "evaluate the opposite of inclusive truth of @ and #"),
 ("are both of the truth bits @ and # unset", "test whether the disjunction of @ and # fails")),
"implies": (
 ("evaluate the conditional whose premise is @ and conclusion is #", "test whether @ entails # in Boolean logic", "evaluate the implication with antecedent @ and consequent #", "return false only when @ is true and # is false", "does the condition @ logically imply the consequence #", "test material conditional from input @ to output #"),
 ("evaluate a Boolean rule from premise @ to consequence #", "test the truth of the conditional from @ to #"),
 ("does proposition @ imply proposition # under material implication", "evaluate the truth of if premise @ then conclusion #")),
"unsupported": (
 ("write a brief email about project @", "recommend a movie for age @", "explain the history of district @", "make an image of building @", "summarize document @", "find music from year @", "debug the source file numbered @", "multiply the values @ and #", "divide @ by #"),
 ("draft a welcome message for member @", "find the square root of @", "recommend a book for age @"),
 ("design a homepage for department @", "find the product of @ and #", "translate the label numbered @")),
"ambiguous": (
 ("apply some unspecified calculation to @ and #", "work out a result using only @", "evaluate the missing expression for @", "compute a comparison without saying which between @ and #", "subtract something unspecified from @", "use either addition or subtraction on @ and #", "perform a logical operation not named on @ and #"),
 ("tell me which result but leave the operation unspecified for @ and #", "add a missing quantity to @"),
 ("choose whatever calculation seems appropriate for @ and #", "evaluate an unnamed Boolean connective on @ and #")),
}

def sha(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for b in iter(lambda: f.read(1024*1024), b""):
            h.update(b)
    return h.hexdigest()

def inventory():
    return {str(p.relative_to(ROOT)): sha(p) for p in sorted(ROOT.rglob("*.pt"))
            if p.is_file() and not p.is_symlink()}

def canonical(s):
    # Abstract away operand values and punctuation for family separation.
    return " ".join(re.findall(r"[a-z]+|NUM", re.sub(r"\d+|[@#]", "NUM", s.lower())))

def make_data(base):
    used = {canonical(r["template"]) for split in base for r in split}
    occupied = {normalize(r["prompt"]) for split in base for r in split}
    sets = [[], [], []]
    for split in range(3):
        rng = random.Random(220026 + split)
        for op in OPS:
            for form in FORMS[op][split]:
                key = canonical(form)
                if key in used:
                    raise ValueError("family overlap: " + form)
                used.add(key)
                boolean = op in GROUPS[3][1]
                pairs = ([(a,b) for a in (0,1) for b in (0,1)] if boolean else
                         [(rng.randrange(100, 100000),rng.randrange(100, 100000))
                          for _ in range(64 if split==0 else 48)])
                for a,b in pairs:
                    prompt, spans = render(form,a,b)
                    if normalize(prompt) in occupied:
                        continue
                    occupied.add(normalize(prompt))
                    roles = {} if op in REJECT else {
                        ("a" if c=="@" else "b"):[s,e] for c,s,e in spans}
                    vals = {k:int(prompt[s:e]) for k,(s,e) in roles.items()}
                    sets[split].append(dict(prompt=prompt, operation=op, concept=GROUPS[GROUP_OF[op]][0],
                                            template=form, operands=vals, spans=roles, split=split))
    validate(sets)
    validate([base[i]+sets[i] for i in range(3)])
    return sets

def self_test():
    from dataset098b2 import generate
    base = [generate(i,150) for i in range(3)]
    sets = make_data(base)
    for rows in sets:
        for r in rows:
            x=encode(r,{})
            assert len(x[0])<=MAX_TOKENS
            assert GROUP_OF[r["operation"]] in range(len(GROUPS))
    for split in sets:
        assert set(r["operation"] for r in split)==set(OPS)
    assert make_data(base)==sets
    print("PASS: new families, disjoint prompts, operand spans and deterministic generation",flush=True)

def run(a):
    import torch
    from torch import nn
    import torch.nn.functional as F

    guard()
    os.umask(0o077)
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    torch.manual_seed(a.seed)
    rng = random.Random(a.seed)
    previous = inventory()
    base, files = load_corpus(a.corpus)
    fresh = make_data(base)
    train_rows = base[0]+fresh[0]
    vocab = build_vocab(train_rows)
    train = [encode(r,vocab) for r in train_rows]
    families = [defaultdict(list) for _ in OPS]
    for k,r in enumerate(train_rows):
        families[OPS.index(r["operation"])][r["template"]].append(k)
    family_lists=[list(f.values()) for f in families]
    group_ids=torch.tensor([GROUP_OF[op] for op in OPS])
    subsets=[[OPS.index(op) for op in ops] for _,ops in GROUPS]

    class Net(nn.Module):
        def __init__(self):
            super().__init__()
            w=128
            self.word=nn.Embedding(len(vocab)+3,w,padding_idx=0)
            self.byte=nn.Embedding(257,12,padding_idx=0)
            self.chars=nn.Linear(MAX_BYTES*12,w)
            self.pos=nn.Embedding(MAX_TOKENS,w)
            self.encoder=nn.TransformerEncoder(nn.TransformerEncoderLayer(
                w,8,dim_feedforward=2*w,dropout=.1,batch_first=True,norm_first=True),
                4,enable_nested_tensor=False)
            self.norm=nn.LayerNorm(w)
            self.concept=nn.Linear(w,len(GROUPS))
            self.op=nn.Linear(w,len(OPS))
            self.extract=nn.Linear(w,2)
            self.order=nn.Linear(w,2)
            self.reject=nn.Linear(w,2)

        def forward(self,x,c):
            valid=x.ne(0)
            h=self.word(x)+self.chars(self.byte(c).flatten(-2))+self.pos(torch.arange(x.shape[1]))
            h=self.norm(self.encoder(h,src_key_padding_mask=~valid))
            pooled=h.masked_fill(~valid.unsqueeze(-1),0).sum(1)/valid.sum(1,keepdim=True)
            g=self.concept(pooled); o=self.op(pooled)
            # Factor P(operation|input) = P(concept|input) P(operation|concept,input).
            gl=F.log_softmax(g,-1)
            parts=[None]*len(OPS)
            for i,ids in enumerate(subsets):
                local=F.log_softmax(o[:,ids],-1)+gl[:,i:i+1]
                for j,k in enumerate(ids):
                    parts[k]=local[:,j]
            return torch.stack(parts,-1),g,self.extract(h),self.order(pooled),self.reject(pooled)

    def batch(enc):
        size=max(len(e[0]) for e in enc)
        xs,cs,ns,ys,es,os_,rs=[],[],[],[],[],[],[]
        for x,c,n,y,e,o,r in enc:
            pad=size-len(x)
            xs.append(x+(0,)*pad);cs.append(c+((0,)*MAX_BYTES,)*pad)
            ns.append(tuple(i in n for i in range(size)));ys.append(y)
            es.append(e+(0,)*pad);os_.append(o);rs.append(r)
        return tuple(torch.tensor(t) for t in (xs,cs,ns,ys,es,os_,rs))

    def train_loss(model,enc):
        x,c,n,y,e,o,r=batch(enc)
        x=x.masked_fill((torch.rand_like(x,dtype=torch.float32)<.12)&(x>2),1)
        lp,g,ex,order,reject=model(x,c)
        el=F.cross_entropy(ex[n],e[n]) if n.any() else ex.sum()*0
        ol=F.cross_entropy(order[o!=-100],o[o!=-100]) if (o!=-100).any() else order.sum()*0
        # Hard negative penalty compares the most confusing rival to correct class.
        rivals=lp.masked_fill(F.one_hot(y,len(OPS)).bool(),float("-inf")).max(-1).values
        margin=F.relu(.5+rivals-lp.gather(1,y[:,None]).squeeze(1)).mean()
        return F.nll_loss(lp,y)+.3*F.cross_entropy(g,group_ids[y])+el+ol+F.cross_entropy(reject,r)+.2*margin

    def evaluate(model,rows,enc):
        model.eval();pred=[];group_correct=defaultdict(lambda:[0,0])
        with torch.no_grad():
            for offset in range(0,len(enc),96):
                x,c,n,y,*_=batch(enc[offset:offset+96])
                lp,g,e,o,r=model(x,c)
                pred.extend(zip(lp.argmax(-1).tolist(),(e.argmax(-1)*n).tolist(),
                                o.argmax(-1).tolist(),r.argmax(-1).tolist()))
                for actual,predicted in zip(group_ids[y].tolist(),g.argmax(-1).tolist()):
                    s=group_correct[actual];s[0]+=int(actual==predicted);s[1]+=1
        return score(rows,pred),{GROUPS[i][0]:{"count":n,"accuracy":c/n}
                                 for i,(c,n) in group_correct.items()}

    root=ROOT/"delta02";root.mkdir(parents=True,exist_ok=True)
    out=Path(tempfile.mkdtemp(prefix=f"seed{a.seed}-",dir=root))
    def write(name,obj):
        with (out/name).open("x") as f:
            json.dump(obj,f,indent=2)
    write("previous-checkpoints.json",previous)
    write("vocab.json",vocab)
    fresh_hashes={}
    for name,rows in zip(("train","validation","test"),fresh):
        p=out/f"fresh-{name}.jsonl"
        with p.open("x") as f:
            for r in rows:
                f.write(json.dumps(r,sort_keys=True)+"\n")
        fresh_hashes[name]={"count":len(rows),"sha256":sha(p)}
    print("Archive:",out,flush=True)
    print("Fresh dataset:",fresh_hashes,flush=True)
    vr=fresh[1];ve=[encode(r,vocab) for r in vr]
    net=Net();opt=torch.optim.AdamW(net.parameters(),lr=.001)
    params=sum(p.numel() for p in net.parameters())
    start=time.monotonic();best=(-1.,-1.);history=[]
    for step in range(a.steps+1):
        if step:
            net.train()
            ids=[rng.choice(rng.choice(fs)) for fs in family_lists for _ in range(3)]
            rng.shuffle(ids)
            loss=train_loss(net,[train[i] for i in ids])
            opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(net.parameters(),1.)
            opt.step()
        if step%50==0:
            guard();print(f"Step {step}/{a.steps} | {time.monotonic()-start:.1f}s"+(f" | loss {loss.item():.4f}" if step else ""),flush=True)
        if step%200==0 or step==a.steps:
            v,gv=evaluate(net,vr,ve)
            key=(min(r["accuracy"] for r in v.values()),overview(v)["accuracy"])
            history.append(dict(step=step,minimum=key[0],macro=key[1]))
            if key>best:
                best=key;best_step=step;selected=out/f"val-step-{step}.pt"
                torch.save(net.state_dict(),selected)
            print("Validation:",history[-1],flush=True)
    net.load_state_dict(torch.load(selected,map_location="cpu",weights_only=True))
    torch.save(net.state_dict(),out/"best.pt")
    guard();v,vg=evaluate(net,vr,ve)
    guard();t,tg=evaluate(net,fresh[2],[encode(r,vocab) for r in fresh[2]])
    guard();old,og=evaluate(net,base[2],[encode(r,vocab) for r in base[2]])
    current=inventory()
    protected=all(current.get(p)==h for p,h in previous.items())
    report=dict(version="GENESIS DELTA 0.2",seed=a.seed,steps=a.steps,parameters=params,
                best_step=best_step,history=history,validation=v,validation_concepts=vg,test=t,
                test_concepts=tg,overall=overview(t),legacy_test=old,legacy_overall=overview(old),
                source_files=files,fresh_files=fresh_hashes,checkpoint_sha256=sha(out/"best.pt"),
                previous_checkpoints=len(previous),previous_checkpoint_integrity=protected,
                research_gate=protected and gate(v) and gate(t) and gate(old)
                and all(s["accuracy"]>=.95 for s in [*vg.values(),*tg.values(),*og.values()]),
                promotion_eligible=False,seconds=time.monotonic()-start,
                peak_rss_mib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,
                limitations=["synthetic authored families, not independent human-authored test",
                             "fixed fresh test shared across seeds; do not tune on it",
                             "Boolean truth tables repeat; no execution or general reasoning certification",
                             "fresh model; earlier specialists untouched but not evaluated for retention",
                             "numerical extraction uses deterministic digit tokenization"])
    write("report.json",report)
    for op,row in t.items():
        print(f"{op:12} fresh exact {100*row['accuracy']:6.2f}% | legacy {100*old[op]['accuracy']:6.2f}%")
    print("Overall:",json.dumps(report["overall"]),flush=True)
    print("Checkpoint integrity:",protected,"Research gate:",report["research_gate"],
          "Production promotion: False",flush=True)
    print("Archive:",out,flush=True)
    if not protected:
        raise RuntimeError("Previous checkpoint integrity mismatch")

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("corpus",type=Path,nargs="?")
    p.add_argument("--self-test",action="store_true")
    p.add_argument("--seed",type=int,default=1001)
    p.add_argument("--steps",type=int,default=1200)
    a=p.parse_args()
    if a.self_test:
        self_test();return
    if not a.corpus or not 1<=a.steps<=3000:
        p.error("corpus required; steps must be 1–3000")
    run(a)

if __name__=="__main__":
    main()

"""DELTA 0.3 — contrastive semantic generalization laboratory.

Original random weights. Prior train rows only; new family-disjoint synthetic
validation/test suites; old suites for final diagnostics. No production access.
"""
import argparse
import json
import os
import random
import resource
import tempfile
import time
from collections import defaultdict, Counter
from pathlib import Path

from beta098b2 import (ROOT, OPS, REJECT, MAX_TOKENS, MAX_BYTES, build_vocab,
                       encode, load_corpus, guard, score, gate, overview)
from dataset098b2 import render, normalize, validate
from delta02 import GROUPS, GROUP_OF, canonical, make_data as make_delta02, inventory, sha

# Matched contrast families teach distinctions (increase/decrease, higher/lower,
# all/any/exactly-one/not-all/none), independent of numeric values.
# Each tuple: authored train / validation / sealed test core forms.
FORMS = {
"add": (
 ("the balance @ is increased by #; find the balance",
  "starting at @ move # units upward", "add the second amount # to the first amount @",
  "a box contains @ items; # more arrive; how many now",
  "report the result of adding # onto @", "join groups of @ and # and report their total",
  "what is the new amount if @ gains #", "calculate the total of @ together with #"),
 ("a balance of @ receives a deposit of #; how much now",
  "report the count after # additional objects arrive alongside @ existing ones", "evaluate the sum whose terms are @ and #",
  "a quantity starts at @ and rises by #; return its new value"),
 ("a warehouse receives # more units in addition to its existing @ units; report the final count",
  "find the sum by augmenting @ with #", "the inventory was @ before # arrived; state the updated total",
  "how much results from accumulating @ and #")),
"subtract": (
 ("the balance @ is decreased by #; find the balance",
  "starting at @ move # units downward", "subtract the second amount # from the first amount @",
  "a box contains @ items; # leave; how many now",
  "report the result of subtracting # from @", "remove # out of a group of @ and report what remains",
  "what is the new amount if @ loses #", "calculate the difference of @ minus #"),
 ("a balance of @ has a withdrawal of #; how much now",
  "how many remain if # are taken from @", "evaluate the difference with minuend @ and subtrahend #",
  "a quantity starts at @ and falls by #; return its new value"),
 ("a warehouse ships # units out of its existing @ units; report the final count",
  "find the difference by diminishing @ by #", "the inventory was @ before # departed; state the updated count",
  "how much remains after removing # from the original @")),
"greater": (
 ("is the first quantity @ higher than the second quantity #",
  "does @ have a strictly greater magnitude than #",
  "check whether @ is larger than the reference #",
  "is # numerically surpassed by @", "does count @ exceed count #",
  "report whether @ is numerically superior to #",
  "is the measured value @ more than the limit #",
  "strictly compare whether @ outranks # by value"),
 ("is # surpassed in magnitude by @",
  "is the amount @ higher in value than the amount #",
  "determine whether the measurement @ exceeds #",
  "does @ lie on the high side of # exclusively"),
 ("check whether @ has a larger count than #",
  "is @ strictly bigger in magnitude than #",
  "test whether # is strictly exceeded in value by @",
  "would @ sit strictly to the right of # on a number line")),
"less": (
 ("is the first quantity @ lower than the second quantity #",
  "does @ have a strictly lesser magnitude than #",
  "check whether @ is smaller than the reference #",
  "is @ numerically behind #", "does count @ fall short of count #",
  "report whether @ is numerically inferior to #",
  "is the measured value @ fewer than the limit #",
  "strictly compare whether @ trails # by value"),
 ("does @ rank below the reference value #",
  "is the amount @ lower in value than the amount #",
  "determine whether the measurement @ falls short of #",
  "does @ lie on the low side of # exclusively"),
 ("check whether @ has a smaller count than #",
  "is @ strictly smaller in magnitude than #",
  "test whether @ lies strictly below the amount #",
  "would @ sit strictly to the left of # on a number line")),
"equal": (
 ("is the first quantity @ identical in value to the second quantity #",
  "does @ have the same magnitude as #", "check whether @ matches the reference # exactly",
  "is @ numerically the same as #", "does count @ match count #",
  "report whether @ and # have identical values",
  "is the measured value @ exactly the limit #",
  "compare @ with # to see whether their difference is zero"),
 ("can @ replace # without changing its numerical value",
  "are the amounts @ and # identical in magnitude", "determine whether the measurement @ matches # exactly",
  "do @ and # occupy the same numerical position"),
 ("check whether @ has the same count as #",
  "is @ exactly equivalent in magnitude to #", "test whether # and @ are equal integers",
  "would @ sit at precisely the same point as # on a number line")),
"parity": (
 ("can @ be divided by two without leaving a remainder",
  "check whether grouping @ items into pairs leaves nothing over",
  "return true when the integer @ is even",
  "is the count @ evenly divisible by two",
  "would pairing @ objects leave no singleton",
  "does @ have an even number of units", "test if @ is a multiple of 2",
  "determine whether division of @ by two is exact"),
 ("would @ items form complete pairs with none left over", "tell me if @ has even rather than odd parity",
  "is @ an integer divisible by two exactly", "test whether twice an integer could equal @"),
 ("can @ objects be sorted into pairs without an unmatched object",
  "is the number @ a member of the even integers", "check if two divides the integer @ with no remainder",
  "does halving @ give a whole integer")),
"and": (
 ("for bits @ and # return true precisely when both are true",
  "the inputs @ and # must both hold; evaluate the result",
  "evaluate the AND gate with inputs @ and #", "test all of the truth values @ and #",
  "output one when all bits @ and # are set",
  "evaluate whether @ as well as # is true", "check the joint requirement that @ and # are true",
  "two conditions @ and # are required together; test them"),
 ("give the logical product of the two truth bits @ and #", "require simultaneous truth of @ and #",
  "does every input in the pair @ and # hold", "output true exactly when the two propositions @ and # both hold"),
 ("a switch closes only if the two Boolean signals @ and # are high; evaluate it",
  "return true when neither of the truth values @ and # is false",
  "check the Boolean requirement that all of @ and # hold",
  "test whether each of the two propositions @ and # is true")),
"or": (
 ("for bits @ and # return true when at least one is true",
  "the inputs @ and # need one or both to hold; evaluate the result",
  "evaluate the OR gate with inputs @ and #", "test any of the truth values @ and #",
  "output one when one or more bits @ and # are set",
  "evaluate whether @ or # or both are true", "check the inclusive requirement that @ or # is true",
  "two conditions @ and # are alternatives; either or both suffice"),
 ("give the inclusive logical sum of the two truth bits @ and #", "require at least one true value from @ and #",
  "does any input in the pair @ and # hold", "output true when one or both propositions @ and # hold"),
 ("a switch closes if any Boolean signal @ or # is high; evaluate it",
  "return true when the truth values @ and # are not both false",
  "check whether at least one of the two inputs @ and # is true",
  "test whether one or more of propositions @ and # is true")),
"xor": (
 ("for bits @ and # return true precisely when only one is true",
  "the inputs @ and # must differ in truth; evaluate the result",
  "evaluate the XOR gate with inputs @ and #", "test exactly one true value among @ and #",
  "output one when exactly one of the bits @ and # is set",
  "evaluate whether @ or # is true but not both", "check the exclusive requirement that @ or # alone holds",
  "two conditions @ and # are alternatives; exactly one must hold"),
 ("give the exclusive logical sum of the two truth bits @ and #", "require precisely one true value from @ and #",
  "does just one input in the pair @ and # hold", "output true if the propositions @ and # have distinct truth states"),
 ("a switch closes if precisely one Boolean signal @ or # is high; evaluate it",
  "return true when the truth values @ and # are unequal",
  "check whether the pair @ and # has exactly one true input",
  "test whether the two propositions @ and # hold oppositely")),
"not": (
 ("for bit @ return its inverted truth", "the input @ must be negated; evaluate the result",
  "evaluate the NOT gate with input @", "test the inverse truth of the single value @",
  "output zero for true and one for false given bit @", "evaluate the denial of proposition @",
  "check the complement of the truth state @", "given the Boolean state @ return its negation"),
 ("give the complement of the single truth bit @", "return false if @ is true and true otherwise",
  "invert the one input @", "output the opposite logical result for proposition @"),
 ("a switch inverts the Boolean signal @; evaluate it",
  "return true only when the sole truth value @ is false",
  "check what happens when the truth of @ is reversed",
  "test the denial of the single logical proposition @")),
"nand": (
 ("for bits @ and # return true unless both are true",
  "the inputs @ and # must not both hold; evaluate the result",
  "evaluate the NAND gate with inputs @ and #", "test whether not all of the truth values @ and # hold",
  "output zero when all bits @ and # are set",
  "evaluate whether @ and # are not jointly true", "check the negation of the requirement that @ and # both hold",
  "two conditions @ and # are forbidden from both holding; test them"),
 ("give the inverted logical product of truth bits @ and #", "require at least one false value from @ and #",
  "does at least one input in the pair @ and # fail", "output false exactly when the two propositions @ and # both hold"),
 ("a switch closes unless both Boolean signals @ and # are high; evaluate it",
  "return true when at least one of the truth values @ and # is false",
  "check the Boolean requirement that the inputs @ and # cannot both hold",
  "test whether not every one of propositions @ and # is true")),
"nor": (
 ("for bits @ and # return true precisely when neither is true",
  "the inputs @ and # must both fail to hold; evaluate the result",
  "evaluate the NOR gate with inputs @ and #", "test none of the truth values @ and #",
  "output one when no bits @ and # are set",
  "evaluate whether neither @ nor # is true", "check the negation of the requirement that @ or # holds",
  "two conditions @ and # are forbidden from either holding; test them"),
 ("give the inverted inclusive logical sum of truth bits @ and #", "require no true values among @ and #",
  "does no input in the pair @ and # hold", "output true exactly when both propositions @ and # are false"),
 ("a switch closes only if both Boolean signals @ and # are low; evaluate it",
  "return true when the truth values @ and # are both false",
  "check whether there are zero true inputs in the pair @ and #",
  "test whether neither one of propositions @ and # is true")),
"implies": (
 ("evaluate whether if bit @ were true then bit # would be true",
  "the input @ is the premise and # the consequence; evaluate the conditional",
  "evaluate material implication of antecedent @ and consequent #",
  "test whether proposition @ logically entails proposition #",
  "output zero only if premise @ holds while consequence # fails",
  "evaluate the truth of condition @ implying result #",
  "check whether @ implies # under Boolean logic", "evaluate a conditional with hypothesis @ and conclusion #"),
 ("give the truth of a conditional rule with premise @ and conclusion #",
  "test entailment from first proposition @ to second proposition #",
  "consider antecedent @ and consequent #; evaluate material implication",
  "output false only when proposition @ is true but proposition # is false"),
 ("a Boolean rule states that truth of @ requires truth of #; evaluate that material conditional",
  "return true unless antecedent @ holds and consequent # fails",
  "check the material implication whose conclusion is # and whose premise is @",
  "test the conditional assertion if @ then #")),
"unsupported": (
 ("multiply @ by # and give the product", "compute @ divided by #",
  "find the cube of @", "find the remainder when @ is divided by #",
  "write an article about topic @", "design a poster for event @",
  "translate the paragraph labeled @", "give directions to location @",
  "sort three numbers @ and # and 17 in ascending order", "generate code for project @"),
 ("compute the square of @", "calculate the quotient of @ and #",
  "create a logo for business @", "summarize the book numbered @"),
 ("evaluate the factorial of @", "find the mean of @ and #",
  "write a news headline for story @", "build a website for team @")),
"ambiguous": (
 ("calculate something with the two numbers @ and #",
  "what is @ compared to # without specifying a comparison",
  "remove an unspecified amount from @", "an unnamed logic gate has inputs @ and #; evaluate it",
  "compute @ with a second operand that is missing", "choose either plus or minus for @ and #",
  "find the result of an unspecified mathematical operation on @",
  "determine the relation between @ and # without a requested predicate"),
 ("evaluate the unknown operation using @ and #", "find the sum of @ and an unspecified value",
  "which Boolean rule should apply to @ and #; evaluate without specifying one",
  "compare @ with # without stating the desired relation"),
 ("evaluate the expression for @ with no operation supplied",
  "the operands are @ and # but the operation is missing; give the result",
  "calculate the difference from @ with no second operand",
  "give a truth value for @ and # without choosing a connective")),
}

def build_data(base, prior):
    used = {canonical(r["template"]) for suite in (base, prior) for split in suite for r in split}
    occupied = {normalize(r["prompt"]) for suite in (base,prior) for split in suite for r in split}
    sets = [[], [], []]
    for split in range(3):
        rng = random.Random(303029+split)
        for op in OPS:
            for form in FORMS[op][split]:
                key = canonical(form)
                if key in used:
                    raise ValueError("overlapping core family: "+form)
                used.add(key)
                boolean = op in GROUPS[3][1]
                pairs = ([(a,b) for a in (0,1) for b in (0,1)] if boolean else
                         [(rng.randrange(1,100000),rng.randrange(1,100000)) for _ in range(40)])
                if op == "equal":
                    # Match actual numeric values on half of equality cases.
                    pairs=[(a,a) if j%2==0 else (a,b) for j,(a,b) in enumerate(pairs)]
                # All wrappers attach to the same family, not extra independent families.
                prefixes = (("", "please ", "case 17: ", "given the following request: "),
                            ("", "record 73: "), ("", "trial 91: "))[split]
                for a,b in pairs:
                    for prefix in prefixes:
                        prompt,spans=render(prefix+form,a,b)
                        if normalize(prompt) in occupied:
                            continue
                        occupied.add(normalize(prompt))
                        roles={} if op in REJECT else {
                            ("a" if c=="@" else "b"):[s,e] for c,s,e in spans}
                        vals={k:int(prompt[s:e]) for k,(s,e) in roles.items()}
                        sets[split].append(dict(prompt=prompt,operation=op,concept=GROUPS[GROUP_OF[op]][0],
                                                template=form,operands=vals,spans=roles,split=split))
    validate([base[i]+prior[i]+sets[i] for i in range(3)])
    return sets

def self_test():
    from dataset098b2 import generate
    base=[generate(i,150) for i in range(3)]
    prior=make_delta02(base)
    fresh=build_data(base,prior)
    assert fresh==build_data(base,prior)
    for rows in fresh:
        families_by_op=defaultdict(set)
        for r in rows:
            encode(r,{})
            families_by_op[r["operation"]].add(r["template"])
        assert all(len(families_by_op[op])>=4 for op in OPS)
    print("PASS: family separation, labels, operand roles, distractor spans, deterministic data",flush=True)

def run(a):
    import torch
    from torch import nn
    import torch.nn.functional as F
    guard()
    os.umask(0o077)
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    torch.manual_seed(a.seed)
    rng=random.Random(a.seed)
    before=inventory()
    base,source_files=load_corpus(a.corpus)
    prior=make_delta02(base)
    fresh=build_data(base,prior)
    train_rows=base[0]+prior[0]+fresh[0]
    vocab=build_vocab(train_rows)
    train=[encode(r,vocab) for r in train_rows]
    family_maps=[defaultdict(list) for _ in OPS]
    for i,r in enumerate(train_rows):
        family_maps[OPS.index(r["operation"])][r["template"]].append(i)
    families=[list(d.values()) for d in family_maps]
    group_ids=torch.tensor([GROUP_OF[op] for op in OPS])
    subsets=[[OPS.index(op) for op in ops] for _,ops in GROUPS]

    class Net(nn.Module):
        def __init__(self):
            super().__init__()
            w=96
            self.word=nn.Embedding(len(vocab)+3,w,padding_idx=0)
            self.byte=nn.Embedding(257,12,padding_idx=0)
            self.charconv=nn.Conv1d(12,32,3,padding=1)
            self.charproj=nn.Linear(32,w)
            self.pos=nn.Embedding(MAX_TOKENS,w)
            self.enc=nn.TransformerEncoder(nn.TransformerEncoderLayer(
                w,4,dim_feedforward=w*2,dropout=.15,batch_first=True,norm_first=True),
                2,enable_nested_tensor=False)
            self.norm=nn.LayerNorm(w)
            self.attn=nn.Linear(w,1)
            self.summary=nn.Sequential(nn.Linear(w*3,w),nn.GELU(),nn.LayerNorm(w))
            self.concept=nn.Linear(w,len(GROUPS))
            self.intent=nn.Linear(w,len(OPS))
            self.project=nn.Linear(w,64)
            self.extract=nn.Linear(w,2)
            self.order=nn.Linear(w,2)
            self.reject=nn.Linear(w,2)
        def forward(self,x,c):
            b,n=x.shape
            valid=x.ne(0)
            cc=self.byte(c).reshape(b*n,MAX_BYTES,12).transpose(1,2)
            ch=self.charproj(F.gelu(self.charconv(cc)).amax(-1)).reshape(b,n,-1)
            h=self.norm(self.enc(self.word(x)+ch+self.pos(torch.arange(n)),src_key_padding_mask=~valid))
            mean=h.masked_fill(~valid.unsqueeze(-1),0).sum(1)/valid.sum(1,keepdim=True)
            maxima=h.masked_fill(~valid.unsqueeze(-1),float("-inf")).amax(1)
            weights=self.attn(h).squeeze(-1).masked_fill(~valid,float("-inf")).softmax(-1)
            s=self.summary(torch.cat((mean,maxima,(h*weights[:,:,None]).sum(1)),dim=-1))
            g=self.concept(s);o=self.intent(s);gl=F.log_softmax(g,-1)
            parts=[None]*len(OPS)
            for i,ids in enumerate(subsets):
                local=F.log_softmax(o[:,ids],-1)+gl[:,i:i+1]
                for j,k in enumerate(ids):
                    parts[k]=local[:,j]
            return torch.stack(parts,-1),g,self.extract(h),self.order(s),self.reject(s),F.normalize(self.project(s),dim=-1)

    def batch(enc):
        size=max(len(e[0]) for e in enc)
        xs,cs,ns,ys,es,oo,rs=[],[],[],[],[],[],[]
        for x,c,n,y,e,o,r in enc:
            pad=size-len(x)
            xs.append(x+(0,)*pad);cs.append(c+((0,)*MAX_BYTES,)*pad)
            ns.append(tuple(i in n for i in range(size)));ys.append(y)
            es.append(e+(0,)*pad);oo.append(o);rs.append(r)
        return tuple(torch.tensor(t) for t in (xs,cs,ns,ys,es,oo,rs))

    def loss_on(net,ids):
        x,c,n,y,e,o,r=batch([train[i] for i in ids])
        # Word identity dropout; keep character morphology and order.
        x=x.masked_fill((torch.rand_like(x,dtype=torch.float32)<.20)&(x>2),1)
        lp,g,ex,order,reject,z=net(x,c)
        el=F.cross_entropy(ex[n],e[n]) if n.any() else ex.sum()*0
        ol=F.cross_entropy(order[o!=-100],o[o!=-100]) if (o!=-100).any() else order.sum()*0
        # Supervised contrastive positives from distinct prompt families of same class.
        mask=~torch.eye(len(ids),dtype=torch.bool)
        positive=(y[:,None]==y[None,:])&mask
        sim=(z@z.T)/.12
        logden=torch.logsumexp(sim.masked_fill(~mask,float("-inf")),dim=1,keepdim=True)
        contrast=-(sim-logden).masked_fill(~positive,0).sum(1)/positive.sum(1).clamp_min(1)
        rivals=lp.masked_fill(F.one_hot(y,len(OPS)).bool(),float("-inf")).max(-1).values
        margin=F.relu(.7+rivals-lp.gather(1,y[:,None]).squeeze(1)).mean()
        return (F.nll_loss(lp,y)+.35*F.cross_entropy(g,group_ids[y])+el+ol+F.cross_entropy(reject,r)
                +a.contrastive_weight*contrast.mean()+.2*margin)

    def evaluate(net,rows,enc,details=False):
        net.eval();pred=[];conf={op:Counter() for op in OPS};fam=defaultdict(lambda:[0,0])
        with torch.no_grad():
            for start in range(0,len(enc),96):
                x,c,n,y,*_=batch(enc[start:start+96])
                lp,g,e,o,r,z=net(x,c)
                pp=list(zip(lp.argmax(-1).tolist(),(e.argmax(-1)*n).tolist(),
                           o.argmax(-1).tolist(),r.argmax(-1).tolist()))
                pred.extend(pp)
                if details:
                    for row,p in zip(rows[start:start+96],pp):
                        actual=row["operation"];guess=OPS[p[0]]
                        conf[actual][guess]+=1
                        entry=fam[(actual,row["template"])];entry[0]+=int(actual==guess);entry[1]+=1
        metrics=score(rows,pred)
        analysis={"intent_confusion":{k:dict(v) for k,v in conf.items()},
                  "family_intent":[dict(operation=k[0],template=k[1],correct=v[0],count=v[1])
                                   for k,v in sorted(fam.items())]} if details else {}
        return metrics,analysis

    root=ROOT/"delta03";root.mkdir(parents=True,exist_ok=True)
    out=Path(tempfile.mkdtemp(prefix=f"seed{a.seed}-",dir=root))
    def write(name,obj):
        with (out/name).open("x") as f:json.dump(obj,f,indent=2)
    write("previous-checkpoints.json",before)
    write("vocab.json",vocab)
    write("config.json",dict(seed=a.seed,steps=a.steps,contrastive_weight=a.contrastive_weight,
                             width=96,layers=2,heads=4,cpu_threads=1,batch_size=60,
                             training_counts=dict(Counter(r["operation"] for r in train_rows)),
                             training_family_counts={op:len(families[i]) for i,op in enumerate(OPS)}))
    hashes={}
    for name,rows in zip(("train","validation","test"),fresh):
        p=out/f"fresh-{name}.jsonl"
        with p.open("x") as f:
            for r in rows:f.write(json.dumps(r,sort_keys=True)+"\n")
        hashes[name]=dict(count=len(rows),sha256=sha(p))
    print("Archive:",out,"Fresh datasets:",hashes,flush=True)
    vr=fresh[1];ve=[encode(r,vocab) for r in vr]
    net=Net();opt=torch.optim.AdamW(net.parameters(),lr=.0008,weight_decay=.02)
    params=sum(p.numel() for p in net.parameters())
    print("Parameters:",params,"Training examples:",len(train),flush=True)
    start=time.monotonic();best=(-1.,-1.);history=[]
    for step in range(a.steps+1):
        if step:
            net.train()
            # Four different core templates per intent: balanced contrastive examples.
            ids=[rng.choice(f) for fs in families for f in rng.sample(fs,4)]
            rng.shuffle(ids)
            loss=loss_on(net,ids)
            opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(net.parameters(),1.)
            opt.step()
        if step%50==0:
            guard();print(f"Step {step}/{a.steps} | {time.monotonic()-start:.1f}s"+
                          (f" | loss {loss.item():.4f}" if step else ""),flush=True)
        if step%200==0 or step==a.steps:
            v,_=evaluate(net,vr,ve)
            key=(min(r["accuracy"] for r in v.values()),overview(v)["accuracy"])
            history.append(dict(step=step,minimum=key[0],macro=key[1]))
            if key>best:
                best=key;best_step=step;selected=out/f"val-step-{step}.pt"
                torch.save(net.state_dict(),selected)
            print("Validation:",history[-1],flush=True)
    net.load_state_dict(torch.load(selected,map_location="cpu",weights_only=True))
    torch.save(net.state_dict(),out/"best.pt")
    suites={"validation":vr,"test":fresh[2],"delta02_test":prior[2],"legacy_test":base[2]}
    results={};diagnostics={}
    for name,rows in suites.items():
        guard()
        results[name],diagnostics[name]=evaluate(net,rows,[encode(r,vocab) for r in rows],True)
    after=inventory();protected=all(after.get(k)==v for k,v in before.items())
    report=dict(version="GENESIS DELTA 0.3",seed=a.seed,steps=a.steps,
                contrastive_weight=a.contrastive_weight,parameters=params,best_step=best_step,
                history=history,metrics=results,overall={k:overview(v) for k,v in results.items()},
                original_corpus=source_files,fresh_files=hashes,
                checkpoint_sha256=sha(out/"best.pt"),previous_checkpoint_integrity=protected,
                previous_checkpoints=len(before),research_gate=protected and all(gate(v) for v in results.values()),
                promotion_eligible=False,seconds=time.monotonic()-start,
                peak_rss_mib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,
                limitations=["synthetic authored forms, not blind independently authored natural language",
                             "old test data used previously for reporting, not training or checkpoint selection",
                             "small Boolean test family counts; shared truth tables",
                             "new random model; frozen prior specialist weights not re-evaluated",
                             "no causal claim without contrastive-weight-zero control and multiple seeds"])
    write("diagnostics.json",diagnostics);write("report.json",report)
    for op,row in results["test"].items():
        print(f"{op:12} exact {100*row['accuracy']:6.2f}% | intent {100*row['intent']:6.2f}%")
    print("Overall:",json.dumps(report["overall"],indent=2))
    print("Checkpoint integrity:",protected,"Research gate:",report["research_gate"],"Production promotion: False")
    print("Confusion report:",out/"diagnostics.json")
    print("Archive:",out,flush=True)
    if not protected:raise RuntimeError("Previous checkpoint integrity mismatch")

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("corpus",type=Path,nargs="?")
    p.add_argument("--self-test",action="store_true")
    p.add_argument("--seed",type=int,default=1002)
    p.add_argument("--steps",type=int,default=1600)
    p.add_argument("--contrastive-weight",type=float,default=.25)
    a=p.parse_args()
    if a.self_test:
        self_test();return
    if not a.corpus or not 1<=a.steps<=3000 or not 0<=a.contrastive_weight<=1:
        p.error("corpus required; steps 1–3000; contrastive weight 0–1")
    run(a)
if __name__=="__main__":
    main()

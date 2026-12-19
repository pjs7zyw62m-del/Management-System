import argparse,hashlib,json,os,random,tempfile,re
from pathlib import Path
import torch
from torch import nn
from language098b import OPS,FORMS
# Distinct wrappers and numeric ranges; lexical forms intentionally shared.
EXTRA=(("combine @ with #","calculate @ plus #"),("deduct # from @","reduce @ by #"),("is @ above #","is @ more than #"),("is @ below #","is @ fewer than #"),("does @ match #","is @ identical to #"),("determine whether @ is even","test evenness of @"),("conjunction of @ and #","both @ and #"),("disjunction of @ and #","either @ or #"),("exclusive disjunction of @ and #","xor between @ and #"),("invert @","boolean negation of @"),("nand between @ and #","negated conjunction of @ and #"),("nor between @ and #","negated disjunction of @ and #"),("if @ then #","implication from @ to #"),("tell me a joke about @","forecast weather for @"))
def tokens(s):return re.findall(r"[a-z]+|[0-9]|[^\w\s]",s.lower())
VOC={w:i+2 for i,w in enumerate(sorted(set(tokens(" ".join(f for group in FORMS+EXTRA for f in group)+" please calculate gunner could you tell me what is the answer to kindly determine now 0123456789 ? . ,"))))}
def make(split,count):
    rng=random.Random(98310+split);xx=[];yy=[];tt=[]
    for op in range(len(OPS)):
        for _ in range(count):
            a,b=[str(rng.randrange(100+split*300000,300000+split*300000)) for i in range(2)] if op<6 else [str(rng.randrange(2)) for i in range(2)]
            form=rng.choice(FORMS[op]+EXTRA[op]);prefix=rng.choice(("","please ","gunner ","calculate ")) if split==0 else ("could you " if split==1 else "kindly ")
            suffix="" if split==0 else ("?" if split==1 else " now.")
            ids=[];tags=[]
            for tok in tokens(prefix+form+suffix):
                if tok in ("@","#"):
                    value=a if tok=="@" else b
                    ids.extend(VOC[c] for c in value);tags.extend([0 if op==13 else 1 if tok=="@" else 2]*len(value))
                else:ids.append(VOC.get(tok,1));tags.append(0)
            assert len(ids)<=48
            xx.append(ids+[0]*(48-len(ids)));tt.append(tags+[-100]*(48-len(tags)));yy.append(op)
    return tuple(torch.tensor(z) for z in (xx,yy,tt))
class Parser(nn.Module):
    def __init__(self):
        super().__init__();self.emb=nn.Embedding(len(VOC)+2,64,padding_idx=0);self.pos=nn.Embedding(48,64);self.enc=nn.TransformerEncoder(nn.TransformerEncoderLayer(64,4,128,dropout=.1,batch_first=True,norm_first=True),4,norm=nn.LayerNorm(64),enable_nested_tensor=False);self.intent=nn.Linear(64,len(OPS));self.roles=nn.Linear(64,3)
    def forward(self,x):
        mask=x==0;h=self.enc(self.emb(x)+self.pos(torch.arange(x.shape[1],device=x.device)),src_key_padding_mask=mask);return self.intent(h.masked_fill(mask.unsqueeze(-1),0).sum(1)/(~mask).sum(1,keepdim=True)),self.roles(h)
def evaluate(m,data):
    m.eval();x,y,t=data;out={k:[0,0,0,0] for k in OPS}
    with torch.no_grad():
        for i in range(0,len(x),128):
            z=x[i:i+128];q=y[i:i+128];r=t[i:i+128];o,g=m(z);p=o.argmax(1);exact=((g.argmax(2)==r)|(r==-100)).all(1)
            for k,name in enumerate(OPS):
                mask=q==k;out[name][0]+=int(mask.sum());out[name][1]+=int(((p==q)&mask).sum());out[name][2]+=int(((p==q)&exact&mask).sum());out[name][3]+=int((exact&mask).sum())
    return {k:dict(count=n,routing_accuracy=c/n,accuracy=e/n,role_accuracy=r/n) for k,(n,c,e,r) in out.items()}
def main():
    p=argparse.ArgumentParser();p.add_argument("--seed",type=int,default=985);p.add_argument("--steps",type=int,default=1800);p.add_argument("--per-class",type=int,default=1000);a=p.parse_args()
    if not 300<=a.steps<=6000 or not 100<=a.per_class<=7200:raise ValueError("budget exceeded")
    os.umask(0o077);torch.set_num_threads(1);torch.manual_seed(a.seed)
    x,y,t=make(0,a.per_class);val=make(1,150);m=Parser();opt=torch.optim.AdamW(m.parameters(),lr=.001);best=(-1,-1)
    for step in range(1,a.steps+1):
        m.train();i=torch.randint(len(x),(48,));o,g=m(x[i]);li=nn.functional.cross_entropy(o,y[i]);lr=nn.functional.cross_entropy(g.flatten(0,1),t[i].flatten(),ignore_index=-100);loss=li+.25*lr if step<=a.steps//6 else li+lr;opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(m.parameters(),1);opt.step()
        if step%300==0 or step==a.steps:
            r=evaluate(m,val);v=[z["accuracy"] for z in r.values()];key=(min(v),sum(v))
            if key>best:best=key;state={k:z.clone() for k,z in m.state_dict().items()};selected=step
    m.load_state_dict(state);test=evaluate(m,make(2,300))
    root=Path.home()/".local/share/gunner-genesis/language098b1";root.mkdir(parents=True,exist_ok=True);out=Path(tempfile.mkdtemp(prefix=f"seed{a.seed}-",dir=root));torch.save(state,out/"best.pt");(out/"vocab.json").write_text(json.dumps(VOC,sort_keys=True))
    report=dict(version="0.9.8B.1",seed=a.seed,parameters=sum(z.numel() for z in m.parameters()),best_step=selected,training_examples=len(x),test=test,gate_passed=all(z["accuracy"]>=.95 and z["role_accuracy"]>=.98 for z in test.values()),checkpoint_sha256=hashlib.sha256((out/"best.pt").read_bytes()).hexdigest(),vocab_sha256=hashlib.sha256((out/"vocab.json").read_bytes()).hexdigest(),promotion_eligible=False,limitations=["five shared core templates per class; held-out wrappers and numeric ranges only","Boolean operands repeat","word and digit tokenizer, unknown words collapse to one token","two-phase loss schedule, not full six-stage curriculum","no independent paraphrase certification, ambiguity head, decoded execution or retention rerun"])
    (out/"report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
if __name__=="__main__":main()

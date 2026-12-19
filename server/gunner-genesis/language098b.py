import argparse,hashlib,json,os,random,tempfile
from pathlib import Path
import torch
from torch import nn
OPS=("add","subtract","greater","less","equal","parity","and","or","xor","not","nand","nor","implies","unsupported")
FORMS=(
("add @ and #","@ plus #","sum @ and #"),
("subtract # from @","@ minus #","take # away from @"),
("is @ greater than #","does @ exceed #","is @ larger than #"),
("is @ less than #","is @ smaller than #","does @ fall below #"),
("is @ equal to #","does @ equal #","are @ and # equal"),
("is @ even","check parity of @","even number @"),
("@ and #","logical and of @ and #","compute @ and #"),
("@ or #","logical or of @ and #","compute @ or #"),
("@ xor #","exclusive or of @ and #","compute @ xor #"),
("not @","negate @","logical not of @"),
("@ nand #","logical nand of @ and #","compute @ nand #"),
("@ nor #","logical nor of @ and #","compute @ nor #"),
("@ implies #","does @ imply #","logical implication from @ to #"),
("weather for @","write a story about @","translate @"))
def make(split,count):
    rng=random.Random(98200+split);xx=[];yy=[];tt=[]
    for op,forms in enumerate(FORMS):
        for _ in range(count):
            a,b=[str(rng.randrange(100,1000000)) for i in range(2)] if op<6 else [str(rng.randrange(2)) for i in range(2)]
            form=rng.choice(forms[:2] if split==0 else forms[2:])
            prefix=rng.choice(("","please ","gunner ")) if split==0 else rng.choice(("could you ","kindly ",""))
            s=prefix+form;ids=[];tags=[]
            for c in s:
                if c in "@#":
                    value=a if c=="@" else b
                    ids.extend(value.encode());tags.extend([0 if op==13 else 1 if c=="@" else 2]*len(value))
                else:ids.append(ord(c));tags.append(0)
            ids=ids[:96];tags=tags[:96];xx.append(ids+[256]*(96-len(ids)));tt.append(tags+[-100]*(96-len(tags)));yy.append(op)
    return tuple(torch.tensor(z) for z in (xx,yy,tt))
class Parser(nn.Module):
    def __init__(self):
        super().__init__();self.emb=nn.Embedding(257,24,padding_idx=256);self.rnn=nn.GRU(24,48,batch_first=True,bidirectional=True);self.tag=nn.Linear(96,3);self.op=nn.Linear(96,len(OPS))
    def forward(self,x):
        h=self.rnn(self.emb(x))[0];return self.op(h.masked_fill((x==256).unsqueeze(-1),-1e4).amax(1)),self.tag(h)
def evaluate(m,data):
    x,y,t=data;out={k:[0,0,0] for k in OPS}
    with torch.no_grad():
        for i in range(0,len(x),128):
            z=x[i:i+128];q=y[i:i+128];r=t[i:i+128];o,g=m(z);p=o.argmax(1);tags=g.argmax(2);exact=((tags==r)|(r==-100)).all(1)
            for k,name in enumerate(OPS):
                mask=q==k;out[name][0]+=int(mask.sum());out[name][1]+=int(((p==q)&mask).sum());out[name][2]+=int(((p==q)&exact&mask).sum())
    return {k:dict(count=n,routing_accuracy=c/n,accuracy=e/n) for k,(n,c,e) in out.items()}
def main():
    p=argparse.ArgumentParser();p.add_argument("--seed",type=int,default=982);p.add_argument("--steps",type=int,default=1200);a=p.parse_args()
    if not 100<=a.steps<=5000:raise ValueError("steps outside budget")
    os.umask(0o077);torch.set_num_threads(1);torch.manual_seed(a.seed)
    x,y,t=make(0,800);val=make(1,100);m=Parser();opt=torch.optim.AdamW(m.parameters(),lr=.002);best=(-1,-1)
    for step in range(1,a.steps+1):
        i=torch.randint(len(x),(32,));o,g=m(x[i]);loss=nn.functional.cross_entropy(o,y[i])+nn.functional.cross_entropy(g.flatten(0,1),t[i].flatten(),ignore_index=-100);opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(m.parameters(),1);opt.step()
        if step%100==0 or step==a.steps:
            r=evaluate(m,val);v=[z["accuracy"] for z in r.values()];key=(min(v),sum(v))
            if key>best:best=key;state={k:z.clone() for k,z in m.state_dict().items()};selected=step
    m.load_state_dict(state);test=evaluate(m,make(2,200))
    root=Path.home()/".local/share/gunner-genesis/language098b";root.mkdir(parents=True,exist_ok=True);out=Path(tempfile.mkdtemp(prefix=f"seed{a.seed}-",dir=root));torch.save(state,out/"best.pt")
    report=dict(version="0.9.8B",seed=a.seed,parameters=sum(z.numel() for z in m.parameters()),best_step=selected,test=test,gate_passed=all(z["accuracy"]>=.95 for z in test.values()),checkpoint_sha256=hashlib.sha256((out/"best.pt").read_bytes()).hexdigest(),promotion_eligible=False,limitations=["synthetic template pilot","validation and test share paraphrase templates and may repeat prompts","exact token-role tagging rather than decoded execution","no ambiguity or negation scope benchmark","no specialist integration or calibration"])
    (out/"report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
if __name__=="__main__":main()

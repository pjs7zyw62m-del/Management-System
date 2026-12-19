"""Offline coordinator pilot; no production integration."""
import argparse, hashlib, json, os, random, tempfile
from pathlib import Path
import torch
from torch import nn
from arithmetic096 import Brain, data
TASKS=("add","subtract","compare","parity","xor","unsupported")
TRAIN=(("add {} and {}","{} plus {}","sum {} and {}"),("subtract {} from {}","{} minus {}","difference {} and {}"),("is {} greater than {}","compare {} and {}"),("is {} even","parity of {}"),("xor {} and {}","{} exclusive or {}"),("weather in {}","write a story about {}"))
TEST=(("please add {} to {}","calculate {} plus {}"),("please subtract {} from {}","calculate {} minus {}"),("which is greater {} or {}","compare the numbers {} and {}"),("check whether {} is even","find parity of {}"),("calculate xor of {} and {}","exclusive or of {} and {}"),("tell me the weather in {}","write a poem about {}"))
def encode(s):
    ids=list(s.lower().encode())[:96]
    return ids+[256]*(96-len(ids))
def examples(templates,seed,count):
    rng=random.Random(seed);x=[];y=[]
    for k,forms in enumerate(templates):
        for _ in range(count):
            s=rng.choice(forms).format(rng.randrange(100,9999),rng.randrange(100,9999))
            x.append(encode(s));y.append(k)
    return torch.tensor(x),torch.tensor(y)
class Router(nn.Module):
    def __init__(self):
        super().__init__();self.emb=nn.Embedding(257,32,padding_idx=256);self.conv=nn.Conv1d(32,64,5,padding=2);self.out=nn.Linear(64,6)
    def forward(self,x):
        return self.out(self.conv(self.emb(x).transpose(1,2)).relu().amax(2))
def main():
    os.umask(0o077);p=argparse.ArgumentParser();p.add_argument("checkpoint");p.add_argument("sha256");a=p.parse_args()
    torch.set_num_threads(1);torch.manual_seed(97)
    path=Path(a.checkpoint)
    if hashlib.sha256(path.read_bytes()).hexdigest()!=a.sha256:raise ValueError("checkpoint hash mismatch")
    brain=Brain();brain.load_state_dict(torch.load(path,map_location="cpu",weights_only=True));brain.eval();brain.requires_grad_(False)
    router=Router();opt=torch.optim.AdamW(router.parameters(),lr=.003)
    x,y=examples(TRAIN,9701,400)
    for _ in range(600):
        idx=torch.randint(len(x),(64,));loss=nn.functional.cross_entropy(router(x[idx]),y[idx]);opt.zero_grad();loss.backward();opt.step()
    tx,ty=examples(TEST,9702,200)
    with torch.no_grad():
        prob=router(tx).softmax(-1);conf,pred=prob.max(-1)
        routing={name:float((pred[ty==k]==k).float().mean()) for k,name in enumerate(TASKS)}
        # Structured operands are supplied by the test harness, not extracted from text.
        mixed={}
        for n in range(3,7):
            for op in range(2):
                xx,yy,cc=data(n,op,2,1000)
                prompts=[]
                for row in xx.tolist():
                    u=int("".join(str(r[0]) for r in row[::-1]));v=int("".join(str(r[1]) for r in row[::-1]))
                    prompts.append(encode(f"calculate {u} plus {v}" if op==0 else f"calculate {u} minus {v}"))
                choice=router(torch.tensor(prompts)).argmax(-1)
                answer,_=brain(xx,op)
                correct=(answer.argmax(-1)==yy).all(1)
                mixed[f"{n}digit_{TASKS[op]}"]=dict(count=len(xx),accuracy=float((correct&(choice==op)).float().mean()))
    root=Path.home()/".local/share/gunner-genesis/coordinator097";root.mkdir(parents=True,exist_ok=True)
    out=Path(tempfile.mkdtemp(prefix="router-",dir=root));torch.save(router.state_dict(),out/"best.pt")
    report=dict(version="0.9.7",routing=routing,test=mixed,source_sha256=a.sha256,checkpoint_sha256=hashlib.sha256((out/"best.pt").read_bytes()).hexdigest(),mean_confidence=float(conf.mean()),promotion_eligible=False,limitations=["structured operand harness only","logic labels routed but no logic specialist execution","template-based routing benchmark","reused arithmetic test sets","confidence not calibrated","no production or registry integration"])
    (out/"report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
if __name__=="__main__":main()

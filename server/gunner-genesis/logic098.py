import hashlib,json,os,random,tempfile
from pathlib import Path
import torch
from torch import nn
OPS=("greater","parity","and","or","xor","not","nand","nor","implies")
def rows(split,count):
    rng=random.Random(9800+split);xs=[];ys=[]
    for op in range(len(OPS)):
        for _ in range(count):
            if op<2:
                a=rng.randrange(1000,10000);b=rng.randrange(1000,10000)
                while (a*10000+b)%10 not in ((0,1,2,3,4,5,6) if split==0 else (7,) if split==1 else (8,9)):
                    a=rng.randrange(1000,10000);b=rng.randrange(1000,10000)
            else:a=rng.randrange(2);b=rng.randrange(2)
            y=(a>b,a%2==0,bool(a and b),bool(a or b),bool(a^b),not a,not(a and b),not(a or b),not a or bool(b))[op]
            xs.append([op,*map(int,f"{a:04d}{b:04d}")]);ys.append(int(y))
    return torch.tensor(xs),torch.tensor(ys)
class Logic(nn.Module):
    def __init__(self):
        super().__init__();self.digit=nn.Embedding(10,16);self.op=nn.Embedding(9,16);self.net=nn.Sequential(nn.Linear(144,128),nn.ReLU(),nn.Linear(128,64),nn.ReLU(),nn.Linear(64,2))
    def forward(self,x):
        return self.net(torch.cat((self.op(x[:,0]),self.digit(x[:,1:]).flatten(1)),1))
def score(m,x,y):
    with torch.no_grad():
        p=m(x).argmax(1)
        return {name:dict(count=int((x[:,0]==i).sum()),accuracy=float((p[x[:,0]==i]==y[x[:,0]==i]).float().mean())) for i,name in enumerate(OPS)}
def main():
    os.umask(0o077);torch.set_num_threads(1);torch.manual_seed(98)
    x,y=rows(0,1200);v,w=rows(1,300);m=Logic();opt=torch.optim.AdamW(m.parameters(),lr=.002)
    best=(-1,-1);state=None
    for step in range(1,2001):
        i=torch.randint(len(x),(128,));loss=nn.functional.cross_entropy(m(x[i]),y[i]);opt.zero_grad();loss.backward();opt.step()
        if step%200==0:
            s=score(m,v,w);a=[z["accuracy"] for z in s.values()];key=(min(a),sum(a))
            if key>best:best=key;state={k:t.clone() for k,t in m.state_dict().items()};selected=step
    m.load_state_dict(state);t,u=rows(2,600);result=score(m,t,u)
    root=Path.home()/".local/share/gunner-genesis/logic098";root.mkdir(parents=True,exist_ok=True);out=Path(tempfile.mkdtemp(prefix="logic-",dir=root))
    torch.save(state,out/"best.pt")
    report=dict(version="0.9.8A",parameters=sum(p.numel() for p in m.parameters()),best_step=selected,test=result,gate_passed=all(z["accuracy"]>=.95 for z in result.values()),checkpoint_sha256=hashlib.sha256((out/"best.pt").read_bytes()).hexdigest(),promotion_eligible=False,limitations=["Boolean truth tables repeated across splits","numeric split based on second operand last digit; distribution shift","single seed","no nested expressions or natural language execution"])
    (out/"report.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
if __name__=="__main__":main()

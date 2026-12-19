"""Small offline language experiment, not production inference."""
import argparse, hashlib, json, tempfile
from pathlib import Path
import torch
from model import Gunner
from tokenizer import ByteTokenizer

# Original synthetic text authored for this experiment; no external dataset.
TRAIN=["Gunner reads a report. Gunner writes a note.\n","A researcher checks a fact. A researcher saves a note.\n","The server stores a record. The server reads a record.\n","A model learns from text. A model predicts a token.\n"]
VALID=["Gunner checks a record. A researcher reads a report.\n","The model writes a note. The server stores a report.\n"]
CFG=dict(vocab=259,width=128,layers=2,heads=4,context=64)
def main():
    p=argparse.ArgumentParser()
    p.add_argument("mode",choices=["train","resume"])
    p.add_argument("--run",type=Path)
    a=p.parse_args()
    torch.set_num_threads(1)
    torch.manual_seed(42)
    t=ByteTokenizer()
    def data(lines):
        ids=torch.tensor([i for s in lines for i in t.encode(s)])
        chunks=ids.unfold(0,33,16)
        return chunks[:,:-1],chunks[:,1:]
    x,y=data(TRAIN)
    vx,vy=data(VALID)
    m=Gunner(**CFG)
    o=torch.optim.AdamW(m.parameters(),lr=0.002)
    def loss(x,y):
        return torch.nn.functional.cross_entropy(m(x).flatten(0,1),y.flatten())
    def metrics():
        with torch.no_grad(): return dict(train=loss(x,y).item(),validation=loss(vx,vy).item())
    def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()
    root=Path.home()/".local/share/gunner-genesis/language"
    root.mkdir(parents=True,exist_ok=True,mode=0o700)
    if a.mode=="train":
        if a.run is not None: p.error("train creates a fresh run")
        run=Path(tempfile.mkdtemp(prefix="language-",dir=root))
        start=0
    else:
        if a.run is None: p.error("resume requires --run")
        run=a.run.resolve()
        if run.parent!=root.resolve(): p.error("run outside experiment directory")
        if (run/"resumed.pt").exists(): p.error("already resumed")
        report=json.loads((run/"train.json").read_text())
        if digest(run/"initial.pt")!=report["sha256"]: raise ValueError("checkpoint hash mismatch")
        state=torch.load(run/"initial.pt",map_location="cpu",weights_only=True)
        m.load_state_dict(state["model"])
        o.load_state_dict(state["optimizer"])
        torch.set_rng_state(state["rng"])
        start=state["step"]
        assert metrics()==report["after"], "restored loss mismatch"
    before=metrics()
    for _ in range(60):
        o.zero_grad()
        loss(x,y).backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(),1.0)
        o.step()
    after=metrics()
    assert after["train"]<before["train"]
    dest=run/("initial.pt" if a.mode=="train" else "resumed.pt")
    torch.save(dict(model=m.state_dict(),optimizer=o.state_dict(),rng=torch.get_rng_state(),step=start+60),dest)
    ids=t.encode("Gunner")[:-1]
    with torch.no_grad():
        for _ in range(48):
            nxt=int(m(torch.tensor([ids[-64:]]))[0,-1].argmax())
            if nxt==t.eos_id: break
            ids.append(nxt)
    sample=bytes(i for i in ids if i<256).decode("utf-8",errors="replace")
    result=dict(mode=a.mode,run=str(run),before=before,after=after,step=start+60,sha256=digest(dest),sample=sample,parameters=sum(p.numel() for p in m.parameters()),corpus_sha256=hashlib.sha256(json.dumps([TRAIN,VALID]).encode()).hexdigest(),torch_version=str(torch.__version__))
    (run/(a.mode+".json")).write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))
if __name__=="__main__": main()

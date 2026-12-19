"""Bounded CPU checkpoint and causal-attention verification."""
import json
import hashlib
import tempfile
from pathlib import Path
import torch
from model import Gunner

def main():
    torch.set_num_threads(1)
    torch.manual_seed(42)
    cfg=dict(vocab=256,width=128,layers=2,heads=4,context=64)
    def build():
        m=Gunner(**cfg)
        return m,torch.optim.AdamW(m.parameters(),lr=0.003)
    m,o=build()
    x=torch.arange(32).repeat(4,1)%8
    y=(x+1)%8
    def loss(model):
        return torch.nn.functional.cross_entropy(model(x).flatten(0,1),y.flatten())
    def step(model,opt):
        opt.zero_grad()
        loss(model).backward()
        opt.step()
    initial=loss(m).item()
    for _ in range(20): step(m,o)
    saved=loss(m).item()
    assert saved<initial
    root=Path.home()/".local/share/gunner-genesis/experiments"
    root.mkdir(parents=True,exist_ok=True,mode=0o700)
    run=Path(tempfile.mkdtemp(prefix="checkpoint-",dir=root))
    p=run/"weights.pt"
    torch.save(dict(config=cfg,model=m.state_dict(),optimizer=o.state_dict(),step=20,rng=torch.get_rng_state()),p)
    digest=hashlib.sha256(p.read_bytes()).hexdigest()
    expected=m(x).detach()
    del m,o
    restored,opt=build()
    state=torch.load(p,map_location="cpu",weights_only=True)
    restored.load_state_dict(state["model"])
    opt.load_state_dict(state["optimizer"])
    torch.set_rng_state(state["rng"])
    torch.testing.assert_close(restored(x),expected,rtol=0,atol=0)
    altered=x.clone()
    altered[:,16:]=(altered[:,16:]+1)%8
    torch.testing.assert_close(restored(x)[:,:16],restored(altered)[:,:16],rtol=1e-5,atol=1e-6)
    for _ in range(20): step(restored,opt)
    final=loss(restored).item()
    assert final<saved
    torch.save(dict(config=cfg,model=restored.state_dict(),optimizer=opt.state_dict(),step=40,rng=torch.get_rng_state()),run/"resumed.pt")
    report=dict(initial_loss=initial,saved_loss=saved,final_loss=final,restore_exact=True,causal_test=True,checkpoint_sha256=digest,resumed_sha256=hashlib.sha256((run/"resumed.pt").read_bytes()).hexdigest(),parameters=sum(p.numel() for p in restored.parameters()),torch_version=str(torch.__version__),run=str(run))
    (run/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
if __name__=="__main__": main()

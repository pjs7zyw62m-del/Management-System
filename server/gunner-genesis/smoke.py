"""Offline synthetic CPU learning test; never touches production."""
import torch
from model import Gunner

def main():
    torch.set_num_threads(1)
    torch.manual_seed(42)
    model = Gunner(vocab=256, width=128, layers=2, heads=4, context=64)
    x = torch.arange(32).repeat(4, 1) % 8
    y = (x+1) % 8
    opt = torch.optim.AdamW(model.parameters(), lr=0.003)
    def loss():
        return torch.nn.functional.cross_entropy(model(x).flatten(0,1), y.flatten())
    before = loss().item()
    for _ in range(40):
        opt.zero_grad()
        l = loss()
        l.backward()
        opt.step()
    after = loss().item()
    assert after < before, (before, after)
    print({"parameters":sum(p.numel() for p in model.parameters()),"initial_loss":before,"final_loss":after})
if __name__ == "__main__":
    main()

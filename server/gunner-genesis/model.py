"""Original randomly initialized causal transformer; no pretrained weights."""
import torch
from torch import nn

class Gunner(nn.Module):
    def __init__(self, vocab=16384, width=384, layers=6, heads=6, context=1024):
        super().__init__()
        self.context = context
        self.tokens = nn.Embedding(vocab, width)
        self.positions = nn.Embedding(context, width)
        layer = nn.TransformerEncoderLayer(width, heads, width*4, dropout=0.0, activation="gelu", batch_first=True, norm_first=True)
        self.blocks = nn.TransformerEncoder(layer, layers, norm=nn.LayerNorm(width), enable_nested_tensor=False)
        self.output = nn.Linear(width, vocab, bias=False)
        self.output.weight = self.tokens.weight
        self.apply(self.initialize)
    @staticmethod
    def initialize(module):
        if isinstance(module, (nn.Linear, nn.Embedding)):
            nn.init.normal_(module.weight, std=0.02)
            if getattr(module, "bias", None) is not None:
                nn.init.zeros_(module.bias)
        if isinstance(module, nn.MultiheadAttention):
            nn.init.normal_(module.in_proj_weight, std=0.02)
            nn.init.zeros_(module.in_proj_bias)
    def forward(self, ids):
        n = ids.shape[1]
        if not 0 < n <= self.context:
            raise ValueError("Invalid context length")
        x = self.tokens(ids) + self.positions(torch.arange(n, device=ids.device))
        mask = torch.ones(n, n, device=ids.device, dtype=torch.bool).triu(1)
        return self.output(self.blocks(x, mask=mask))

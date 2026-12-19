# GUNNER GENESIS 0.1 — experimental neural foundation
Independent randomly initialized PyTorch decoder-only causal transformer. No pretrained weights or API dependency. This first candidate uses learned positions and GELU, not the proposed RoPE/SwiGLU architecture. Exact parameter counts must be measured. Synthetic smoke test only; not a language model training result.

Use an isolated Python environment with PyTorch installed, then run `python smoke.py` from this directory. CPU threads are limited to one in the smoke test. Do not install dependencies into production containers. No production deployment, Ollama changes, or spending authorized by this code.

Pending: custom tokenizer, licensed dataset pipeline, training/checkpoint engine, held-out evaluation, GPU verification, cognitive architecture. Preserve Dolphin, OMEGA, existing permissions and benchmark history. Do not merge or deploy before review. This neural project is distinct from the existing GENESIS gateway.

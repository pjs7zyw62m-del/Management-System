# GENESIS 0.9.4 — Arithmetic research proposals

Status: approved for research by Director; implementation and experimental certification pending. Not a gateway deployment. No production changes or execution authorization.

## Gunner proposals (Director-supplied conversation)
1. Carry propagation correction using modular arithmetic, Python, proposed 100% correctness and 0.1 seconds per 10,000 examples.
2. Three-digit addition validation against known correct answers, C++, proposed 99% detection/correction and 0.5 seconds per 10,000 examples.
3. Modular arithmetic carry prevention, Java, proposed 100% correctness and 0.3 seconds per 10,000 examples.

These are conventional arithmetic utilities, not neural learning algorithms. Targets are unverified. Proposals 1 and 3 overlap. Use deterministic arithmetic only to generate training labels and score predictions offline. No answer lookup or correction during inference. A Python reference implementation is sufficient initially; C++ and Java ports require profiling evidence.

## ChatGPT recommendations
A. Auxiliary neural carry prediction: learned carry head p(c_i|h_i)=softmax(W h_i+b), with loss L=L_answer+lambda L_carry. Carry labels available only during training. Evaluate exact sums and carry accuracy independently.
B. Recurrent column processing: learned shared GRU cell h_i=GRU(E(a_i),E(b_i),h_(i-1)) (concatenated digit embeddings as input); learned digit and carry heads; final overflow predicted from learned state. No deterministic carry supplied at inference. Compare parameter-matched baseline.
C. Error-driven curriculum: sample training examples using weights proportional to epsilon+EMA(training error), capped to avoid collapse; replay prior skills each batch; validation-only checkpoint selection. Never use test errors to guide training.

## Experimental protocol
Use original randomly initialized weights or verified GENESIS checkpoints, no pretrained models or distillation. Preserve existing checkpoints. Separate unordered operand pairs across train, validation and untouched test; exclude prior training pairs from independent certification. Stratify by carry count and consecutive carries. Compare baseline and each intervention across at least three seeds with matched training budgets. Report parameters, CPU time, peak RSS, exact answer accuracy, carry accuracy and retention. Require >=95% on each prior skill and unseen three-digit addition; report four-digit stretch separately. No promotion based on reused test sets. Failure includes regression, leakage, resource limit breach or failure to reach threshold. No production changes.

"""Deterministic data and exact reference labels for GENESIS 0.8."""
import hashlib
import json
import random

TASKS = ("order", "parity", "addition", "logic")
RETENTION = ("order", "parity", "logic")

def trace(a, b):
    """Reference training target, not used to generate model answers."""
    x, y = str(a)[::-1], str(b)[::-1]
    carry, steps = 0, []
    for i in range(max(len(x), len(y))):
        v = (int(x[i]) if i < len(x) else 0) + (int(y[i]) if i < len(y) else 0) + carry
        carry = v // 10
        steps.append(f"{v % 10}{carry}")
    return ",".join(steps) + ";" + str(a + b)

def row(task, a, b):
    if task == "order":
        return f"{a}>{b}?", str(int(a > b))
    if task == "parity":
        return f"even {a+b}? [{a},{b}]", str(int((a+b)%2 == 0))
    if task == "logic":
        return f"{a%2} XOR {b%2}? [{a},{b}]", str((a%2)^(b%2))
    if task == "addition":
        return f"{a}+{b}=", str(a+b)
    if task == "carry":
        return f"trace {a}+{b}=", trace(a,b)
    raise ValueError(task)

def fresh_pairs(seed, low, high, count):
    rng = random.Random(seed)
    seen = set()
    pairs = []
    while len(pairs) < count:
        a,b = rng.randrange(low, high),rng.randrange(low, high)
        key = tuple(sorted((a,b)))
        if a == b or key in seen:
            continue
        seen.add(key)
        pairs.append((a,b))
    return pairs

def build_fresh():
    # Disjoint unordered pairs. Three-digit data are new relative to <=99 old runs.
    pairs = fresh_pairs(81001, 100, 1000, 2080)
    splits = [pairs[:1600],pairs[1600:1840],pairs[1840:]]
    data = {t: [[row(t,*p) for p in s] for s in splits] for t in (*TASKS,"carry")}
    stretch = fresh_pairs(81002,1000,10000,240)
    extra = {t:[row(t,*p) for p in stretch] for t in (*TASKS,"carry")}
    digest = hashlib.sha256(json.dumps([splits,stretch],separators=(",",":")).encode()).hexdigest()
    return data, extra, digest

def old_addition():
    # Match 0.7.1/0.7.2 exactly for regression; never treat these as independent.
    pairs = [(a,b) for a in range(100) for b in range(a,100) if b>=40]
    random.Random(73).shuffle(pairs)
    n=len(pairs)
    return [[row("addition",*p) for p in s] for s in
            (pairs[:int(.7*n)],pairs[int(.7*n):int(.85*n)],pairs[int(.85*n):])]

def place_ids(prompt, length):
    """Known prompt only: zero outside digit runs; units=1, tens=2, etc.
    Input sequence begins with BOS; never examine any target answer bytes.
    """
    values=[0]*length
    p=prompt.encode()
    i=0
    while i<len(p):
        if not 48<=p[i]<=57:
            i+=1
            continue
        j=i+1
        while j<len(p) and 48<=p[j]<=57:
            j+=1
        for k in range(i,j):
            if k+1<length:
                values[k+1]=min(j-k,8)
        i=j
    return values

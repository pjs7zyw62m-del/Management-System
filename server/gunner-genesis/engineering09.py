"""Operator-only engineering laboratory. No gateway, network or execution of proposals."""
import argparse, hashlib, json, os, re, tempfile
from pathlib import Path
ROOT=Path.home()/".local/share/gunner-genesis"
CATEGORIES=("mastery","arithmetic","consolidation","architecture08","optimization081")
def digest(p):
    h=hashlib.sha256()
    with p.open("rb") as f:
        for block in iter(lambda:f.read(1048576),b""):h.update(block)
    return h.hexdigest()
def records():
    for category in CATEGORIES:
        base=ROOT/category
        if base.is_symlink():continue
        for p in sorted(base.glob("*/report.json")):
            if p.is_symlink() or p.parent.is_symlink():continue
            try:
                if p.stat().st_size>2097152:continue
                raw=p.read_bytes();d=json.loads(raw)
                ck=p.parent/"best.pt"
                expected=d.get("checkpoint_sha256")
                verified=bool(expected and ck.is_file() and not ck.is_symlink() and digest(ck)==expected)
                scores=d.get("test",{})
                weak={k:v["accuracy"] for k,v in scores.items() if isinstance(v,dict) and isinstance(v.get("accuracy"),(int,float)) and v["accuracy"]<.95}
                yield dict(record=category+"/"+p.parent.name,version=d.get("version"),report_sha256=hashlib.sha256(raw).hexdigest(),checkpoint_hash_matches=verified,test=scores,weak_skills=weak,limitations=d.get("limitations"),promotion_eligible=False)
            except (OSError,ValueError,TypeError,AttributeError):continue
def submit(path):
    if path.stat().st_size>32768:raise ValueError("proposal too large")
    d=json.loads(path.read_text())
    fields=("hypothesis","algorithm","acceptance_criteria","failure_conditions","resource_budget","evidence_sha256")
    if not isinstance(d,dict) or any(not isinstance(d.get(k),str) or not d[k].strip() for k in fields):raise ValueError("missing proposal fields")
    if not re.fullmatch("[0-9a-f]{64}",d["evidence_sha256"]):raise ValueError("invalid evidence hash")
    if not any(r["report_sha256"]==d["evidence_sha256"] and r["checkpoint_hash_matches"] for r in records()):raise ValueError("no matching local verified checkpoint record")
    root=ROOT/"engineering09"
    if root.is_symlink():raise ValueError("unexpected symlink")
    root.mkdir(mode=0o700,parents=True,exist_ok=True)
    out=dict(proposal={k:d[k] for k in fields},status="pending_director_review",execution_authorized=False)
    with tempfile.NamedTemporaryFile(mode="w",dir=root,prefix="proposal-",suffix=".json",delete=False) as f:
        json.dump(out,f,indent=2);print(f.name)
def main():
    os.umask(0o077)
    p=argparse.ArgumentParser();p.add_argument("--submit",type=Path);a=p.parse_args()
    if a.submit:submit(a.submit)
    else:print(json.dumps(dict(version="0.9-engineering-candidate",source="local operator files; hash consistency is not authentication",records=list(records()),execution_authorized=False),indent=2))
if __name__=="__main__":main()

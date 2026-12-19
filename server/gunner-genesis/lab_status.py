"""Local operator evidence export; no gateway or permissions changes."""
import hashlib,json
from pathlib import Path
ROOT=Path.home()/".local/share/gunner-genesis"
def main():
    records=[]
    for category in ("curriculum","mastery","arithmetic","consolidation"):
        base=ROOT/category
        if base.is_symlink():continue
        for p in sorted(base.glob("*/report.json"))[-20:]:
            if p.is_symlink() or p.parent.is_symlink() or not p.is_file() or p.stat().st_size>262144:continue
            try:
                raw=p.read_bytes();d=json.loads(raw)
                records.append(dict(version={"curriculum":"0.6","mastery":"0.7","arithmetic":"0.7.1","consolidation":"0.7.2"}[category],record=p.parent.name,test=d.get("test"),promotion_eligible=d.get("promotion_eligible"),regression_gate_passed=d.get("regression_gate_passed"),best_step=d.get("best_step"),parameters=d.get("parameters"),checkpoint_sha256=d.get("checkpoint_sha256"),report_sha256=hashlib.sha256(raw).hexdigest(),limitations=d.get("limitations")))
            except (ValueError,OSError):continue
    print(json.dumps(dict(source="local operator report files; not independently authenticated",source_version="0.7.2",records=records),indent=2))
if __name__=="__main__":main()

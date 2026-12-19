"""Rank local optimization reports without test-set selection or deployment."""
import json
from pathlib import Path
def main():
    root=Path.home()/".local/share/gunner-genesis/optimization081"
    groups={}
    if root.is_symlink():raise SystemExit("unexpected archive symlink")
    for p in sorted(root.glob("*/report.json")):
        if p.is_symlink() or p.parent.is_symlink() or p.stat().st_size>2097152:continue
        try:
            d=json.loads(p.read_text())
            if d["version"]!="0.8.1":continue
            v=next(x["validation"] for x in d["history"] if x["step"]==d["best_step"])
            scores=[x["accuracy"] for x in v.values()]
            key=(d["source_sha256"],d["dataset_sha256"],d["seed"],d["steps"])
            groups.setdefault(key,[]).append(dict(record=p.parent.name,configuration=d["configuration"],variant=d["variant"],minimum=min(scores),mean=sum(scores)/len(scores),rss_mib=d["peak_process_rss_mib"],elapsed_seconds=d["elapsed_seconds"]))
        except (KeyError,ValueError,TypeError,StopIteration,OSError):continue
    for key,rows in groups.items():
        rows.sort(key=lambda r:(r["minimum"],r["mean"],-r["rss_mib"],-r["elapsed_seconds"]),reverse=True)
        print(json.dumps(dict(comparison_group=key,ranking=rows,promotion_eligible=False),indent=2))
if __name__=="__main__":main()

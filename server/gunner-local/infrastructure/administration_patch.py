"""Install the owner-authenticated, read-only administration snapshot API."""
import argparse
import ast
from pathlib import Path
import re

CODE='''def infrastructure_status(path=Path("/data/infrastructure-status.json")):
    # Snapshot comes from the host controller, not model-generated text.
    with path.open("rb") as f:
        raw=f.read(65537)
    if len(raw)>65536:raise ValueError("Infrastructure snapshot too large")
    data=json.loads(raw)
    if not isinstance(data,dict):raise ValueError("Invalid infrastructure snapshot")
    captured=datetime.fromisoformat(data["captured_at"])
    age=(datetime.now(timezone.utc)-captured).total_seconds()
    if age < -60 or age > 900:
        return {"captured_at":data["captured_at"],"state":"stale","issues":["No current host health snapshot"]}
    allowed=("captured_at","state","memory","disk","services","resource_stats","core_readiness","issues")
    result={k:data[k] for k in allowed if k in data}
    backup=data.get("latest_database_backup")
    if isinstance(backup,dict):
        result["latest_database_backup"]={k:backup[k] for k in ("created_at","integrity","jobs","scope") if k in backup}
    return result

'''
def patch(source):
    if not re.search(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3[cd]-browser-policy1-corp1"$',source,re.M):
        raise ValueError("Expected installed corporate registry runtime")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime structure")
        source=source.replace(old,new,1)
    replace("def corporate_integrations(manifest):",CODE+"def corporate_integrations(manifest):")
    replace('                elif action=="integrations":','''                elif action=="infrastructure_status":
                    if set(body)!={"action"}:raise ValueError("Invalid infrastructure request")
                    data={"status":infrastructure_status()}
                elif action=="integrations":''')
    source=re.sub(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3([cd])-browser-policy1-corp1"$',r'ACCESS_POLICY_VERSION="gunner-access-v2.3\1-browser-policy1-corp1-admin1"',source,flags=re.M)
    ast.parse(source)
    return source

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("source",type=Path)
    p.add_argument("destination",type=Path)
    args=p.parse_args()
    args.destination.write_text(patch(args.source.read_text()))

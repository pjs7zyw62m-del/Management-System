"""Apply owner-scoped policy controls to the installed Gunner runtime.
Supports reviewed 2.3C and 2.3D runtimes; does not enable new features.
"""
import argparse
import ast
from pathlib import Path
import re

POLICY_METHODS = '''    def overrides(self,owner):
        if not owner:raise ValueError("Verified owner required")
        with closing(sqlite3.connect(self.path,timeout=10)) as db:
            return {k:bool(v) for k,v in db.execute("SELECT operation,enabled FROM gunner_owner_policy WHERE owner=?",(owner,))}
    def manifest(self,owner):
        result=access_manifest()
        overrides=self.overrides(owner)
        for item in result["capabilities"]:
            if item["key"] in POLICY_CONTROLS:
                item["owner_enabled"]=overrides.get(item["key"],True)
                if not item["owner_enabled"] and item["state"]=="owner_delegated":
                    item["state"]="denied"
                    item["scope"]="Disabled by Director policy"
        return result
    def set_policy(self,owner,operation,enabled):
        if not owner or not isinstance(operation,str) or operation not in POLICY_CONTROLS or type(enabled) is not bool:
            raise ValueError("Invalid policy control")
        with closing(sqlite3.connect(self.path,timeout=10)) as db,db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("INSERT INTO gunner_owner_policy(owner,operation,enabled) VALUES(?,?,?) ON CONFLICT(owner,operation) DO UPDATE SET enabled=excluded.enabled",(owner,operation,int(enabled)))
            db.execute("INSERT INTO gunner_access_events VALUES(?,?,?,?,?,?)",(owner,str(uuid.uuid4()),datetime.now(timezone.utc).isoformat(),"policy."+operation,"enabled" if enabled else "disabled",ACCESS_POLICY_VERSION))
        return self.manifest(owner)
'''
def patch(source):
    if not re.search(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3[cd]-browser"$',source,re.M):
        raise ValueError("Expected existing 2.3C or 2.3D runtime; no changes made")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime structure: "+old[:80])
        source=source.replace(old,new,1)
    replace('def access_manifest():','''# Policy can only restrict existing delegated operations, never grant new capabilities.
POLICY_CONTROLS=frozenset(k for k,v,_ in ACCESS_RULES if k.startswith("internet.") or k=="vostek.summary")

def access_manifest():''')
    replace('def capability_answer(question):','def capability_answer(question,manifest=None):')
    replace('    q=re.sub(r"[^a-z0-9 ]+"," ",question.lower())','    effective={x["key"]:x for x in (manifest or access_manifest())["capabilities"]}\n    q=re.sub(r"[^a-z0-9 ]+"," ",question.lower())')
    replace('        if web_research.enabled():return (','        if any(x["state"]=="owner_delegated" for k,x in effective.items() if k.startswith("internet.")):return (')
    # If explicit owner policy is present, report effective permissions rather than generic availability.
    source=source.replace('        if any(x["state"]=="owner_delegated" for k,x in effective.items() if k.startswith("internet.")):return (', '        if manifest is not None and any(x.get("owner_enabled") is False for k,x in effective.items() if k.startswith("internet.")):\n            return "Director, current external permissions: "+", ".join(k+"="+x["state"] for k,x in effective.items() if k.startswith("internet."))+". No live network request was made."\n        if any(x["state"]=="owner_delegated" for k,x in effective.items() if k.startswith("internet.")):return (',1)
    # Make the permission summary authoritative, even if individual connectors are disabled.
    replace('if web_research.browser_enabled() else "")','if effective["internet.screenshot"]["state"]=="owner_delegated" else "")')
    replace('for k,v,scope in access_rules())\n    return None','for k,v,scope in ((x["key"],x["state"],x["scope"]) for x in effective.values()))\n    return None')
    replace('            db.execute("CREATE INDEX IF NOT EXISTS gunner_access_owner_created ON gunner_access_events(owner,created)")','            db.execute("CREATE INDEX IF NOT EXISTS gunner_access_owner_created ON gunner_access_events(owner,created)")\n            db.execute("CREATE TABLE IF NOT EXISTS gunner_owner_policy(owner TEXT NOT NULL,operation TEXT NOT NULL,enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),PRIMARY KEY(owner,operation))")')
    replace('    def invoke(self,owner,operation,fn):','''    def invoke(self,owner,operation,fn):
        if not owner:raise ValueError("Verified owner required")
        if operation in POLICY_CONTROLS and not self.overrides(owner).get(operation,True):
            self.record(owner,operation,"denied")
            raise ValueError("Operation disabled by Director")''')
    replace('    def history(self,owner):',POLICY_METHODS+'    def history(self,owner):')
    replace('        return "Director, I have no independent corporate website or Uniform Dominion media connector yet.', '        if effective["vostek.summary"]["state"]=="denied":return "Director, corporate integrations are not connected and VOSTEK briefing access is disabled by your policy."\n        return "Director, I have no independent corporate website or Uniform Dominion media connector yet.')
    replace('factual=capability_answer(job["question"])','factual=capability_answer(job["question"],self.access.manifest(job["owner"]))')
    replace('json.dumps(access_manifest(),separators=', 'json.dumps(self.access.manifest(job["owner"]),separators=')
    replace('                if not web_research.enabled() or (operation==','                if not self.access.overrides(job["owner"]).get(operation,True):\n                    self.access.record(job["owner"],operation,"denied")\n                    answer="Director, this operation is disabled by your access policy. No external request was sent."\n                elif not web_research.enabled() or (operation==')
    replace('                elif action=="capabilities":data={"access":jobs.access.invoke(owner,"capabilities.read",access_manifest)}','''                elif action=="capabilities":data={"access":jobs.access.invoke(owner,"capabilities.read",lambda:jobs.access.manifest(owner))}
                elif action=="policy_get":data={"access":jobs.access.manifest(owner),"controls":sorted(POLICY_CONTROLS)}
                elif action=="policy_set":
                    if set(body)!={"action","operation","enabled"}:raise ValueError("Invalid policy request")
                    data={"access":jobs.access.set_policy(owner,body["operation"],body["enabled"])}''')
    source=re.sub(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3([cd])-browser"$',r'ACCESS_POLICY_VERSION="gunner-access-v2.3\1-browser-policy1"',source,flags=re.M)
    ast.parse(source)
    return source

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("source",type=Path)
    p.add_argument("destination",type=Path)
    args=p.parse_args()
    args.destination.write_text(patch(args.source.read_text()))

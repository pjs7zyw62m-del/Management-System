"""Install visual connector on math1 or math2 without replacing math or memory."""
import argparse
import ast
from pathlib import Path
import re

def patch(source):
    pattern=r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3([cd])-browser-policy1-corp1-admin1-context1-memory1-(math[12])"$'
    if not re.search(pattern,source,re.M):raise ValueError("Expected installed math1 or math2 runtime")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime structure: "+old[:90])
        source=source.replace(old,new,1)
    replace("def library_command(question):","from uniform_visual_connector import compare_uniforms, render_uniform_report, OPERATION as UNIFORM_COMPARE\n\ndef library_command(question):")
    replace('    ("vostek.summary","owner_delegated","Read-only measured statistics in Executive Briefing"),','    ("vostek.summary","owner_delegated","Read-only measured statistics in Executive Briefing"),\n    ("vostek.uniform.compare","owner_delegated","Compare one to four owner-selected garment-only regions; review required"),')
    replace('k.startswith("internet.") or k=="vostek.summary"','k.startswith("internet.") or k in ("vostek.summary","vostek.uniform.compare")')
    source,n=re.subn(r'(?m)^(ACCESS_DISPATCH=frozenset\(\()','\\1"vostek.uniform.compare",',source)
    if n!=1:raise ValueError("Unexpected access dispatch")
    replace('    def update_progress(self,owner,job,text,stage):','''    def save_uniform_report(self,owner,report):
        if not owner:raise ValueError("Verified owner required")
        job=str(uuid.uuid4())
        question="Identify the "+str(len(report["regions"]))+" selected uniform region(s) using VOSTEK."
        answer=render_uniform_report(report)
        with closing(self.connect()) as db,db:
            db.execute("INSERT INTO jobs(owner,id,created,state,question,snapshot,remember,mode,answer,memory_status) VALUES(?,?,?,?,?,?,?,?,?,?)",(owner,job,datetime.now(timezone.utc).isoformat(),"completed",question,json.dumps({"uniform_comparison":report}),0,"chat",answer,"not requested"))
        return self.get(owner,job)
    def update_progress(self,owner,job,text,stage):''')
    replace('if n<1 or n>8192 or self.headers.get("Transfer-Encoding")','if n<1 or n>160000 or self.headers.get("Transfer-Encoding")')
    replace('                action=body.get("action")','                action=body.get("action")\n                if n>8192 and action!="uniform_compare":raise ValueError("Request too large")')
    replace('                elif action=="integrations":','''                elif action=="uniform_compare":
                    if set(body)!={"action","crops","uniformOnly","nonExplicit"} or body["uniformOnly"] is not True or body["nonExplicit"] is not True:raise ValueError("Confirm non-explicit garment-only regions")
                    report=jobs.access.invoke(owner,UNIFORM_COMPARE,lambda:compare_uniforms(header[7:],body["crops"],post,VOSTEK))
                    data={"job":jobs.save_uniform_report(owner,report)}
                elif action=="integrations":''')
    replace('        return "Director, I have no independent corporate website or Uniform Dominion media connector yet.', '        if effective.get("vostek.uniform.compare",{}).get("state")=="owner_delegated":return "Director, I can compare owner-selected uniform garment regions via VOSTEK. Open Compare Unknown and use Ask Gunner. I do not have unrestricted media archive access."\n        return "Director, I have no independent corporate website or Uniform Dominion media connector yet.')
    source=re.sub(pattern,r'ACCESS_POLICY_VERSION="gunner-access-v2.3\1-browser-policy1-corp1-admin1-context1-memory1-\2-visual1"',source,flags=re.M)
    ast.parse(source)
    return source

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("source",type=Path);p.add_argument("destination",type=Path)
    args=p.parse_args();args.destination.write_text(patch(args.source.read_text()))

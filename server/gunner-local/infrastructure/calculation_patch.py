"""Wire deterministic calculations into the existing authenticated chat worker."""
import argparse
import ast
from pathlib import Path
import re

def patch(source):
    if not re.search(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3[cd]-browser-policy1-corp1-admin1-context1-memory1"$',source,re.M):
        raise ValueError("Expected installed permanent memory foundation runtime")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime structure: "+old[:90])
        source=source.replace(old,new,1)
    replace("def library_command(question):","from calculation_engine import calculate\n\ndef library_command(question):")
    replace('            if deterministic_health or deterministic_correction or recall is not None:memories=[]','            calculation=calculate(job["question"]) if job["mode"]=="chat" and recall is None else None\n            if deterministic_health or deterministic_correction or recall is not None or calculation is not None:memories=[]')
    replace('            if recall is not None:\n                if recall[0]=="save":','''            if calculation is not None:
                answer,receipt=calculation
                with closing(self.connect()) as db,db:
                    db.execute("UPDATE jobs SET snapshot=? WHERE owner=? AND id=?",(json.dumps({"calculation":receipt}),job["owner"],job["id"]))
            elif recall is not None:
                if recall[0]=="save":''')
    replace('if job["remember"] and not web_command and library is None and recall is None:','if job["remember"] and not web_command and library is None and recall is None and calculation is None:')
    replace('or memory_request(question) is not None)):memory_guard()','or memory_request(question) is not None or calculate(question) is not None)):memory_guard()')
    replace('This is ordinary conversation, not an operational briefing:','For numeric calculations not handled by the server, do not invent an exact answer or claim computation or verification. Ask for a supported numeric expression. This is ordinary conversation, not an operational briefing:')
    source=re.sub(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3([cd])-browser-policy1-corp1-admin1-context1-memory1"$',r'ACCESS_POLICY_VERSION="gunner-access-v2.3\1-browser-policy1-corp1-admin1-context1-memory1-math1"',source,flags=re.M)
    ast.parse(source)
    return source

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("source",type=Path)
    p.add_argument("destination",type=Path)
    args=p.parse_args()
    args.destination.write_text(patch(args.source.read_text()))

"""Install context-aware calculation routing into math1 runtime."""
import argparse
import ast
import re
from pathlib import Path

def patch(source):
    if not re.search(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3[cd]-browser-policy1-corp1-admin1-context1-memory1-math1"$',source,re.M):
        raise ValueError("Expected installed math1 runtime")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime anchor: "+old[:100])
        source=source.replace(old,new,1)
    replace("from calculation_engine import calculate","from calculation_engine import calculate\nfrom calculation_context import route_calculation")
    replace('calculation=calculate(job["question"]) if job["mode"]=="chat" and recall is None else None','calculation=route_calculation(job["question"],prior) if job["mode"]=="chat" and recall is None else None')
    replace('or calculate(question) is not None)):memory_guard()','or route_calculation(question) is not None)):memory_guard()')
    source=re.sub(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3([cd])-browser-policy1-corp1-admin1-context1-memory1-math1"$',r'ACCESS_POLICY_VERSION="gunner-access-v2.3\1-browser-policy1-corp1-admin1-context1-memory1-math2"',source,flags=re.M)
    ast.parse(source)
    return source

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("source",type=Path)
    p.add_argument("destination",type=Path)
    args=p.parse_args()
    args.destination.write_text(patch(args.source.read_text()))

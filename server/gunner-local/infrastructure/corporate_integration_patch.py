"""Add a fixed corporate connector registry to the installed owner-policy runtime."""
import argparse
import ast
from pathlib import Path
import re

REGISTRY = '''# Fixed server-side registry. Disconnected connectors have no execution path.
CORPORATE_CONNECTORS=(
    ("blackcell.os","BLACKCELL OS","gateway","Existing authenticated Gunner gateway only"),
    ("vostek","VOSTEK Intelligence","vostek.summary","Read-only measured operational statistics"),
    ("dominion","Uniform Dominion",None,"Media archive connector not implemented"),
    ("calendar","Corporate Calendar",None,"Calendar connector not implemented"),
    ("files","Corporate Files",None,"File connector not implemented"),
    ("communications","Corporate Communications",None,"Communications connector not implemented"),
    ("knowledge","Corporate Knowledge Archives",None,"Corporate archive connector not implemented"),
)

def corporate_integrations(manifest):
    permissions={x["key"]:x for x in manifest["capabilities"]}
    rows=[]
    for key,name,operation,scope in CORPORATE_CONNECTORS:
        if operation=="gateway":state="gateway_only"
        elif operation is None:state="not_connected"
        else:state=permissions.get(operation,{}).get("state","not_connected")
        rows.append({"id":key,"name":name,"operation":operation if operation!="gateway" else None,
            "state":state,"scope":scope,"write_access":False})
    return {"version":"corporate-registry-v1","integrations":rows}

def corporate_read(access,owner,connector,request):
    # No arbitrary routes, URLs, connector credentials or write operations.
    if connector!="vostek":raise ValueError("Connector not available")
    return access.invoke(owner,"vostek.summary",request)

def corporate_answer(registry):
    return "Director, corporate integration registry (configuration, not a live connectivity test):\\n"+"\\n".join(
        row["name"]+": "+row["state"]+" — "+row["scope"] for row in registry["integrations"])

'''
def patch(source):
    if not re.search(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3[cd]-browser-policy1"$',source,re.M):
        raise ValueError("Expected installed owner-policy runtime; no change made")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime structure: "+old[:80])
        source=source.replace(old,new,1)
    replace("def capability_answer(question,manifest=None):",REGISTRY+"def capability_answer(question,manifest=None):")
    replace('    if q in {"who am i",','    if q in {"list corporate integrations","show corporate integrations","what corporate systems can you access"}:\n        return corporate_answer(corporate_integrations(manifest or access_manifest()))\n    if q in {"who am i",')
    replace('                elif action=="policy_get":','''                elif action=="integrations":
                    if set(body)!={"action"}:raise ValueError("Invalid integration request")
                    data=corporate_integrations(jobs.access.manifest(owner))
                elif action=="integration_read":
                    if set(body)!={"action","connector"}:raise ValueError("Invalid integration request")
                    data={"connector":"vostek","evidence":corporate_read(jobs.access,owner,body["connector"],lambda:snapshot(header[7:]))}
                elif action=="policy_get":''')
    source=re.sub(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3([cd])-browser-policy1"$',r'ACCESS_POLICY_VERSION="gunner-access-v2.3\1-browser-policy1-corp1"',source,flags=re.M)
    ast.parse(source)
    return source

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("source",type=Path)
    p.add_argument("destination",type=Path)
    args=p.parse_args()
    args.destination.write_text(patch(args.source.read_text()))

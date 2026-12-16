"""Install owner-authorized automatic region proposals on visual1."""
import argparse
import ast
import re
from pathlib import Path

def patch(source):
    pattern=r'^ACCESS_POLICY_VERSION="(gunner-access-v2\.3[cd]-browser-policy1-corp1-admin1-context1-memory1-math[12]-visual1)"$'
    if not re.search(pattern,source,re.M):raise ValueError("Expected installed visual1 runtime")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime structure: "+old[:90])
        source=source.replace(old,new,1)
    replace("from uniform_visual_connector import compare_uniforms, render_uniform_report, OPERATION as UNIFORM_COMPARE","from uniform_visual_connector import compare_uniforms, render_uniform_report, OPERATION as UNIFORM_COMPARE\nfrom uniform_auto_detect import detect, OPERATION as UNIFORM_DETECT")
    replace('    ("vostek.uniform.compare","owner_delegated","Compare one to four owner-selected garment-only regions; review required"),','    ("vostek.uniform.compare","owner_delegated","Compare one to four owner-selected garment-only regions; review required"),\n    ("vostek.uniform.detect","owner_delegated","Explicit private photo preview for review-only torso proposals; no image retention"),')
    replace('k in ("vostek.summary","vostek.uniform.compare")','k in ("vostek.summary","vostek.uniform.compare","vostek.uniform.detect")')
    replace('ACCESS_DISPATCH=frozenset(("vostek.uniform.compare",','ACCESS_DISPATCH=frozenset(("vostek.uniform.detect","vostek.uniform.compare",')
    replace('if n>8192 and action!="uniform_compare"','if n>8192 and action not in ("uniform_compare","uniform_detect")')
    replace('                elif action=="uniform_compare":','''                elif action=="uniform_detect":
                    if set(body)!={"action","image","nonExplicit","fullPhotoConsent"} or body["nonExplicit"] is not True or body["fullPhotoConsent"] is not True:raise ValueError("Confirm private full-photo processing")
                    data=jobs.access.invoke(owner,UNIFORM_DETECT,lambda:detect(body["image"]))
                elif action=="uniform_compare":''')
    source=re.sub(pattern,r'ACCESS_POLICY_VERSION="\1-auto1"',source,flags=re.M)
    ast.parse(source)
    return source
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("source",type=Path);p.add_argument("destination",type=Path)
    a=p.parse_args();a.destination.write_text(patch(a.source.read_text()))

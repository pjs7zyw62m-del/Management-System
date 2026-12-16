"""Install automatic candidate identification on scan1."""
import argparse
import ast
import re
from pathlib import Path

def patch(source):
    pattern=r'^ACCESS_POLICY_VERSION="(gunner-access-v2\.3[cd]-browser-policy1-corp1-admin1-context1-memory1-math[12]-visual1-auto1-scan1)"$'
    if not re.search(pattern,source,re.M):raise ValueError("Expected installed scan1 runtime")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime structure: "+old[:100])
        source=source.replace(old,new,1)
    replace("from uniform_scan_store import ScanStore, scan_query, scan_summary, SCAN_READ","from uniform_scan_identify import IdentificationStore as ScanStore, scan_query, scan_summary, SCAN_READ, IDENTIFY, analyze")
    replace('    ("vostek.uniform.scan.read","available","Owner-scoped archived scan proposals and reviewed comparison evidence"),','    ("vostek.uniform.scan.read","available","Owner-scoped archived scan proposals and reviewed comparison evidence"),\n    ("vostek.uniform.identify","owner_delegated","Explicitly consented preliminary automatic torso comparisons; review required"),')
    replace('k in ("vostek.summary","vostek.uniform.compare","vostek.uniform.detect")','k in ("vostek.summary","vostek.uniform.compare","vostek.uniform.detect","vostek.uniform.identify")')
    replace('ACCESS_DISPATCH=frozenset(("vostek.uniform.scan.read",','ACCESS_DISPATCH=frozenset(("vostek.uniform.identify","vostek.uniform.scan.read",')
    replace('if n>8192 and action not in ("uniform_compare","uniform_detect","uniform_scan_detect")','if n>8192 and action not in ("uniform_compare","uniform_detect","uniform_scan_detect","uniform_scan_identify")')
    replace('                elif action=="uniform_scan_detect":','''                elif action=="uniform_scan_identify":
                    if set(body)!={"action","image","photo_hash","name","nonExplicit","fullPhotoConsent","automaticCropConsent"} or any(body[k] is not True for k in ("nonExplicit","fullPhotoConsent","automaticCropConsent")):raise ValueError("Explicit automatic crop consent required")
                    def identify():
                        record=jobs.access.invoke(owner,UNIFORM_DETECT,lambda:jobs.uniform_scans.detect(owner,body["photo_hash"],body["name"],body["image"],detect))
                        report=jobs.access.invoke(owner,UNIFORM_COMPARE,lambda:analyze(header[7:],body["image"],record,post,VOSTEK))
                        return {"record":record,"automatic":jobs.uniform_scans.save_candidates(owner,record["id"],report)}
                    data=jobs.access.invoke(owner,IDENTIFY,identify)
                elif action=="uniform_scan_detect":''')
    replace("answer=scan_summary(records)","answer=scan_summary(records,job['question'])")
    source=re.sub(pattern,r'ACCESS_POLICY_VERSION="\1-identify1"',source,flags=re.M)
    ast.parse(source)
    return source
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("source",type=Path);p.add_argument("destination",type=Path)
    a=p.parse_args();a.destination.write_text(patch(a.source.read_text()))

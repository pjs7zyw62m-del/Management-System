"""Add persistent batch scan receipts to the installed automatic detector."""
import argparse
import ast
import re
from pathlib import Path

def patch(source):
    pattern=r'^ACCESS_POLICY_VERSION="(gunner-access-v2\.3[cd]-browser-policy1-corp1-admin1-context1-memory1-math[12]-visual1-auto1)"$'
    if not re.search(pattern,source,re.M):raise ValueError("Expected installed automatic visual detector")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime structure: "+old[:100])
        source=source.replace(old,new,1)
    replace("from uniform_auto_detect import detect, OPERATION as UNIFORM_DETECT","from uniform_auto_detect import detect, OPERATION as UNIFORM_DETECT\nfrom uniform_scan_store import ScanStore, scan_query, scan_summary, SCAN_READ")
    replace('    ("vostek.uniform.detect","owner_delegated","Explicit private photo preview for review-only torso proposals; no image retention"),','    ("vostek.uniform.detect","owner_delegated","Explicit private photo preview for review-only torso proposals; no image retention"),\n    ("vostek.uniform.scan.read","available","Owner-scoped archived scan proposals and reviewed comparison evidence"),')
    replace('ACCESS_DISPATCH=frozenset(("vostek.uniform.detect",','ACCESS_DISPATCH=frozenset(("vostek.uniform.scan.read","vostek.uniform.detect",')
    replace("        self.access=AccessGateway(path)","        self.access=AccessGateway(path)\n        self.uniform_scans=ScanStore(path)")
    replace('if n>8192 and action not in ("uniform_compare","uniform_detect")','if n>8192 and action not in ("uniform_compare","uniform_detect","uniform_scan_detect")')
    replace('                elif action=="uniform_detect":','''                elif action=="uniform_scan_list":
                    if set(body)-{"action","limit"}:raise ValueError("Invalid scan history request")
                    data={"records":jobs.access.invoke(owner,SCAN_READ,lambda:jobs.uniform_scans.list(owner,body.get("limit",100)))}
                elif action=="uniform_scan_detect":
                    if set(body)!={"action","image","photo_hash","name","nonExplicit","fullPhotoConsent"} or body["nonExplicit"] is not True or body["fullPhotoConsent"] is not True:raise ValueError("Confirm private non-explicit photo processing")
                    record=jobs.access.invoke(owner,UNIFORM_DETECT,lambda:jobs.uniform_scans.detect(owner,body["photo_hash"],body["name"],body["image"],detect))
                    data={"record":record}
                elif action=="uniform_detect":''')
    replace('                    if set(body)!={"action","crops","uniformOnly","nonExplicit"} or body["uniformOnly"] is not True or body["nonExplicit"] is not True:raise ValueError("Confirm non-explicit garment-only regions")\n                    report=jobs.access.invoke(owner,UNIFORM_COMPARE,lambda:compare_uniforms(header[7:],body["crops"],post,VOSTEK))','''                    if set(body)-{"action","crops","uniformOnly","nonExplicit","scan_id"} or not {"action","crops","uniformOnly","nonExplicit"}<=set(body) or body["uniformOnly"] is not True or body["nonExplicit"] is not True:raise ValueError("Confirm non-explicit garment-only regions")
                    scan=jobs.uniform_scans.get(owner,body["scan_id"]) if "scan_id" in body else None
                    report=jobs.access.invoke(owner,UNIFORM_COMPARE,lambda:compare_uniforms(header[7:],body["crops"],post,VOSTEK))
                    if scan:report.update(scan_id=scan["id"],archive_hash=scan["photo_hash"],preview_hash=scan["preview_hash"],provenance="Owner-reviewed crops associated with authenticated client-supplied archive metadata; no independent original-file verification.")''')
    replace('        answer=render_uniform_report(report)','        answer=render_uniform_report(report)\n        if report.get("scan_id"):answer+="\\n\\nArchive scan: "+report["scan_id"]+" / photo "+report["archive_hash"][:12]+". Reviewed crop submission; archive metadata supplied by the authenticated client."')
    replace('            if deterministic_health or deterministic_correction or recall is not None or calculation is not None:memories=[]','            archived_scan_query=job["mode"]=="chat" and scan_query(job["question"])\n            if deterministic_health or deterministic_correction or recall is not None or calculation is not None or archived_scan_query:memories=[]')
    replace('            if calculation is not None:\n                answer,receipt=calculation','''            if archived_scan_query:
                records=self.access.invoke(job["owner"],SCAN_READ,lambda:self.uniform_scans.list(job["owner"],20))
                answer=scan_summary(records)
                with closing(self.connect()) as db,db:
                    db.execute("UPDATE jobs SET snapshot=? WHERE owner=? AND id=?",(json.dumps({"uniform_scan_summary":records}),job["owner"],job["id"]))
            elif calculation is not None:
                answer,receipt=calculation''')
    replace('and recall is None and calculation is None:', 'and recall is None and calculation is None and not archived_scan_query:')
    replace('and infrastructure_question(question)', 'and infrastructure_question(question)') if False else None
    # Skip model-memory preflight for this deterministic archive-only request.
    old='or memory_request(question) is not None or '
    if source.count(old)!=1:raise ValueError("Unexpected memory guard")
    source=source.replace(old,'or memory_request(question) is not None or scan_query(question) or ',1)
    source=re.sub(pattern,r'ACCESS_POLICY_VERSION="\1-scan1"',source,flags=re.M)
    ast.parse(source)
    return source
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("source",type=Path);p.add_argument("destination",type=Path)
    a=p.parse_args();a.destination.write_text(patch(a.source.read_text()))

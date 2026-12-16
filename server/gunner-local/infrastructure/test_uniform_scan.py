import base64
import json
import tempfile
import unittest
from pathlib import Path
from runtime import Jobs
from test_runtime import FakeMemory
from uniform_scan_store import SCAN_READ,scan_summary,scan_query
from uniform_visual_connector import compare_uniforms
from test_uniform_visual import CROP,mock_request

IMAGE=base64.b64encode(b"mock test preview").decode()
HASH="a"*64
def proposal(_):
    return {"reviewRequired":True,"regions":[{"x":.1,"y":.3,"w":.2,"h":.3,"person_score":.8}],"detector":"mock test only"}

class UniformScanTests(unittest.TestCase):
    def test_persistent_deduplicated_receipts(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"gunner.db"
            j=Jobs(path)
            r=j.uniform_scans.detect("owner",HASH,"archive.jpg",IMAGE,proposal)
            self.assertFalse(r["cached"])
            self.assertNotIn(IMAGE,json.dumps(r))
            j=Jobs(path)
            duplicate=j.uniform_scans.detect("owner",HASH,"archive.jpg",IMAGE,lambda _:self.fail("Cached preview was rescanned"))
            self.assertTrue(duplicate["cached"])
            self.assertEqual(duplicate["id"],r["id"])
            self.assertEqual(j.uniform_scans.list("other"),[])
            with self.assertRaises(ValueError):j.uniform_scans.get("other",r["id"])
            self.assertEqual(len(j.uniform_scans.list("owner")),1)
    def test_archive_comparison_and_chat_without_model(self):
        with tempfile.TemporaryDirectory() as d:
            j=Jobs(Path(d)/"gunner.db")
            r=j.uniform_scans.detect("owner",HASH,"archive.jpg",IMAGE,proposal)
            report=compare_uniforms("token",[CROP],mock_request,"fixed")
            report.update(scan_id=r["id"],archive_hash=HASH,preview_hash=r["preview_hash"])
            job=j.save_uniform_report("owner",report)
            rows=j.uniform_scans.list("owner")
            self.assertEqual(rows[0]["comparison"]["job_id"],job["id"])
            self.assertIn("Marine Corps",scan_summary(rows))
            self.assertNotIn("Marine Corps",scan_summary(j.uniform_scans.list("other")))
            chat=j.start("owner","Show uniform scan results",{},False,"chat")
            self.assertTrue(j.run_one(FakeMemory(),lambda *a,**k:self.fail("Scan summary called language model"),lambda:None))
            self.assertEqual(j.get("owner",chat["id"])["state"],"completed")
            self.assertIn("Marine Corps",j.get("owner",chat["id"])["answer"])
    def test_invalid_metadata_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            j=Jobs(Path(d)/"gunner.db")
            for h,n,image in (("bad","name",IMAGE),(HASH,"bad\nname",IMAGE),(HASH,"name","!")):
                with self.assertRaises(ValueError):j.uniform_scans.detect("owner",h,n,image,lambda _:self.fail("Invalid request reached detector"))
            self.assertTrue(scan_query("Gunner, show uniform scan results?"))
            self.assertFalse(scan_query("What does a Marine uniform look like?"))
if __name__=="__main__":unittest.main()

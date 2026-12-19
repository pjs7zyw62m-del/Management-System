import hashlib,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import engineering09 as e
class EngineeringTests(unittest.TestCase):
    def test_evidence_and_proposal(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(e,"ROOT",Path(tmp)):
            p=Path(tmp)/"arithmetic"/"run";p.mkdir(parents=True)
            ck=p/"best.pt";ck.write_bytes(b"example")
            report=p/"report.json"
            report.write_text(json.dumps(dict(checkpoint_sha256=hashlib.sha256(b"example").hexdigest(),test={"addition":{"accuracy":.7}})))
            r=list(e.records())[0]
            self.assertTrue(r["checkpoint_hash_matches"])
            self.assertEqual(r["weak_skills"],{"addition":.7})
            proposal=Path(tmp)/"proposal.json"
            proposal.write_text(json.dumps(dict(hypothesis="test",algorithm="test",acceptance_criteria="95%",failure_conditions="regression",resource_budget="one thread",evidence_sha256=r["report_sha256"])))
            e.submit(proposal)
            saved=json.loads(next((Path(tmp)/"engineering09").glob("*.json")).read_text())
            self.assertFalse(saved["execution_authorized"])
            ck.write_bytes(b"changed")
            self.assertFalse(list(e.records())[0]["checkpoint_hash_matches"])
            with self.assertRaises(ValueError):e.submit(proposal)
if __name__=="__main__":unittest.main()

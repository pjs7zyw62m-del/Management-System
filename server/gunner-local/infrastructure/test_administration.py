import json
import tempfile
import unittest
from datetime import datetime,timedelta,timezone
from pathlib import Path
from runtime import infrastructure_status

class AdministrationTests(unittest.TestCase):
    def test_fresh_status_and_backup_filter(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"snapshot.json"
            p.write_text(json.dumps({"captured_at":datetime.now(timezone.utc).isoformat(),"state":"checks_passed","services":{"gunner":{"state":"running"}},"secret":"not returned","latest_database_backup":{"jobs":68,"integrity":"ok","sha256":"private-hash"}}))
            result=infrastructure_status(p)
            self.assertEqual(result["state"],"checks_passed")
            self.assertNotIn("secret",result)
            self.assertEqual(result["latest_database_backup"],{"jobs":68,"integrity":"ok"})
    def test_stale_status_never_claims_healthy(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"snapshot.json"
            p.write_text(json.dumps({"captured_at":(datetime.now(timezone.utc)-timedelta(hours=1)).isoformat(),"state":"checks_passed"}))
            self.assertEqual(infrastructure_status(p)["state"],"stale")
    def test_oversize_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"snapshot.json"
            p.write_bytes(b"x"*65537)
            with self.assertRaises(ValueError):infrastructure_status(p)
if __name__=="__main__":unittest.main()

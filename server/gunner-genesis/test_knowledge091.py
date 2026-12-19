import tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import knowledge091 as k
class Tests(unittest.TestCase):
    def test_workflow(self):
        with tempfile.TemporaryDirectory() as tmp:
            db=k.connect(Path(tmp)/"test.sqlite3")
            r=dict(record="arithmetic/run",report_sha256="a"*64,checkpoint_hash_matches=True,weak_skills={"addition":.7})
            with patch.object(k,"records",lambda:iter([r])):
                k.refresh(db);k.refresh(db)
                self.assertEqual(db.execute("SELECT COUNT(*) FROM evidence").fetchone()[0],1)
                d=dict(hypothesis="h",algorithm="a",acceptance_criteria="95%",failure_conditions="regression",resource_budget="one thread",evidence_sha256="a"*64)
                ident,rev=k.proposal(db,d)
                self.assertEqual(k.proposal(db,d),(ident,rev))
                k.review(db,ident,rev,"approved")
                d.update(id=ident,algorithm="new")
                self.assertEqual(k.proposal(db,d),(ident,2))
                with self.assertRaises(ValueError):k.review(db,ident,1,"rejected")
                self.assertTrue(k.verify(db))
                db.execute("UPDATE audit SET body='changed' WHERE seq=1");db.commit()
                self.assertFalse(k.verify(db))
                with self.assertRaises(ValueError):k.refresh(db)
            db.close()
if __name__=="__main__":unittest.main()

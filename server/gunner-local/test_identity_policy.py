import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from runtime import AccessGateway, capability_answer

class OwnerPolicyTests(unittest.TestCase):
    def test_persistent_revocation_and_isolation(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"policy.db"
            g=AccessGateway(path)
            g.set_policy("director-a","vostek.summary",False)
            again=AccessGateway(path)
            self.assertFalse(again.overrides("director-a")["vostek.summary"])
            self.assertEqual(again.overrides("director-b"),{})
            with self.assertRaises(ValueError):
                again.invoke("director-a","vostek.summary",lambda:self.fail("revoked operation ran"))
            self.assertEqual(again.invoke("director-b","vostek.summary",lambda:"ok"),"ok")
            self.assertEqual(next(x for x in again.manifest("director-a")["capabilities"] if x["key"]=="vostek.summary")["state"],"denied")
            self.assertTrue(any(e["operation"]=="policy.vostek.summary" and e["outcome"]=="disabled" for e in again.history("director-a")))
            again.set_policy("director-a","vostek.summary",True)
            self.assertEqual(again.invoke("director-a","vostek.summary",lambda:"ok"),"ok")
    def test_cannot_create_authority(self):
        with tempfile.TemporaryDirectory() as tmp,patch.dict(os.environ,{"GUNNER_WEB_ENABLED":"0"}):
            g=AccessGateway(Path(tmp)/"policy.db")
            for op in ("admin.write","corporation.read","dominion.media.read","identity.read"):
                with self.assertRaises(ValueError):g.set_policy("director",op,True)
            with self.assertRaises(ValueError):g.set_policy("","internet.search",True)
            with self.assertRaises(ValueError):g.set_policy("director","internet.search","true")
            g.set_policy("director","internet.search",True)
            with self.assertRaises(ValueError):
                g.invoke("director","internet.search",lambda:self.fail("unconnected operation ran"))
    def test_effective_permission_reporting(self):
        with tempfile.TemporaryDirectory() as tmp,patch.dict(os.environ,{"GUNNER_WEB_ENABLED":"1"}):
            g=AccessGateway(Path(tmp)/"policy.db")
            g.set_policy("director","internet.search",False)
            self.assertIn("internet.search=denied",capability_answer("Do you have access to the internet?",g.manifest("director")))
            self.assertIn("internet.search: denied",capability_answer("List your permissions",g.manifest("director")))
if __name__=="__main__":unittest.main()

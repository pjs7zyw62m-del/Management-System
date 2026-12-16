import tempfile
import unittest
from pathlib import Path
from runtime import AccessGateway, corporate_integrations, corporate_read, capability_answer

class CorporateIntegrationTests(unittest.TestCase):
    def test_registry_and_owner_scope(self):
        with tempfile.TemporaryDirectory() as tmp:
            g=AccessGateway(Path(tmp)/"db.sqlite3")
            rows={r["id"]:r for r in corporate_integrations(g.manifest("a"))["integrations"]}
            self.assertEqual(rows["blackcell.os"]["state"],"gateway_only")
            self.assertEqual(rows["vostek"]["state"],"owner_delegated")
            for key in ("dominion","calendar","files","communications","knowledge"):
                self.assertEqual(rows[key]["state"],"not_connected")
            self.assertTrue(all(not r["write_access"] for r in rows.values()))
            g.set_policy("a","vostek.summary",False)
            self.assertEqual(next(r for r in corporate_integrations(g.manifest("a"))["integrations"] if r["id"]=="vostek")["state"],"denied")
            self.assertIn("VOSTEK Intelligence: denied",capability_answer("List corporate integrations",g.manifest("a")))
            self.assertEqual(corporate_read(g,"b","vostek",lambda:{"verified":True}),{"verified":True})
            with self.assertRaises(ValueError):
                corporate_read(g,"a","vostek",lambda:self.fail("Revoked adapter executed"))
            for connector in ("files","calendar","https://example.com","admin"):
                with self.assertRaises(ValueError):
                    corporate_read(g,"b",connector,lambda:self.fail("Unconnected adapter executed"))
            self.assertTrue(any(e["operation"]=="vostek.summary" and e["outcome"]=="denied" for e in g.history("a")))

if __name__=="__main__":unittest.main()

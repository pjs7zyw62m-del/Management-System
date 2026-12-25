import json
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch
from core import Store, arithmetic, reason, decision
from adapters import Gateway, validate_source

DUE="2020-01-01T00:00:00+00:00"
URL="https://example.org/report"

class V3Tests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.store=Store(Path(self.temp.name)/"data")
    def tearDown(self): self.temp.cleanup()
    def approve(self, body="Dolphin evaluation uses a private gateway"):
        rec=self.store.propose("fact",body,"operator fixture")
        self.store.review(rec,"approve")
        return rec
    def job(self, urls=None, due=DUE):
        rec=self.store.schedule("Research sample",urls or [URL],due)
        self.store.approve_job(rec)
        return rec
    def test_arithmetic(self):
        for expr,answer in [("2+3*4","14"),("(15-3)/8","3/2"),("-7/3","-7/3"),("100/(2+3)","20"),("5*0","0"),("8/3+1/3","3")]:
            self.assertEqual(arithmetic(expr),answer)
    def test_math_abstentions(self):
        for expr in ["1/0","__import__('os')","2**999999","1.25+2","[1]","a+3","(","1+"*100+"1"]:
            self.assertEqual(reason(self.store,{"mode":"math","expression":expr})["state"],"abstained")
    def test_memory_approval_persistence_archive(self):
        r=self.store.propose("fact","Dolphin private gateway","fixture")
        self.assertEqual(self.store.recall("Dolphin"),[])
        self.store.review(r,"approve")
        self.assertEqual(Store(self.store.directory).recall("Dolphin")[0]["id"],r)
        self.store.review(r,"archive")
        self.assertEqual(self.store.recall("Dolphin"),[])
        self.assertTrue(self.store.verify_audit())
    def test_review_denied(self):
        r=self.approve()
        with self.assertRaises(ValueError): self.store.review(r,"approve")
        with self.assertRaises(ValueError): self.store.review("missing","approve")
    def test_memory_scope_and_relevance(self):
        self.approve()
        self.assertEqual(self.store.recall("unrelated"),[])
        separate=Store(Path(self.temp.name)/"separate")
        self.assertEqual(separate.recall("Dolphin"),[])
    def test_private_files(self):
        self.assertEqual(self.store.path.stat().st_mode & 0o777,0o600)
        bad=Path(self.temp.name)/"bad"; bad.mkdir(); bad.chmod(0o755)
        with self.assertRaises(PermissionError): Store(bad)
    def test_audit_corruption(self):
        self.approve()
        with sqlite3.connect(self.store.path) as db: db.execute("UPDATE events SET payload='{}' WHERE seq=1")
        self.assertFalse(self.store.verify_audit())
    def test_backup(self):
        self.approve()
        p=self.store.backup("backup-test.sqlite3")
        with sqlite3.connect(p) as db: self.assertEqual(db.execute("SELECT count(*) FROM records").fetchone()[0],1)
        with self.assertRaises(FileExistsError): self.store.backup("backup-test.sqlite3")
    def test_pending_research_no_fetch(self):
        self.store.schedule("Research",[URL],DUE)
        fetch=Mock()
        self.assertIsNone(self.store.run_due(fetch)); fetch.assert_not_called()
    def test_future_research_no_fetch(self):
        self.job(due="2099-01-01T00:00:00+00:00")
        fetch=Mock(); self.assertIsNone(self.store.run_due(fetch)); fetch.assert_not_called()
    def test_research_once_with_provenance(self):
        self.job()
        fetch=Mock(return_value="Public evidence excerpt")
        result=self.store.run_due(fetch)
        self.assertEqual(result["state"],"complete")
        proof=self.store.evidence(result["evidence"])[0]
        self.assertEqual(proof["url"],URL)
        self.assertEqual(len(proof["hash"]),64)
        self.assertIsNone(self.store.run_due(fetch)); fetch.assert_called_once_with(URL)
        self.assertEqual(self.store.recall("Public evidence"),[])
    def test_partial_failure(self):
        self.job([URL,"https://example.net/"])
        fetch=Mock(side_effect=["Evidence",RuntimeError("not retained")])
        r=self.store.run_due(fetch)
        self.assertEqual(r["state"],"partial")
        self.assertEqual(len(r["evidence"]),1)
    def test_total_failure(self):
        self.job()
        self.assertEqual(self.store.run_due(Mock(side_effect=OSError))["state"],"failed")
    def test_running_guard_and_recovery(self):
        job=self.job()
        with sqlite3.connect(self.store.path) as db: db.execute("UPDATE research SET state='running' WHERE id=?",(job,))
        self.job([ "https://example.net/" ])
        fetch=Mock(return_value="Evidence")
        self.assertIsNone(self.store.run_due(fetch)); fetch.assert_not_called()
        self.store.recover_job(job)
        self.assertEqual(self.store.run_due(fetch)["state"],"complete")
    def test_invalid_urls(self):
        for url in ["http://example.org","https://127.0.0.1/","https://api.blackcellcorp.com/","https://example.org/?token=abc","https://user:pass@example.org/","https://private.local/","https://example.org:8443/"]:
            with self.assertRaises(ValueError): validate_source(url)
    def test_redirect_denied(self):
        data={"operation":"internet.browse","sources":[{"requested_url":URL,"url":"https://example.net/","excerpt":"Evidence"}],"captured_at":DUE}
        gateway=Gateway("fixture",Mock(return_value={"job":{"id":"one","state":"completed","snapshot":json.dumps({"public_research":data})}}))
        with self.assertRaises(ValueError): gateway.browse(URL)
    def test_research_gateway_provenance(self):
        data={"operation":"internet.browse","sources":[{"requested_url":URL,"url":URL,"excerpt":"Evidence"}],"captured_at":DUE}
        transport=Mock(return_value={"job":{"id":"one","state":"completed","snapshot":json.dumps({"public_research":data})}})
        gateway=Gateway("fixture",transport)
        self.assertEqual(json.loads(gateway.browse(URL))["gateway_job"],"one")
        self.assertEqual(transport.call_args.args[0]["question"],"Read "+URL)
        self.assertFalse(transport.call_args.args[0]["remember"])
    def test_evidence_corruption(self):
        self.job(); result=self.store.run_due(lambda u:"Evidence")
        with sqlite3.connect(self.store.path) as db: db.execute("UPDATE evidence SET body='altered'")
        with self.assertRaises(ValueError): self.store.evidence(result["evidence"])
    def test_decision(self):
        self.job(); refs=self.store.run_due(lambda u:"Evidence")["evidence"]
        options=[{"name":"A","scores":{"cost":8,"quality":2},"evidence":refs},{"name":"B","scores":{"cost":2,"quality":9},"evidence":refs}]
        result=decision(self.store,{"cost":1,"quality":3},options)
        self.assertEqual(result["ranking"][0]["option"],"B")
        self.assertEqual(result["state"],"advisory_only")
        options[0]["evidence"]=[]
        self.assertEqual(decision(self.store,{"cost":1,"quality":3},options)["state"],"insufficient_or_tied")
        options[0]["scores"]["quality"]=11
        with self.assertRaises(ValueError): decision(self.store,{"cost":1,"quality":3},options)
    def test_no_automatic_model(self):
        self.assertEqual(reason(self.store,{"mode":"draft","question":"Explain"} )["state"],"abstained")
        model=Mock(return_value="draft")
        self.approve("Explain private gateway")
        result=reason(self.store,{"mode":"draft","question":"Explain"},model)
        self.assertEqual(result["state"],"unverified_model_draft")
        model.assert_called_once_with("Explain")
    def test_gateway_uses_existing_permissions(self):
        transport=Mock(side_effect=[{"job":{"id":"one","state":"queued"}},{"job":{"id":"one","state":"completed","answer":"Draft"}}])
        result=Gateway("fixture",transport).draft("Question",delay=0)
        self.assertEqual(result["state"],"unverified")
        self.assertFalse(transport.call_args_list[0].args[0]["remember"])
        self.assertEqual(transport.call_args_list[1].args[0],{"action":"status","id":"one"})
    def test_gateway_failure_no_retry(self):
        transport=Mock(side_effect=PermissionError)
        with self.assertRaises(PermissionError): Gateway("fixture",transport).draft("Question")
        transport.assert_called_once()
    def test_gateway_timeout_no_retry(self):
        transport=Mock(return_value={"job":{"id":"one","state":"queued"}})
        r=Gateway("fixture",transport).draft("Question",timeout=0)
        self.assertEqual(r["state"],"unavailable_or_pending")
        transport.assert_called_once()

if __name__=="__main__": unittest.main()

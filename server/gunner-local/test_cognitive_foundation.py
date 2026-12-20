import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from runtime import Jobs, grounded_health, infrastructure_question, terminology_answer, recent_dialogue, safe_preview
from test_runtime import FakeMemory

class CognitiveFoundationTests(unittest.TestCase):
    def test_terminology_and_context(self):
        history=[{"question":"How are your systems operating?","answer":"My court intelligence engine is operating."}]
        self.assertIn("I meant Core Intelligence Engine",terminology_answer("Do you mean core intelligence, or count intelligence?",history))
        self.assertIn("Core Intelligence Engine",recent_dialogue(history)[0]["answer"])
        self.assertIsNone(terminology_answer("Describe military intelligence",history))
        self.assertEqual(safe_preview("The court intelligence engine works."),"The Core Intelligence Engine works.")
        self.assertTrue(infrastructure_question("Gunner, how are your systems operating?"))
    def test_health_uses_measurements_and_not_model(self):
        report={"captured_at":"2026-12-16T17:49:33+00:00","state":"checks_passed","core_readiness":{"database":"ready","language_model":"installed","owner_gateway":"anonymous_blocked"},"services":{"ollama":{"state":"running"}},"memory":{"MemAvailable_kib":4194304},"issues":[]}
        with tempfile.TemporaryDirectory() as tmp,patch("runtime.infrastructure_status",return_value=report):
            j=Jobs(Path(tmp)/"jobs.db")
            job=j.start("owner","How are your systems operating?",{},False,"chat")
            self.assertTrue(j.run_one(FakeMemory(),lambda *a,**k:self.fail("Health must not be generated"),lambda:None))
            result=j.get("owner",job["id"])
            self.assertEqual(result["state"],"completed")
            self.assertIn("4.00 GiB",result["answer"])
            self.assertIn("infrastructure_report",result["snapshot"])
    def test_stale_and_unavailable(self):
        with patch("runtime.infrastructure_status",return_value={"state":"stale","captured_at":"old"}):
            self.assertIn("cannot verify",grounded_health()[0])
        with patch("runtime.infrastructure_status",side_effect=FileNotFoundError):
            self.assertIn("cannot confirm",grounded_health()[0])
    def test_correction_skips_model(self):
        with tempfile.TemporaryDirectory() as tmp:
            j=Jobs(Path(tmp)/"jobs.db")
            job=j.start("owner","Do you mean core intelligence, or count intelligence?",{},False,"chat")
            self.assertTrue(j.run_one(FakeMemory(),lambda *a,**k:self.fail("Correction must not be generated"),lambda:None))
            self.assertIn("terminology error",j.get("owner",job["id"])["answer"])
if __name__=="__main__":unittest.main()

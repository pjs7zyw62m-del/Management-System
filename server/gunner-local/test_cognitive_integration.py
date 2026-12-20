import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch

from runtime import Jobs, generate_chat, safe_preview
from test_runtime import FakeMemory

class CognitiveIntegrationTests(unittest.TestCase):

    def test_statistical_preview_screening(self):
        self.assertEqual(
            safe_preview("VOSTEK measured 28% higher concealment."),
            ""
        )

    def test_qwen_generation_settings(self):
        calls = []

        def chat(url, body, timeout):
            calls.append(body)
            return {
                "message": {"content": "Verified test answer."},
                "done": True,
                "done_reason": "stop"
            }

        with patch("runtime.MODEL", "qwen3:8b"):
            answer, meta = generate_chat(
                [{"role": "system", "content": "Test"}],
                "Explain a concept",
                chat,
                lambda: None
            )

        self.assertIs(calls[0]["think"], False)
        self.assertEqual(answer, "Verified test answer.")
        self.assertTrue(meta["complete"])

    def test_statistical_claim_withheld_in_job(self):
        with tempfile.TemporaryDirectory() as root:
            jobs = Jobs(Path(root) / "jobs.db")
            job = jobs.start(
                "a", "Explain a concept", {}, False
            )

            def stream(body, on_text):
                text = "VOSTEK measured 28% higher concealment."
                on_text(text)
                self.assertEqual(
                    jobs.get("a", job["id"])["partial_answer"],
                    ""
                )
                return {
                    "message": {"content": text},
                    "done": True,
                    "done_reason": "stop"
                }

            self.assertTrue(jobs.run_one(
                FakeMemory(),
                lambda *a, **k: self.fail("Unexpected call"),
                lambda: None,
                stream
            ))

            row = jobs.get("a", job["id"])
            self.assertEqual(row["state"], "completed")
            self.assertNotIn("28%", row["answer"])
            self.assertEqual(row["partial_answer"], "")

if __name__ == "__main__":
    unittest.main()

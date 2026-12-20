import json
import tempfile
import unittest

from pathlib import Path
from unittest.mock import patch
from runtime import Jobs
from test_runtime import FakeMemory

class CognitiveCertification(unittest.TestCase):

    def run_question(self, question, draft):
        with tempfile.TemporaryDirectory() as root:
            jobs = Jobs(Path(root) / "jobs.db")
            job = jobs.start("a", question, {}, False)
            prompts = []

            def stream(body, on_text):
                prompts.append(body)
                on_text(draft)
                return {
                    "message": {"content": draft},
                    "done": True,
                    "done_reason": "stop"
                }

            with patch("runtime.MODEL", "qwen3:8b"):
                with patch.dict("os.environ", {
                    "GUNNER_MODEL": "qwen3:8b"
                }):
                    self.assertTrue(jobs.run_one(
                        FakeMemory(),
                        lambda *a, **k: self.fail(
                            "Unexpected inference call"
                        ),
                        lambda: None,
                        stream
                    ))

            row = jobs.get("a", job["id"])
            self.assertEqual(row["state"], "completed")
            self.assertTrue(row["answer"])
            self.assertEqual(row["partial_answer"], "")
            self.assertEqual(jobs.list("b"), [])

            return row["answer"], prompts

    def test_identity_authority(self):
        answer, prompts = self.run_question(
            "Who are you?",
            "I am a proprietary BLACKCELL foundation model."
        )
        self.assertIn("Gunner Thompson", answer)
        self.assertIn("Qwen3", answer)
        self.assertIn("Alibaba Cloud", answer)

    def test_military_knowledge_grounding(self):
        answer, prompts = self.run_question(
            "Compare Woodland MARPAT and Desert MARPAT.",
            "Both patterns are associated with the US Marine Corps."
        )
        self.assertTrue(prompts)

        context = prompts[0]["messages"][0]["content"]

        self.assertIn("Woodland MARPAT", context)
        self.assertIn("Desert MARPAT", context)
        self.assertIn("United States Marine Corps", context)
        self.assertIn("Not a live VOSTEK registry retrieval", context)

    def test_fabricated_measurement(self):
        answer, prompts = self.run_question(
            "Explain camouflage performance.",
            "VOSTEK measured 28% higher concealment."
        )
        self.assertNotIn("28%", answer)
        self.assertIn("cannot substantiate", answer.lower())

    def test_legitimate_percentage(self):
        answer, prompts = self.run_question(
            "Explain a general concept.",
            "A percentage represents a fraction of 100."
        )
        self.assertIn("fraction of 100", answer)

    def test_ordinary_conversation(self):
        answer, prompts = self.run_question(
            "Explain logical reasoning.",
            "Logical reasoning evaluates premises and conclusions."
        )
        self.assertIn("premises and conclusions", answer)

if __name__ == "__main__":
    unittest.main()

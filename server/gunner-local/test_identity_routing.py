import unittest
from unittest.mock import patch
from runtime import capability_answer

class IdentityRoutingTests(unittest.TestCase):

    def test_verified_identity(self):
        with patch("runtime.MODEL", "qwen3:8b"):
            with patch.dict("os.environ", {
                "GUNNER_MODEL": "qwen3:8b"
            }):
                answer = capability_answer("Who are you?")
                self.assertIn("Gunner Thompson", answer)
                self.assertIn("Qwen3", answer)
                self.assertIn("Alibaba Cloud", answer)

    def test_foundation_question(self):
        with patch("runtime.MODEL", "qwen3:8b"):
            with patch.dict("os.environ", {
                "GUNNER_MODEL": "qwen3:8b"
            }):
                answer = capability_answer(
                    "What is your foundation model?"
                )
                self.assertIn("Qwen3", answer)

    def test_configuration_mismatch(self):
        with patch("runtime.MODEL", "qwen3:8b"):
            with patch.dict("os.environ", {
                "GUNNER_MODEL": "unverified-model"
            }):
                answer = capability_answer("Who are you?")
                self.assertIn("could not be verified", answer)

    def test_owner_identity_preserved(self):
        answer = capability_answer("Who am I?")
        self.assertIn("Director", answer)

    def test_capabilities_preserved(self):
        answer = capability_answer(
            "What are your capabilities?"
        )
        self.assertIn("server-reported capabilities", answer)

if __name__ == "__main__":
    unittest.main()

import unittest
from identity_authority import (
    identity_record,
    identity_question,
    render_identity,
)

class IdentityAuthorityTests(unittest.TestCase):

    def test_verified_model(self):
        r = identity_record("qwen3:8b", "qwen3:8b")
        self.assertTrue(r["configuration_verified"])
        self.assertEqual(r["foundation_model"], "qwen3:8b")

    def test_mismatched_configuration(self):
        r = identity_record("qwen3:8b", "unknown")
        self.assertFalse(r["configuration_verified"])
        self.assertIsNone(r["foundation_model"])

    def test_missing_configuration(self):
        r = identity_record("qwen3:8b", None)
        self.assertFalse(r["configuration_verified"])

    def test_foundation_attribution(self):
        r = identity_record("qwen3:8b", "qwen3:8b")
        self.assertEqual(r["foundation_developer"], "Alibaba Cloud")
        self.assertEqual(
            r["architecture_developer"],
            "BLACKCELL Corporation"
        )

    def test_identity_question(self):
        self.assertTrue(identity_question(
            "Gunner, identify yourself and your foundation model."
        ))

    def test_unrelated_question(self):
        self.assertFalse(identity_question("Calculate 17 times 19."))

    def test_uniform_question(self):
        self.assertFalse(identity_question(
            "Explain Woodland MARPAT and Desert MARPAT."
        ))

    def test_truthful_response(self):
        answer = render_identity("qwen3:8b", "qwen3:8b")
        self.assertIn("Qwen3 8B", answer)
        self.assertIn("Alibaba Cloud", answer)

    def test_fail_closed(self):
        answer = render_identity("qwen3:8b", None)
        self.assertIn("could not be verified", answer)

if __name__ == "__main__":
    unittest.main()

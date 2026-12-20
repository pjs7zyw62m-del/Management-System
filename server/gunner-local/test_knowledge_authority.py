import unittest
from knowledge_authority import lookup, evidence_context

class KnowledgeAuthorityTests(unittest.TestCase):

    def test_woodland_branch(self):
        records = lookup("Woodland MARPAT")
        self.assertEqual(len(records), 1)
        self.assertEqual(
            records[0]["branch"],
            "United States Marine Corps"
        )

    def test_desert_branch(self):
        records = lookup("Desert MARPAT")
        self.assertEqual(len(records), 1)
        self.assertEqual(
            records[0]["branch"],
            "United States Marine Corps"
        )

    def test_comparison(self):
        self.assertEqual(
            len(lookup("Woodland MARPAT vs Desert MARPAT")),
            2
        )

    def test_unknown_pattern(self):
        self.assertEqual(lookup("Unknown camouflage"), [])

    def test_no_invented_statistics(self):
        for r in lookup("MARPAT"):
            self.assertIsNone(r["performance_metrics"])

    def test_reference_transparency(self):
        for r in lookup("MARPAT"):
            self.assertFalse(r["source_verified_live"])

    def test_record_isolation(self):
        records = lookup("Woodland MARPAT")
        records[0]["branch"] = "Incorrect"
        self.assertEqual(
            lookup("Woodland MARPAT")[0]["branch"],
            "United States Marine Corps"
        )

    def test_grounding_context(self):
        context = evidence_context("Compare MARPAT patterns")
        self.assertIn("United States Marine Corps", context)
        self.assertIn("Do not invent", context)
        self.assertIn("Not a live VOSTEK", context)

    def test_unrelated_context(self):
        self.assertEqual(evidence_context("Calculate 17 x 19"), "")

if __name__ == "__main__":
    unittest.main()

import unittest
from statistical_integrity import (
    inspect_statistics,
    enforce_statistics,
)

class StatisticalIntegrityTests(unittest.TestCase):

    def test_fabricated_vostek_metric(self):
        result = enforce_statistics(
            "VOSTEK Analysis: Demonstrates 28% higher concealment."
        )
        self.assertFalse(result["accepted"])

    def test_blackcell_metric(self):
        self.assertFalse(enforce_statistics(
            "BLACKCELL achieved 99% accuracy."
        )["accepted"])

    def test_decimal_metric(self):
        self.assertFalse(enforce_statistics(
            "VOSTEK reports 98.5% confidence."
        )["accepted"])

    def test_written_percentage(self):
        self.assertFalse(enforce_statistics(
            "VOSTEK reports 28 percent improvement."
        )["accepted"])

    def test_mathematics_preserved(self):
        self.assertTrue(enforce_statistics(
            "17 multiplied by 19 equals 323."
        )["accepted"])

    def test_general_percentage(self):
        self.assertTrue(enforce_statistics(
            "25% of 100 is 25."
        )["accepted"])

    def test_uniform_facts_preserved(self):
        self.assertTrue(enforce_statistics(
            "Woodland MARPAT is a US Marine Corps pattern."
        )["accepted"])

    def test_no_metric(self):
        self.assertEqual(
            inspect_statistics("VOSTEK is a uniform registry."),
            []
        )

    def test_rejected_claim_not_released(self):
        result = enforce_statistics(
            "VOSTEK measured 28% higher concealment."
        )
        self.assertNotIn("28%", result["answer"])

if __name__ == "__main__":
    unittest.main()

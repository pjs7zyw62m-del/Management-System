import tempfile
import unittest
from engine import Store
from service import dispatch

class DailyReportTests(unittest.TestCase):
    def test_daily_rollover_and_owner_isolation(self):
        with tempfile.TemporaryDirectory() as root:
            store=Store(root)
            reports=store.daily_reports
            reports.today=lambda:"2026-12-16"
            first=dispatch(store,"owner-a",{"action":"daily_report_list"})["today"]
            self.assertEqual(first["metrics"][0]["completed"],0)
            reports.event("owner-a","comparisons")
            reports.event("owner-a","comparisons")
            live=reports.list("owner-a")["today"]
            self.assertEqual(live["metrics"][0]["completed"],2)
            self.assertEqual(live["metrics"][0]["target"],first["metrics"][0]["target"])
            self.assertEqual(reports.list("owner-b")["today"]["metrics"][0]["completed"],0)
            reports.today=lambda:"2026-12-17"
            reports.tick()
            result=reports.list("owner-a")
            self.assertEqual(result["today"]["day"],"2026-12-17")
            self.assertEqual(result["history"][0]["state"],"final")
            self.assertEqual(result["history"][0]["metrics"][0]["completed"],2)
            self.assertEqual(result["today"]["metrics"][0]["completed"],0)
            self.assertEqual(Store(root).daily_reports.path,reports.path)
            self.assertEqual(reports.list("owner-a")["history"],result["history"])

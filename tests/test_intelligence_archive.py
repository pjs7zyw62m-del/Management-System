import importlib.util
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

spec = importlib.util.spec_from_file_location(
    "archive", Path(__file__).resolve().parents[1] / "scripts/blackcell-intelligence-archive.py")
archive = importlib.util.module_from_spec(spec)
spec.loader.exec_module(archive)

class ArchiveTests(unittest.TestCase):
    def test_retention_deduplication_and_export_integrity(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            source = directory / "feed.json"
            with archive.opened(directory) as db:
                original = {"updatedAt": "2026-12-14T00:00:00+00:00",
                            "reports": [{"title": "First public report"}]}
                source.write_text(json.dumps(original))
                first = archive.archive(db, "feed", source)
                self.assertEqual(first, archive.archive(db, "feed", source))
                original["reports"][0]["title"] = "Corrected public report"
                source.write_text(json.dumps(original))
                second = archive.archive(db, "feed", source)
                self.assertNotEqual(first, second)
                self.assertEqual(2, len(list(archive.records(db))))
                self.assertEqual(1, len(list(archive.records(db, query="First public"))))
                self.assertEqual(2, db.execute("SELECT count(*) FROM observations").fetchone()[0])
                with self.assertRaises(sqlite3.IntegrityError):
                    db.execute("DELETE FROM snapshots")
                db.rollback()
                with self.assertRaises(sqlite3.IntegrityError):
                    db.execute("UPDATE snapshots SET source_time='changed'")
                db.rollback()
                source.write_text('{"reports":[]}')
                with self.assertRaises(ValueError):
                    archive.archive(db, "feed", source)
                self.assertEqual(2, len(list(archive.records(db))))
                archive.verify(db)
                archive.render(db, directory, None, "", None)
                page = (directory / "archive-index.html").read_text()
                self.assertIn("First public report", page)
                self.assertIn("Corrected public report", page)

if __name__ == "__main__":
    unittest.main()

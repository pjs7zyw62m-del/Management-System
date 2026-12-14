import sqlite3
import tempfile
import unittest
from pathlib import Path
from evaluate import score, persist


def fixture():
    return {"scope": "synthetic-textile-swatches", "engine": "fixture-only",
            "artifact_sha256": "0" * 64,
            "queries": [
                {"query": "q1", "relevant": ["a"], "ranked": ["a", "b"]},
                {"query": "q2", "relevant": ["c"], "ranked": ["b", "c"]},
                {"query": "q3", "relevant": ["d"], "ranked": []}]}


class EvaluationTests(unittest.TestCase):
    def test_metrics(self):
        r = score(fixture())
        self.assertEqual(r["hits_at_1"], 1)
        self.assertEqual(r["hits_at_5"], 2)
        self.assertAlmostEqual(r["mean_reciprocal_rank"], 0.5)

    def test_duplicate_query(self):
        f = fixture()
        f["queries"].append(f["queries"][0])
        with self.assertRaises(ValueError):
            score(f)

    def test_duplicate_candidate(self):
        f = fixture()
        f["queries"][0]["ranked"] = ["a", "a"]
        with self.assertRaises(ValueError):
            score(f)

    def test_self_match(self):
        f = fixture()
        f["queries"][0]["ranked"] = ["q1"]
        with self.assertRaises(ValueError):
            score(f)

    def test_scope(self):
        f = fixture()
        f["scope"] = "other"
        with self.assertRaises(ValueError):
            score(f)

    def test_history(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "test.sqlite3"
            a = persist(p, score(fixture()), "a" * 64)
            b = persist(p, score(fixture()), "a" * 64)
            self.assertNotEqual(a["run_id"], b["run_id"])
            with sqlite3.connect(p) as db:
                self.assertEqual(db.execute("SELECT count(*) FROM evaluation_runs").fetchone()[0], 2)
                self.assertEqual(db.execute("PRAGMA integrity_check").fetchone()[0], "ok")


if __name__ == "__main__":
    unittest.main()

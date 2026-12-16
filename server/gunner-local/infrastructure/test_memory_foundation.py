import tempfile
import unittest
from pathlib import Path
from runtime import Jobs, archive_recall
from test_runtime import FakeMemory

class MemoryFoundationTests(unittest.TestCase):
    def test_approved_search_and_owner_isolation(self):
        with tempfile.TemporaryDirectory() as tmp:
            j=Jobs(Path(tmp)/"jobs.db")
            j.learning.add("a","correction","The official project title is Raven Atlas.")
            j.learning.add("a","fact","Raven pending text",state="pending")
            archived=j.learning.add("a","fact","Raven obsolete text")
            j.learning.review("a",archived,"archive")
            j.learning.add("b","fact","Raven other owner")
            self.assertEqual(j.learning.context("a","What is Raven?"),["correction: The official project title is Raven Atlas."])
            self.assertEqual(j.learning.context("a","What is unrelated?"),[])
            answer=archive_recall(j,"a","Raven")
            self.assertIn("Raven Atlas",answer)
            for secret in ("pending text","obsolete text","other owner"):self.assertNotIn(secret,answer)
    def test_global_approved_preference_without_keyword_overlap(self):
        with tempfile.TemporaryDirectory() as tmp:
            j=Jobs(Path(tmp)/"jobs.db")
            j.learning.add("a","preference","Use concise reports.")
            j.learning.add("a","preference","Unapproved preference",state="pending")
            j.learning.add("b","preference","Other owner preference")
            self.assertEqual(j.learning.context("a","Discuss Atlas"),["preference: Use concise reports."])
            self.assertEqual(j.learning.context("b","Discuss Atlas"),["preference: Other owner preference"])
            self.assertNotIn("Use concise reports",archive_recall(j,"a","Atlas"))
    def test_explicit_save_and_recall_without_model(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"jobs.db";j=Jobs(path)
            job=j.start("a","Save approved correction: The project is called Raven Atlas.",{},False,"chat")
            def no_model(*a,**k):self.fail("Explicit memory command invoked inference")
            j.run_one(FakeMemory(),no_model,lambda:None)
            self.assertIn("saved as an owner-approved correction",j.get("a",job["id"])["answer"])
            j=Jobs(path)
            job=j.start("a","Recall memory: Raven",{},False,"chat")
            j.run_one(FakeMemory(),no_model,lambda:None)
            self.assertIn("Raven Atlas",j.get("a",job["id"])["answer"])
            self.assertNotIn("Raven Atlas",archive_recall(j,"b","Raven"))
    def test_historical_questions_recalled_without_relabeling_as_facts(self):
        with tempfile.TemporaryDirectory() as tmp:
            j=Jobs(Path(tmp)/"jobs.db")
            j.start("a","Discuss the Atlas project",{},False,"chat")
            j.run_one(FakeMemory(),lambda *a,**k:{"message":{"content":"A tentative proposal."},"done_reason":"stop"},lambda:None)
            answer=archive_recall(j,"a","Atlas")
            self.assertIn("Discuss the Atlas project",answer)
            self.assertIn("Historical response (not independently verified)",answer)
if __name__=="__main__":unittest.main()

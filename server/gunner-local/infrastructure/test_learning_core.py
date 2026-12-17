import tempfile,unittest,json,uuid
from pathlib import Path
from contextlib import closing
from unittest.mock import patch
from runtime import Jobs,archive_recall,access_manifest

class LearningTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path=Path(tmp.name)/"jobs.sqlite"
        self.j=Jobs(self.path)
    def ask(self,s,o="a"):
        job=self.j.start(o,"Learning "+s,{})
        self.j.run_one(None,chat=lambda *a,**k:self.fail("model called"),guard=lambda:None)
        answer=self.j.get(o,job["id"])["answer"]
        self.assertTrue(answer,s)
        return answer
    def note(self,s="propose Marine | pattern | woodland | handbook"):
        r=self.ask(s)
        self.assertIn("Pending review",r)
        return r.split()[2].rstrip(".")
    def test_review(self):
        i=self.note()
        self.assertFalse(self.j.intel.context("a","Marine"))
        self.assertNotIn("woodland",archive_recall(self.j,"a","Marine"))
        self.ask("verify "+i)
        self.j=Jobs(self.path)
        self.assertIn("owner-verified",self.ask("recall Marine"))
        self.assertIn("woodland",archive_recall(self.j,"a","Marine"))
        self.assertIn("handbook",self.ask("history"))
        self.assertIn("Marine",self.ask("topics"))
        self.ask("dispute "+i)
        self.assertFalse(self.j.intel.context("a","Marine"))
        self.assertIn(i,self.ask("conflicts"))
    def test_corrections(self):
        i=self.note();self.ask("approve "+i)
        k=self.note("correct "+i+" | desert | updated manual")
        self.assertIn("woodland",self.ask("recall Marine"))
        self.ask("approve "+k)
        self.assertIn("superseded",self.ask("show "+i))
        self.assertIn("immutable",self.ask("approve "+i))
        self.assertNotIn("woodland",self.ask("recall Marine"))
        self.assertIn("desert",self.ask("recall Marine"))
    def test_conflict(self):
        i=self.note();self.ask("approve "+i)
        self.assertIn("Duplicate",self.ask("propose marine | PATTERN | Woodland | other"))
        k=self.note("propose marine | pattern | alternate | other")
        self.assertIn("Conflict",self.ask("approve "+k))
        self.assertIn(k,self.ask("conflicts"))
    def test_age(self):
        i=self.note();self.ask("approve "+i)
        with patch("learning_core.time.time",return_value=2200000000):
            self.assertFalse(self.j.intel.context("a","Marine"))
            self.assertIn(i,self.ask("stale"))
    def test_scope(self):
        i=self.note();self.ask("approve "+i)
        for cmd in ("show "+i,"approve "+i,"history","recall Marine","find Marine","topics","correct "+i+" | change | me"):
            self.assertNotIn("woodland",self.ask(cmd,"b"))
        self.assertFalse(self.j.intel.context("b","Marine"))
        with self.assertRaises(ValueError):self.ask("journal topic | password=abc | chat")
    def test_graph(self):
        i=self.note();k=self.note("journal clothing | textile study | manual")
        for x in (i,k):self.ask("approve "+x)
        self.ask("link "+i+" | made of | "+k)
        self.assertIn("made of",self.ask("show "+i))
        self.assertIn("textile",self.ask("recall Marine"))
        self.ask("archive "+k)
        self.assertNotIn("textile",self.ask("recall Marine"))
    def test_rating(self):
        for _ in range(2):
            job=self.j.start("a","Show capability status",{})
            self.j.run_one(None,guard=lambda:None)
            self.ask("rate last | wrong | counting")
        i=self.note();self.ask("approve "+i)
        self.ask("check "+i+" | Marine")
        self.ask("check "+i+" | unrelated")
        result=self.ask("metrics")
        for s in ("1/2 recall hits","0/2 rated correct","counting (2)"):self.assertIn(s,result)
        self.assertNotIn("counting",self.ask("metrics","b"))
    def test_cite(self):
        i=str(uuid.uuid4())
        with closing(self.j.connect()) as d,d:
            d.execute("INSERT INTO jobs(owner,id,created,state,question,snapshot,remember,mode) VALUES('a',?,'2026','completed','Example',?,0,'chat')",(i,json.dumps({"public_research":{"sources":[{"title":"Example","excerpt":"test body"}]}})))
        self.assertIn("unavailable",self.ask("cite gear | test | "+i,"b"))
        k=self.note("cite gear | test | "+i)
        self.assertIn(i,self.ask("show "+k))
        self.assertIn(k,self.ask("journal"))
        self.assertIn("matches: 1",self.ask("evidence "+k+" | "+i))
        self.assertNotIn("matches: 1",self.ask("evidence "+k+" | "+i,"b"))
        self.assertFalse(self.j.intel.context("a","gear"))
    def test_prompt(self):
        i=self.note();self.ask("approve "+i)
        self.ask("journal Marine | hiddennote | manual")
        job=self.j.start("a","Tell me about Marine pattern",{})
        seen=[]
        def fake(url,body,timeout):
            seen.append(str(body["messages"]))
            return {"message":{"content":"Example"},"done":True,"done_reason":"stop"}
        self.j.run_one(None,chat=fake,guard=lambda:None)
        self.assertIn("woodland",str(seen))
        self.assertNotIn("hiddennote",str(seen))
    def test_permissions(self):
        self.assertIn("Learning propose",self.ask("help"))
        self.assertEqual({x["key"]:x["state"] for x in access_manifest()["capabilities"]}["admin.write"],"denied")

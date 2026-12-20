import json, os, tempfile, unittest, uuid
from unittest.mock import patch
from pathlib import Path
from contextlib import closing
import runtime as r
import web_research as w

@patch.dict(os.environ,{"GUNNER_WEB_ENABLED":"1","GUNNER_IMAGE_ENABLED":"1"})
class Desk(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.jobs=r.Jobs(Path(tmp.name)/"test.db")
        self.id=str(uuid.uuid4())
        with closing(self.jobs.connect()) as db,db:
            db.execute("INSERT INTO jobs(owner,id,created,state,question,snapshot,remember,mode) VALUES('a',?,'2026','completed','Search the web for bridges',?,0,'chat')",(self.id,json.dumps({"public_research":{"operation":"internet.search","sources":[{"title":"Bridge"}]}})))
    def ask(self,q,owner="a"):
        return r.desk_answer(self.jobs,owner,r.desk_request(q))
    def test_collection(self):
        self.assertIn("Saved",self.ask("Save research "+self.id))
        self.assertIn("Already",self.ask("Save research "+self.id))
        self.assertIn("No matching",self.ask("Save research "+self.id,"b"))
        self.assertNotIn(self.id,self.ask("Show my research collection","b"))
        self.assertIn(self.id,self.ask("Show my research collection"))
    def test_schedule(self):
        self.assertIn("scheduled",self.ask("Schedule daily research "+self.id))
        r.queue_due_research(self.jobs,"a")
        self.assertEqual(len(self.jobs.list("a")),1)
        with closing(self.jobs.connect()) as db,db:db.execute("UPDATE gunner_desk SET due=0")
        r.queue_due_research(self.jobs,"b")
        self.assertFalse(self.jobs.list("b"))
        with patch.object(self.jobs.access,"overrides",create=True,return_value={"internet.search":False}):
            r.queue_due_research(self.jobs,"a")
            self.assertEqual(len(self.jobs.list("a")),1)
        r.queue_due_research(self.jobs,"a")
        r.queue_due_research(self.jobs,"a")
        self.assertEqual(len(self.jobs.list("a")),2)
        self.assertIn("cancelled",self.ask("Cancel daily research "+self.id))
        self.assertNotIn(self.id,self.ask("List my research schedules"))
    def test_chat(self):
        jid=self.jobs.start("a","Show capability status",{})["id"]
        self.jobs.run_one(None,chat=lambda *a:self.fail(),guard=lambda:None)
        answer=self.jobs.get("a",jid)["answer"]
        self.assertIn("admin.write: denied",answer)
        self.assertEqual(answer.count("internet.search:"),1)
    @patch("time.sleep")
    def test_busy(self,sleep):
        busy=("application/json",'{"error":{"code":"cirrussearch-too-busy-error"}}',False)
        with self.assertRaisesRegex(w.ResearchError,"temporarily busy"):
            w.image_search("bridges",fetch=lambda url:busy)
        sleep.assert_called_once_with(2)
        responses=iter([busy,("application/json",'{"query":{"pages":[]}}',False)])
        self.assertEqual(w.image_search("bridges",fetch=lambda url:next(responses))["sources"],[])
    def test_no_fake_empty(self):
        with self.assertRaises(w.ResearchError):
            w.image_search("bridges",fetch=lambda url:("application/json",'{"error":{"code":"bad"}}',False))

import json, tempfile, unittest
from pathlib import Path
from runtime import Jobs
import reasoning_v2 as v
from test_reasoning_core import fake

class V2(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.path = Path(root.name)/"jobs.db"
        self.jobs = Jobs(self.path)

    def send(self,q,user="owner",reply=lambda *a,**kw:fake()):
        x=self.jobs.start(user,q,{})
        self.jobs.run_one(None,chat=reply,guard=lambda:None)
        r=self.jobs.get(user,x["id"])
        self.assertEqual(r["state"],"completed")
        return r["answer"]

    def test_replay(self):
        for seed in ("one","two","three"):
            for i in range(100):
                _,_,q,opts,key=v.v1.mixed(seed,i)
                self.assertEqual(v.check(q,opts)[0],key)

    def test_transfer(self):
        for seed in ("one","two","three"):
            rows=v.fresh(seed)
            self.assertEqual(rows,v.fresh(seed))
            self.assertEqual(len(set(x[2] for x in rows)),100)
            self.assertFalse(set(x[2] for x in rows)&set(x[2] for x in v.v1.BANK))
            self.assertEqual(sum(x[1]=="transfer" for x in rows),30)
            for _,skill,q,opts,key in rows:
                result=v.check(q,opts)
                if skill=="transfer":
                    self.assertIsNone(result)
                else:
                    self.assertEqual(result[0],key)

    def test_limits(self):
        self.assertEqual(v.check("1 / 2",["1/2","0.5","1"])[0],"U")
        self.assertEqual(v.check("1 / 0",["1","2","3"])[0],"U")
        self.assertEqual(v.check("Amy arrived before Tom. Tom arrived before Amy. Who arrived first?",["Tom","Amy","Ben"])[0],"U")
        self.assertIsNone(v.infer("Everyone with a pass has a red badge. Ana has a pass. Is this necessarily true, false or undetermined: Tom has a red badge?"))
        self.assertIsNone(v.infer("Leo edited report 1. Max edited it. Who edited it?"))
        self.assertIsNone(v.infer("Leo edited report 1. Max signed it. Who delivered it?"))

    def test_chat(self):
        self.assertIn("Undetermined",self.send("Everyone with a pass has a green badge. Jo has a green badge. Is this necessarily true, false or undetermined: Jo has a pass?"))
        self.assertIn("21",self.send("Calculate 3/4 of 28"))
        self.assertIn("B — Ella",self.send("Verify choices: Ella edited report 5. Jess signed it. Who edited it? | Jess | Ella | Unknown"))
        self.assertIn("Uncertain",self.send("Verify choices: 8 * 9 | 7 | 9 | 71"))

    def test_calibration(self):
        row=dict(raw="A",expected="C",confidence=100)
        self.assertFalse(v.calibration([row]*9))
        self.assertEqual(v.calibration([row]*10),{"100":1/12})

    def test_runs(self):
        self.assertIn("Paused",self.send("Run reasoning V2",reply=lambda *a,**k:{}))
        self.assertIn("10/100",self.send("Continue reasoning V2"))
        self.jobs=Jobs(self.path)
        self.assertIn("10/100",self.send("Run reasoning V2"))
        self.assertIn("active",self.send("New reasoning V2"))
        self.assertIn("Send Run",self.send("Reasoning V2 item 1","other"))
        self.assertIn("transition",self.send("Reasoning V2 item 1"))
        for _ in range(9):
            out=self.send("Continue reasoning V2")
        self.assertIn("100/100",out)
        self.assertIn("model V2 0/30 correct, 30 abstentions",out)
        self.assertIn("review imbalance",out)
        self.assertIn("V2 review IDs",self.send("Reasoning V2 mistakes"))
        self.assertIn("70/100",self.send("Reasoning V2 history"))
        self.assertIn("10/100",self.send("New reasoning V2"))

    def test_frozen(self):
        self.send("Run reasoning pilot")
        for _ in range(9):
            self.send("Continue reasoning benchmark")
        before=self.send("Reasoning history")
        self.assertIn("Offline replay",self.send("Reasoning V2 audit"))
        self.assertIn("Raw Brier / adjusted",self.send("Run reasoning V2"))
        self.assertEqual(before,self.send("Reasoning history"))
        self.assertIn("No complete",self.send("Reasoning V2 audit","another"))

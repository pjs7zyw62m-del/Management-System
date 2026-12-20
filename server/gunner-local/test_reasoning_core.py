import json,tempfile,unittest
from pathlib import Path
import reasoning_core as rc
from runtime import Jobs
import integrity_core

def fake(choice="A",confidence=100):
    return {"done":True,"message":{"content":json.dumps(dict(choice=choice,confidence=confidence))}}
class Reasoning(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.path=Path(tmp.name)/"db"
        self.jobs=Jobs(self.path)
    def send(self,q,who="one",call=lambda *a,**k:fake()):
        job=self.jobs.start(who,q,{})
        self.jobs.run_one(None,chat=call,guard=lambda:None)
        result=self.jobs.get(who,job["id"])
        self.assertEqual(result["state"],"completed")
        return result["answer"]
    def test_legacy(self):
        self.assertEqual(integrity_core.SUITE,"core-v1-0a901f6eaf")
        self.assertIsNone(rc.command("Run integrity benchmark"))
    def test_bank(self):
        self.assertEqual(len(set(x[2] for x in rc.BANK)),100)
        for seed in ("a","b","c"):
            for i in range(100):
                area,skill,q,opts,key=rc.mixed(seed,i)
                self.assertEqual(opts[rc.ABC.index(key)],rc.BANK[i][3][0])
                if area=="math":
                    x=rc.paired(lambda b:fake(),lambda:None,"test",q,opts)
                    self.assertEqual(x["assisted"],key)
                    self.assertEqual(x["tool"],"calculator")
    def test_two_pass(self):
        queries=[]
        def answer(b):
            queries.append(b)
            return fake("A" if len(queries)==1 else "C")
        x=rc.paired(answer,lambda:None,"test","Which? ",["red","blue","gray"])
        self.assertEqual(x["assisted"],"A")
        self.assertNotIn("expected",str(queries))
        self.assertNotEqual(queries[0]["messages"][1],queries[1]["messages"][1])
        self.assertIn("Uncertain",self.send("Verify choices: Which? | red | gray | blue"))
    def test_stop_and_resume(self):
        n=0
        def fail(*a,**k):
            nonlocal n
            n+=1
            return fake() if n<=4 else {}
        self.assertIn("Paused",self.send("Run reasoning pilot",call=fail))
        self.jobs=Jobs(self.path)
        self.assertIn("10/100",self.send("Continue reasoning benchmark"))
        self.assertIn("Already started",self.send("Run reasoning pilot"))
        self.assertIn("unfinished",self.send("Start new reasoning benchmark"))
        self.assertIn("start",self.send("Reasoning item 1","two"))
        self.assertIn("expected",self.send("Reasoning item 1"))
    def test_complete(self):
        self.send("Run reasoning pilot")
        for _ in range(9):out=self.send("Continue reasoning benchmark")
        self.assertIn("100/100",out)
        self.assertIn("40/40",out)
        self.assertIn("60 abstentions",out)
        self.assertIn("Items to review",self.send("Reasoning mistakes"))
        self.assertIn("10/100",self.send("Start new reasoning benchmark"))
        self.assertIn("/100 correct",self.send("Reasoning history"))
    def test_math(self):
        self.assertIn("incorrect",self.send("Verify 23456 × 213 = 4997168"))
        self.assertIn("37",self.send("Calculate 25% of 120 plus 7"))
        self.assertIn("63",self.send("After spending one quarter of 84, how much remains?"))
        self.assertIn("Exact calculator match: B",self.send("Verify choices: 17 * 19 | 313 | 323 | 343"))
    def test_abstention(self):
        self.assertIn("0/1 correct, 1 abstentions",rc.score([{"raw":"U","expected":"B"}],"raw"))
        self.assertIn("Paused",self.send("Run reasoning benchmark",call=lambda *a,**k:fake("A",101)))

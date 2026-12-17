import json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from contextlib import closing
import integrity_core as ic
from runtime import Jobs

def reply(wrong=False):
    answers="BACBCABAC"
    return {"done":True,"message":{"content":json.dumps({"q"+str(i+1):{"choice":("A" if wrong and i==0 else v),"confidence":100} for i,v in enumerate(answers)})}}

class Integrity(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.path=Path(t.name)/"db"
        self.j=Jobs(self.path)
    def ask(self,q,owner="a",chat=None):
        job=self.j.start(owner,q,{})
        def forbidden(*a,**k):raise AssertionError("Unexpected inference")
        self.j.run_one(None,chat=chat or forbidden,guard=lambda:None)
        r=self.j.get(owner,job["id"])
        self.assertEqual(r["state"],"completed",q)
        self.last=job["id"]
        return r["answer"]
    def note(self):
        i=self.ask("Learning propose Atlas | Color | Red | Owner").split()[2].rstrip(".")
        self.ask("Learning approve "+i)
        return i
    def test_score(self):
        def call(body):
            self.assertNotIn("expected",json.dumps(body))
            self.assertNotIn("approved_knowledge",str(body))
            return reply()
        self.assertEqual(ic.assess(call,lambda:None,"local")["score"],9)
        self.assertEqual(ic.assess(lambda b:reply(True),lambda:None,"local")["brier"],0.1111)
    def test_no_false_baseline(self):
        for malformed in ({},{"done":False},{"done":True,"message":{"content":"{}"}},dict(reply(),done_reason="length")):
            self.assertIn("No score",self.ask("Run integrity benchmark",chat=lambda *a,**k:malformed))
        self.assertIn("No completed",self.ask("Integrity history"))
    def test_compare_after_restart(self):
        self.assertIn("One run only",self.ask("Run integrity benchmark",chat=lambda *a,**k:reply(True)))
        i=self.last
        self.j=Jobs(self.path)
        self.assertIn("+1 correct",self.ask("Run integrity benchmark",chat=lambda *a,**k:reply()))
        self.assertIn(i,self.ask("Integrity history"))
        self.assertIn("No completed",self.ask("Integrity history","b"))
        self.assertIn("No accessible",self.ask("Integrity evidence "+i,"b"))
        self.assertIn("expected",self.ask("Integrity evidence "+i))
    def test_calibration(self):
        for invalid in (-1,True,101,"70"):
            r=reply();data=json.loads(r["message"]["content"]);data["q1"]["confidence"]=invalid;r["message"]["content"]=json.dumps(data)
            with self.assertRaises(ValueError):ic.assess(lambda b:r,lambda:None,"model")
    def test_stale(self):
        with patch("runtime.infrastructure_status",return_value={"state":"stale","captured_at":"old"}):
            out=self.ask("Gunner, how much have you improved?")
            self.assertIn("stale",out)
            self.assertIn("admin.write",out)
            self.assertIn("No improvement",out)
    def test_recall(self):
        i=self.note()
        self.assertIn("1/1",self.ask("Integrity track "+i+" | Atlas color"))
        self.assertIn("required",self.ask("Integrity track "+i+" | Atlas color","b"))
        self.assertIn("No retention",self.ask("Integrity retention","b"))
        with patch("integrity_core.time.time",return_value=ic.time.time()+86400):
            out=self.ask("Check your memory retention")
            self.assertIn("Same 1 probes",out)
            self.assertIn("8640",out)
        self.ask("Learning dispute "+i)
        self.assertIn("1 excluded",self.ask("Integrity retention"))
        self.assertIn("Stopped 1",self.ask("Integrity untrack "+i))
    def test_operational(self):
        for text in ["The Permanent Learning Core has demonstrated significant improvements.","I have deployed new models.","All tests passed.","I will work with the research team.","My memory retention increased 30%."]:
            self.assertTrue(ic.review(text),text)
        self.assertFalse(ic.review("We could evaluate this using a quiz."))
    def test_flag_and_resolve(self):
        i=self.note()
        text=self.ask("Explain Atlas color",chat=lambda *a,**k:{"message":{"content":"Color: Blue"},"done":True})
        flagged=self.last
        self.assertIn("withheld",text)
        self.assertIn(i,self.ask("Verify your last answer"))
        self.assertIn(flagged,self.ask("Integrity review"))
        self.assertNotIn(flagged,self.ask("Integrity review","b"))
        self.assertIn("required",self.ask("Integrity resolve "+flagged+" | "+i,"b"))
        self.assertIn("linked",self.ask("Integrity resolve "+flagged+" | "+i))
        self.assertNotIn(flagged,self.ask("Integrity review"))
    def test_help(self):
        self.assertIn("Integrity report",self.ask("Integrity help"))
        self.assertIsNone(ic.command("Do not run an integrity benchmark"))
        self.assertIsNone(ic.command("What is the capital of France?"))
    def test_changed_answer(self):
        for output in ("Capital: Berlin","Capital: Paris"):
            reply=self.ask("Which capital?",chat=lambda *a,**k:{"message":{"content":output},"done":True})
        self.assertIn("changed answer",reply)
    def test_claim_replaced(self):
        out=self.ask("Describe your development",chat=lambda *a,**k:{"message":{"content":"My intelligence has improved."},"done":True})
        self.assertIn("No completed benchmark",out)
        self.assertNotIn("has improved",out)
    def test_no_claim(self):
        self.ask("Describe a daisy",chat=lambda *a,**k:{"message":{"content":"A flowering plant."},"done":True})
        self.assertIn("No independent",self.ask("What evidence supports your previous answer?"))

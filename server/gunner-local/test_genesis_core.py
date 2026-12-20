import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from runtime import Jobs, OLLAMA, archive_recall
from genesis_core import LOCAL_MODEL, verification, command


def reply(answer="323"):
    return {"model": LOCAL_MODEL, "done": True, "done_reason": "stop",
            "message": {"content": json.dumps({"answer": answer}), "thinking": "not retained"}}


class GenesisTests(unittest.TestCase):
    def setUp(self):
        root=tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.path=Path(root.name)/"jobs.db"
        self.jobs=Jobs(self.path)

    def ask(self, q, owner="a", teacher=None, guard=lambda:None):
        job=self.jobs.start(owner, "Genesis "+q, {}, True)
        self.assertTrue(self.jobs.run_one(None, teacher or (lambda *a,**k:self.fail("unexpected model call")), guard))
        row=self.jobs.get(owner,job["id"])
        self.assertEqual(row["state"],"completed",row)
        self.assertEqual(row["memory_status"],"GENESIS command")
        return row["answer"]

    def enable(self):
        self.assertIn("Teacher enabled",self.ask("enable local-qwen | public study"))

    def packet(self, answer="323"):
        result=self.ask("learn local-qwen | arithmetic | multiplication | 17*19",teacher=lambda *a,**k:reply(answer))
        self.assertIn("GENESIS packet",result)
        return result.split()[2].rstrip(":")

    def test_permission_required_and_no_network(self):
        self.assertIn("not enabled", self.ask("learn local-qwen | arithmetic | multiplication | 17*19"))
        self.assertIn("not enabled", self.ask("import import-other | history | fact | What? | Text | source"))
        self.assertIn("No records",self.ask("pending"))

    def test_local_acquisition_and_review_persist(self):
        self.enable()
        def teacher(url, body, timeout):
            self.assertEqual(url,OLLAMA+"/api/chat")
            self.assertEqual(body["model"],LOCAL_MODEL)
            self.assertEqual(body["messages"][-1]["content"],"17*19")
            self.assertNotIn("owner",str(body["messages"]))
            self.assertFalse(body["think"])
            self.assertLessEqual(body["options"]["num_predict"],220)
            return reply()
        result=self.ask("learn local-qwen | arithmetic | multiplication | 17*19",teacher=teacher)
        packet=result.split()[2].rstrip(":")
        self.assertIn("pending; calculator-match", result)
        self.assertEqual(self.jobs.intel.context("a","multiplication"),[])
        self.assertNotIn("323",archive_recall(self.jobs,"a","multiplication"))
        self.assertIn("answer: 323",self.ask("show "+packet))
        self.assertNotIn("not retained",self.ask("show "+packet))
        self.assertIn("Promoted",self.ask("approve "+packet+" | calculator"))
        self.jobs=Jobs(self.path)
        self.assertIn("323",self.ask("recall multiplication"))
        self.assertIn("promoted=1",self.ask("status"))
        self.assertIn("Packet unavailable",self.ask("show "+packet,"b"))
        self.assertNotIn("323",self.ask("recall multiplication","b"))
        self.assertTrue(any(e["operation"]=="genesis.acquire" for e in self.jobs.access.history("a")))

    def test_wrong_teacher_answer_never_promotes(self):
        self.enable()
        p=self.packet("343")
        self.assertIn("calculator-mismatch",self.ask("show "+p))
        self.assertIn("Only pending",self.ask("approve "+p+" | calculator"))
        self.assertNotIn("343",self.ask("recall multiplication"))

    def test_manual_import_owner_review(self):
        self.ask("enable import-permitted | permitted reuse in private knowledge")
        result=self.ask("import import-permitted | astronomy | subject | What is astronomy? | Study of celestial objects. | reviewed textbook")
        p=result.split()[2].rstrip(":")
        self.assertIn("owner-review-required",result)
        self.assertEqual(self.jobs.intel.context("a","astronomy"),[])
        self.assertIn("not completed",self.ask("approve "+p))
        self.assertIn("Promoted",self.ask("approve "+p+" | compared with textbook"))
        self.assertIn("Study of celestial objects",self.ask("recall astronomy"))

    def test_reject_and_duplicate(self):
        self.enable()
        p=self.packet()
        self.assertIn("Duplicate",self.ask("learn local-qwen | arithmetic | multiplication | 17*19",teacher=lambda *a,**k:reply()))
        self.assertIn("rejected",self.ask("reject "+p))
        self.assertIn("Only pending",self.ask("approve "+p+" | calculator"))

    def test_revocation(self):
        self.enable()
        p=self.packet()
        self.ask("disable local-qwen")
        self.assertIn("not enabled",self.ask("approve "+p+" | calculator"))
        self.assertIn("not enabled",self.ask("learn local-qwen | arithmetic | multiplication | 17*19"))

    def test_access_policy(self):
        self.jobs.access.set_policy("a","genesis.acquire",False)
        self.assertIn("disabled by Director",self.ask("enable local-qwen | public study"))
        self.assertFalse(self.jobs.access.overrides("a")["genesis.acquire"])

    def test_conflicts_transaction_rollback(self):
        self.enable()
        p=self.packet()
        job=self.jobs.start("a","Learning propose arithmetic | multiplication | Since replaced | textbook",{})
        self.jobs.run_one(None,guard=lambda:None)
        old=self.jobs.get("a",job["id"])["answer"].split()[2].rstrip(".")
        self.jobs.start("a","Learning approve "+old,{})
        self.jobs.run_one(None,guard=lambda:None)
        self.assertIn("conflict or duplicate",self.ask("approve "+p+" | calculator"))
        self.assertIn("state: pending",self.ask("show "+p))
        self.assertEqual(len(self.jobs.intel.context("a","multiplication")),1)

    def test_failed_attempt_rate_limited(self):
        self.enable()
        with patch("genesis_core.DAILY_CAP",1):
            self.assertIn("not complete",self.ask("learn local-qwen | arithmetic | multiplication | 17*19",teacher=lambda *a,**k:{"done":False}))
            self.assertIn("Daily acquisition limit",self.ask("learn local-qwen | arithmetic | multiplication | 17*19"))

    def test_wrong_model_and_truncation(self):
        self.enable()
        for result in ({**reply(),"model":"unknown"},{**reply(),"done_reason":"length"},
                       {**reply(),"message":{"content":"not JSON"}}):
            self.assertIn("not completed",self.ask("learn local-qwen | arithmetic | multiplication | 17*19",teacher=lambda *a,**k:result))
        self.assertIn("No records",self.ask("pending"))

    def test_knowledge_gaps(self):
        self.ask("gap astronomy | What is a nebula?")
        self.assertIn("nebula",self.ask("gaps"))
        self.assertNotIn("nebula",self.ask("gaps","b"))

    def test_sensitive_data_blocked_before_job(self):
        with self.assertRaises(ValueError):
            self.jobs.start("a","Genesis import import-permitted | x | y | z | API key example | source",{})
        self.assertEqual(self.jobs.list("a"),[])
        with self.assertRaises(ValueError):
            self.jobs.start("a","Genesis help",{},mode="briefing")

    def test_arithmetic_verification(self):
        self.assertEqual(verification("arithmetic","1/3","1/3"),"calculator-match")
        self.assertEqual(verification("arithmetic","1/3","0.333"),"calculator-mismatch")
        self.assertEqual(verification("arithmetic","not an expression","42"),"calculator-unsupported")
        self.assertEqual(verification("history","What?","42"),"owner-review-required")
        self.assertIsNotNone(command("Gunner, Genesis help"))
        self.assertIsNone(command("Tell me about the genesis of stars"))

    def test_pending_import_not_used_as_chat_context(self):
        self.ask("enable import-permitted | allowed text")
        self.ask("import import-permitted | astronomy | nebula | What? | UNIQUEUNVERIFIEDTEXT | source")
        self.assertNotIn("UNIQUEUNVERIFIEDTEXT",archive_recall(self.jobs,"a","astronomy nebula"))
        job=self.jobs.start("a","Explain astronomy",{})
        def chat(url,body,timeout):
            self.assertNotIn("UNIQUEUNVERIFIEDTEXT",str(body))
            return {"message":{"content":"A science."},"done":True,"done_reason":"stop"}
        self.assertTrue(self.jobs.run_one(None,chat,lambda:None))
        self.assertEqual(self.jobs.get("a",job["id"])["answer"],"A science.")

    def test_observed_function_call_failure_retried(self):
        self.enable()
        calls=[]
        def teacher(url,body,timeout):
            calls.append(body)
            self.assertEqual(url,OLLAMA+"/api/chat")
            self.assertEqual(body["messages"][-1]["content"],"23*17")
            self.assertIn("pattern",body["format"]["properties"]["answer"])
            self.assertNotIn("391",body["messages"][0]["content"])
            return reply("math_result(23*17)" if len(calls)==1 else "391")
        result=self.ask("learn local-qwen | arithmetic | multiplication 23 by 17 | 23*17",teacher=teacher)
        self.assertEqual(len(calls),2)
        self.assertIn("rejected; calculator-mismatch",result)
        self.assertIn("Retry: GENESIS packet",result)
        self.assertIn("pending; calculator-match",result)
        self.assertEqual(self.jobs.intel.context("a","multiplication"),[])
        self.assertIn("rejected=1",self.ask("status"))
        self.assertIn("pending=1",self.ask("status"))
        self.assertIn("attempts today=2/20",self.ask("status"))

    def test_fallback_separate_provenance_and_promotion(self):
        self.enable()
        self.ask("enable local-calculator | exact arithmetic")
        calls=[]
        def teacher(*args,**kwargs):
            calls.append(1)
            return reply("math_result(23*17)" if len(calls)==1 else "392")
        result=self.ask("learn local-qwen | arithmetic | multiplication | 23*17",teacher=teacher)
        self.assertEqual(len(calls),2)
        line=next(x for x in result.splitlines() if x.startswith("Independent calculator fallback:"))
        packet=line.split()[5].rstrip(":")
        info=self.ask("show "+packet)
        self.assertIn("teacher: local-calculator",info)
        self.assertIn("source: local:gunner-calculation-v1",info)
        self.assertIn("answer: 391",info)
        self.assertIn("rejected=2",self.ask("status"))
        self.assertIn("attempts today=3/20",self.ask("status"))
        self.assertNotIn("391",self.ask("recall multiplication"))
        self.assertIn("Promoted",self.ask("approve "+packet+" | calculator"))
        self.assertIn("391",self.ask("recall multiplication"))

    def test_direct_exact_calculator_no_model(self):
        self.assertIn("not enabled",self.ask("calculate fraction example | 1/3"))
        self.assertIn("scope",self.ask("enable local-calculator | anything"))
        self.ask("enable local-calculator | exact arithmetic")
        r=self.ask("calculate fraction example | 1/3",guard=lambda:self.fail("model guard called"))
        p=r.split()[2].rstrip(":")
        self.assertIn("answer: 1/3",self.ask("show "+p))
        self.assertIn("not enabled",self.ask("calculate fraction example | 1/3","b"))
        self.assertIn("Promoted",self.ask("approve "+p+" | calculator"))
        self.jobs=Jobs(self.path)
        self.assertIn("1/3 = 1/3",self.ask("recall fraction example"))

    def test_retry_and_fallback_respect_budget(self):
        self.enable()
        self.ask("enable local-calculator | exact arithmetic")
        calls=[]
        def teacher(*a,**k):
            calls.append(1)
            return reply("999")
        with patch("genesis_core.DAILY_CAP",1):
            result=self.ask("learn local-qwen | arithmetic | multiplication | 23*17",teacher=teacher)
            self.assertIn("Retry not attempted",result)
            self.assertEqual(len(calls),1)
            self.assertIn("Daily acquisition limit",self.ask("calculate multiplication | 23*17"))
        with patch("genesis_core.DAILY_CAP",3):
            result=self.ask("learn local-qwen | arithmetic | second multiplication | 23*17",teacher=teacher)
            self.assertIn("Calculator fallback not used",result)
            self.assertEqual(len(calls),3)
            self.assertEqual(self.ask("pending"),"No records.")

    def test_fallback_disabled_is_not_hidden(self):
        self.enable()
        self.ask("enable local-calculator | exact arithmetic")
        self.ask("disable local-calculator")
        result=self.ask("learn local-qwen | arithmetic | example | 2+2",teacher=lambda *a,**k:reply("9"))
        self.assertIn("Calculator fallback not used",result)
        self.assertNotIn("pending; calculator-match",result)
        self.assertIn("attempts today=2/20",self.ask("status"))

    def test_wrong_model_on_retry_fails_closed(self):
        self.enable()
        self.ask("enable local-calculator | exact arithmetic")
        calls=[]
        def teacher(*a,**k):
            calls.append(1)
            return reply("999") if len(calls)==1 else {**reply("391"),"model":"unknown"}
        result=self.ask("learn local-qwen | arithmetic | multiplication | 23*17",teacher=teacher)
        self.assertIn("Retry did not complete",result)
        self.assertEqual(self.ask("pending"),"No records.")
        self.assertIn("attempts today=2/20",self.ask("status"))

    def test_invalid_arithmetic_is_not_sent_or_executed(self):
        self.enable()
        self.ask("enable local-calculator | exact arithmetic")
        for expression in ("math_result(23*17)","1/0","2**10000","__import__(42)"):
            self.assertIn("Unsupported exact arithmetic",self.ask("learn local-qwen | arithmetic | invalid | "+expression))
            self.assertIn("Unsupported exact arithmetic",self.ask("calculate invalid | "+expression))
        self.assertIn("attempts today=0/20",self.ask("status"))

    def test_non_arithmetic_no_retry_or_calculator(self):
        self.enable()
        self.ask("enable local-calculator | exact arithmetic")
        calls=[]
        def teacher(url,body,timeout):
            calls.append(body)
            self.assertNotIn("pattern",body["format"]["properties"]["answer"])
            return reply("An unverified general claim.")
        result=self.ask("learn local-qwen | science | concept | Explain a concept",teacher=teacher)
        self.assertEqual(len(calls),1)
        self.assertIn("owner-review-required",result)
        self.assertNotIn("Retry:",result)

if __name__=="__main__":
    unittest.main()

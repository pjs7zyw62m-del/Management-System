import tempfile
import unittest
from pathlib import Path
from runtime import Jobs, snapshot, mem_config, KEYS, VOSTEK, OLLAMA, extract_and_remember, briefing, normalize_evidence, can_extract, legacy_memories
class FakeMemory:
    def __init__(self): self.added=[]
    def search(self,query,filters,top_k):
        return {"results":[{"memory":"owner preference","user_id":filters["user_id"]},{"memory":"other private fact","user_id":"other"}]+[{"memory":m[0]["content"],"user_id":u} for m,u in self.added if u==filters["user_id"]]}
    def add(self,messages,user_id,infer=False): self.added.append((messages,user_id))
class Tests(unittest.TestCase):
    def test_owner_scope_persistence_and_no_leak(self):
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/"jobs.db"
            jobs=Jobs(path); a=jobs.start("a","I prefer concise reports.",{"counts":1},True)
            with self.assertRaises(ValueError):jobs.get("b",a["id"])
            with self.assertRaises(ValueError):jobs.start("a","Duplicate",{},False)
            memory=FakeMemory()
            jobs.learning.add("a","preference","owner preference")
            jobs.learning.add("b","preference","other private fact")
            def chat(url,body,timeout):
                self.assertEqual(url,OLLAMA+"/api/chat")
                if "format" in body:
                    return {"message":{"content":'{"facts":["I prefer concise reports."]}'}}
                self.assertIn("owner preference",str(body))
                self.assertNotIn("other private fact",str(body))
                return {"message":{"content":"Understood, Director."}}
            self.assertTrue(jobs.run_one(memory,chat,guard=lambda:None))
            self.assertEqual(Jobs(path).get("a",a["id"])["answer"],"Understood, Director.")
            self.assertEqual(memory.added,[])
            self.assertIn("1 candidate(s)",Jobs(path).get("a",a["id"])["memory_status"])
            self.assertEqual(jobs.learning.list("a")["counts"],{"approved":1,"pending":1})
            self.assertEqual(Jobs(path).list("b"),[])
    def test_snapshot_only_approved_aggregates(self):
        def read(url,body,token,timeout):
            self.assertEqual(url,VOSTEK)
            self.assertEqual(token,"test")
            if body["action"]=="status":return {"ok":True,"model":{"classes":2}}
            return {"ok":True,"today":{"version":"daily-report-v1","day":"2026-12-16","metrics":[{"key":k,"completed":1,"target":3,"private":"hidden"} for k in KEYS]},"history":[]}
        s=snapshot("test",read)
        self.assertEqual(s["learned_classes"],2)
        self.assertNotIn("hidden",str(s))
        self.assertNotIn("test",str(s))
    def test_memory_providers_are_local(self):
        c=mem_config()
        for k in ("llm","embedder"):
            self.assertEqual(c[k]["provider"],"ollama")
            self.assertEqual(c[k]["config"]["ollama_base_url"],OLLAMA)
        self.assertTrue(c["vector_store"]["config"]["path"].startswith("/data/"))
    def test_zero_completion_briefing_cannot_confuse_targets_with_work(self):
        import json
        evidence={"days":[{"day_utc":"2026-12-16","completed_target":dict(zip(KEYS,[[0,5],[0,3],[0,1],[0,1]]))}],"learned_classes":1}
        def chat(url,body,timeout):
            data=json.loads(body["messages"][1]["content"])["current_verified_evidence"]
            self.assertEqual(data["days"][0]["metrics"]["comparisons"],{"completed":0,"target":5,"remaining":5})
            self.assertEqual(data["learned_classes_total"],1)
            return {"message":{"content":json.dumps({"priority":"class_diversity","proposed_next_day_targets":dict(zip(KEYS,[5,3,1,1])),"fabricated_claim":"five comparisons completed"})}}
        result=briefing(evidence,"Assess VOSTEK today",[],chat,lambda:None)
        self.assertIn("Crop comparisons: 0 completed, 5 target, 5 remaining.",result)
        self.assertIn("Learned uniform classes, total: 1.",result)
        self.assertIn("Owner approval required",result)
        self.assertNotIn("five comparisons completed",result)
        self.assertIn("Verified reference diversity",result)
    def test_completed_targets_are_not_eligible_priorities(self):
        import json
        evidence={"days":[{"day_utc":"2026-12-16","completed_target":{k:[5,3] for k in KEYS}}],"learned_classes":3}
        self.assertEqual(normalize_evidence(evidence)["days"][0]["metrics"]["comparisons"]["remaining"],0)
        def chat(*args,**kwargs):
            return {"message":{"content":json.dumps({"priority":"comparisons","proposed_next_day_targets":{k:1 for k in KEYS}})}}
        with self.assertRaises(ValueError):
            briefing(evidence,"Assess VOSTEK",[],chat,lambda:None)
    def test_questions_and_plans_are_not_memories(self):
        for text in ("how can i advance you in your learning","yes tell me what you need i am also going to add AI Development Journal","I will add a new center","I prefer short replies?"):
            self.assertFalse(can_extract(text))
        self.assertTrue(can_extract("I prefer short replies."))
    def test_review_persistence_and_owner_scope(self):
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/"jobs.db";j=Jobs(path)
            record=j.learning.add("a","correction","Quotas are targets, not completed work.","test","pending")
            self.assertEqual(j.learning.context("a","quotas"),[])
            with self.assertRaises(ValueError):j.learning.review("b",record,"approve")
            j.learning.review("a",record,"approve")
            self.assertIn("Quotas are targets",Jobs(path).learning.context("a","quotas")[0])
            self.assertEqual(j.learning.context("b","quotas"),[])
            j.learning.review("a",record,"archive")
            self.assertEqual(j.learning.context("a","quotas"),[])
            self.assertEqual(len(j.learning.list("a")["events"]),3)
    def test_ordinary_chat_excludes_live_counts_and_blocks_inversion(self):
        with tempfile.TemporaryDirectory() as root:
            j=Jobs(Path(root)/"jobs.db")
            job=j.start("a","Tell me about learning",{"days":[{"completed_target":{"comparisons":[0,5]}}]},False,"chat")
            def chat(url,body,timeout):
                self.assertNotIn("completed_target",str(body))
                self.assertNotIn("server_statistics",str(body))
                return {"message":{"content":"5 completed comparisons"}}
            self.assertTrue(j.run_one(FakeMemory(),chat,lambda:None))
            self.assertIn("cannot verify",j.get("a",job["id"])["answer"])
    def test_legacy_memory_list_filters_owner(self):
        class Legacy:
            def get_all(self,filters,top_k):
                self.filters=filters
                return {"results":[{"id":"a","user_id":"a","memory":"old question"},{"id":"b","user_id":"b","memory":"other"}]}
        m=Legacy()
        self.assertEqual(legacy_memories(m,"a"),[{"id":"a","text":"old question"}])
        self.assertEqual(m.filters,{"user_id":"a"})
    def test_extraction_rejects_fabricated_fact(self):
        memory=FakeMemory()
        def chat(*args,**kwargs):
            return {"message":{"content":'{"facts":["Invented preference"]}'}}
        with self.assertRaises(ValueError):
            extract_and_remember(memory,"a","I prefer short reports.",chat,lambda:None)
        self.assertEqual(memory.added,[])
    def test_pressure_prevents_inference(self):
        with tempfile.TemporaryDirectory() as root:
            jobs=Jobs(Path(root)/"jobs.db")
            job=jobs.start("a","Question",{},False)
            def pressure():raise RuntimeError("Low RAM")
            def unexpected(*args,**kwargs):self.fail("Inference started under memory pressure")
            self.assertTrue(jobs.run_one(FakeMemory(),unexpected,guard=pressure))
            self.assertEqual(jobs.get("a",job["id"])["state"],"failed")
    def test_unavailable_model_no_fallback(self):
        with tempfile.TemporaryDirectory() as root:
            jobs=Jobs(Path(root)/"jobs.db")
            job=jobs.start("a","Question",{},False)
            def fail(*args,**kwargs):raise RuntimeError()
            self.assertTrue(jobs.run_one(FakeMemory(),fail,guard=lambda:None))
            self.assertEqual(jobs.get("a",job["id"])["state"],"failed")
class AccessPolicyTests(unittest.TestCase):
    def test_capabilities_are_truthful_and_no_separate_credential(self):
        from runtime import access_manifest, capability_answer
        manifest=access_manifest()
        self.assertEqual(manifest["identity"]["principal"],"blackcell.gunner")
        rules={row["key"]:row["state"] for row in manifest["capabilities"]}
        self.assertEqual(rules["internet.browse"],"not_connected")
        self.assertEqual(rules["dominion.media.read"],"not_connected")
        self.assertEqual(rules["vostek.summary"],"owner_delegated")
        self.assertEqual(rules["admin.write"],"denied")
        self.assertIn("cannot browse",capability_answer("Do you have access to the Internet?"))
        self.assertIn("You are my Director",capability_answer("Who am I?"))
        self.assertIsNone(capability_answer("Tell me the history of the Internet"))
    def test_access_boundary_and_durable_owner_scope(self):
        from runtime import AccessGateway
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/"jobs.db";g=AccessGateway(path)
            self.assertEqual(g.invoke("a","identity.read",lambda:"ok"),"ok")
            def forbidden():self.fail("Unconnected capability executed")
            with self.assertRaises(ValueError):g.invoke("a","internet.browse",forbidden)
            with self.assertRaises(ValueError):g.invoke("","identity.read",forbidden)
            def failed():raise RuntimeError("private data must not be logged")
            with self.assertRaises(RuntimeError):g.invoke("a","vostek.summary",failed)
            events=AccessGateway(path).history("a")
            self.assertEqual(len(events),5)
            self.assertEqual({e["outcome"] for e in events},{"requested","completed","denied","failed"})
            self.assertNotIn("private data",str(events))
            self.assertEqual(g.history("b"),[])
    def test_capability_question_uses_server_not_model(self):
        with tempfile.TemporaryDirectory() as root:
            j=Jobs(Path(root)/"jobs.db")
            job=j.start("a","Do you have access to the Internet?",{},False,"chat")
            def no_model(*args,**kwargs):self.fail("Capability answer must be deterministic")
            self.assertTrue(j.run_one(FakeMemory(),no_model,lambda:None))
            self.assertIn("cannot browse",j.get("a",job["id"])["answer"])
            self.assertTrue(any(e["operation"]=="capabilities.read" and e["outcome"]=="completed" for e in j.access.history("a")))
class GatewayTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import importlib.util
        spec=importlib.util.spec_from_file_location("installer",Path(__file__).with_name("install-pilot.py"))
        cls.installer=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.installer)
    def test_connection_reset_retries_then_denial(self):
        from urllib.error import HTTPError
        calls=[]
        def probe(req):
            calls.append(req.full_url)
            if len(calls)==1:raise ConnectionResetError(104,"Connection reset")
            raise HTTPError(req.full_url,403,"Forbidden",None,None)
        self.installer.wait_for_gateway("http://127.0.0.1:8789/gunner-local/v1","synthetic",attempts=3,probe=probe,check=lambda:None,pause=lambda _:None)
        self.assertEqual(len(calls),2)
    def test_anonymous_acceptance_still_fails(self):
        with self.assertRaisesRegex(RuntimeError,"Unexpected anonymous"):
            self.installer.wait_for_gateway("http://127.0.0.1:8789/gunner-local/v1","synthetic",probe=lambda _:200,check=lambda:None,pause=lambda _:None)
    def test_unready_gateway_still_fails(self):
        def probe(_):raise ConnectionResetError()
        with self.assertRaisesRegex(RuntimeError,"not ready"):
            self.installer.wait_for_gateway("http://127.0.0.1:8789/gunner-local/v1","synthetic",attempts=2,probe=probe,check=lambda:None,pause=lambda _:None)
if __name__=="__main__": unittest.main()

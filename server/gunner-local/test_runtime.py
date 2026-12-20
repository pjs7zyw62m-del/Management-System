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
class WebResearchTests(unittest.TestCase):
    def test_private_and_credential_urls_blocked(self):
        from web_research import validate_url
        for url in ("http://example.com","https://127.0.0.1","https://169.254.169.254","https://[::1]","https://api.blackcellcorp.com","https://user:pass@example.com","https://example.com:8443","https://example.com/?token=secret","https://service.internal"):
            with self.subTest(url=url),self.assertRaises(ValueError):validate_url(url)
        self.assertEqual(validate_url("https://example.com/page")[1],"example.com")
    def test_mixed_dns_answers_fail_closed(self):
        from web_research import resolve_public
        def dns(*a,**kw):return [(2,1,6,"",("93.184.216.34",443)),(2,1,6,"",("10.1.2.3",443))]
        with self.assertRaises(ValueError):resolve_public("example.com",dns)
    def test_search_provider_without_key_and_browse_text(self):
        import json
        from unittest.mock import patch
        from web_research import search,browse
        with patch.dict("os.environ",{"GUNNER_BRAVE_SEARCH_KEY":""}):
            def fetch(url):
                self.assertTrue(url.startswith("https://en.wikipedia.org/w/api.php?"))
                return "application/json",json.dumps({"query":{"search":[{"title":"Test page","snippet":"An <b>example</b>."}]}}),False
            result=search("public topic",fetch)
            self.assertIn("not general web search",result["provider"])
            self.assertEqual(result["sources"][0]["url"],"https://en.wikipedia.org/wiki/Test_page")
        result=browse("https://example.com",lambda u:("text/html","<title>Example</title><script>hidden</script><p>Public example text.</p>",False))
        self.assertIn("Public example text",result["sources"][0]["excerpt"])
        self.assertNotIn("hidden",result["sources"][0]["excerpt"])
    def test_enabled_owner_research_is_archived_and_audited(self):
        from unittest.mock import patch
        from runtime import capability_answer
        result={"provider":"Test provider","captured_at":"2026-12-16T00:00:00Z","operation":"internet.search","sources":[{"title":"Example","url":"https://example.com","excerpt":"Public information"}],"limit":"Snippet only"}
        with tempfile.TemporaryDirectory() as root,patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1"}),patch("web_research.research",return_value=result) as research:
            j=Jobs(Path(root)/"jobs.db")
            job=j.start("a","Search the web for public topic",{},True)
            self.assertTrue(j.run_one(FakeMemory(),lambda *a,**k:self.fail("Model must not control outbound calls"),lambda:None))
            research.assert_called_once_with("internet.search","public topic")
            row=j.get("a",job["id"])
            self.assertIn("https://example.com",row["answer"])
            self.assertIn("public_research",row["snapshot"])
            self.assertEqual(row["memory_status"],"not requested")
            self.assertEqual(j.list("b"),[])
            self.assertTrue(any(e["operation"]=="internet.search" and e["outcome"]=="completed" for e in j.access.history("a")))
            self.assertIn("enabled",capability_answer("Do you have access to the Internet?"))
    def test_failed_research_never_fabricates_sources(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as root,patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1"}),patch("web_research.research",side_effect=ValueError("blocked")):
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","Read https://example.com",{},False)
            j.run_one(FakeMemory(),lambda *a,**k:self.fail("No invented fallback"),lambda:None)
            self.assertIn("No live sources were retrieved",j.get("a",job["id"])["answer"])
            self.assertTrue(any(e["outcome"]=="failed" for e in j.access.history("a")))

class AdvancedResearchTests(unittest.TestCase):
    def test_redirect_validation_and_no_credential_forwarding(self):
        from web_research import redirect_target
        self.assertEqual(redirect_target("https://example.com/a","/b"),"https://example.com/b")
        for target in ("http://example.com/b","https://127.0.0.1/","https://api.blackcellcorp.com/","https://example.com/?token=secret","//service.internal/a"):
            with self.subTest(target=target),self.assertRaises(ValueError):redirect_target("https://example.com/a",target)
        with self.assertRaises(ValueError):redirect_target("https://api.search.brave.com/","/next",{"X-Subscription-Token":"synthetic"})
    def test_natural_language_report_command(self):
        from web_research import command
        self.assertEqual(command("Gunner, research the history of the United States Marine Corps, compare your sources and prepare a comprehensive report with references."),("internet.report","the history of the United States Marine Corps"))
        self.assertIsNone(command("Tell me about our corporate projects."))
    def test_report_fetch_budget_and_snippet_label(self):
        from web_research import collect_report
        rows=[{"title":str(n),"url":"https://example.com/"+str(n),"excerpt":"Snippet"} for n in range(5)]
        called=[]
        def browse(url):
            called.append(url)
            if url.endswith("/1"):raise ValueError("blocked")
            return {"sources":[{"title":"Public page","url":url,"excerpt":"Read page"}]}
        result=collect_report("History",lambda q:{"provider":"Test","sources":rows},browse)
        self.assertEqual(len(called),3)
        self.assertEqual(result["failed_reads"],1)
        self.assertEqual(result["sources"][1]["kind"],"search snippet only")
    def test_report_source_ids_validated(self):
        import json
        from runtime import research_summary
        result={"sources":[{"title":"Source","url":"https://example.com/","excerpt":"Evidence"}],"limit":"Excerpt only"}
        def model(*args,**kw):return {"message":{"content":json.dumps({"findings":[{"text":"A finding","sources":[1]}],"limitations":"Not verified"})}}
        self.assertIn("A finding [1]",research_summary(result,"topic",model))
        def fake(*args,**kw):return {"message":{"content":json.dumps({"findings":[{"text":"Unsupported","sources":[2]}],"limitations":"None"})}}
        with self.assertRaises(ValueError):research_summary(result,"topic",fake)
    def test_long_response_budget_and_explicit_truncation(self):
        with tempfile.TemporaryDirectory() as root:
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","Write a detailed explanation",{},False)
            def chat(url,body,timeout):
                self.assertGreater(body["options"]["num_predict"],384)
                return {"message":{"content":"Partial answer"},"done_reason":"length"}
            self.assertTrue(j.run_one(FakeMemory(),chat,lambda:None))
            self.assertIn("local output limit",j.get("a",job["id"])["answer"])

class GenerationCompletionTests(unittest.TestCase):
    @staticmethod
    def item(n):
        return {"title":"Capability "+str(n),"purpose":"A proposed purpose","benefits":"A benefit","requirements":"Approved integration","limitations":"Bounded","security":"Owner consent","priority":"High"}
    def test_fifteen_capabilities_are_generated_in_five_batches(self):
        import json
        from runtime import roadmap_count,generate_roadmap
        question="Gunner, identify 15 specific capabilities for your development roadmap."
        self.assertEqual(roadmap_count(question),15)
        seen=[]
        def chat(url,body,timeout):
            req=json.loads(body["messages"][1]["content"]);a,b=req["range"];seen.append((a,b))
            self.assertEqual(len(req["previous_titles"]),a-1)
            return {"message":{"content":json.dumps({"items":[self.item(i) for i in range(a,b+1)]})},"done_reason":"stop"}
        answer,meta=generate_roadmap(question,15,chat,lambda:None)
        self.assertEqual(seen,[(1,3),(4,6),(7,9),(10,12),(13,15)])
        self.assertIn("15. **Capability 15**",answer)
        self.assertEqual(meta["generated"],15)
        self.assertTrue(meta["complete"])
    def test_incomplete_batch_is_never_reported_as_complete(self):
        import json
        from runtime import generate_roadmap
        def chat(url,body,timeout):
            a,b=json.loads(body["messages"][1]["content"])["range"]
            if a>3:return {"message":{"content":"{"},"done_reason":"length"}
            return {"message":{"content":json.dumps({"items":[self.item(i) for i in range(a,b+1)]})}}
        answer,meta=generate_roadmap("List 15 capabilities",15,chat,lambda:None)
        self.assertIn("3 of 15 proposals",answer)
        self.assertFalse(meta["complete"])
    def test_cut_off_reply_continues_from_complete_paragraph(self):
        from runtime import generate_chat
        replies=iter([{"message":{"content":"A complete section.\n\n**Fact-"},"done_reason":"stop","eval_count":850},{"message":{"content":"**Fact-checking** is a proposed capability."},"done_reason":"stop"}])
        calls=[]
        def chat(url,body,timeout):
            calls.append(body);return next(replies)
        answer,meta=generate_chat([{"role":"system","content":"Gunner"},{"role":"user","content":"Write a report"}],"Write a report",chat,lambda:None)
        self.assertEqual(len(calls),2)
        self.assertEqual(answer,"A complete section.\n\n**Fact-checking** is a proposed capability.")
        self.assertTrue(meta["complete"])
        self.assertEqual(meta["calls"][0]["eval_count"],850)
    def test_roadmap_persists_generation_metadata_and_owner_scope(self):
        import json
        with tempfile.TemporaryDirectory() as root:
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","List 15 recommended capabilities",{},False)
            def chat(url,body,timeout):
                a,b=json.loads(body["messages"][1]["content"])["range"]
                return {"message":{"content":json.dumps({"items":[self.item(i) for i in range(a,b+1)]})},"done_reason":"stop"}
            self.assertTrue(j.run_one(FakeMemory(),chat,lambda:None))
            row=j.get("a",job["id"]);self.assertIn("15. **Capability 15**",row["answer"])
            self.assertTrue(json.loads(row["snapshot"])["generation"]["complete"])
            with self.assertRaises(ValueError):j.get("b",job["id"])

class GenerationRecoveryTests(unittest.TestCase):
    def test_final_batch_recovery_preserves_first_twelve(self):
        import json
        from runtime import generate_roadmap
        calls=[]
        def chat(url,body,timeout):
            req=json.loads(body["messages"][1]["content"]);a,b=req["range"];calls.append((a,b))
            self.assertEqual(len(req["previous_titles"]),a-1)
            if a==13 and b==15:return {"message":{"content":"{"},"done_reason":"length"}
            return {"message":{"content":json.dumps({"items":[GenerationCompletionTests.item(i) for i in range(a,b+1)]})},"done_reason":"stop"}
        answer,meta=generate_roadmap("List 15 capabilities",15,chat,lambda:None)
        self.assertEqual(calls,[(1,3),(4,6),(7,9),(10,12),(13,15),(13,15),(13,13),(14,14),(15,15)])
        self.assertIn("15/15 proposals generated",answer)
        self.assertEqual(answer.count("**Capability 12**"),1)
        self.assertTrue(meta["complete"])
        self.assertEqual(meta["calls"][4]["outcome"],"token_limit")
        self.assertEqual(meta["calls"][8]["outcome"],"validated")
    def test_duplicate_batch_retries_without_committing_duplicates(self):
        import json
        from runtime import generate_roadmap
        calls=[]
        def chat(url,body,timeout):
            req=json.loads(body["messages"][1]["content"]);a,b=req["range"];calls.append((a,b))
            ids=[1,4,5] if a==4 and not req["recovery"] else range(a,b+1)
            return {"message":{"content":json.dumps({"items":[GenerationCompletionTests.item(i) for i in ids]})},"done_reason":"stop"}
        answer,meta=generate_roadmap("List 6 capabilities",6,chat,lambda:None)
        self.assertTrue(meta["complete"])
        self.assertEqual(calls,[(1,3),(4,6),(4,6)])
        self.assertEqual(meta["calls"][1]["outcome"],"duplicate_title")
        self.assertEqual(answer.count("**Capability 1**"),1)
    def test_resource_guard_prevents_retries(self):
        from runtime import generate_roadmap
        def guard():raise RuntimeError("Memory pressure")
        answer,meta=generate_roadmap("List 15 capabilities",15,lambda *a,**k:self.fail("Model called despite guard"),guard)
        self.assertFalse(meta["complete"])
        self.assertEqual(meta["stop_reason"],"resource_guard")
        self.assertEqual(meta["calls"],[])
    def test_permanent_failure_is_bounded_and_classified(self):
        from runtime import generate_roadmap
        def chat(*a,**k):return {"message":{"content":"invalid"},"done_reason":"stop"}
        answer,meta=generate_roadmap("List 15 capabilities",15,chat,lambda:None)
        self.assertFalse(meta["complete"])
        self.assertEqual(meta["generated"],0)
        self.assertEqual(len(meta["calls"]),4)
        self.assertEqual(meta["stop_reason"],"invalid_json")

class LiveResponseTests(unittest.TestCase):
    def test_model_stream_exposes_answer_not_thinking(self):
        import io,json
        from runtime import stream_chat
        frames=[{"message":{"thinking":"private reasoning","content":"Hello"},"done":False},{"message":{"content":" Director"},"done":True,"done_reason":"stop"}]
        class Opener:
            def open(self,req,timeout):
                assert json.loads(req.data)["stream"] is True
                return io.BytesIO(b"".join((json.dumps(x)+"\n").encode() for x in frames))
        updates=[];result=stream_chat({"stream":False},updates.append,Opener())
        self.assertEqual(result["message"]["content"],"Hello Director")
        self.assertEqual(updates,["Hello","Hello Director"])
        self.assertNotIn("private reasoning",str(updates))
    def test_stream_does_not_accept_missing_final_event(self):
        import io
        from runtime import stream_chat
        class Opener:
            def open(self,req,timeout):return io.BytesIO(b'{"message":{"content":"Partial"},"done":false}\n')
        with self.assertRaises(ValueError):stream_chat({},lambda text:None,Opener())
    def test_live_draft_withheld_owner_isolated_and_finalized(self):
        with tempfile.TemporaryDirectory() as root:
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","Explain a concept",{},False)
            def stream(body,on_text):
                on_text("First words")
                row=j.get("a",job["id"])
                self.assertEqual(row["state"],"running");self.assertEqual(row["partial_answer"],"")
                self.assertEqual(j.list("b"),[])
                on_text("First words and more.")
                self.assertEqual(j.get("a",job["id"])["partial_answer"],"")
                return {"message":{"content":"First words and more."},"done_reason":"stop"}
            self.assertTrue(j.run_one(FakeMemory(),lambda *a,**k:self.fail("Nonstreaming call"),lambda:None,stream))
            row=j.get("a",job["id"])
            self.assertEqual(row["state"],"completed")
            self.assertEqual(row["answer"],"First words and more.");self.assertEqual(row["partial_answer"],"")
    def test_roadmap_progress_is_published_only_after_validation(self):
        import json
        from runtime import generate_roadmap
        updates=[]
        def chat(url,body,timeout):
            a,b=json.loads(body["messages"][1]["content"])["range"]
            return {"message":{"content":json.dumps({"items":[GenerationCompletionTests.item(i) for i in range(a,b+1)]})},"done_reason":"stop"}
        answer,meta=generate_roadmap("List 15 capabilities",15,chat,lambda:None,lambda text,stage:updates.append((text,stage)))
        self.assertEqual(len(updates),5)
        self.assertIn("3/15 proposals generated",updates[0][0])
        self.assertNotIn("Capability 4",updates[0][0])
        self.assertIn("15/15 proposals generated",updates[-1][0])
        self.assertTrue(meta["complete"])

class ResearchLibraryTests(unittest.TestCase):
    def test_pdf_route_and_limits(self):
        from unittest.mock import patch
        from web_research import command,read_pdf,ResearchError
        self.assertEqual(command("Gunner, Read PDF https://example.com/test.pdf"),("internet.pdf","https://example.com/test.pdf"))
        with patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_PDF_ENABLED":"1"}):
            calls=[]
            def fetch(url,**kwargs):
                self.assertEqual(kwargs,{"metadata":True,"pdf":True})
                calls.append(url);return "application/pdf",b"%PDF-test",False,url
            def parser(raw):
                self.assertEqual(raw,b"%PDF-test")
                return {"pages":[{"page":1,"text":"Sample text"}],"sha256":"test","page_count":1}
            result=read_pdf("https://example.com/test.pdf",fetch,parser)
            self.assertIn("[Page 1] Sample text",result["sources"][0]["excerpt"])
            self.assertEqual(result["sources"][0]["page_count"],1)
            with self.assertRaises(ValueError):read_pdf("https://api.blackcellcorp.com/file.pdf",fetch,parser)
            self.assertEqual(len(calls),1)
            with self.assertRaises(ResearchError):read_pdf("https://example.com/test.pdf",lambda *a,**k:("application/pdf",b"x",True,a[0]),parser)
    def test_archived_research_is_owner_scoped_and_persistent(self):
        import json
        from unittest.mock import patch
        from runtime import library_command
        result={"provider":"Example","operation":"internet.search","captured_at":"2026-12-16T00:00:00Z","sources":[{"title":"History","url":"https://example.com","excerpt":"Marine history"}],"limit":"Snippets"}
        with tempfile.TemporaryDirectory() as root,patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1"}),patch("web_research.research",return_value=result):
            path=Path(root)/"jobs.db";j=Jobs(path);job=j.start("a","Search the web for Marine history",{},False)
            j.run_one(FakeMemory(),lambda *a,**k:self.fail("Model invoked"),lambda:None)
            again=Jobs(path)
            self.assertEqual(again.research_library("a","marine")["records"][0]["id"],job["id"])
            self.assertEqual(again.research_library("b","marine")["records"],[])
            self.assertEqual(again.research_library("a",record=job["id"])["record"]["research"],result)
            with self.assertRaises(ValueError):again.research_library("b",record=job["id"])
            self.assertEqual(library_command("Show my research library"),("",None))
            self.assertEqual(library_command("Search my research for Marine history"),("Marine history",None))
            request=again.start("a","Open research "+job["id"],{},False)
            again.run_one(FakeMemory(),lambda *a,**k:self.fail("Model invoked"),lambda:None)
            self.assertIn("not a fresh web retrieval",again.get("a",request["id"])["answer"])
    def test_pdf_summary_rejects_nonexistent_page_citations(self):
        import json
        from runtime import pdf_summary
        result={"sources":[{"pages":[{"page":1,"text":"Sample"}]}]}
        def model(*a,**k):return {"message":{"content":json.dumps({"findings":[{"text":"A finding","pages":[1]}]})}}
        self.assertIn("[Page 1]",pdf_summary(result,model))
        def invalid(*a,**k):return {"message":{"content":json.dumps({"findings":[{"text":"Unsupported","pages":[3]}]})}}
        with self.assertRaises(ValueError):pdf_summary(result,invalid)
    def test_pdf_permission_is_disabled_until_configured(self):
        from unittest.mock import patch
        from runtime import access_manifest
        with patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_PDF_ENABLED":"0"}):
            states={x["key"]:x["state"] for x in access_manifest()["capabilities"]}
            self.assertEqual(states["internet.pdf"],"not_connected")
        with patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_PDF_ENABLED":"1"}):
            states={x["key"]:x["state"] for x in access_manifest()["capabilities"]}
            self.assertEqual(states["internet.pdf"],"owner_delegated")


class VisualResearchTests(unittest.TestCase):
    def test_image_request_uses_provider_not_model(self):
        import json
        from unittest.mock import patch
        from web_research import command,image_search
        prompt="Gunner, show me a real photograph of a United States Marine wearing Woodland MARPAT. Include the original source."
        self.assertEqual(command(prompt),("internet.image","a United States Marine wearing Woodland MARPAT"))
        source="https://commons.wikimedia.org/wiki/File:Marine.jpg"
        asset="https://upload.wikimedia.org/wikipedia/commons/1/12/Marine.jpg"
        def fetch(url,**kwargs):
            if url.startswith("https://commons.wikimedia.org/w/api.php?"):
                self.assertIn("gsrnamespace=6",url)
                return "application/json",json.dumps({"query":{"pages":[{"index":1,"title":"File:Marine.jpg","imageinfo":[{"mime":"image/jpeg","descriptionurl":source,"url":asset,"extmetadata":{"LicenseShortName":{"value":"Public domain"},"Artist":{"value":"USMC"}}}]}]}}),False
            self.assertEqual(url,asset);self.assertTrue(kwargs["image"])
            return "image/jpeg",b"image",False,asset
        with patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_IMAGE_ENABLED":"1"}):
            result=image_search("United States Marine wearing Woodland MARPAT",fetch,lambda raw:{"preview":"YWJj","width":30,"height":20,"sha256":"test"})
            self.assertEqual(result["sources"][0]["url"],source)
            self.assertEqual(result["sources"][0]["license"],"Public domain")
            with self.assertRaises(ValueError):image_search("https://example.com/private",fetch)
    def test_image_archive_and_preview_owner_scope(self):
        import json
        from unittest.mock import patch
        result={"provider":"Wikimedia Commons image search","operation":"internet.image","captured_at":"2026-12-16T00:00:00Z","sources":[{"title":"Marine","url":"https://commons.wikimedia.org/wiki/File:Marine.jpg","image_url":"https://upload.wikimedia.org/wikipedia/commons/a/a1/Marine.jpg","excerpt":"Photo caption","artist":"USMC","license":"Public domain","image":{"preview":"YWJj","width":30,"height":20,"sha256":"test"}}],"limit":"Provider metadata"}
        with tempfile.TemporaryDirectory() as root,patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_IMAGE_ENABLED":"1"}),patch("web_research.research",return_value=result):
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","Show me a photograph of a Marine",{},False)
            j.run_one(FakeMemory(),lambda *a,**k:self.fail("Model invoked"),lambda:None)
            row=j.get("a",job["id"])
            self.assertEqual(row["images"][0]["record"],job["id"])
            self.assertNotIn("YWJj",row["snapshot"])
            self.assertEqual(j.image_preview("a",job["id"],0)["preview"],"YWJj")
            with self.assertRaises(ValueError):j.image_preview("b",job["id"],0)
            with self.assertRaises(ValueError):j.image_preview("a",job["id"],1)
            archive=j.start("a","Open research "+job["id"],{},False)
            j.run_one(FakeMemory(),lambda *a,**k:self.fail("Model invoked"),lambda:None)
            self.assertEqual(j.get("a",archive["id"])["images"][0]["record"],job["id"])
    def test_model_invented_link_is_not_a_verified_result(self):
        from runtime import safe_preview
        false_claim="Director, I have searched the web. Original source: https://example.com/invented.jpg"
        self.assertEqual(safe_preview(false_claim),"")
        with tempfile.TemporaryDirectory() as root:
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","Tell me about Marines",{},False)
            j.run_one(FakeMemory(),lambda *a,**k:{"message":{"content":false_claim},"done_reason":"stop"},lambda:None)
            answer=j.get("a",job["id"])["answer"]
            self.assertNotIn("invented.jpg",answer)
            self.assertIn("cannot confirm",answer)
    def test_image_disabled(self):
        from unittest.mock import patch
        from runtime import access_manifest
        with patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_IMAGE_ENABLED":"0"}):
            states={x["key"]:x["state"] for x in access_manifest()["capabilities"]}
            self.assertEqual(states["internet.image"],"not_connected")
        with patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_IMAGE_ENABLED":"1"}):
            states={x["key"]:x["state"] for x in access_manifest()["capabilities"]}
            self.assertEqual(states["internet.image"],"owner_delegated")


class NaturalResearchRoutingTests(unittest.TestCase):
    def test_natural_browse_targets(self):
        from web_research import command
        for prompt in ("Gunner, read https://www.google.com and report what you can retrieve.","Gunner, go to google.com and tell me what you see.","Please visit https://www.google.com","Can you check google.com and summarize it?"):
            self.assertEqual(command(prompt),("internet.browse","https://www.google.com" if "www." in prompt else "https://google.com"))
        self.assertEqual(command("Read https://example.com/"),("internet.browse","https://example.com/"))
        self.assertEqual(command("Visit https://blackcellcorp.com"),("internet.unsupported","invalid_url"))
        self.assertEqual(command("Take a screenshot of google.com"),("internet.unsupported","screenshot"))
    def test_unrecognized_external_request_does_not_call_model(self):
        with tempfile.TemporaryDirectory() as root:
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","Read this website and show me the contents",{},False)
            j.run_one(FakeMemory(),lambda *a,**k:self.fail("Model invoked"),lambda:None)
            self.assertIn("No live search or retrieval was performed",j.get("a",job["id"])["answer"])
    def test_natural_read_routes_only_requested_target(self):
        from unittest.mock import patch
        result={"provider":"Public HTTPS reader","operation":"internet.browse","captured_at":"2026-12-16T00:00:00Z","sources":[{"title":"Google","url":"https://www.google.com","excerpt":"Test fixture"}],"limit":"Test fixture"}
        with tempfile.TemporaryDirectory() as root,patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1"}),patch("web_research.research",return_value=result) as retrieve:
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","Gunner, read https://www.google.com and report what you can retrieve.",{},False)
            j.run_one(FakeMemory(),lambda *a,**k:self.fail("Model invoked"),lambda:None)
            retrieve.assert_called_once_with("internet.browse","https://www.google.com")
            self.assertIn("Test fixture",j.get("a",job["id"])["answer"])
    def test_executed_search_claim_is_rejected(self):
        from runtime import safe_preview
        claim='Director, I have executed an explicit public search via English Wikipedia search for "gunner thompson"'
        self.assertEqual(safe_preview(claim),"")
        with tempfile.TemporaryDirectory() as root:
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","Tell me about your role",{},False)
            j.run_one(FakeMemory(),lambda *a,**k:{"message":{"content":claim},"done_reason":"stop"},lambda:None)
            self.assertIn("cannot confirm",j.get("a",job["id"])["answer"])


class BrowserCaptureTests(unittest.TestCase):
    def test_explicit_capture_and_permissions(self):
        from unittest.mock import patch
        from web_research import command
        from runtime import access_manifest
        with patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_BROWSER_ENABLED":"1"}):
            self.assertEqual(command("Gunner, visit Google.com, take a screenshot, display it in our conversation and archive it in your research library."),("internet.screenshot","https://Google.com"))
            self.assertEqual(command("Take a screenshot of https://www.google.com"),("internet.screenshot","https://www.google.com"))
            self.assertEqual(command("Render https://example.com/"),("internet.screenshot","https://example.com/"))
            self.assertEqual(command("Take a screenshot of blackcellcorp.com"),("internet.unsupported","invalid_url"))
            self.assertEqual(command("Take a screenshot of google.com and example.com"),("internet.unsupported","browser_target"))
            self.assertEqual(command("Take a screenshot of this page"),("internet.unsupported","browser_target"))
            states={x["key"]:x["state"] for x in access_manifest()["capabilities"]}
            self.assertEqual(states["internet.screenshot"],"owner_delegated")
        with patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_BROWSER_ENABLED":"0"}):
            self.assertEqual(command("Take a screenshot of google.com"),("internet.unsupported","screenshot"))
    def test_capture_archive_is_owner_scoped_without_model(self):
        from unittest.mock import patch
        result={"provider":"Isolated Chromium browser","operation":"internet.screenshot","captured_at":"2026-12-16T00:00:00Z","sources":[{"title":"Google","url":"https://www.google.com","excerpt":"Google","artist":"BLACKCELL Gunner browser capture","license":"Source rights apply","kind":"Website screenshot","image":{"preview":"YWJj","width":960,"height":720,"sha256":"fixture"}}],"limit":"Test capture"}
        with tempfile.TemporaryDirectory() as root,patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_BROWSER_ENABLED":"1"}),patch("web_research.research",return_value=result) as retrieve:
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","Take a screenshot of google.com",{},False)
            j.run_one(FakeMemory(),lambda *a,**k:self.fail("Model invoked"),lambda:None)
            retrieve.assert_called_once_with("internet.screenshot","https://google.com")
            self.assertEqual(j.get("a",job["id"])["images"][0]["kind"],"Website screenshot")
            with self.assertRaises(ValueError):j.image_preview("b",job["id"],0)
            self.assertEqual(j.image_preview("a",job["id"],0)["preview"],"YWJj")
            archive=j.start("a","Open research "+job["id"],{},False)
            j.run_one(FakeMemory(),lambda *a,**k:self.fail("Model invoked"),lambda:None)
            self.assertEqual(j.get("a",archive["id"])["images"][0]["kind"],"Website screenshot")
    def test_browser_failure_does_not_fabricate_capture(self):
        from unittest.mock import patch
        from web_research import ResearchError
        with tempfile.TemporaryDirectory() as root,patch.dict("os.environ",{"GUNNER_WEB_ENABLED":"1","GUNNER_BROWSER_ENABLED":"1"}),patch("web_research.research",side_effect=ResearchError("Browser capture failed or was blocked; no screenshot was taken")):
            j=Jobs(Path(root)/"jobs.db");job=j.start("a","Take a screenshot of google.com",{},False)
            j.run_one(FakeMemory(),lambda *a,**k:self.fail("Model invoked"),lambda:None)
            row=j.get("a",job["id"])
            self.assertIn("no screenshot was taken",row["answer"])
            self.assertEqual(row["images"],[])

if __name__=="__main__": unittest.main()

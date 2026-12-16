import tempfile
import unittest
from pathlib import Path
from runtime import Jobs, snapshot, mem_config, KEYS, VOSTEK, OLLAMA, extract_and_remember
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
            def chat(url,body,timeout):
                self.assertEqual(url,OLLAMA+"/api/chat")
                if "format" in body:
                    return {"message":{"content":'{"facts":["I prefer concise reports."]}'}}
                self.assertIn("owner preference",str(body))
                self.assertNotIn("other private fact",str(body))
                return {"message":{"content":"Understood, Director."}}
            self.assertTrue(jobs.run_one(memory,chat,guard=lambda:None))
            self.assertEqual(Jobs(path).get("a",a["id"])["answer"],"Understood, Director.")
            self.assertEqual(memory.added[0][1],"a")
            self.assertIn("1 extracted",Jobs(path).get("a",a["id"])["memory_status"])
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

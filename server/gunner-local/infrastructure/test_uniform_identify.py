import base64, hashlib, io, tempfile, unittest
from pathlib import Path
from PIL import Image
from uniform_scan_identify import IdentificationStore,analyze,scan_summary,scan_query,IDENTIFY
from runtime import Jobs
from test_uniform_visual import mock_request
from test_runtime import FakeMemory

def preview():
    buf=io.BytesIO();Image.new("RGB",(320,320),(81,92,59)).save(buf,format="JPEG")
    return base64.b64encode(buf.getvalue()).decode()

def proposals(image):
    return {"reviewRequired":True,"regions":[{"x":.1,"y":.3,"w":.2,"h":.3,"person_score":.8},{"x":.5,"y":.3,"w":.2,"h":.3,"person_score":.8}]}

def response(url,body,token,timeout):
    assert body["action"]=="compare_auto_candidates" and body["automaticCropConsent"] is True
    assert len(body["crops"])==1 and len(body["crops"][0])==36864
    return {"ok":True,"automatic":True,"reviewRequired":True,"trainedAt":"2026-12-16T00:00:00Z","predictions":[mock_request(url,body,token,timeout)["prediction"]]}

class IdentifyTests(unittest.TestCase):
    def test_mixed_candidates_and_history(self):
        with tempfile.TemporaryDirectory() as d:
            j=Jobs(Path(d)/"g.db")
            image=preview();r=j.uniform_scans.detect("owner","a"*64,"uniform.jpg",image,proposals)
            requests=[]
            def request(*a):
                result=response(*a);requests.append(1)
                if len(requests)==2:result["predictions"][0]["branch"]="Navy"
                return result
            result=analyze("token",image,r,request,"fixed")
            self.assertEqual(len(result["regions"]),2)
            self.assertEqual(result["regions"][1]["labels"]["branch"],"Navy")
            saved=j.uniform_scans.save_candidates("owner",r["id"],result)
            self.assertEqual(saved["id"],j.uniform_scans.save_candidates("owner",r["id"],result)["id"])
            rows=j.uniform_scans.list("owner")
            self.assertIn("uniform.jpg",scan_summary(rows))
            self.assertIn("Navy",scan_summary(rows,"Show uniform candidates for Navy"))
            self.assertNotIn("Marine Corps",scan_summary(rows,"Show uniform candidates for Navy"))
            self.assertEqual(j.uniform_scans.list("other"),[])
            self.assertNotIn(image,str(rows))
            with self.assertRaises(ValueError):j.uniform_scans.save_candidates("other",r["id"],result)
            chat=j.start("owner","Show uniform candidates for Navy",{},False,"chat")
            self.assertTrue(j.run_one(FakeMemory(),lambda *a,**k:self.fail("No model needed"),lambda:None))
            self.assertIn("Navy",j.get("owner",chat["id"])["answer"])
    def test_single_class_never_supported_and_no_regions(self):
        image=preview()
        r={"preview_hash":hashlib.sha256(base64.b64decode(image)).hexdigest(),"detection":proposals(image)}
        def single(*a):
            p=response(*a);p["predictions"][0]["mode"]="reference_similarity";return p
        self.assertTrue(all(not p["supported"] for p in analyze("token",image,r,single,"fixed")["regions"]))
        r["detection"]["regions"]=[]
        self.assertEqual(analyze("token",image,r,lambda *a:self.fail("No crops"),"fixed")["status"],"no_regions")
    def test_explicit_policy(self):
        with tempfile.TemporaryDirectory() as d:
            j=Jobs(Path(d)/"g.db")
            j.access.set_policy("owner",IDENTIFY,False)
            with self.assertRaises(ValueError):j.access.invoke("owner",IDENTIFY,lambda:self.fail("Disabled"))
        self.assertTrue(scan_query("Show uniform candidates for Marines"))
if __name__=="__main__":unittest.main()

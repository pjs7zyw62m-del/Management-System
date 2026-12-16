import base64
import tempfile
import unittest
from pathlib import Path
from uniform_visual_connector import compare_uniforms, render_uniform_report, OPERATION
from runtime import Jobs

CROP=base64.b64encode(bytes(96*96*3)).decode()
def mock_request(url,body,token,timeout):
    return {"ok":True,"prediction":{"country":"US","category":"Military","branch":"Marine Corps","style":"Woodland MARPAT","era":"","pattern":"MARPAT","score":.91,"margin":.1,"examples":3,"supported":True,"reviewOnly":True,"mode":"multi_class","version":"blackcell-uniform-core-v1"}}

class UniformVisualTests(unittest.TestCase):
    def test_separate_regions_and_deterministic_evidence(self):
        requests=[]
        def request(url,body,token,timeout):
            requests.append(body)
            data=mock_request(url,body,token,timeout)
            if len(requests)==2:data["prediction"]["branch"]="Navy"
            return data
        report=compare_uniforms("owner-token",[CROP,CROP],request,"fixed")
        self.assertEqual(len(requests),2)
        self.assertEqual([r["labels"]["branch"] for r in report["regions"]],["Marine Corps","Navy"])
        self.assertNotIn("owner-token",str(report))
        self.assertNotIn(CROP,str(report))
        self.assertIn("review required",render_uniform_report(report))
    def test_single_class_never_confirmed(self):
        def request(*a):
            data=mock_request(*a);data["prediction"]["mode"]="reference_similarity";return data
        report=compare_uniforms("token",[CROP],request,"fixed")
        self.assertFalse(report["regions"][0]["supported"])
        self.assertIn("not confirmed",render_uniform_report(report))
    def test_invalid_input_rejected_before_request(self):
        for crops in ([],[CROP]*5,[CROP,"bad"]):
            with self.assertRaises(ValueError):
                compare_uniforms("token",crops,lambda *a:self.fail("Invalid crop sent"),"fixed")
    def test_owner_policy_and_persistent_history(self):
        with tempfile.TemporaryDirectory() as tmp:
            j=Jobs(Path(tmp)/"jobs.db")
            report=j.access.invoke("a",OPERATION,lambda:compare_uniforms("token",[CROP],mock_request,"fixed"))
            row=j.save_uniform_report("a",report)
            self.assertEqual(row["state"],"completed")
            self.assertIn("Marine Corps",row["answer"])
            self.assertEqual(j.list("b"),[])
            j.access.set_policy("a",OPERATION,False)
            with self.assertRaises(ValueError):j.access.invoke("a",OPERATION,lambda:self.fail("Disabled connector invoked"))
if __name__=="__main__":unittest.main()

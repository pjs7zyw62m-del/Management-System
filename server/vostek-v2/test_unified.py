import copy
import tempfile
import unittest
from pathlib import Path
from policy import digest
from knowledge import Knowledge
from calibration import fit,predict,evaluate
from unified import freeze_unified,verify_unified,engine_plan

class UnifiedTests(unittest.TestCase):
    def test_knowledge_revisions_and_disputed_history(self):
        with tempfile.TemporaryDirectory() as d:
            k=Knowledge(d)
            source={"url":"https://example.invalid/source","citation":"Synthetic test","claim":"Fixture only","stance":"supports"}
            def row(ident,kind,parent=None):
                return {"entityId":ident,"kind":kind,"name":ident,"aliases":[],"parentId":parent,
                        "validFrom":"1970","validTo":"1990","status":"historical","sources":[source],
                        "reviewer":"test","reason":"Synthetic fixture","priorRevision":None}
            k.append(row("country","territory"))
            k.append(row("service","service","country"))
            original=k.append(row("coat","garment","service"))
            old=k.snapshot()
            self.assertEqual(k.evidence("coat",old)["status"],"documented_candidate")
            corrected={**row("coat","garment","service"),"priorRevision":original["revisionId"],
                       "status":"disputed","sources":[source,{**source,"stance":"contradicts","claim":"Alternate fixture"}]}
            k.append(corrected)
            self.assertEqual(len(k.history("coat")),2)
            self.assertEqual(k.evidence("coat",old)["status"],"documented_candidate")
            self.assertEqual(k.evidence("coat",k.snapshot())["status"],"needs_review")
            self.assertFalse(k.evidence("coat",k.snapshot())["verified"])
            with self.assertRaisesRegex(ValueError,"prior revision"):
                k.append({**corrected,"reason":"Stale correction"})
            with self.assertRaisesRegex(ValueError,"parent"):
                k.append(row("invalid","pattern","country"))

    def test_calibration_and_holdout_isolation(self):
        labels=["Fire & Rescue","EMS"]
        h=digest(b"model")
        ids={"model_id":h,"dataset_id":h,"knowledge_id":h}
        def case(i,split="calibration"):
            return {"caseId":digest(str(i).encode()),"group":str(i),"split":split,"approved":True,
                    "expected":labels[i%2],"scores":{labels[i%2]:.9,labels[1-i%2]:.1},
                    "distributionSupported":True}
        c=fit([case(i) for i in range(20)],labels,.1,**ids)
        p=predict(c,{labels[0]:.95,labels[1]:.05},**ids,distribution_supported=True)
        self.assertEqual(p["candidates"],[labels[0]])
        self.assertFalse(p["verified"])
        self.assertEqual(predict(c,{labels[0]:.95,labels[1]:.05},**ids)["status"],"needs_review")
        self.assertEqual(evaluate(c,[case(21,"test")])["empiricalCoverage"],1)
        with self.assertRaisesRegex(ValueError,"leakage"):
            evaluate(c,[case(0,"test")])
        tiny=fit([case(0)],labels,.05,**ids)
        self.assertEqual(len(predict(tiny,{labels[0]:.95,labels[1]:.05},**ids)["candidates"]),2)
        with self.assertRaisesRegex(ValueError,"version mismatch"):
            predict(c,{labels[0]:.95,labels[1]:.05},**{**ids,"model_id":digest(b"other")})

    def test_four_partition_golden_lock(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            rows=[]
            for country in ("US","CA"):
                for split,n in (("train",3),("val",1),("calibration",1),("test",1)):
                    for i in range(n):
                        key=f"{country}-{split}-{i}"
                        p=root/(key+".png")
                        p.write_bytes(key.encode())
                        rows.append({"country":country,"category":"Fire & Rescue","branch":"Municipal Fire",
                                     "style":"Turnout","era":"Modern","pattern":"Plain","source":"owner",
                                     "license":"owner-authorized","sourceUrl":"","rightsEvidence":"Synthetic fixture",
                                     "labelEvidence":"Synthetic fixture","group":key,"split":split,"crop":p.name,
                                     "sha256":digest(p.read_bytes()),"sourceHash":digest(("original-"+key).encode()),
                                     **{k:True for k in ("approved","rightsReviewed","uniformOnly","nonExplicit","noPersonalIdentifiers","duplicateReviewed")}})
            h=digest(b"knowledge")
            m=freeze_unified(rows,root,h)
            self.assertEqual(m["counts"],{"train":6,"val":2,"calibration":2,"test":2})
            self.assertEqual(verify_unified(m,root,m["goldenId"]),m)
            with self.assertRaisesRegex(ValueError,"Golden Benchmark"):
                verify_unified(m,root,digest(b"different benchmark"))
            bad=copy.deepcopy(rows)
            bad[4]["group"]=bad[0]["group"]
            with self.assertRaisesRegex(ValueError,"crosses partitions"):
                freeze_unified(bad,root,h)
    def test_fallback_is_review_only(self):
        args={"neural_ready":True,"neural_compatible":True,"resources_ok":True,"knowledge_ready":True}
        self.assertEqual(engine_plan(**args)["engine"],"v2-candidate")
        self.assertEqual(engine_plan(**{**args,"resources_ok":False})["engine"],"v1-lightweight")
        self.assertEqual(engine_plan(**{**args,"knowledge_ready":False})["engine"],"none")
        self.assertFalse(engine_plan(**args)["autoSort"])

if __name__=="__main__":
    unittest.main()

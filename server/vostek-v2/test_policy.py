import copy
import tempfile
import unittest
from pathlib import Path
from policy import atomic_json, digest, evaluation, freeze, fuse, promotion_check, read_manifest, validate_row, weekly_ready

class PolicyTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.rows=[]
        for country in ("US","CA"):
            for split,n in (("train",3),("val",1),("test",1)):
                for i in range(n):
                    key=f"{country}-{split}-{i}"
                    path=self.root/(key+".png")
                    path.write_bytes(key.encode())
                    self.rows.append({
                        "country":country,"category":"Fire & Rescue","branch":"Municipal Fire",
                        "style":"Turnout","era":"Modern","pattern":"Unspecified",
                        "source":"owner","license":"owner-authorized","sourceUrl":"",
                        "rightsEvidence":"Synthetic test data", "labelEvidence":"Synthetic fixture",
                        "group":key,"split":split,"crop":path.name,
                        "sha256":digest(path.read_bytes()),"sourceHash":digest(("source-"+key).encode()),
                        **{k:True for k in ("approved","rightsReviewed","uniformOnly","nonExplicit","noPersonalIdentifiers","duplicateReviewed")}
                    })

    def test_freeze_reproducible_and_verified(self):
        a=freeze(self.rows,self.root,"taxonomy-1")
        b=freeze(list(reversed(self.rows)),self.root,"taxonomy-1")
        self.assertEqual(a,b)
        self.assertEqual(a["counts"],{"train":6,"val":2,"test":2})
        f=self.root/"manifest.json"
        atomic_json(f,a)
        self.assertEqual(read_manifest(f,self.root),a)
        (self.root/self.rows[0]["crop"]).write_bytes(b"tampered")
        with self.assertRaisesRegex(ValueError,"changed"):
            read_manifest(f,self.root)

    def test_related_sources_cannot_cross_splits(self):
        for field in ("group","sourceHash"):
            rows=copy.deepcopy(self.rows)
            rows[3][field]=rows[0][field]
            with self.assertRaisesRegex(ValueError,"leakage"):
                freeze(rows,self.root,"v1")

    def test_exact_duplicate_and_single_event_rejected(self):
        rows=copy.deepcopy(self.rows)
        rows[1]["crop"]=rows[0]["crop"]
        rows[1]["sha256"]=rows[0]["sha256"]
        with self.assertRaisesRegex(ValueError,"Duplicate"):
            freeze(rows,self.root,"v1")
        rows=copy.deepcopy(self.rows)
        rows[1]["group"]=rows[0]["group"]
        with self.assertRaisesRegex(ValueError,"independent training groups"):
            freeze(rows,self.root,"v1")

    def test_approval_and_rights_fail_closed(self):
        r=copy.deepcopy(self.rows[0])
        r["rightsReviewed"]=False
        with self.assertRaisesRegex(ValueError,"manual approval"):
            validate_row(r,self.root)
        r["rightsReviewed"]=True
        r["source"]="nato"
        with self.assertRaisesRegex(ValueError,"external rights"):
            validate_row(r,self.root)
        r["license"]="explicit-permission"
        r["sourceUrl"]="http://example.invalid"
        with self.assertRaisesRegex(ValueError,"External source"):
            validate_row(r,self.root)
        r["sourceUrl"]="https://example.invalid"
        r["crop"]="../outside.png"
        with self.assertRaisesRegex(ValueError,"inside"):
            validate_row(r,self.root)

    def test_fusion_abstains_on_conflict_and_never_verifies(self):
        a={"country":"US","category":"EMS"}
        b={"country":"CA","category":"EMS"}
        match=fuse({"visual":a,"reference":a})
        self.assertEqual(match["status"],"suggested")
        self.assertFalse(match["verified"])
        self.assertFalse(match["autoSort"])
        mismatch=fuse({"visual":a,"reference":b})
        self.assertTrue(mismatch["conflict"])
        self.assertEqual(mismatch["status"],"needs_review")
        self.assertEqual(fuse({"text":{"category":"EMS"}})["status"],"needs_review")
        self.assertIsNone(fuse({})["candidate"]["country"])

    def test_accuracy_abstentions_and_promotion(self):
        a=("US","Fire & Rescue")
        b=("CA","Fire & Rescue")
        r=evaluation([a,a,b,b],[a,None,b,a])
        self.assertEqual(r["accuracy"],.5)
        self.assertEqual(r["coverage"],.75)
        self.assertFalse(promotion_check(r))
        r=evaluation([a]*100+[b]*100,[a]*100+[b]*100)
        self.assertTrue(promotion_check(r))
        self.assertFalse(r["autoSort"])

    def test_schedule_gate_never_launches(self):
        self.assertFalse(weekly_ready(49,False,True,True,True))
        self.assertFalse(weekly_ready(50,True,True,True,True))
        self.assertFalse(weekly_ready(50,False,True,False,True))
        self.assertTrue(weekly_ready(50,False,True,True,True))

    def test_reference_gallery_requires_matching_encoder_and_review(self):
        from gallery import query, DIM
        vec=[1.0]+[0.0]*(DIM-1)
        h=digest(b"encoder")
        rows=[{**{k:self.rows[0][k] for k in ("country","category","branch","style","era","pattern")},
               "sha256":digest(b"crop"),"approved":True,"embedding":vec}]
        g={"modelSha256":h,"rows":rows}
        result=query(g,vec,h)
        self.assertEqual(result["candidates"][0]["similarity"],1.0)
        self.assertEqual(result["candidates"][0]["references"],1)
        self.assertEqual(result["status"],"needs_review")
        self.assertFalse(result["verified"])
        with self.assertRaisesRegex(ValueError,"version mismatch"):
            query(g,vec,digest(b"new encoder"))
        rows[0]["approved"]=False
        with self.assertRaisesRegex(ValueError,"Unapproved"):
            query(g,vec,h)

if __name__=="__main__":
    unittest.main()

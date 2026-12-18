import base64
import tempfile
import unittest
from engine import Store, SIDE, BYTES, VERSION, features, predict, validate, decode_crop
from service import dispatch, Auth, Denied

def pixels(country,variant):
    out=bytearray()
    for y in range(SIDE):
        for x in range(SIDE):
            a=(x if country=="US" else y)//(8+variant%3)%2
            rgb=(40+variant,80+a*70,35) if country=="US" else (35,40+variant,100+a*100)
            out.extend(rgb)
    return bytes(out)

def ref(i,country,role="train"):
    return dict(hash=format(i,"064x"),name="synthetic",country=country,category="Military",branch="Army",style="BDU",era="",pattern="",notes="",source="archive",sourceUrl="",license="Owner verified archive",verified=True,uniformOnly=True,nonExplicit=True,role=role)

class EngineTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.store=Store(self.tmp.name)
    def tearDown(self):
        self.tmp.cleanup()
    def test_vostek_recovery_revisions_and_owner_isolation(self):
        draft={"country":"United States","branch":"U.S. Army","uniform":"Synthetic test","photos":[]}
        first=dispatch(self.store,"owner-a",{"action":"vostek_save","scope":"knowledge","payload":draft})["record"]
        self.assertEqual(first["revision"],1)
        edited={**draft,"notes":"Updated"}
        updated=self.store.journal_save("owner-a","knowledge",first["id"],1,edited)
        self.assertEqual(updated["revision"],2)
        self.assertEqual(self.store.journal_save("owner-a","knowledge",None,0,draft),updated)
        with self.assertRaises(ValueError):
            self.store.journal_save("owner-a","knowledge",first["id"],1,{**draft,"notes":"Stale edit"})
        self.assertEqual(Store(self.tmp.name).journal_list("owner-a","knowledge"),[updated])
        self.assertEqual(self.store.journal_list("owner-b","knowledge"),[])
        with self.store.connect() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM vostek_journal WHERE owner=? AND scope=?",("owner-a","knowledge")).fetchone()[0],2)
    def test_registry_owner_scoped_counts_swatches_and_revision(self):
        from engine import registry_id, LABELS
        self.populate()
        self.store.train("owner-a")
        defs=dispatch(self.store,"owner-a",{"action":"registry_list"})
        self.assertEqual(defs["storage"],"server-sqlite")
        self.assertEqual(defs["referenceCount"],8)
        self.assertEqual(len(defs["classes"]),2)
        c=next(x for x in defs["classes"] if x["labels"]["country"]=="US")
        self.assertEqual((c["training"],c["holdout"],c["swatches"],c["target"]),(3,1,3,30))
        self.assertFalse(c["calibrated"])
        payload={"schema":"vostek-registry-v1","labels":c["labels"],"anchors":["Pocket cut: slanted"],"notes":"Analyst observation"}
        rec=dispatch(self.store,"owner-a",{"action":"registry_save","definition":payload})["record"]
        self.assertEqual(rec["id"],c["id"])
        self.assertEqual(rec["revision"],1)
        with self.assertRaises(ValueError):
            self.store.registry_save("owner-a",0,{**payload,"notes":"Stale"})
        self.assertEqual(self.store.registry_save("owner-a",1,{**payload,"notes":"Updated"})["revision"],2)
        self.assertEqual(len(self.store.model("owner-a")["classes"]),2)
        sw=dispatch(self.store,"owner-a",{"action":"registry_swatches","classId":c["id"],"page":0})
        self.assertEqual(sw["total"],3)
        import hashlib
        for w in sw["swatches"]:
            self.assertEqual(w["role"],"train")
            self.assertEqual(hashlib.sha256(base64.b64decode(w["rgb"])).hexdigest(),w["sha256"])
        self.assertEqual(self.store.registry_swatches("owner-b",c["id"])["swatches"],[])
        self.assertEqual(self.store.registry_classes("owner-b")["classes"],[])
        self.assertEqual(self.store.compare_evidence("owner-a",features(pixels("US",0)))["comparison"]["candidates"][0]["registry"]["revision"],2)
        self.assertEqual(Store(self.tmp.name).registry_classes("owner-a")["classes"][1]["revision"],2)
    def test_registry_new_stub_does_not_create_training_or_calibration(self):
        labels={k:ref(1,"US")[k] for k in ("country","category","branch","style","era","pattern")}
        payload={"schema":"vostek-registry-v1","labels":labels,"anchors":[],"notes":""}
        record=self.store.registry_save("owner-a",0,payload)
        c=self.store.registry_classes("owner-a")["classes"][0]
        self.assertEqual((c["training"],c["holdout"],c["swatches"]),(0,0,0))
        self.assertFalse(c["calibrated"])
        self.assertEqual(self.store.registry_swatches("owner-a",record["id"])["total"],0)
        with self.assertRaises(ValueError):
            self.store.journal_save("owner-a","registry","forged-id",0,payload)
        with self.assertRaises(ValueError):
            self.store.registry_save("owner-a",1,{**payload,"anchors":["x"]*33})
        with self.assertRaises(ValueError):
            self.store.registry_swatches("owner-a",record["id"],-1)

    def test_vostek_archives_removed_training_references(self):
        first=self.store.add("owner-a",ref(1,"US"),pixels("US",0))
        self.store.remove("owner-a",first["hash"])
        with self.store.connect() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM vostek_ref_history WHERE owner=?",("owner-a",)).fetchone()[0],1)
    def populate(self):
        for i in range(3):
            self.store.add("owner-a",ref(i+1,"US"),pixels("US",i))
            self.store.add("owner-a",ref(i+4,"GB"),pixels("GB",i))
        self.store.add("owner-a",ref(7,"US","holdout"),pixels("US",3))
        self.store.add("owner-a",ref(8,"GB","holdout"),pixels("GB",3))
    def test_train_persist_validate_and_isolate(self):
        self.populate()
        info=self.store.train("owner-a")
        self.assertEqual(info["classes"],2)
        restored=Store(self.tmp.name)
        model=restored.model("owner-a")
        self.assertEqual(model["version"],VERSION)
        self.assertEqual(predict(model,features(pixels("US",4)))["country"],"US")
        report=validate(model,restored.rows("owner-a",True))
        self.assertEqual((report["correct"],report["total"]),(2,2))
        self.assertFalse(report["autoSort"])
        self.assertEqual(restored.rows("owner-b"),[])
        with self.assertRaises(ValueError): restored.model("owner-b")
        self.assertNotIn("vector",restored.rows("owner-a")[0])
    def test_ranked_comparison_returns_owner_training_swatches_only(self):
        self.populate()
        self.store.add("owner-b",ref(100,"US"),pixels("US",6))
        self.store.train("owner-a")
        request={"action":"compare","uniformOnly":True,"nonExplicit":True,
                 "crop":base64.b64encode(pixels("US",4)).decode()}
        result=dispatch(self.store,"owner-a",request)
        evidence=result["comparison"]
        self.assertEqual(evidence["schema"],"vostek-comparison-v1")
        self.assertTrue(evidence["review_only"])
        self.assertFalse(evidence["calibrated"])
        self.assertEqual(len(evidence["candidates"]),2)
        self.assertEqual(evidence["candidates"][0]["label"]["country"],result["prediction"]["country"])
        self.assertAlmostEqual(evidence["candidates"][0]["score"]-evidence["candidates"][1]["score"],
                               result["prediction"]["margin"],places=3)
        import hashlib
        for candidate in evidence["candidates"]:
            crop=base64.b64decode(candidate["swatch"]["rgb"],validate=True)
            self.assertIn(crop,[pixels(candidate["label"]["country"],i) for i in range(3)])
            self.assertEqual(candidate["swatch"]["sha256"],hashlib.sha256(crop).hexdigest())
        with self.assertRaises(ValueError):
            dispatch(self.store,"owner-b",request)

    def test_single_class_comparison_has_no_fabricated_runner_up(self):
        for i in range(3):
            self.store.add("owner-a",ref(i+1,"US"),pixels("US",i))
        self.store.train("owner-a")
        r=self.store.compare_evidence("owner-a",features(pixels("US",4)))
        self.assertEqual(len(r["comparison"]["candidates"]),1)
        self.assertFalse(r["prediction"]["supported"])
    def test_duplicate_and_model_invalidation(self):
        self.populate()
        with self.assertRaises(ValueError): self.store.add("owner-a",ref(9,"US","holdout"),pixels("US",0))
        with self.assertRaises(ValueError): self.store.add("owner-a",ref(1,"US","holdout"),pixels("US",5))
        self.store.train("owner-a")
        self.store.remove("owner-a",ref(1,"US")["hash"])
        with self.assertRaises(ValueError): self.store.model("owner-a")
    def test_multi_branch_source_and_role_isolation(self):
        a=ref(1,"US");a["branch"]="Marine Corps"
        b={**a,"branch":"Navy"}
        first=self.store.add_group("owner-a",a,pixels("US",0))
        second=self.store.add_group("owner-a",b,pixels("US",1))
        self.assertNotEqual(first["hash"],second["hash"])
        self.assertEqual(first["originalHash"],a["hash"])
        self.assertEqual(second["originalHash"],a["hash"])
        self.assertEqual(len(self.store.rows("owner-a")),2)
        self.assertEqual(self.store.add_group("owner-a",a,pixels("US",0)),first)
        with self.assertRaises(ValueError):
            self.store.add_group("owner-a",{**a,"branch":"Army","role":"holdout"},pixels("US",2))
        with self.assertRaises(ValueError):
            self.store.add("owner-a",a,pixels("US",3))
        self.assertEqual(self.store.rows("owner-b"),[])
        self.store.remove("owner-a",first["hash"])
        self.assertEqual(self.store.rows("owner-a")[0]["branch"],"Navy")
    def test_bad_crop_and_unverified_rejected(self):
        with self.assertRaises(ValueError): decode_crop("x")
        self.assertEqual(len(decode_crop(base64.b64encode(bytes(BYTES)).decode())),BYTES)
        r=ref(1,"US");r["verified"]=False
        with self.assertRaises(ValueError): self.store.add("owner-a",r,pixels("US",0))
        with self.assertRaises(ValueError): self.store.train("owner-a")
        with self.assertRaises(ValueError): dispatch(self.store,"owner-a",{"action":"compare"})
    def test_single_class_similarity_never_claims_recognition(self):
        for i in range(3):
            self.store.add("owner-a",ref(i+1,"US"),pixels("US",i))
        info=self.store.train("owner-a")
        self.assertEqual((info["classes"],info["mode"]),(1,"reference_similarity"))
        model=self.store.model("owner-a")
        prediction=predict(model,features(pixels("US",4)))
        self.assertEqual(prediction["mode"],"reference_similarity")
        self.assertFalse(prediction["supported"])
        self.assertEqual(prediction["margin"],0.0)
        self.assertTrue(dispatch(self.store,"owner-a",{"action":"status"})["singleClassTraining"])
    def test_ambiguous_prediction_abstains(self):
        self.populate()
        self.store.train("owner-a")
        model=self.store.model("owner-a")
        a,b=[c["centroid"] for c in model["classes"]]
        from engine import unit
        result=predict(model,unit([x+y for x,y in zip(a,b)]))
        self.assertFalse(result["supported"])
        self.assertTrue(result["reviewOnly"])
    def test_owner_and_verification_checks(self):
        auth=Auth.__new__(Auth)
        auth.public="mock-public";auth.service="mock-private"
        uid="11111111-1111-4111-8111-111111111111"
        member={"role":"employee","active":True,"clearance_level":1}
        verified={"ok":True,"verified":True}
        auth.call=lambda path,*a: {"id":uid} if path=="/auth/v1/user" else verified if "rpc/" in path else [member]
        with self.assertRaises(Denied): auth.owner(None)
        with self.assertRaises(Denied): auth.owner("Bearer mock-token")
        member.update(role="owner",clearance_level=7)
        verified["verified"]=False
        with self.assertRaises(Denied): auth.owner("Bearer mock-token")
        verified["verified"]=True
        self.assertEqual(auth.owner("Bearer mock-token"),uid)

if __name__=="__main__": unittest.main()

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
    def test_historical_metadata_persistence_and_uncertainty(self):
        a={**ref(50,"US"),"branch":"Unassigned","branchStatus":"shared","uniformStatus":"historical","pattern":"M81 Woodland"}
        saved=self.store.add_group("owner-a",a,pixels("US",0))
        self.assertEqual(saved["branch"],"Unassigned")
        row=Store(self.tmp.name).rows("owner-a")[0]
        self.assertEqual((row["branchStatus"],row["uniformStatus"]),("shared","historical"))
        self.assertTrue(dispatch(self.store,"owner-a",{"action":"status"})["historicalReferences"])
        for b in ({**a,"branch":"Navy"},{**a,"branchStatus":"verified"},{**a,"uniformStatus":"invalid"}):
            with self.assertRaises(ValueError): self.store.add_group("owner-a",b,pixels("US",1))
    def test_bad_crop_and_unverified_rejected(self):
        with self.assertRaises(ValueError): decode_crop("x")
        self.assertEqual(len(decode_crop(base64.b64encode(bytes(BYTES)).decode())),BYTES)
        r=ref(1,"US");r["verified"]=False
        with self.assertRaises(ValueError): self.store.add("owner-a",r,pixels("US",0))
        with self.assertRaises(ValueError): self.store.train("owner-a")
        with self.assertRaises(ValueError): dispatch(self.store,"owner-a",{"action":"compare"})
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

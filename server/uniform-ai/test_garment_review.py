import copy
import tempfile
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from engine import Store
from service import dispatch


class GarmentReviewTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.store = Store(self.root)
        self.query = {"action":"garment_read","scope":"scanner","photo":"a"*64}
        first = dict(id=str(uuid.uuid4()), box=[0,0,2400,3900], verified=True, textileOnly=True,
                     country="US",organization="Archive example",branch="Example A",
                     uniformType="Jacket",fabric="Wool",color="Gray",pattern="Plain",characteristics="Buttons",
                     sample=dict(red=409600,green=409600,blue=409600,light=409600,squared=40960000,edges=0))
        second = dict(first, id=str(uuid.uuid4()), box=[5000,1100,3200,4000], verified=False,
                      branch="", country="",organization="",uniformType="",color="Red",
                      sample=dict(red=255*4096,green=0,blue=0,light=76*4096,squared=76**2*4096,edges=0))
        self.payload = dict(self.query,action="garment_save",expectedRevision=0,dimensions=[2500,1500],
                            regions=[first,second],confirmVerified=[first["id"]])

    def call(self, data=None, owner="one"):
        return dispatch(self.store,owner,self.payload if data is None else data)["record"]

    def test_two_regions_restart_and_owner_isolation(self):
        before = self.store.path.read_bytes()
        saved = self.call()
        self.assertEqual(before,self.store.path.read_bytes())
        a,b = saved["regions"]
        self.assertTrue(a["verifiedAt"])
        self.assertNotIn("verifiedAt",b)
        self.assertNotIn("sample",a)
        self.assertEqual(a["evaluation"],dict(method="textile-summary-64-v1",averageColor="#646464",
                                              lumaDeviation=0,neighborDifference=0))
        self.assertEqual(b["evaluation"]["averageColor"],"#ff0000")
        self.store = Store(self.root)
        self.assertEqual(self.call(self.query),saved)
        self.assertEqual(self.call(self.query,"two")["regions"],[])
        self.assertEqual(self.call(dict(self.query,photo="b"*64))["revision"],0)
        self.assertEqual(self.store.journal_list("one","annotation"),[])
        self.assertEqual(self.store.journal_list("one","scanner"),[])

    def test_history_and_stale_writes(self):
        old=self.call()
        with self.assertRaisesRegex(ValueError,"conflict"):
            self.call()
        self.payload["expectedRevision"]=1
        self.payload["regions"].pop()
        self.assertEqual(self.call()["regions"],old["regions"][:1])
        with self.assertRaises(ValueError):
            self.call(dict(self.payload,expectedRevision=2,dimensions=[10,20]))
        self.assertEqual(self.call(dict(self.payload,expectedRevision=2,regions=[],confirmVerified=[]))["revision"],3)
        import sqlite3
        with sqlite3.connect(self.root/"garment-reviews.sqlite3") as db:
            self.assertEqual(db.execute("select count(*) from garment_reviews").fetchone()[0],3)

    def test_invalid_fields_never_written(self):
        for changes in [dict(textileOnly=False),dict(verified=1),dict(country=""),dict(organization=""),
                        dict(branch=""),dict(uniformType=""),dict(box=[1,1,9999,10000]),dict(box=[0,0,0,0]),
                        dict(box=[0,True,999,999]),dict(crop="fake"),dict(face="fake"),dict(identity="fake"),
                        dict(confidence=.9),dict(sample={"photo":"fake"}),dict(characteristics="x"*241),
                        dict(sample=dict(self.payload["regions"][0]["sample"],edges=-1))]:
            data=copy.deepcopy(self.payload)
            data["regions"][0].update(changes)
            with self.subTest(changes=changes),self.assertRaises(ValueError):
                self.call(data)
        for changes in [dict(confirmVerified=[]),dict(photo="bad"),dict(owner="two"),dict(expectedRevision=False),
                        dict(regions=self.payload["regions"]*2),dict(dimensions=[0,1]),dict(regions=[{}]*65)]:
            with self.subTest(changes=changes),self.assertRaises(ValueError):
                self.call(dict(self.payload,**changes))
        self.assertEqual(self.call(self.query)["revision"],0)

    def test_two_devices_one_winner(self):
        def write(i):
            data=copy.deepcopy(self.payload)
            data["regions"][0]["fabric"]=str(i)
            try:
                return self.call(data)["revision"]
            except ValueError as error:
                self.assertIn("conflict",str(error))
                return 0
        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(sorted(pool.map(write,[1,2])),[0,1])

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

    def test_retrieve_edits_and_removed_regions_by_revision(self):
        first = self.call()
        self.payload["regions"][0]["fabric"] = "Cotton"
        second = self.call(dict(self.payload, expectedRevision=1))
        third = self.call(dict(self.payload, expectedRevision=2, regions=[], confirmVerified=[]))
        self.store = Store(self.root)
        for record in (first, second, third):
            query = dict(self.query, revision=record["revision"])
            self.assertEqual(self.call(query), record)
            with self.assertRaisesRegex(ValueError, "unavailable"):
                self.call(query, "another owner")
        for rev in (True, "1", 0, -1, 4, None):
            with self.assertRaises(ValueError):
                self.call(dict(self.query, revision=rev))
        self.assertEqual(self.call(self.query), third)
        self.assertEqual(first["regions"][0]["fabric"], "Wool")
        self.assertEqual(second["regions"][0]["fabric"], "Cotton")
        self.assertEqual(third["regions"], [])

    def test_http_owner_gate_and_history(self):
        from http.client import HTTPConnection
        import json
        from threading import Thread
        from service import Auth, Denied, HTTPServer, Handler, ORIGIN

        class LocalAuth(Auth):
            """Keep Auth.owner intact. Substitute only the remote identity provider."""
            def __init__(self):
                self.public = "fixture"
                self.service = "fixture-service"

            def call(self, path, key, token, body=None):
                if path == "/auth/v1/user":
                    if token == "expired":
                        raise Denied("Expired fixture")
                    self.user = token
                    return {"id": str(uuid.UUID(int=2 if token == "other" else 1))}
                if path.startswith("/rest/v1/corp_access_members?"):
                    return [{"role":"member" if self.user == "member" else "owner",
                             "active":self.user != "disabled",
                             "clearance_level":6 if self.user == "low" else 7}]
                if path == "/rest/v1/rpc/corp_code_status":
                    return {"ok":True, "verified":self.user != "unverified"}
                raise AssertionError("Unexpected auth call")

        server = HTTPServer(("127.0.0.1", 0), Handler)
        self.addCleanup(server.server_close)
        server.auth, server.store = LocalAuth(), self.store
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        self.addCleanup(worker.join, 2)
        self.addCleanup(server.shutdown)

        def call(body, session="desktop", origin=ORIGIN):
            conn = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
            try:
                headers={"Content-Type":"application/json", "Origin":origin}
                if session:
                    headers["Authorization"] = "Bearer "+session
                conn.request("POST", "/uniform-ai/v1", json.dumps(body), headers)
                response = conn.getresponse()
                self.assertIn("no-store", response.getheader("Cache-Control"))
                return response.status, json.loads(response.read())
            finally:
                conn.close()

        for request in (self.query, self.payload):
            for session in ("", "expired", "member", "disabled", "low", "unverified"):
                self.assertEqual(call(request, session)[0], 403)
            self.assertEqual(call(request, origin="https://example.invalid")[0], 403)
        self.assertEqual(call(self.query)[1]["record"]["revision"], 0)
        code, response = call(self.payload)
        self.assertEqual(code, 200)
        self.assertEqual(call(self.query, "tablet")[1], response)
        self.assertEqual(call(self.payload, "tablet")[0], 400)
        self.assertEqual(call(self.query, "other")[1]["record"]["revision"], 0)
        history = dict(self.query, revision=1)
        self.assertEqual(call(history, "other")[0], 400)
        remove = dict(self.payload, expectedRevision=1, regions=[], confirmVerified=[])
        self.assertEqual(call(remove, "mobile")[1]["record"]["revision"], 2)
        self.assertEqual(call(history, "tablet")[1], response)
        self.assertEqual(call(self.query)[1]["record"]["regions"], [])

    def test_existing_studio_and_core_data_unchanged(self):
        from test_engine import pixels, ref
        for i in range(3):
            self.store.add("one", ref(i+1, "US"), pixels("US", i))
            self.store.add("one", ref(i+4, "GB"), pixels("GB", i))
        self.store.train("one")
        self.store.journal_save("one", "annotation", "studio", 0, {"example":"synthetic"})
        self.store.journal_save("one", "annotation", "studio", 1, {"example":"revised"})
        before = self.store.path.read_bytes()
        self.call()
        self.call(dict(self.payload, expectedRevision=1, regions=[], confirmVerified=[]))
        self.call(dict(self.query, revision=1))
        self.assertEqual(self.store.path.read_bytes(), before)

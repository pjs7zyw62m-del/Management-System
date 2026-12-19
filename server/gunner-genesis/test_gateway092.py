import json,tempfile,time,threading,unittest
from pathlib import Path
from http.server import HTTPServer
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from gateway092 import handler
class GatewayTests(unittest.TestCase):
    def test_access(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"snapshot.json"
            d=dict(generated_at=time.time(),source="test fixture",records=[dict(record="test",report_sha256="a"*64,weak_skills={"addition":.7},checkpoint_hash_matches=True)])
            p.write_text(json.dumps(d))
            token="test-only-token"
            server=HTTPServer(("127.0.0.1",0),handler(p,token))
            t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
            def request(route,credential=None,method="GET"):
                headers={"Authorization":"Bearer "+credential} if credential else {}
                try:
                    with urlopen(Request("http://127.0.0.1:"+str(server.server_port)+route,headers=headers,method=method),timeout=3) as r:return r.status,json.load(r)
                except HTTPError as e:
                    with e:return e.code,None
            try:
                self.assertEqual(request("/v1/records")[0],401)
                self.assertEqual(request("/v1/records","wrong")[0],401)
                for route in ("records","weaknesses","registry"):
                    status,data=request("/v1/"+route,token)
                    self.assertEqual(status,200)
                    self.assertFalse(data["execution_authorized"])
                self.assertEqual(request("/v1/records",token,"POST")[0],405)
                self.assertEqual(request("/v1/unknown",token)[0],404)
                d["generated_at"]=time.time()-3700;p.write_text(json.dumps(d))
                self.assertEqual(request("/v1/records",token)[0],503)
            finally:
                server.shutdown();server.server_close();t.join(3)
if __name__=="__main__":unittest.main()

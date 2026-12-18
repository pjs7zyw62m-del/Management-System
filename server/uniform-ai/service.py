"""Private HTTP service. Deploy behind BLACKCELL's existing TLS reverse proxy.
Never publish its container port directly to the Internet.
"""
import json
import os
import uuid
from threading import Thread
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.request import Request, build_opener, HTTPRedirectHandler, ProxyHandler
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from engine import Store, VERSION, decode_crop, features, predict, validate

ORIGIN = "https://blackcellcorp.com"
MAX_BODY = 524288

class Denied(Exception):
    pass

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

class Auth:
    def __init__(self):
        self.base = os.environ.get("SUPABASE_URL","https://api.blackcellcorp.com").rstrip("/")
        if self.base not in ("https://api.blackcellcorp.com", "http://supabase-envoy:8000"):
            raise RuntimeError("Expected BLACKCELL private auth gateway.")
        self.public = os.environ["SUPABASE_ANON_KEY"]
        self.service = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        if not self.public or not self.service:
            raise RuntimeError("Missing server-only auth configuration.")
        self.opener = build_opener(NoRedirect(), ProxyHandler({}))
    def call(self,path,key,token,body=None):
        req=Request(self.base+path,headers={"apikey":key,"Authorization":"Bearer "+token,"Content-Type":"application/json","Accept":"application/json"},data=None if body is None else json.dumps(body).encode(),method="GET" if body is None else "POST")
        try:
            with self.opener.open(req,timeout=10) as r:
                raw=r.read(262145)
                if len(raw)>262144:
                    raise RuntimeError("Auth response too large")
                return json.loads(raw)
        except HTTPError as e:
            if e.code in (401,403):
                raise Denied("Verify corporate access.") from None
            raise RuntimeError("Private auth unavailable.") from None
        except (URLError,TimeoutError,ValueError):
            raise RuntimeError("Private auth unavailable.") from None
    def owner(self,header):
        if not header or not header.startswith("Bearer ") or len(header)>8192:
            raise Denied("Sign in required.")
        token=header[7:]
        user=self.call("/auth/v1/user",self.public,token)
        try:
            uid=str(uuid.UUID(user["id"]))
        except (KeyError,ValueError,TypeError):
            raise Denied("Invalid session.") from None
        query=urlencode({"select":"role,active,clearance_level","user_id":"eq."+uid,"active":"eq.true","limit":"2"})
        rows=self.call("/rest/v1/corp_access_members?"+query,self.service,self.service)
        if len(rows)!=1 or rows[0].get("role")!="owner" or rows[0].get("active") is not True or rows[0].get("clearance_level")!=7:
            raise Denied("Level 7 owner required.")
        verification=self.call("/rest/v1/rpc/corp_code_status",self.public,token,{})
        if not isinstance(verification,dict) or verification.get("ok") is not True or verification.get("verified") is not True:
            raise Denied("Verify corporate access.")
        return uid

def dispatch(store,owner,body):
    if not isinstance(body,dict):
        raise ValueError("Invalid request.")
    action=body.get("action")
    if action=="daily_report_list":
        return store.daily_reports.list(owner)
    if action=="status":
        try:
            model=store.model(owner)
            model_info={"classes":len(model["classes"]),"mode":model.get("mode","multi_class"),"trainedAt":model["trainedAt"]}
        except ValueError:
            model_info=None
        return {"version":VERSION,"storage":"server","vostekJournal":True,"archiveInventoryJobs":True,"model":model_info,"autoSort":False,"groupedReferences":True,"singleClassTraining":True}
    if action=="archive_job_submit":
        return {"job":store.archive_jobs.submit(owner,body.get("id"),body.get("items"))}
    if action=="archive_job_list":
        return {"jobs":store.archive_jobs.list(owner)}
    if action=="vostek_list":
        return {"records":store.journal_list(owner,body.get("scope"))}
    if action=="vostek_save":
        return {"record":store.journal_save(owner,body.get("scope"),body.get("id"),body.get("expectedRevision",0),body.get("payload"))}
    if action=="registry_list":
        return store.registry_classes(owner)
    if action=="registry_save":
        return {"record":store.registry_save(owner,body.get("expectedRevision",0),body.get("definition"))}
    if action=="registry_swatches":
        return store.registry_swatches(owner,body.get("classId"),body.get("page",0))
    if action=="list":
        return {"references":store.rows(owner)}
    if action=="add":
        result=store.add(owner,body.get("reference"),decode_crop(body.get("crop")))
        store.daily_reports.event(owner,"reference_reviews")
        return {"reference":result}
    if action=="add_group":
        result=store.add_group(owner,body.get("reference"),decode_crop(body.get("crop")))
        store.daily_reports.event(owner,"reference_reviews")
        return {"reference":result}
    if action=="remove":
        h=body.get("hash")
        if not isinstance(h,str) or len(h)!=64:
            raise ValueError("Invalid reference.")
        store.remove(owner,h)
        return {}
    if action=="train":
        return {"model":store.train(owner)}
    if action=="compare":
        if body.get("uniformOnly") is not True or body.get("nonExplicit") is not True:
            raise ValueError("Confirm non-explicit uniform-only crop.")
        result=store.compare_evidence(owner,features(decode_crop(body.get("crop"))))
        store.daily_reports.event(owner,"comparisons")
        return result
    if action=="validate":
        result=validate(store.model(owner),store.rows(owner,True))
        store.daily_reports.event(owner,"validations")
        return {"report":result}
    raise ValueError("Unknown action.")

class Handler(BaseHTTPRequestHandler):
    protocol_version="HTTP/1.0"
    def setup(self):
        self.request.settimeout(20)
        super().setup()
    def log_message(self,*args):
        pass
    def send_json(self,status,data):
        raw=json.dumps(data,separators=(",",":"),allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(raw)))
        self.send_header("Cache-Control","no-store, private")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Vary","Origin")
        if self.headers.get("Origin")==ORIGIN:
            self.send_header("Access-Control-Allow-Origin",ORIGIN)
        self.end_headers()
        if raw:
            self.wfile.write(raw)
    def do_OPTIONS(self):
        if self.path!="/uniform-ai/v1" or self.headers.get("Origin")!=ORIGIN:
            self.send_json(403,{"ok":False,"error":"Origin denied."})
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin",ORIGIN)
        self.send_header("Access-Control-Allow-Methods","POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers","authorization, content-type")
        self.send_header("Cache-Control","no-store")
        self.send_header("Vary","Origin")
        self.end_headers()
    def do_GET(self):
        if self.path=="/health":
            self.send_json(200,{"ok":True,"version":VERSION})
        else:
            self.send_json(404,{"ok":False,"error":"Not found."})
    def do_POST(self):
        if self.path!="/uniform-ai/v1" or self.headers.get("Origin") not in (None,ORIGIN):
            self.send_json(403,{"ok":False,"error":"Request denied."})
            return
        try:
            n=int(self.headers.get("Content-Length","0"))
            if n<1 or n>MAX_BODY or self.headers.get("Transfer-Encoding"):
                self.send_json(413,{"ok":False,"error":"Request size rejected."})
                return
            owner=self.server.auth.owner(self.headers.get("Authorization"))
            body=json.loads(self.rfile.read(n))
            result=dispatch(self.server.store,owner,body)
            self.send_json(200,{"ok":True,**result})
        except Denied as e:
            self.send_json(403,{"ok":False,"error":str(e)})
        except (ValueError,TypeError,KeyError) as e:
            self.send_json(400,{"ok":False,"error":str(e)[:180]})
        except Exception:
            self.send_json(503,{"ok":False,"error":"Training service unavailable. No browser fallback."})

if __name__=="__main__":
    auth=Auth()
    store=Store(os.environ.get("UNIFORM_AI_DATA","/data"))
    server=HTTPServer(("0.0.0.0",8765),Handler)
    server.auth=auth
    server.store=store
    store.archive_jobs.recover()
    Thread(target=store.archive_jobs.work,daemon=True,name='archive-inventory').start()
    Thread(target=store.daily_reports.work,daemon=True,name='daily-reports').start()
    server.serve_forever()

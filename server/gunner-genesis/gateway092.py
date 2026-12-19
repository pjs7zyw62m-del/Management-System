"""Loopback-only candidate; no production runtime integration."""
import argparse, hmac, json, os, secrets, sqlite3, tempfile, time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from engineering09 import ROOT, records
from knowledge091 import verify
def snapshot():
    db=ROOT/"knowledge091"/"knowledge.sqlite3"
    with sqlite3.connect(db.as_uri()+"?mode=ro",uri=True) as c:
        if not verify(c):raise ValueError("audit chain invalid")
    rows=list(records())
    return dict(generated_at=time.time(),source="local report files; checkpoint hash consistency only",records=rows,execution_authorized=False)
def publish(path):
    data=json.dumps(snapshot(),allow_nan=False).encode()
    if len(data)>2097152:raise ValueError("snapshot too large")
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(data);name=f.name
    os.replace(name,path)
def handler(path,token):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def do_GET(self):
            supplied=self.headers.get("Authorization","")
            if not hmac.compare_digest(supplied.encode(),("Bearer "+token).encode()):
                self.send_error(401);return
            if self.path not in ("/v1/records","/v1/weaknesses","/v1/registry"):
                self.send_error(404);return
            try:
                if path.is_symlink() or path.stat().st_size>2097152:raise ValueError()
                d=json.loads(path.read_text())
                if time.time()-d["generated_at"]>3600:raise ValueError()
                rows=d["records"]
                if self.path.endswith("weaknesses"):rows=[{k:r[k] for k in ("record","report_sha256","weak_skills","checkpoint_hash_matches")} for r in rows]
                if self.path.endswith("registry"):rows=[{k:r[k] for k in ("record","report_sha256","checkpoint_hash_matches")} for r in rows]
                body=json.dumps(dict(records=rows,generated_at=d["generated_at"],source=d["source"],execution_authorized=False)).encode()
            except (OSError,ValueError,KeyError,TypeError):
                self.send_error(503);return
            self.send_response(200);self.send_header("Content-Type","application/json");self.send_header("Cache-Control","no-store");self.send_header("Content-Length",str(len(body)));self.end_headers();self.wfile.write(body)
        def do_POST(self):self.send_error(405)
    return Handler
def main():
    os.umask(0o077)
    p=argparse.ArgumentParser();p.add_argument("action",choices=("init","refresh","serve"));a=p.parse_args()
    root=ROOT/"gateway092";root.mkdir(mode=0o700,exist_ok=True)
    if root.is_symlink():raise ValueError("symlink")
    token=root/"token";path=root/"snapshot.json"
    if a.action=="init":
        with token.open("x") as f:f.write(secrets.token_hex(32))
        publish(path)
    elif a.action=="refresh":publish(path)
    else:
        if os.geteuid()==0:raise SystemExit("serve requires restricted non-root identity; deployment pending")
        if token.is_symlink():raise ValueError("token symlink")
        server=HTTPServer(("127.0.0.1",8792),handler(path,token.read_text().strip()))
        server.serve_forever()
if __name__=="__main__":main()

"""Read-only HTTPS asset broker for Gunner's isolated browser. No credentials or arbitrary methods."""
import base64, http.client, json, time, zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import BoundedSemaphore
from urllib.parse import urljoin
from web_research import validate_url, resolve_public, PinnedHTTPS

MAX_RESOURCE=2*1024*1024
SLOTS=BoundedSemaphore(4)
ALLOWED={"text/html","application/xhtml+xml","text/plain","text/css","text/javascript","application/javascript","application/x-javascript","application/json","image/png","image/jpeg","image/webp","image/gif","image/svg+xml","image/x-icon","image/vnd.microsoft.icon","font/woff","font/woff2","application/font-woff","application/octet-stream","font/ttf","application/x-font-ttf"}
def fetch_resource(url):
    validate_url(url)
    deadline=time.monotonic()+12
    current=url
    for hop in range(4):
        u,host=validate_url(current)
        address=resolve_public(host)
        if time.monotonic()>=deadline:raise ValueError("Resource deadline")
        c=PinnedHTTPS(host,address)
        c.timeout=max(1,min(5,deadline-time.monotonic()))
        try:
            c.request("GET",(u.path or "/")+("?" + u.query if u.query else ""),headers={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36 BLACKCELL-Gunner","Accept":"*/*","Accept-Language":"en-US,en;q=0.8","Accept-Encoding":"gzip, identity","Connection":"close"})
            r=c.getresponse()
            if r.status in (301,302,303,307,308):
                location=r.getheader("Location")
                if not location or hop==3:raise ValueError("Redirect limit")
                current=urljoin(current,location);validate_url(current);continue
            kind=r.headers.get_content_type()
            if r.status!=200 or kind not in ALLOWED:raise ValueError("Resource unavailable or unsupported")
            encoding=r.getheader("Content-Encoding","identity").lower().strip()
            if encoding not in ("","identity","gzip"):raise ValueError("Unsupported encoding")
            dec=zlib.decompressobj(16+zlib.MAX_WBITS) if encoding=="gzip" else None
            data=bytearray();wire=0
            while True:
                if time.monotonic()>=deadline:raise ValueError("Resource deadline")
                block=r.read1(min(16384,MAX_RESOURCE+1-wire))
                if not block:break
                wire+=len(block)
                data.extend(dec.decompress(block,MAX_RESOURCE+1-len(data)) if dec else block)
                if wire>MAX_RESOURCE or len(data)>MAX_RESOURCE or (dec and dec.unconsumed_tail):raise ValueError("Resource size limit")
            if dec and not dec.eof:raise ValueError("Incomplete encoding")
            headers={"content-type":r.getheader("Content-Type",kind)}
            for name in ("content-security-policy","access-control-allow-origin","cross-origin-resource-policy","x-content-type-options"):
                v=r.getheader(name)
                if v and len(v)<=8192:headers[name]=v
            return {"ok":True,"url":current,"headers":headers,"body":base64.b64encode(data).decode("ascii")}
        finally:c.close()
    raise ValueError("Redirect limit")

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup();self.connection.settimeout(6)
    def log_message(self,*args):pass
    def reply(self,status,data):
        raw=json.dumps(data).encode()
        self.send_response(status);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(raw)));self.send_header("Cache-Control","no-store");self.end_headers();self.wfile.write(raw)
    def do_POST(self):
        if self.path!="/fetch" or self.headers.get("Transfer-Encoding") or not SLOTS.acquire(blocking=False):return self.reply(400,{"ok":False})
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 1<=n<=2048:raise ValueError("Request size")
            data=json.loads(self.rfile.read(n))
            if not isinstance(data,dict) or set(data)!={"url"}:raise ValueError("Request schema")
            result=fetch_resource(data["url"])
            self.reply(200,result)
        except Exception:self.reply(422,{"ok":False,"error":"Public HTTPS resource unavailable or blocked"})
        finally:SLOTS.release()
if __name__=="__main__":ThreadingHTTPServer(("0.0.0.0",8792),Handler).serve_forever()

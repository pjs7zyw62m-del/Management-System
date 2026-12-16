"""One-shot public website rendering. Browser has no Internet route, cookies, account credentials or host mounts."""
import base64, hashlib, json, os, re, signal, subprocess, sys, time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.request import Request,build_opener,ProxyHandler,HTTPRedirectHandler
from web_research import validate_url
from urllib.parse import urlsplit, urlunsplit

WIDTH=960
HEIGHT=720
MAX_CAPTURE_HEIGHT=2160
MODES={'viewport','full','bottom','links'}
MAX_RESOURCE=2*1024*1024
MAX_TOTAL=16*1024*1024
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

def broker(url):
    validate_url(url)
    req=Request("http://browser-fetch:8792/fetch",data=json.dumps({"url":url}).encode(),headers={"Content-Type":"application/json"})
    with build_opener(ProxyHandler({}),NoRedirect()).open(req,timeout=14) as res:
        data=res.read(2900001)
    if len(data)>2900000:raise ValueError("Broker limit")
    result=json.loads(data)
    if result.get("ok") is not True:raise ValueError("Broker failed")
    validate_url(result["url"])
    raw=base64.b64decode(result["body"],validate=True)
    if len(raw)>MAX_RESOURCE:raise ValueError("Resource limit")
    headers=result["headers"]
    if not isinstance(headers,dict) or not isinstance(headers.get("content-type"),str):raise ValueError("Invalid content type")
    return result["url"],headers,raw

def origin(url):
    u,host=validate_url(url)
    return host,u.port or 443

def canonical(url):
    u,host=validate_url(url)
    return urlunsplit(("https",host,u.path or "/",u.query,""))

def launch(p):
    # Fail closed if the Chromium sandbox is unavailable. No host IPC or privileged mode.
    return p.chromium.launch(headless=True,chromium_sandbox=True,proxy={"server":"http://127.0.0.1:9","bypass":"<-loopback>"},args=["--disable-quic","--disable-background-networking","--disable-sync","--disable-extensions","--no-first-run","--host-resolver-rules=MAP * ~NOTFOUND","--force-webrtc-ip-handling-policy=disable_non_proxied_udp"])

def render(url=None,fixture=False,mode='viewport'):
    if mode not in MODES:raise ValueError('Invalid capture mode')
    from playwright.sync_api import sync_playwright
    started=time.monotonic();blocked=0;count=0;total=0
    if not fixture:
        final,headers,raw=broker(url)
        if headers["content-type"].split(";")[0].strip().lower() not in ("text/html","application/xhtml+xml","text/plain"):raise ValueError("Not a public webpage")
        total=len(raw);count=1
    with sync_playwright() as p:
        browser=launch(p)
        try:
            context=browser.new_context(viewport={"width":WIDTH,"height":HEIGHT},device_scale_factor=1,service_workers="block",accept_downloads=False,locale="en-US",ignore_https_errors=False)
            context.set_default_timeout(6000)
            context.route_web_socket("**/*",lambda ws:ws.close())
            page=context.new_page()
            if fixture:
                context.route("**/*",lambda route:route.abort())
                page.set_content("<title>Gunner browser fixture</title><h1 id='status'>before</h1><a href='https://example.com/about'>About fixture</a><div style='height:2600px'>Long page fixture</div><script>document.getElementById('status').textContent='JavaScript rendered';</script>")
                assert page.locator("#status").inner_text()=="JavaScript rendered"
                final="https://example.com/"
            else:
                main_pending=True
                def route_request(route):
                    nonlocal blocked,count,total,main_pending
                    req=route.request
                    try:
                        if req.method!="GET" or time.monotonic()-started>38 or count>=60 or total>=MAX_TOTAL:raise ValueError("Request budget")
                        target=req.url
                        validate_url(target)
                        if req.is_navigation_request():
                            if not main_pending or canonical(target)!=canonical(final) or req.frame!=page.main_frame:raise ValueError("Additional navigation blocked")
                            main_pending=False
                            response_headers,body=headers,raw
                        else:
                            count+=1
                            resolved,response_headers,body=broker(target)
                            if origin(resolved)!=origin(target):raise ValueError("Cross-origin redirect blocked")
                            total+=len(body)
                            if total>MAX_TOTAL:raise ValueError("Total resource budget")
                        route.fulfill(status=200,headers=response_headers,body=body)
                    except Exception:
                        blocked+=1
                        try:route.abort()
                        except Exception:pass
                context.route("**/*",route_request)
                page.goto(final,wait_until="domcontentloaded",timeout=42000)
                page.wait_for_timeout(800)
                if origin(page.url)!=origin(final):raise ValueError("Unexpected page origin")
                final=page.url;validate_url(final)
            links=[]
            if mode=="links":
                for row in page.locator("a[href]").evaluate_all("(nodes) => nodes.slice(0, 150).map(a => ({url:a.href,label:(a.innerText||a.getAttribute('aria-label')||'').trim().slice(0,120)}))"):
                    try:
                        target=canonical(row["url"])
                        if origin(target)!=origin(final) or target==canonical(final) or not row["label"] or any(x["url"]==target for x in links):continue
                        u,_=validate_url(target)
                        if u.query or re.search(r"(?i)(?:^|[/._-])(?:login|logout|signin|signout|delete|remove|checkout|cart|subscribe|unsubscribe|register|account|admin|payment|purchase|action)(?:$|[/._-])",u.path):continue
                        links.append({"url":target,"label":row["label"]})
                        if len(links)>=12:break
                    except (ValueError,TypeError,KeyError):continue
            height=HEIGHT
            truncated=False
            scroll_y=0
            if mode in ("full","bottom"):
                # Bound scrolling and capture dimensions even on infinite pages.
                for y in (HEIGHT,HEIGHT*2):
                    page.evaluate("(y)=>window.scrollTo(0,y)",y)
                    page.wait_for_timeout(250)
                if mode=="bottom":
                    page.evaluate("()=>window.scrollTo(0,Math.min(document.documentElement.scrollHeight,2160)-window.innerHeight)")
                    page.wait_for_timeout(250)
                    scroll_y=int(page.evaluate("()=>window.scrollY"))
                    truncated=page.evaluate("()=>document.documentElement.scrollHeight")>MAX_CAPTURE_HEIGHT
                else:
                    page.evaluate("()=>window.scrollTo(0,0)")
                    page.wait_for_timeout(250)
                    total_height=int(page.evaluate("()=>Math.max(document.documentElement.scrollHeight,window.innerHeight)"))
                    height=min(MAX_CAPTURE_HEIGHT,max(HEIGHT,total_height))
                    truncated=total_height>height
            if mode=="full":
                page.set_viewport_size({"width":WIDTH,"height":height})
                page.wait_for_timeout(250)
                page.evaluate("()=>window.scrollTo(0,0)")
            title=page.title()[:180]
            try:excerpt=page.locator("body").inner_text(timeout=3000)[:1800]
            except Exception:excerpt=""
            for quality in (78,62,45):
                image=page.screenshot(type="jpeg",quality=quality,timeout=7000,animations="disabled",full_page=False)
                if len(image)<=180000:break
            else:raise ValueError("Screenshot size limit")
            return {"ok":True,"url":final,"title":title,"excerpt":excerpt,"blocked":blocked,"resources":count,"mode":mode,"truncated":truncated,"scroll_y":scroll_y,"links":links,"image":{"preview":base64.b64encode(image).decode("ascii"),"width":WIDTH,"height":height,"sha256":hashlib.sha256(image).hexdigest()}}
        finally:browser.close()

def worker(url,mode):
    try:print(json.dumps(render(url,mode=mode),ensure_ascii=False))
    except Exception:print(json.dumps({"ok":False,"error":"Website rendering failed or was blocked"}))

def isolated(url,mode="viewport"):
    p=subprocess.Popen([sys.executable,__file__,"--worker",url,mode],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,start_new_session=True)
    try:out,_=p.communicate(timeout=75)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid,signal.SIGKILL);p.communicate();raise ValueError("Browser deadline")
    if p.returncode or len(out)>260000:raise ValueError("Browser process failed")
    data=json.loads(out)
    if data.get("ok") is not True:raise ValueError("Browser failed")
    return data

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup();self.connection.settimeout(8)
    def log_message(self,*args):pass
    def reply(self,status,data):
        raw=json.dumps(data).encode();self.send_response(status);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(raw)));self.send_header("Cache-Control","no-store");self.end_headers();self.wfile.write(raw)
    def do_POST(self):
        if self.path!="/capture" or self.headers.get("Transfer-Encoding"):return self.reply(400,{"ok":False})
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 1<=n<=2048:raise ValueError("Request size")
            data=json.loads(self.rfile.read(n))
            if not isinstance(data,dict) or set(data) not in ({"url"},{"url","mode"}) or data.get("mode","viewport") not in MODES:raise ValueError("Request schema")
            validate_url(data["url"])
            result=isolated(data["url"],data.get("mode","viewport"))
        except Exception:return self.reply(422,{"ok":False,"error":"Public browser capture unavailable or blocked"})
        self.reply(200,result)

if __name__=="__main__":
    if "--worker" in sys.argv:worker(sys.argv[-2],sys.argv[-1])
    elif "--self-test" in sys.argv:
        r=render(fixture=True)
        assert "JavaScript rendered" in r["excerpt"] and base64.b64decode(r["image"]["preview"]).startswith(b"\xff\xd8")
        print("PASS: sandboxed Chromium rendered JavaScript and captured JPEG")
        full=render(fixture=True,mode="full")
        assert full["image"]["height"]==2160 and full["truncated"] is True
        bottom=render(fixture=True,mode="bottom")
        assert bottom["scroll_y"]>0
        links=render(fixture=True,mode="links")
        assert links["links"]==[{"url":"https://example.com/about","label":"About fixture"}]
        print("PASS: bounded tall capture, scrolling and public link discovery")
    else:HTTPServer(("0.0.0.0",8791),Handler).serve_forever()

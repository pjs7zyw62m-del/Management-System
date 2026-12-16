"""Owner-requested public research; bounded HTTPS retrieval and no model-driven networking."""
import gzip, html, http.client, ipaddress, json, os, re, socket, ssl, time, zlib
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import quote, urlencode, urljoin, urlsplit

MAX_BYTES=524288
MAX_PDF_BYTES=8*1024*1024
PDF_PARSER='http://pdf-reader:8790/extract'
MAX_REDIRECTS=3
MAX_SOURCES=3
class ResearchError(ValueError):
    """Public-safe retrieval diagnostic; never include credentials or response bodies."""
SECRET=re.compile(r"(?i)\b(?:bearer\s+|password\s*[:=]|api[_ -]?key\s*[:=]|(?:access|refresh)[_ -]?token\s*[:=]|private[_ -]?key|credential\s*[:=])")
SEARCH=re.compile(r"^\s*(?:please\s+)?(?:search (?:the )?(?:internet|web)(?: for)?|web search(?: for)?|look up online|research online)\s*[: ]\s*(.+)$",re.I)
# Recognize an explicitly requested public target, with ordinary reporting suffixes.
TARGET=r"(https://[^\s<>\"']+|(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,63}(?:/[^\s<>\"']*)?)"
BROWSE=re.compile(r"^\s*(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:browse|read|open|visit|fetch|go to|access|check)\s+(?:this (?:website|page)\s*[: ]\s*)?"+TARGET+r"(?:\s*[,;.!]?\s+(?:(?:and|then)\s+)?(?:please\s+)?(?:report|tell me|describe|summarize|show me|explain|give me|let me know)\b[^\r\n]*)?\s*$",re.I)
CAPTURE=re.compile(r"\b(?:screen\s*shot|screen capture|capture (?:the|a|this) (?:page|website|screen)|take (?:a|the) picture of (?:the|this) (?:page|website))\b",re.I)
def research_intent(question):
    q=re.sub(r"^\s*gunner[,:]\s*","",question,flags=re.I).strip()
    # Do not silently fall back to the model for unsupported explicit external tasks.
    return bool(re.match(r"(?i)^(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:read|visit|open|browse|go to|fetch|access|check|search|look up|research|find|show me|display|retrieve|take|capture)\b",q) and (re.search(r"(?i)https?://|(?:\b[a-z0-9-]+\.)+(?:com|org|net|gov|mil|edu|io|co|uk)\b|\b(?:internet|online|web(?:site|page)?|public (?:photo|image)|(?:photo(?:graph)?|image|picture)s? of)\b",q) or CAPTURE.search(q)))

def enabled():return os.getenv("GUNNER_WEB_ENABLED")=="1"
def pdf_enabled():return enabled() and os.getenv("GUNNER_PDF_ENABLED")=="1"
def image_enabled():return enabled() and os.getenv("GUNNER_IMAGE_ENABLED")=="1"
def browser_enabled():return enabled() and os.getenv("GUNNER_BROWSER_ENABLED")=="1"
def advanced_browser_enabled():return browser_enabled() and os.getenv("GUNNER_BROWSER_ADVANCED")=="1"
def provider():return "Brave Search" if os.getenv("GUNNER_BRAVE_SEARCH_KEY") else "English Wikipedia search"
REPORT=re.compile(r"^\s*(?:please\s+)?(?:research(?: online)?|investigate online|prepare (?:a |an )?(?:research |cited )?report (?:on|about)|compare (?:public )?sources (?:on|about))\s*[: ]\s*(.+)$",re.I)
PDF=re.compile(r"^\s*(?:please\s+)?(?:read|analyze|summarize|open)\s+(?:this\s+)?(?:public\s+)?pdf\s*[: ]\s*(https://\S+)\s*$",re.I)
IMAGE=re.compile(r"^\s*(?:please\s+)?(?:(?:show(?: me)?|find(?: me)?|display|retrieve|search(?: the (?:web|internet))? for|look up)\s+(?:(?:a|an|some|one|the)\s+)?(?:(?:real|actual|public|original|reference)\s+)?(?:photo(?:graph)?s?|images?|pictures?)\s+(?:of|showing|for|depicting)\s+|image search(?: for)?\s+)(.+)$",re.I)
def command(question):
    question=re.sub(r"^\s*gunner[,:]\s*","",question,flags=re.I)
    follow=re.fullmatch(r"\s*(?:please\s+)?(?:follow|open|visit)\s+(?:browser\s+)?link\s+([1-9]|1[0-2])(?:\s+from\s+([0-9a-f-]{36}))?\s*[.!]?\s*",question,re.I)
    if follow:return ("internet.browser.follow",{"index":int(follow.group(1)),"record":follow.group(2)}) if advanced_browser_enabled() else ("internet.unsupported","advanced_browser")
    multi=re.fullmatch(r"\s*(?:please\s+)?(?:browser research|compare webpages|compare websites)\s+(.+)",question,re.I)
    if multi:
        if not advanced_browser_enabled():return "internet.unsupported","advanced_browser"
        targets=re.findall(TARGET,multi.group(1),flags=re.I)
        if SECRET.search(question) or not 2<=len(targets)<=3:return "internet.unsupported","browser_targets"
        urls=[t.rstrip(".,;!?") for t in targets]
        urls=[t if t.startswith("https://") else "https://"+t for t in urls]
        try:
            for t in urls:validate_url(t)
        except (ValueError,TypeError):return "internet.unsupported","invalid_url"
        if len(set(urls))!=len(urls):return "internet.unsupported","browser_targets"
        return "internet.browser.report",urls
    links=re.search(r"\b(?:list|show(?: me)?|discover)\s+(?:the\s+|public\s+|navigation\s+)*(?:links|hyperlinks)\b",question,re.I)
    scroll=re.search(r"\bscroll\s+(?:down|to (?:the )?bottom)\b",question,re.I)
    if links or scroll:
        if not advanced_browser_enabled():return "internet.unsupported","advanced_browser"
        targets=re.findall(TARGET,question,flags=re.I)
        if SECRET.search(question) or len(targets)!=1:return "internet.unsupported","browser_target"
        target=targets[0].rstrip(".,;!?")
        if not target.startswith("https://"):target="https://"+target
        try:validate_url(target)
        except (ValueError,TypeError):return "internet.unsupported","invalid_url"
        return ("internet.browser.links" if links else "internet.browser.scroll"),target
    if CAPTURE.search(question) and research_intent(question):
        if not browser_enabled():return "internet.unsupported","screenshot"
        if SECRET.search(question):return "internet.unsupported","sensitive"
        # Exactly one explicit target. Never let a model select a destination.
        targets=re.findall(TARGET,question,flags=re.I)
        if len(targets)!=1:return "internet.unsupported","browser_target"
        target=targets[0].rstrip(".,;!?")
        if not target.startswith("https://"):target="https://"+target
        try:validate_url(target)
        except (ValueError,TypeError):return "internet.unsupported","invalid_url"
        if re.search(r"\b(?:full[- ](?:page|length)|entire (?:page|website)|whole page)\b",question,re.I):return ("internet.screenshot.full",target) if advanced_browser_enabled() else ("internet.unsupported","advanced_browser")
        return "internet.screenshot",target
    m=re.fullmatch(r"\s*(?:please\s+)?(?:render|open in (?:your|the) browser|visit in (?:your|the) browser)\s+"+TARGET+r"\s*",question,re.I)
    if m:
        target=m.group(1).rstrip(".,;!?")
        if not target.startswith("https://"):target="https://"+target
        try:validate_url(target)
        except (ValueError,TypeError):return "internet.unsupported","invalid_url"
        return ("internet.screenshot",target) if browser_enabled() else ("internet.unsupported","screenshot")
    for pattern,operation in ((IMAGE,"internet.image"),(PDF,"internet.pdf"),(BROWSE,"internet.browse"),(SEARCH,"internet.search"),(REPORT,"internet.report")):
        m=pattern.fullmatch(question)
        if m:
            query=m.group(1).strip()
            if operation=="internet.browse":
                # Strip sentence punctuation on a bare host; do not infer a different host.
                query=query.rstrip(".,;!?") if "/" not in query.removeprefix("https://") else query
                if not query.startswith("https://"):query="https://"+query
                if SECRET.search(question):return "internet.unsupported","sensitive"
                try:validate_url(query)
                except (ValueError,TypeError):return "internet.unsupported","invalid_url"
            if operation=="internet.image":
                query=re.split(r"[.!?]\s+(?:please\s+)?(?:include|provide|cite|show|give|with)\b|,\s*(?:including|with)\s+(?:the\s+)?(?:original\s+)?source",query,maxsplit=1,flags=re.I)[0].strip(" .!?")
            if operation=="internet.report":
                query=re.sub(r",?\s+(?:and\s+)?(?:compare (?:your|the) sources|prepare (?:a |an )?(?:comprehensive |detailed )?report|include (?:citations|references|sources)|with (?:citations|references))(?=[,.\s]|$).*","",query,flags=re.I).strip(" ,.")
            return operation,query
    if research_intent(question):return "internet.unsupported","unrecognized"
    return None

def validate_url(url):
    if not isinstance(url,str) or len(url)>1500 or re.search(r"[\x00-\x20\x7f\\]",url):raise ValueError("Invalid public URL")
    u=urlsplit(url)
    host=(u.hostname or "").rstrip(".").lower()
    if u.scheme!="https" or u.username is not None or u.password is not None or u.port not in (None,443) or not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?",host) or "." not in host:
        raise ValueError("Only public HTTPS websites on port 443 are supported")
    try:ipaddress.ip_address(host)
    except ValueError:pass
    else:raise ValueError("IP-literal destinations are blocked")
    if host=="blackcellcorp.com" or host.endswith(".blackcellcorp.com") or host.endswith((".local",".localhost",".internal",".lan",".home",".test",".invalid",".onion")):
        raise ValueError("Private or corporate destinations are not authorized")
    if SECRET.search(url) or re.search(r"(?i)[?&](?:token|key|password|secret|auth|session|signature|sig|code|access_token|api_key|x-amz-[^=]+)=",u.query and "?"+u.query or ""):
        raise ValueError("Credential-bearing URLs are blocked")
    return u,host

def resolve_public(host,resolver=socket.getaddrinfo):
    results=resolver(host,443,type=socket.SOCK_STREAM)
    addresses=list(dict.fromkeys(r[4][0] for r in results))
    if not addresses:raise ValueError("DNS did not return an address")
    for address in addresses:
        ip=ipaddress.ip_address(address)
        if not ip.is_global or ip.is_multicast or ip.is_reserved or ip.is_loopback or ip.is_link_local or getattr(ip,"ipv4_mapped",None) or getattr(ip,"sixtofour",None) or getattr(ip,"teredo",None):
            raise ValueError("Non-public address blocked")
    return addresses[0]

class PinnedHTTPS(http.client.HTTPSConnection):
    def __init__(self,host,address):
        super().__init__(host,443,timeout=12,context=ssl.create_default_context())
        self.address=address
    def connect(self):
        raw=socket.create_connection((self.address,443),self.timeout)
        try:self.sock=self._context.wrap_socket(raw,server_hostname=self.host)
        except BaseException:raw.close();raise

def redirect_target(url,location,headers=None):
    if headers:raise ResearchError("Credentialed search endpoint redirected; blocked")
    if not location:raise ResearchError("Redirect without a destination")
    target=urljoin(url,location)
    validate_url(target)
    return target

def get_public(url,headers=None,*,metadata=False,pdf=False,image=False):
    """Validate and pin DNS at each hop. Never forward credentials on redirects."""
    deadline=time.monotonic()+35
    current=url
    for hop in range(MAX_REDIRECTS+1):
        if time.monotonic()>=deadline:raise ResearchError("Retrieval time budget exceeded")
        u,host=validate_url(current)
        if image and host!="upload.wikimedia.org":raise ResearchError("Only Wikimedia image assets are supported")
        address=resolve_public(host)
        c=PinnedHTTPS(host,address)
        c.timeout=max(1,min(12,deadline-time.monotonic()))
        try:
            request_headers={"User-Agent":"BLACKCELL-Gunner-Research/2.1 (https://blackcellcorp.com)","Accept":"image/jpeg,image/png" if image else "application/pdf" if pdf else "text/html,text/plain,application/json","Accept-Encoding":"gzip, identity","Connection":"close"}
            if headers:
                if host!="api.search.brave.com" or set(headers)!={"X-Subscription-Token"}:raise ResearchError("Unexpected outbound credentials")
                request_headers.update(headers)
            c.request("GET",(u.path or "/")+("?" + u.query if u.query else ""),headers=request_headers)
            r=c.getresponse()
            if r.status in (301,302,303,307,308):
                if hop==MAX_REDIRECTS:raise ResearchError("Redirect limit reached")
                current=redirect_target(current,r.getheader("Location"),headers)
                continue
            if r.status!=200:raise ResearchError("Website returned HTTP "+str(r.status))
            encoding=r.getheader("Content-Encoding","identity").lower().strip()
            if encoding not in ("","identity","gzip"):raise ResearchError("Unsupported response encoding")
            kind=r.headers.get_content_type()
            if pdf and kind!="application/pdf":raise ResearchError("Expected a public PDF document")
            if not pdf and kind=="application/pdf":raise ResearchError("Use Read PDF followed by the public HTTPS link")
            if image and kind not in ("image/jpeg","image/png"):raise ResearchError("Unsupported raster image")
            if not pdf and not image and kind not in ("text/html","text/plain","application/json","application/xhtml+xml"):raise ResearchError("Unsupported content type")
            limit=MAX_PDF_BYTES if (pdf or image) else MAX_BYTES
            out=bytearray();wire=0
            decoder=zlib.decompressobj(16+zlib.MAX_WBITS) if encoding=="gzip" else None
            while len(out)<=limit and wire<=limit:
                if time.monotonic()>=deadline:raise ResearchError("Retrieval time budget exceeded")
                block=r.read1(min(16384,limit+1-wire))
                if not block:break
                wire+=len(block)
                out.extend(decoder.decompress(block,limit+1-len(out)) if decoder else block)
                if decoder and decoder.unconsumed_tail:break
            truncated=len(out)>limit or wire>limit or bool(decoder and not decoder.eof)
            result=(kind,bytes(out[:limit]) if (pdf or image) else bytes(out[:limit]).decode("utf-8","replace"),truncated)
            return (*result,current) if metadata else result
        except ResearchError:raise
        except (OSError,http.client.HTTPException,zlib.error):raise ResearchError("Connection, TLS, or response decoding failed") from None
        finally:c.close()
    raise ResearchError("Redirect limit reached")

class PageText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.hidden=[];self.parts=[];self.title=[];self.in_title=False
    def handle_starttag(self,tag,attrs):
        if tag in ("script","style","noscript","svg","template","nav","footer","header"):self.hidden.append(tag)
        if tag=="title":self.in_title=True
        if tag in ("p","h1","h2","h3","li","br","div"):self.parts.append(" ")
    def handle_endtag(self,tag):
        if self.hidden and self.hidden[-1]==tag:self.hidden.pop()
        if tag=="title":self.in_title=False
        if tag in ("p","li","div","h1","h2","h3"):self.parts.append(" ")
    def handle_data(self,data):
        if self.in_title:self.title.append(data)
        elif not self.hidden:self.parts.append(data)

def clean(text,limit=1000):
    return re.sub(r"\s+"," ",html.unescape(re.sub(r"<[^>]+>"," ",str(text)))).strip()[:limit]

def search(query,fetch=get_public):
    if not 1<=len(query)<=300 or SECRET.search(query):raise ValueError("Only non-sensitive public queries up to 300 characters are supported")
    key=os.getenv("GUNNER_BRAVE_SEARCH_KEY")
    if key:
        url="https://api.search.brave.com/res/v1/web/search?"+urlencode({"q":query,"count":5,"safesearch":"moderate"})
        kind,body,truncated=fetch(url,{"X-Subscription-Token":key})
        if kind!="application/json" or truncated:raise ValueError("Search response unavailable")
        rows=json.loads(body).get("web",{}).get("results",[])
        sources=[{"title":clean(r.get("title"),160),"url":r.get("url"),"excerpt":clean(r.get("description"),450)} for r in rows[:5]]
        name="Brave Search"
    else:
        url="https://en.wikipedia.org/w/api.php?"+urlencode({"action":"query","list":"search","srsearch":query,"srlimit":5,"srprop":"snippet","format":"json","formatversion":2})
        kind,body,truncated=fetch(url)
        if kind!="application/json" or truncated:raise ValueError("Search response unavailable")
        rows=json.loads(body).get("query",{}).get("search",[])
        sources=[{"title":clean(r["title"],160),"url":"https://en.wikipedia.org/wiki/"+quote(r["title"].replace(" ","_"),safe=""),"excerpt":clean(r.get("snippet"),450)} for r in rows[:5]]
        name="English Wikipedia search (not general web search)"
    verified=[]
    for source in sources:
        try:validate_url(source["url"])
        except (ValueError,TypeError):continue
        verified.append(source)
    return {"provider":name,"sources":verified,"limit":"Search snippets only; pages have not been independently read or verified."}

def browse(url,fetch=get_public):
    validate_url(url)
    if fetch is get_public:kind,body,truncated,final_url=fetch(url,metadata=True)
    else:kind,body,truncated=fetch(url);final_url=url
    if kind in ("text/html","application/xhtml+xml"):
        p=PageText();p.feed(body);title=clean(" ".join(p.title),160);excerpt=clean(" ".join(p.parts),1600)
    elif kind=="text/plain":title="Public text page";excerpt=clean(body,1600)
    else:raise ValueError("Page browsing supports HTML and plain text only")
    if not excerpt:raise ResearchError("No readable text found; this site may require JavaScript")
    return {"provider":"Public HTTPS reader","sources":[{"title":title or "Public webpage","url":final_url,"excerpt":excerpt,"requested_url":url}],"limit":"Text excerpt only; JavaScript rendering, logins, PDF extraction and downloads are unavailable." + (" Response prefix truncated." if truncated else "")}

def parse_pdf(raw):
    import hashlib
    from urllib.request import Request,build_opener,ProxyHandler,HTTPRedirectHandler
    class NoRedirect(HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs):return None
    if not isinstance(raw,bytes) or not raw.startswith(b"%PDF-") or len(raw)>MAX_PDF_BYTES:raise ResearchError("Invalid or oversized PDF")
    try:
        req=Request(PDF_PARSER,data=raw,headers={"Content-Type":"application/pdf"})
        with build_opener(ProxyHandler({}),NoRedirect()).open(req,timeout=40) as response:
            data=response.read(131073)
        if len(data)>131072:raise ValueError()
        result=json.loads(data)
        if result.get("ok") is not True or result.get("sha256")!=hashlib.sha256(raw).hexdigest():raise ValueError()
        pages=result["pages"]
        if not isinstance(pages,list) or not 1<=len(pages)<=12 or any(type(p.get("page")) is not int or not isinstance(p.get("text"),str) or len(p["text"])>2000 for p in pages):raise ValueError()
        if type(result.get("page_count")) is not int or result["page_count"]<len(pages) or [p["page"] for p in pages]!=list(range(1,len(pages)+1)) or sum(len(p["text"]) for p in pages)>12000 or not any(p["text"] for p in pages):raise ValueError()
        return result
    except Exception:raise ResearchError("PDF extraction unavailable; the file may be encrypted, scanned, unsupported or exceed parser limits") from None

def read_pdf(url,fetch=get_public,parser=parse_pdf):
    if not pdf_enabled():raise ResearchError("PDF extraction is not enabled")
    validate_url(url)
    kind,raw,truncated,final_url=fetch(url,metadata=True,pdf=True)
    validate_url(final_url)
    if kind!="application/pdf" or truncated:raise ResearchError("PDF exceeds 8 MiB or is not a supported PDF")
    result=parser(raw)
    pages=result["pages"]
    excerpt="\n\n".join("[Page "+str(p["page"])+"] "+p["text"] for p in pages if p["text"])
    return {"provider":"Isolated public PDF reader","sources":[{"title":"Public PDF","url":final_url,"requested_url":url,"excerpt":excerpt,"kind":"PDF text excerpts","sha256":result["sha256"],"page_count":result["page_count"],"pages":pages}],"limit":"Text excerpts only: first up to 12 pages, 2,000 characters per page, 12,000 characters total. No OCR, encrypted PDFs, scripts or full document coverage."}

def normalize_image(raw):
    import base64, hashlib
    from urllib.request import Request,build_opener,ProxyHandler,HTTPRedirectHandler
    class NoRedirect(HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs):return None
    if not isinstance(raw,bytes) or not 1<=len(raw)<=MAX_PDF_BYTES:raise ResearchError("Invalid image size")
    try:
        req=Request("http://pdf-reader:8790/image",data=raw,headers={"Content-Type":"application/octet-stream"})
        with build_opener(ProxyHandler({}),NoRedirect()).open(req,timeout=40) as response:data=response.read(250001)
        if len(data)>250000:raise ValueError()
        result=json.loads(data)
        jpeg=base64.b64decode(result["preview"],validate=True)
        if result.get("ok") is not True or result.get("sha256")!=hashlib.sha256(raw).hexdigest() or not jpeg.startswith(b"\xff\xd8\xff") or not jpeg.endswith(b"\xff\xd9") or len(jpeg)>180000:raise ValueError()
        if any(type(result.get(k)) is not int or not 1<=result[k]<=960 for k in ("width","height")):raise ValueError()
        return {k:result[k] for k in ("preview","width","height","sha256")}
    except Exception:raise ResearchError("Image decoding unavailable or invalid image") from None

def image_search(query,fetch=get_public,parser=normalize_image):
    if not image_enabled():raise ResearchError("Public image search is not enabled")
    if not 1<=len(query)<=200 or SECRET.search(query) or re.search(r"https?://|[\r\n]",query,re.I):raise ResearchError("Only non-sensitive public image search terms are supported")
    # Search terms only. Provider metadata and actual decoded pixels, never model-created URLs.
    query=re.sub(r"\bUnited States Marine\b","U.S. Marine",query,flags=re.I)
    endpoint="https://commons.wikimedia.org/w/api.php?"+urlencode({"action":"query","generator":"search","gsrsearch":query,"gsrnamespace":6,"gsrlimit":8,"prop":"imageinfo","iiprop":"url|mime|extmetadata|size","iiurlwidth":960,"iiextmetadatafilter":"LicenseShortName|Artist|ImageDescription|Credit","format":"json","formatversion":2})
    kind,body,truncated=fetch(endpoint)
    if kind!="application/json" or truncated:raise ResearchError("Image search response unavailable")
    rows=json.loads(body).get("query",{}).get("pages",[])
    sources=[];attempts=0
    for row in sorted(rows,key=lambda x:x.get("index",999)):
        if attempts>=4 or sources:break
        try:
            info=row["imageinfo"][0]
            if info.get("mime") not in ("image/jpeg","image/png"):continue
            meta=info.get("extmetadata",{})
            def field(name,limit):return clean(meta.get(name,{}).get("value",""),limit)
            license=field("LicenseShortName",80)
            if not re.fullmatch(r"(?:Public domain|PD|CC0(?: 1\.0)?|CC BY(?:-SA)? [1-4]\.[05])",license,re.I):continue
            title=clean(row["title"].removeprefix("File:"),180)
            source=info["descriptionurl"];asset=info.get("thumburl") or info["url"]
            if validate_url(source)[1]!="commons.wikimedia.org" or validate_url(asset)[1]!="upload.wikimedia.org":continue
            attempts+=1
            kind,raw,truncated,final=fetch(asset,metadata=True,image=True)
            if truncated or kind not in ("image/jpeg","image/png") or validate_url(final)[1]!="upload.wikimedia.org":continue
            decoded=parser(raw)
            sources.append({"title":title,"url":source,"image_url":final,"excerpt":field("ImageDescription",700) or title,"artist":field("Artist",240) or field("Credit",240) or "See source attribution","license":license,"kind":"Decoded public image","image":decoded})
        except (ValueError,TypeError,KeyError,IndexError,OSError,http.client.HTTPException):continue
    return {"provider":"Wikimedia Commons image search","sources":sources,"limit":"Image bytes retrieved and decoded by the server. Captions and licenses are provider metadata; visual identity, uniform classification and authenticity are not independently verified. Display is a resized JPEG preview; source page contains original and licensing details."}

def capture_website(url,mode="viewport"):
    import base64,hashlib
    from urllib.request import Request,build_opener,ProxyHandler,HTTPRedirectHandler
    if not browser_enabled():raise ResearchError("Dedicated browser not enabled")
    if mode not in ("viewport","full","bottom","links") or (mode!="viewport" and not advanced_browser_enabled()):raise ResearchError("Browser mode unavailable")
    validate_url(url)
    class NoRedirect(HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs):return None
    try:
        req=Request("http://browser-reader:8791/capture",data=json.dumps({"url":url,"mode":mode}).encode(),headers={"Content-Type":"application/json"})
        with build_opener(ProxyHandler({}),NoRedirect()).open(req,timeout=85) as response:data=response.read(260001)
        if len(data)>260000:raise ValueError()
        result=json.loads(data)
        if result.get("ok") is not True:raise ValueError()
        final=result["url"];validate_url(final)
        image=result["image"];jpeg=base64.b64decode(image["preview"],validate=True)
        if len(jpeg)>180000 or not jpeg.startswith(b"\xff\xd8\xff") or not jpeg.endswith(b"\xff\xd9") or hashlib.sha256(jpeg).hexdigest()!=image["sha256"] or image["width"]!=960 or type(image["height"]) is not int or not (720<=image["height"]<=2160 if mode=="full" else image["height"]==720):raise ValueError()
        title=clean(result.get("title",""),180) or "Public webpage"
        excerpt=clean(result.get("excerpt",""),1800) or "No readable body text extracted."
        if type(result.get("blocked")) is not int or not 0<=result["blocked"]<=10000:raise ValueError()
        if result.get("mode","viewport")!=mode:raise ValueError()
        links=[]
        for row in result.get("links",[])[:12] if mode=="links" else []:
            try:
                u,h=validate_url(row["url"]);_,fh=validate_url(final)
                if h!=fh or u.query or re.search(r"(?i)(?:^|[/._-])(?:login|logout|signin|signout|delete|remove|checkout|cart|subscribe|unsubscribe|register|account|admin|payment|purchase|action)(?:$|[/._-])",u.path):continue
                label=clean(row["label"],120)
                if label and not any(x["url"]==row["url"] for x in links):links.append({"url":row["url"],"label":label})
            except (ValueError,TypeError,KeyError):continue
        source={"title":title,"url":final,"requested_url":url,"excerpt":excerpt,"artist":"BLACKCELL Gunner browser capture","license":"Source rights apply","kind":"Website screenshot","image":image}
        if mode=="links":source["links"]=links
        details="Actual 960×"+str(image["height"])+" rendered viewport"
        if mode=="full":details+=" (bounded tall viewport, not an unlimited full-page capture)"
        if mode=="bottom":details+=" after bounded scroll; offset "+str(result.get("scroll_y",0))+" px"
        if result.get("truncated") is True:details+="; page exceeds 2,160 px capture budget"
        return {"provider":"Isolated Chromium browser","sources":[source],"limit":details+", captured in a fresh read-only browser session. Public HTTPS resources only; no logins, form submissions, downloads or persistent cookies. Some assets may be blocked; screenshot may differ from an unrestricted browser. Blocked requests: "+str(result["blocked"])+"."}
    except Exception:raise ResearchError("Browser capture failed or was blocked; no screenshot was taken") from None

def collect_report(query,search_fn=search,browse_fn=browse):
    discovery=search_fn(query)
    sources=[];failures=0;seen=set()
    # A fixed server budget; no model-generated URLs or search terms.
    for row in discovery["sources"][:MAX_SOURCES]:
        try:
            page=browse_fn(row["url"])["sources"][0]
            if page["url"] in seen:continue
            seen.add(page["url"]);sources.append({**page,"kind":"page excerpt"})
        except (ValueError,OSError,http.client.HTTPException):
            failures+=1
            if row["url"] not in seen:
                seen.add(row["url"]);sources.append({**row,"kind":"search snippet only"})
    return {"provider":discovery["provider"],"sources":sources,"failed_reads":failures,"limit":"Bounded comparison of public excerpts; snippets are not independently verified. Wikipedia articles are not independent publishers. No automatic fact verification."}

def browser_report(urls):
    if not advanced_browser_enabled() or not isinstance(urls,list) or not 2<=len(urls)<=3:raise ResearchError("Provide two or three explicit public HTTPS websites")
    for url in urls:validate_url(url)
    sources=[];failed=0
    for url in urls:
        try:sources.extend(capture_website(url)["sources"])
        except (ResearchError,ValueError):failed+=1
    if not sources:raise ResearchError("No public websites rendered")
    return {"provider":"Isolated Chromium multi-page research","sources":sources,"failed_reads":failed,"limit":"Compared rendered excerpts from "+str(len(sources))+" of "+str(len(urls))+" explicitly requested public websites. Each capture is a fresh read-only viewport. No independent fact verification; failed captures: "+str(failed)+"."}

def research(operation,query):
    if not enabled():raise ValueError("Web research not enabled")
    if operation=="internet.search":result=search(query)
    elif operation=="internet.browse":result=browse(query)
    elif operation=="internet.report":result=collect_report(query)
    elif operation=="internet.pdf":result=read_pdf(query)
    elif operation=="internet.image":result=image_search(query)
    elif operation=="internet.screenshot":result=capture_website(query)
    elif operation=="internet.screenshot.full":result=capture_website(query,"full")
    elif operation=="internet.browser.scroll":result=capture_website(query,"bottom")
    elif operation=="internet.browser.links":result=capture_website(query,"links")
    elif operation=="internet.browser.follow":
        if not advanced_browser_enabled():raise ResearchError("Advanced browser unavailable")
        result=capture_website(query)
    elif operation=="internet.browser.report":result=browser_report(query)
    else:raise ValueError("Unknown web operation")
    result["captured_at"]=datetime.now(timezone.utc).isoformat()
    result["operation"]=operation
    return result

def render(result):
    lines=["Director — live public research", "Provider: "+result["provider"], "Retrieved: "+result["captured_at"], result["limit"]]
    if not result["sources"]:lines.append("No matching public sources returned.")
    for n,s in enumerate(result["sources"],1):
        lines.extend(["",f"[{n}] {s['title']}"+(" — "+s["kind"] if s.get("kind") else ""),s["url"],s["excerpt"]])
        if s.get("license"):lines.append("Credit: "+s["artist"]+" · License: "+s["license"])
        if "links" in s:
            lines.append("Public same-site links:")
            for index,link in enumerate(s["links"],1):lines.append(str(index)+". "+link["label"]+" — "+link["url"])
            if s["links"]:lines.append("Say Follow browser link N to navigate from the latest saved link list.")
            else:lines.append("No eligible public navigation links found.")
    return "\n".join(lines)

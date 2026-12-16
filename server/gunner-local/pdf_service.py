"""Isolated, bounded text-only PDF parser. No storage, external URLs or credentials."""
import hashlib, io, json, os, resource, subprocess, sys
from http.server import BaseHTTPRequestHandler, HTTPServer

MAX_PDF=8*1024*1024
MAX_PAGES=12
MAX_TEXT=12000

def extract(raw):
    from pypdf import PdfReader
    if not 1<=len(raw)<=MAX_PDF or not raw.startswith(b"%PDF-"):raise ValueError("Not a supported PDF")
    reader=PdfReader(io.BytesIO(raw),strict=False)
    if reader.is_encrypted:raise ValueError("Encrypted PDF unsupported")
    count=len(reader.pages)
    pages=[];remaining=MAX_TEXT
    for i in range(min(count,MAX_PAGES)):
        if remaining<=0:break
        text=" ".join((reader.pages[i].extract_text() or "").split())[:min(remaining,2000)]
        pages.append({"page":i+1,"text":text})
        remaining-=len(text)
    if not any(p["text"] for p in pages):raise ValueError("No extractable text; OCR is not enabled")
    return {"pages":pages,"page_count":count,"sha256":hashlib.sha256(raw).hexdigest(),"limit":"Text excerpts only: first up to 12 pages, 2,000 characters per page and 12,000 total. No OCR, forms, scripts, attachments or encrypted files."}

def image_extract(raw):
    import base64, warnings
    from PIL import Image, ImageOps
    Image.MAX_IMAGE_PIXELS=12000000
    warnings.simplefilter("error",Image.DecompressionBombWarning)
    with Image.open(io.BytesIO(raw),formats=["JPEG","PNG"]) as im:
        if getattr(im,"n_frames",1)!=1:raise ValueError("Animated image unsupported")
        im.load()
        im=ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((960,960))
        for quality in (82,65,45):
            out=io.BytesIO();im.save(out,"JPEG",quality=quality)
            if out.tell()<=180000:break
        else:raise ValueError("Thumbnail exceeds size limit")
        return {"ok":True,"sha256":hashlib.sha256(raw).hexdigest(),"preview":base64.b64encode(out.getvalue()).decode("ascii"),"width":im.width,"height":im.height}

def worker():
    resource.setrlimit(resource.RLIMIT_CPU,(15,15))
    resource.setrlimit(resource.RLIMIT_AS,(384*1024*1024,384*1024*1024))
    resource.setrlimit(resource.RLIMIT_FSIZE,(0,0))
    raw=sys.stdin.buffer.read(MAX_PDF+1)
    try:result=image_extract(raw) if "--image" in sys.argv else extract(raw)
    except Exception:
        print(json.dumps({"ok":False,"error":"Unsupported PDF, encrypted document, no extractable text, or parser limit"}));return
    print(json.dumps({"ok":True,**result},ensure_ascii=False))

def parse_isolated(raw,image=False):
    if not 1<=len(raw)<=MAX_PDF:raise ValueError("PDF size limit exceeded")
    p=subprocess.run([sys.executable,__file__,"--worker"]+(["--image"] if image else []),input=raw,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=25,check=True,env={"PATH":"/usr/local/bin:/usr/bin:/bin","PYTHONDONTWRITEBYTECODE":"1","PYTHONIOENCODING":"utf-8"})
    if len(p.stdout)>(250000 if image else 131072):raise ValueError("Parser output limit")
    out=json.loads(p.stdout)
    if out.get("ok") is not True:raise ValueError("PDF text extraction unavailable")
    return out

def fixture():
    stream=b"BT /F1 12 Tf 40 100 Td (Gunner PDF test) Tj ET"
    objects=[b"<< /Type /Catalog /Pages 2 0 R >>",b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",b"<< /Length "+str(len(stream)).encode()+b" >>\nstream\n"+stream+b"\nendstream"]
    raw=b"%PDF-1.4\n";offsets=[0]
    for i,obj in enumerate(objects,1):
        offsets.append(len(raw));raw+=str(i).encode()+b" 0 obj\n"+obj+b"\nendobj\n"
    xref=len(raw)
    raw+=b"xref\n0 6\n0000000000 65535 f \n"+b"".join(f"{o:010d} 00000 n \n".encode() for o in offsets[1:])+b"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+str(xref).encode()+b"\n%%EOF\n"
    return raw

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(10);super().setup()
    def log_message(self,*args):pass
    def send_json(self,status,data):
        raw=json.dumps(data).encode()
        self.send_response(status);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(raw)));self.send_header("Cache-Control","no-store");self.end_headers();self.wfile.write(raw)
    def do_POST(self):
        if self.headers.get("Transfer-Encoding") or (self.path,self.headers.get("Content-Type")) not in (("/extract","application/pdf"),("/image","application/octet-stream")):return self.send_json(400,{"ok":False})
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 1<=n<=MAX_PDF:return self.send_json(413,{"ok":False})
            raw=self.rfile.read(n)
            if len(raw)!=n:raise ValueError("Incomplete request")
            result=parse_isolated(raw,image=self.path=="/image")
        except Exception:return self.send_json(422,{"ok":False,"error":"PDF text extraction unavailable"})
        self.send_json(200,result)

if __name__=="__main__":
    if "--worker" in sys.argv:worker()
    elif "--self-test" in sys.argv:
        result=parse_isolated(fixture())
        assert result["page_count"]==1 and "Gunner PDF test" in result["pages"][0]["text"]
        print("PASS: isolated PDF extraction")
        from PIL import Image
        buf=io.BytesIO();Image.new("RGB",(20,20),"red").save(buf,"PNG")
        image=parse_isolated(buf.getvalue(),True)
        assert image["width"]==20 and image["preview"]
        print("PASS: isolated raster image conversion")
    else:HTTPServer(("0.0.0.0",8790),Handler).serve_forever()

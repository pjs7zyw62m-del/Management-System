"""From repository root: python3 -B tests/garment-browser.py.
Requires Chromium, Playwright, Pillow and psutil. Uses only loopback and synthetic data.
"""
import hashlib
import io
import json
import shutil
import sys
import tempfile
import threading
import uuid
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.parse import urlsplit

from PIL import Image
from playwright.sync_api import sync_playwright
import psutil

sys.path.insert(0, str(Path('server/uniform-ai').resolve()))
import service
from engine import Store

# Run the scanner's actual dashboard bindings against fixture credentials and media.
dashboard = Path('blackcell-global-uniform-dashboard.js').read_text()
journal = dashboard[dashboard.index('const vostekJournal='):dashboard.index('const vostek=createVostekWorkspace')]
journal = journal.replace('https://api.blackcellcorp.com/uniform-ai/v1','/uniform-ai/v1')
adapter = dashboard[dashboard.index('function reviewAuthorized('):dashboard.index(' shadow:sh,embeddedHost:vostek.host,onExit:')]
assert adapter.endswith(' },\n')
bootstrap = """
import {mountUniformInboxIntelligence} from './blackcell-uniform-inbox-intelligence.js';
import {digest} from './blackcell-global-uniform.js';
import {PRIVATE_FILE_LIMIT} from './blackcell-private-drive.js';
const userId='local-owner', userPreview=()=>false, usable=()=>true, connected=true,
 catalogComplete=true, loading=false, checked=result=>result.data;
const client={auth:{getSession:async()=>({data:{session:{access_token:location.search.slice(1),user:{id:userId}}}})}};
const records=[{id:'one',hash:'HASH',name:'Photo.jpg',type:'image/jpeg',size:SIZE,
 path:'local-owner/catalog/photo.jpg',inbox:true,adult:false}];
records.push({...records[0],id:'restricted',adult:true});
const drive={download:async path=>{
 if(path!==records[0].path)throw Error('Wrong asset');
 return {data:await (await fetch('/original.jpg')).blob()};
}};
let busy=false;
""" + journal + adapter + """
shadow:document.body,drive,getRecords:()=>records,canStart:()=>!busy,alive:usable,
setBusy:v=>busy=v,countries:[['US','United States']],countryName:c=>c,branches:()=>[],styles:{}});
intelligence.open();
"""

buf=io.BytesIO()
image=Image.new('RGB',(6000,4000),'#222222')
image.paste('#ff0000',(3000,0,6000,4000))
image.save(buf,format='JPEG',quality=95)
image.close()
original=buf.getvalue()
digest=hashlib.sha256(b''.join(hashlib.sha256(original[i:i+4194304]).digest()
                               for i in range(0,len(original),4194304))).hexdigest()
bootstrap=bootstrap.replace("'HASH'",repr(digest)).replace('size:SIZE','size:'+str(len(original)))
modules=['blackcell-uniform-inbox-intelligence.js','blackcell-garment-review.js',
         'blackcell-uniform-inbox-recognition.js','blackcell-global-uniform.js','blackcell-private-drive.js']
files={'/'+name:('text/javascript',Path(name).read_bytes()) for name in modules}
files['/']=('text/html',b'<meta name="viewport" content="width=device-width,initial-scale=1"><body><script type="module" src="/app.js"></script>')
files['/app.js']=('text/javascript',bootstrap.encode())
files['/original.jpg']=('image/jpeg',original)
downloads=[]
class LocalAuth(service.Auth):
    def __init__(self):
        self.public='public-fixture'
        self.service='server-fixture'
    def call(self,path,key,token,body=None):
        if path=='/auth/v1/user' and token in ('desktop','tablet','mobile'):
            return {'id':str(uuid.UUID(int=1))}
        if path.startswith('/rest/v1/corp_access_members?'):
            return [{'role':'owner','active':True,'clearance_level':7}]
        if path=='/rest/v1/rpc/corp_code_status':
            return {'ok':True,'verified':True}
        raise service.Denied('Unknown fixture')
class Handler(service.Handler):
    def do_GET(self):
        path=urlsplit(self.path).path
        if path not in files:
            return self.send_error(404)
        if path=='/original.jpg':
            downloads.append(path)
        mime,body=files[path]
        self.send_response(200)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

def open_device(browser,name,w,h):
    touch=name!='desktop'
    p=browser.new_page(viewport={'width':w,'height':h},is_mobile=touch,has_touch=touch)
    p.set_default_timeout(9000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda d:d.accept())
    p.on('request',lambda r:posts.append(r.post_data_json) if r.method=='POST' else None)
    p.goto(service.ORIGIN+'/?'+name)
    p.get_by_text('Garment review',exact=True).click()
    p.locator('#stage img').wait_for(state='visible')
    assert p.locator('#photos option').count()==1
    assert '6000 × 4000' in p.locator('#size').inner_text()
    return p

def drag(p,touch,x,y,x2,y2):
    if not touch:
        p.mouse.move(x,y)
        p.mouse.down()
        p.mouse.move(x2,y2,steps=10)
        p.mouse.up()
        return
    s=p.context.new_cdp_session(p)
    for i in range(9):
        p.wait_for_timeout(40)
        s.send('Input.dispatchTouchEvent',{'type':'touchStart' if not i else 'touchMove',
            'touchPoints':[{'id':0,'x':x+(x2-x)*i/8,'y':y+(y2-y)*i/8}]})
    s.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    p.wait_for_timeout(350)

def draw(p,touch,start,end):
    p.locator('#draw').tap() if touch else p.locator('#draw').click()
    p.locator('#stage').scroll_into_view_if_needed()
    b=p.locator('#stage').bounding_box()
    drag(p,touch,b['x']+start*b['width'],b['y']+.2*b['height'],
         b['x']+end*b['width'],b['y']+.7*b['height'])
    p.locator('#textileOnly').check()

def wait_revision(p,n):
    p.locator('#status').filter(has_text='Revision '+str(n)).wait_for()
    assert p.locator('#save').is_disabled()

def save(p,n):
    p.locator('#save').click()
    wait_revision(p,n)
    assert posts[-1]['action']=='garment_read' and posts[-1]['revision']==n

def sync(p,n):
    p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    wait_revision(p,n)

def memory():
    total=0
    for process in psutil.Process().children(recursive=True):
        try:
            if process.name() in ('chromium','chrome','chrome-headless-shell'):
                total+=process.memory_full_info().pss
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            pass
    return round(total/1048576,1)

def monitor(stop,values):
    while not stop.wait(.1):
        values.append(memory())

def exercise(b):
    blank=b.new_page()
    baseline=memory()
    assert baseline>0, 'Run this memory test on Linux with Chromium PSS available.'
    values=[]
    stop=threading.Event()
    threading.Thread(target=monitor,args=(stop,values),daemon=True).start()
    d=open_device(b,'desktop',1440,960)
    draw(d,False,.1,.42)
    d.locator('#country').select_option('US')
    for key in ('organization','branch','uniformType'):
        d.locator('#'+key).fill('Example')
    d.locator('#verified').check()
    save(d,1)
    d.locator('#native').click()
    assert d.locator('#stage').bounding_box()['width']==6000
    d.locator('#fit').click()
    d.wait_for_timeout(500)
    print('24 MP desktop PSS MiB: baseline',baseline,'sampled peak',max(values),'delta',round(max(values)-baseline,1))
    t=open_device(b,'tablet',820,1180)
    m=open_device(b,'mobile',390,844)
    assert t.locator('#verified').is_checked() and m.locator('#verified').is_checked()
    draw(t,True,.58,.9)
    m.locator('#fabric').fill('Cotton')
    save(t,2)
    m.locator('#save').tap()
    m.locator('#status').filter(has_text='conflict').wait_for()
    assert m.locator('#fabric').input_value()=='Cotton'
    m.locator('#reload').tap()
    wait_revision(m,2)
    sync(d,2)
    assert d.locator('#tabs button').count()==2
    m.locator('#tabs button').last.tap()
    m.locator('#stage').scroll_into_view_if_needed()
    handle=m.locator('.active [data-corner=se]').bounding_box()
    drag(m,True,handle['x']+17,handle['y']+17,handle['x'],handle['y']+32)
    assert not m.locator('#textileOnly').is_checked()
    m.locator('#textileOnly').check()
    m.locator('#fabric').fill('Linen')
    save(m,3)
    # Exercise the actual foreground sync interval, without dispatching a focus event.
    t.locator('#status').filter(has_text='Revision 3').wait_for(timeout=25000)
    assert t.locator('#fabric').input_value()=='Linen'
    sync(d,3)
    d.locator('#tabs button').last.click()
    d.locator('#remove').click()
    save(d,4)
    sync(m,4)
    assert m.locator('#tabs button').count()==1
    m.locator('#older').tap()
    m.locator('#status').filter(has_text='Read-only history').wait_for()
    assert m.locator('#remove').is_disabled() and m.locator('#tabs button').count()==2
    m.locator('#latest').tap()
    wait_revision(m,4)
    assert m.locator('#tabs button').count()==1
    for p in (m,t,d):
        p.locator('#close').click()
        assert not p.locator('#stage img').count()
        p.close()
    stop.set()
    blank.wait_for_timeout(600)
    print('Three-device sampled peak MiB',max(values),'after close',memory())
    assert len(downloads)==3 and not errors,(downloads,errors)
    assert all(r['action'] in ('garment_read','garment_save') and r['photo']==digest for r in posts)
    assert all(len(json.dumps(r))<4000 for r in posts)
    print('PASS: three isolated contexts, exact original digest, touch, zoom, conflict, history, HTTP read-back')

errors,posts=[],[]
with tempfile.TemporaryDirectory() as directory, ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
    service.ORIGIN='http://127.0.0.1:'+str(server.server_port)
    server.store=Store(directory)
    server.auth=LocalAuth()
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
            exercise(browser)
            browser.close()
    finally:
        server.shutdown()

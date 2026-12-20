"""Owner-scoped diagnostics for Gunner. No prompt, token, image or memory bodies in events."""
import json, math, re, sqlite3, threading, time, functools
from datetime import datetime,timezone
from contextlib import closing
from collections import deque
from pathlib import Path
from urllib.request import build_opener,ProxyHandler,HTTPRedirectHandler

DB='/data/neural-core.sqlite3'
DEFAULT=dict(reasoning=.85,vision=.72,textile=.91,temperature=.4)
local=threading.local()
events=deque(maxlen=256)
lock=threading.RLock()
def now(): return datetime.now(timezone.utc).isoformat()
def valid_number(x):return type(x) in (float,int) and math.isfinite(x)
def db():
    d=sqlite3.connect(DB,timeout=2)
    d.execute('CREATE TABLE IF NOT EXISTS settings(owner TEXT, rev INTEGER, saved TEXT, config TEXT, PRIMARY KEY(owner,rev))')
    return d
def settings(owner,body=None):
    with closing(db()) as d,d:
        if body is not None:d.execute('BEGIN IMMEDIATE')
        rows=d.execute('SELECT rev,saved,config FROM settings WHERE owner=? ORDER BY rev DESC LIMIT 4',(owner,)).fetchall()
        rev=rows[0][0] if rows else 0
        cfg=json.loads(rows[0][2]) if rows else DEFAULT.copy()
        if body is not None:
            cfg=body.get('config')
            if set(body)!={'action','revision','config'} or type(body['revision'])!=int or body['revision']!=rev:raise ValueError('Revision conflict')
            if not isinstance(cfg,dict) or set(cfg)!=set(DEFAULT) or not all(valid_number(x) and 0<=x<=1 for x in cfg.values()):raise ValueError('Settings out of range')
            rev+=1
            row=(rev,now(),json.dumps(cfg,allow_nan=False))
            d.execute('INSERT INTO settings VALUES(?,?,?,?)',(owner,*row))
            rows.insert(0,row)
        return dict(revision=rev,config=cfg,history=[dict(revision=r,saved=t,config=json.loads(c)) for r,t,c in rows[:3]])
def bind(owner):
    local.owner=owner
    local.profile=None
def profile():
    if getattr(local,'profile',None) is None:
        try:local.profile=settings(local.owner) if getattr(local,'owner',None) else {}
        except (OSError,sqlite3.Error,ValueError):local.profile={}
    return local.profile
def options(opts):
    p=profile()
    if p.get('revision'):return {**opts,'temperature':p['config']['temperature']}
    return opts
def record(node,op,start,**extra):
    owner=getattr(local,'owner',None)
    if not owner:return
    with lock:
        events.append((owner,dict(at=now(),node=node,op=op,ms=round((time.monotonic()-start)*1000,2),**extra)))
def context(original,owner,question):
    start=time.monotonic()
    rows=original(owner,question)
    p=profile()
    if p.get('revision') and isinstance(rows,list) and all(isinstance(x,str) for x in rows):
        # Reorder only already-approved, already-retrieved context. Keep policies and corrections pinned.
        def rank(x):
            if re.match(r'^(policy|correction|preference):',x,re.I):return -2
            key='textile' if re.search(r'\b(uniform|marpat|fabric|textile|camouflage|insignia)\b',x,re.I) else 'vision' if re.search(r'\b(vision|photo|image|ocr|scan|crop)\b',x,re.I) else 'reasoning'
            return -p['config'][key]
        rows=sorted(rows,key=rank)
    record('memory','Approved context',start,count=len(rows))
    return rows
def observe(fn):
    @functools.wraps(fn)
    def wrapper(*args,**kwargs):
        stream=fn.__name__=='stream_chat'
        body=args[0 if stream else 1] if len(args)>(0 if stream else 1) else kwargs.get('body')
        url=fn.__globals__['OLLAMA']+'/api/chat' if stream else (args[0] if args else kwargs.get('url'))
        if url in (fn.__globals__['OLLAMA']+'/api/chat',fn.__globals__['OLLAMA']+'/api/generate'):
            node,op='reasoning','POST /api/'+url.rsplit('/',1)[-1]
        elif url==fn.__globals__['VOSTEK'] and isinstance(body,dict) and body.get('action') in ('compare','compare_auto_candidates','detect','uniform_detect','detect_uniform'):
            op=body['action'];node='textile' if op.startswith('compare') else 'vision'
        else:return fn(*args,**kwargs)
        start=time.monotonic()
        local.http=None
        try:result=fn(*args,**kwargs)
        except Exception as err:
            record(node,op,start,error=True,http=getattr(err,'code',None))
            raise
        try:
            fields={'http':local.http,'error':result.get('ok') is False}
            n=result.get('eval_count');dur=result.get('eval_duration')
            if type(n)==int and type(dur)==int and dur>0 and n>=0:
                fields.update(tokens=n,tps=round(n*1e9/dur,2))
            if node=='textile':
                pred=result.get('prediction') or (result.get('predictions') or [{}])[0]
                fields['sample']=' · '.join(str(pred[k])[:50] for k in ('branch','pattern','style') if isinstance(pred.get(k),str) and pred[k])[:120]
                if valid_number(pred.get('score')):fields['similarity']=round(pred['score'],4)
                if valid_number(pred.get('ocr_confidence')) and 0<=pred['ocr_confidence']<=1:fields['ocr']=pred['ocr_confidence']
            record(node,op,start,**fields)
        except Exception:pass
        return result
    return wrapper
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*a,**kw):return None
def ollama():
    start=time.monotonic()
    try:
        with build_opener(ProxyHandler({}),NoRedirect()).open('http://ollama:11434/api/ps',timeout=1.5) as r:
            models=json.loads(r.read(262144))['models']
            record('reasoning','GET /api/ps',start,http=r.status)
            return [dict(name=str(m['name'])[:100],vram=m.get('size_vram')) for m in models[:8]]
    except Exception as e:
        record('reasoning','GET /api/ps',start,error=True,http=getattr(e,'code',None))
        return None
def vectors(memory,owner):
    from qdrant_client import models
    store=memory.vector_store
    scope=models.Filter(must=[models.FieldCondition(key='user_id',match=models.MatchValue(value=owner))])
    start=time.monotonic()
    total=store.client.count(collection_name=store.collection_name,count_filter=scope,exact=True).count
    record('memory','Qdrant count',start,count=total)
    return total
def prune(memory,owner,body):
    # Only entries explicitly tagged as disposable cache and already expired may be pruned.
    def eligible(row):
        meta=row.get('metadata')
        if row.get('user_id')!=owner or not isinstance(meta,dict) or meta.get('transient_cache') is not True:return False
        try:return datetime.fromisoformat(meta['expires_at'])<datetime.now(timezone.utc)
        except (KeyError,TypeError,ValueError):return False
    if body['action']=='neural_preview':
        if set(body)!={'action'}:raise ValueError()
        start=time.monotonic()
        rows=memory.get_all(filters={'user_id':owner},top_k=100)['results']
        record('memory','Mem0 cache review',start,count=len(rows))
        return {'expired':[{'id':r['id'],'expires':r['metadata']['expires_at']} for r in rows if eligible(r) and isinstance(r.get('id'),str)][:10]}
    if set(body)!={'action','id','confirm'} or body['confirm']!='expire-one' or not isinstance(body['id'],str) or not 1<=len(body['id'])<=100:raise ValueError()
    start=time.monotonic()
    row=memory.get(body['id'])
    if not row or not eligible(row) or row.get('id')!=body['id']:raise ValueError()
    memory.delete(body['id'])
    record('memory','Mem0 expired cache removed',start,count=1)
    return {'removed':True}


def learning_statistics(jobs, owner):
    from contextlib import closing

    counts = {
        "approved": 0,
        "pending": 0,
        "archived": 0
    }

    try:
        with closing(jobs.learning.db()) as db:
            rows = db.execute(
                "SELECT state, COUNT(*) "
                "FROM learning_records "
                "WHERE owner=? GROUP BY state",
                (owner,)
            ).fetchall()

        for state, count in rows:
            if state in counts:
                counts[state] = int(count)

        return counts

    except Exception:
        return None

def runtime_versions(metadata=None):
    import hashlib
    from pathlib import Path

    files = {
        "neural_core": Path("/app/neural_core.py"),
        "runtime": Path("/app/runtime.py")
    }

    hashes = {}
    for name, path in files.items():
        try:
            hashes[name] = hashlib.sha256(
                path.read_bytes()
            ).hexdigest()
        except OSError:
            hashes[name] = None

    return {
        "build": (
            "sha256:" + hashes["runtime"]
            if hashes["runtime"] else None
        ),
        "generation": (metadata or {}).get("generation"),
        "policy": (metadata or {}).get("policy"),
        "model": (metadata or {}).get("model"),
        "source_hashes": hashes
    }

def dispatch(owner, body, jobs, memory, snapshot, metadata=None):
    bind(owner)
    action=body['action']
    if action in ('neural_preview','neural_prune'):
        with jobs.memory_lock:return prune(memory,owner,body)
    if action=='neural_save':return settings(owner,body)
    if action!='neural_status' or set(body)!={'action'}:raise ValueError()
    data=settings(owner)
    try:
        h=snapshot()
        age=(datetime.now(timezone.utc)-datetime.fromisoformat(h['captured_at'])).total_seconds()
        if -60<=age<300 and h.get('state')!='stale':
            data['host']={k:h.get(k) for k in ('captured_at','memory','resource_stats','state')}
    except Exception:pass
    data['models']=ollama()
    try:
        with jobs.memory_lock:data['vectors']=vectors(memory,owner)
    except Exception:data['vectors']=None
    try:
        with closing(jobs.connect()) as d:
            data['learning']=dict(d.execute('SELECT state,count(*) FROM learning_records WHERE owner=? GROUP BY state',(owner,)))
            data['running']=d.execute("SELECT count(*) FROM jobs WHERE owner=? AND state='running'",(owner,)).fetchone()[0]
    except sqlite3.Error:pass
    with lock:
        recent=[e for uid,e in events if uid==owner]
        main=[e for e in recent if e['op'] not in ('GET /api/ps','Qdrant count')][-42:]
        probes=[e for e in recent if e['op'] in ('GET /api/ps','Qdrant count')][-6:]
        data['events']=sorted(main+probes,key=lambda e:e['at'])
    data['at']=now()
    data['versions']=runtime_versions(metadata)
    data['learning']=learning_statistics(jobs, owner)
    return data

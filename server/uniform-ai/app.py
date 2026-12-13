"""BLACKCELL archival uniform review API — staging reference, not production.

Run the web API and the worker separately. No public media directories, external
AI models, weapon detection, identity tracking, or automatic archive mutations.
Only manually approved, non-explicit uniform-only image crops are accepted.
"""
import argparse
import csv
import hashlib
import io
import json
import os
import re
import sqlite3
import time
import uuid
import warnings
from contextlib import contextmanager
from pathlib import Path
from typing import Callable

from fastapi import FastAPI, HTTPException, Request, Depends, Query
from fastapi.responses import Response
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

MAX_BODY = 2 * 1024 * 1024
MAX_PIXELS = 12_000_000
MAX_JOBS = 5000
MAX_QUEUE_BYTES = 256 * 1024 * 1024
ORIGIN = 'https://blackcellcorp.com'
VERSION = 'BLACKCELL-REVIEW-V1'
Image.MAX_IMAGE_PIXELS = MAX_PIXELS

class QueueFull(Exception): pass
class ModelUnavailable(Exception): pass

class Queue:
    def __init__(self, root):
        root = Path(root)
        root.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.root = root
        self.path = root / 'review.sqlite3'
        with self.db() as c:
            c.execute('PRAGMA journal_mode=WAL')
            c.executescript('''
            CREATE TABLE IF NOT EXISTS jobs(
                id TEXT PRIMARY KEY, owner TEXT NOT NULL, media_id TEXT NOT NULL,
                digest TEXT NOT NULL, crop BLOB, state TEXT NOT NULL,
                created REAL NOT NULL, updated REAL NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                prediction TEXT, error TEXT, review TEXT NOT NULL DEFAULT 'pending',
                UNIQUE(owner,media_id,digest));
            CREATE INDEX IF NOT EXISTS ix_jobs_owner ON jobs(owner, created);
            CREATE INDEX IF NOT EXISTS ix_jobs_state ON jobs(state, created);
            ''')
        self.path.chmod(0o600)

    @contextmanager
    def db(self):
        c = sqlite3.connect(self.path, timeout=10)
        c.row_factory = sqlite3.Row
        try:
            yield c
            c.commit()
        except BaseException:
            c.rollback()
            raise
        finally:
            c.close()

    def enqueue(self, owner, media_id, crop):
        digest = hashlib.sha256(crop).hexdigest()
        now = time.time()
        with self.db() as c:
            c.execute('BEGIN IMMEDIATE')
            old = c.execute('SELECT id,state FROM jobs WHERE owner=? AND media_id=? AND digest=?', (owner, media_id, digest)).fetchone()
            if old:
                return {**dict(old), 'duplicate': True}
            count, size = c.execute('SELECT COUNT(*),COALESCE(SUM(LENGTH(crop)),0) FROM jobs').fetchone()
            if count >= MAX_JOBS or size + len(crop) > MAX_QUEUE_BYTES:
                raise QueueFull('Queue capacity reached; review and purge completed jobs.')
            ident = str(uuid.uuid4())
            c.execute('INSERT INTO jobs(id,owner,media_id,digest,crop,state,created,updated) VALUES(?,?,?,?,?,?,?,?)',
                      (ident, owner, media_id, digest, crop, 'queued', now, now))
            return {'id': ident, 'state': 'queued', 'duplicate': False}

    def list(self, owner, limit=50, offset=0):
        with self.db() as c:
            rows = c.execute('SELECT id,media_id,state,created,updated,attempts,prediction,error,review FROM jobs WHERE owner=? ORDER BY created DESC,id LIMIT ? OFFSET ?', (owner, limit, offset)).fetchall()
            return [self.public(row) for row in rows]

    @staticmethod
    def public(row):
        result = dict(row)
        result['prediction'] = json.loads(result['prediction']) if result['prediction'] else None
        return result

    def counts(self, owner):
        with self.db() as c:
            rows = c.execute('SELECT state,COUNT(*) AS n FROM jobs WHERE owner=? GROUP BY state',(owner,)).fetchall()
        return {s: next((r['n'] for r in rows if r['state']==s),0) for s in ('queued','running','complete','failed')}

    def recover(self):
        # Call ONLY after obtaining the exclusive worker lock.
        with self.db() as c:
            c.execute("UPDATE jobs SET state='queued',updated=? WHERE state='running'", (time.time(),))

    def claim(self):
        with self.db() as c:
            c.execute('BEGIN IMMEDIATE')
            row = c.execute("SELECT id,owner,crop,attempts FROM jobs WHERE state='queued' ORDER BY created,id LIMIT 1").fetchone()
            if row:
                c.execute("UPDATE jobs SET state='running',attempts=attempts+1,updated=?,error=NULL WHERE id=?", (time.time(),row['id']))
            return dict(row) if row else None

    def finish(self, job_id, prediction=None, error=None):
        with self.db() as c:
            c.execute("UPDATE jobs SET state=?,prediction=?,error=?,crop=NULL,updated=? WHERE id=? AND state='running'",
                      ('failed' if error else 'complete', json.dumps(prediction,allow_nan=False) if prediction is not None else None,error,time.time(),job_id))

    def review(self, owner, ident, decision):
        with self.db() as c:
            result = c.execute("UPDATE jobs SET review=?,updated=? WHERE owner=? AND id=? AND state='complete'",(decision,time.time(),owner,ident))
            return result.rowcount == 1

    def purge(self, owner, ident):
        with self.db() as c:
            return c.execute("DELETE FROM jobs WHERE owner=? AND id=? AND state IN ('complete','failed')",(owner,ident)).rowcount == 1


def decode_crop(data):
    # The source is an approved uniform-only crop, not an uncropped person photo.
    # Its contents cannot be verified by an attestation alone; human review remains essential.
    with warnings.catch_warnings():
        warnings.simplefilter('error',Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(data)) as image:
            if image.format not in ('JPEG','PNG','WEBP') or getattr(image,'n_frames',1)!=1:
                raise ValueError('Unsupported still image.')
            if image.width * image.height > MAX_PIXELS:
                raise ValueError('Crop dimensions exceed limit.')
            image.load()
            return ImageOps.exif_transpose(image).convert('RGB').resize((96,96),Image.Resampling.LANCZOS).tobytes()


def core_predictor(core_store):
    # The staged BUIC Core V1 engine supplies these functions. It must be
    # installed on the server and have a trained owner-specific model.
    from engine import VERSION as CORE_VERSION, features, predict
    def classify(owner, raw):
        try:
            model = core_store.model(owner)
        except ValueError as exc:
            raise ModelUnavailable('No compatible trained model available.') from exc
        if model.get('version') != CORE_VERSION:
            raise ModelUnavailable('Incompatible model version.')
        result = predict(model,features(raw))
        labels = {k:result.get(k) for k in ('country','category','branch','style','era','pattern')}
        # Core V1 scores are similarities, NOT calibrated probabilities.
        # Every result remains review-only, even when supported.
        return {'labels':labels,'similarity':result.get('score'),'margin':result.get('margin'),
                'supported':bool(result.get('supported')),'reviewOnly':True,'modelVersion':CORE_VERSION}
    return classify


def run_once(queue, predictor):
    job = queue.claim()
    if not job:
        return False
    try:
        raw = decode_crop(job['crop'])
        result = predictor(job['owner'],raw)
        queue.finish(job['id'], prediction=result)
    except ModelUnavailable:
        queue.finish(job['id'], error='No compatible trained model. Train and validate the server model; then purge and resubmit.')
    except (ValueError,UnidentifiedImageError,Image.DecompressionBombError,Image.DecompressionBombWarning,OSError):
        queue.finish(job['id'],error='Crop invalid or could not be processed. Purge and resubmit a valid crop.')
    except Exception:
        queue.finish(job['id'],error='Worker failed. Review private server logs; purge and resubmit if appropriate.')
    return True


def build_app(queue: Queue, verify_owner: Callable[[str | None], str]):
    """Authentication is injected, never bypassed. Use existing BLACKCELL Auth.owner."""
    from fastapi.middleware.cors import CORSMiddleware
    app = FastAPI(title='BLACKCELL CORPORATION — Uniform Intelligence',docs_url=None,redoc_url=None,openapi_url=None)
    app.add_middleware(CORSMiddleware,allow_origins=[ORIGIN],allow_methods=['GET','POST','DELETE'],allow_headers=['Authorization','Content-Type','X-Uniform-Only'])

    @app.middleware('http')
    async def private_headers(request, call_next):
        response = await call_next(request)
        response.headers['Cache-Control'] = 'no-store, private'
        response.headers['X-Content-Type-Options'] = 'nosniff'
        return response

    def owner(request:Request):
        try:
            uid = verify_owner(request.headers.get('authorization'))
            if not uid:
                raise ValueError('Not verified')
            return uid
        except Exception:
            # No secret/session detail is returned; auth outage also fails closed.
            raise HTTPException(403,'Verified BLACKCELL owner required.') from None

    @app.get('/health')
    def health():
        return {'ok':True,'version':VERSION}

    @app.post('/api/jobs/{media_id}',status_code=202)
    async def submit(media_id:str,request:Request,uid:str=Depends(owner)):
        # No storage URL or filesystem path is accepted. media_id is an opaque
        # reference supplied by the authenticated owner, not proof of Bunny ownership.
        if not re.fullmatch(r'[A-Za-z0-9_-]{1,128}',media_id):
            raise HTTPException(400,'Invalid media reference.')
        if request.headers.get('x-uniform-only')!='verified-non-explicit':
            raise HTTPException(400,'Confirm the crop is verified, non-explicit and uniform-only.')
        if request.headers.get('content-type','').split(';')[0] not in ('image/jpeg','image/png','image/webp'):
            raise HTTPException(415,'Send a JPEG, PNG or WebP crop.')
        length=request.headers.get('content-length')
        if length is not None:
            try: n=int(length)
            except ValueError: raise HTTPException(400,'Invalid body length.') from None
            if n<1 or n>MAX_BODY: raise HTTPException(413,'Crop exceeds size limit.')
        body=bytearray()
        async for chunk in request.stream():
            if len(body)+len(chunk)>MAX_BODY: raise HTTPException(413,'Crop exceeds size limit.')
            body.extend(chunk)
        if not body: raise HTTPException(400,'Empty crop.')
        try:
            return await run_in_threadpool(queue.enqueue,uid,media_id,bytes(body))
        except QueueFull as exc:
            raise HTTPException(429,str(exc)) from None

    @app.get('/api/jobs')
    def jobs(limit:int=Query(50,ge=1,le=100),offset:int=Query(0,ge=0,le=MAX_JOBS),uid:str=Depends(owner)):
        return {'jobs':queue.list(uid,limit,offset),'counts':queue.counts(uid)}

    @app.get('/api/telemetry')
    def telemetry(uid:str=Depends(owner)):
        # Actual durable queue counts only. No fabricated CPU/RAM/GPU metrics.
        return {'version':VERSION,'queue':queue.counts(uid),'hostTelemetry':None,'automaticSorting':False}

    @app.post('/api/jobs/{ident}/review/{decision}')
    def review(ident:str,decision:str,uid:str=Depends(owner)):
        if decision not in ('approved','rejected','needs_relabel'):
            raise HTTPException(400,'Invalid review decision.')
        if not queue.review(uid,ident,decision): raise HTTPException(404,'Completed job not found.')
        return {'review':decision,'archiveChanged':False}

    @app.delete('/api/jobs/{ident}')
    def purge(ident:str,uid:str=Depends(owner)):
        if not queue.purge(uid,ident): raise HTTPException(404,'Completed or failed job not found.')
        return {'removed':True,'archiveChanged':False}

    @app.get('/api/report.csv')
    def report(uid:str=Depends(owner)):
        def safe(value):
            s=str(value if value is not None else '')
            if s.lstrip().startswith(('=','+','-','@')): return "'"+s
            return s
        out=io.StringIO(); w=csv.writer(out)
        w.writerow(['job_id','media_id','state','model','country','service','branch','style','review'])
        for offset in range(0,MAX_JOBS,100):
            rows=queue.list(uid,100,offset)
            for r in rows:
                p=r['prediction'] or {}; l=p.get('labels') or {}
                w.writerow(map(safe,[r['id'],r['media_id'],r['state'],p.get('modelVersion'),l.get('country'),l.get('category'),l.get('branch'),l.get('style'),r['review']]))
            if len(rows)<100: break
        return Response(out.getvalue(),media_type='text/csv',headers={'Content-Disposition':'attachment; filename="blackcell-uniform-review.csv"'})
    return app


def main():
    parser=argparse.ArgumentParser();parser.add_argument('mode',choices=['api','worker']);args=parser.parse_args()
    os.umask(0o077)
    queue=Queue(os.environ['BLACKCELL_REVIEW_DATA'])
    if args.mode=='api':
        import uvicorn
        from service import Auth
        uvicorn.run(build_app(queue,Auth().owner),host='127.0.0.1',port=8766,workers=1)
    else:
        import fcntl
        from engine import Store
        with open(queue.root/'worker.lock','a') as lock:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            predictor=core_predictor(Store(os.environ['UNIFORM_AI_DATA']))
            queue.recover()
            while True:
                if not run_once(queue,predictor): time.sleep(1)

if __name__=='__main__': main()

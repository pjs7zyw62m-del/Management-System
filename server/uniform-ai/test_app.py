import asyncio
import io
import tempfile
import unittest
import httpx
from PIL import Image
from app import Queue, build_app, run_once, ModelUnavailable, MAX_BODY


def crop():
    buf=io.BytesIO(); Image.new('RGB',(120,100),(85,105,55)).save(buf,format='PNG'); return buf.getvalue()


def model(owner, pixels):
    assert len(pixels)==96*96*3
    return {'labels':{'country':'US','category':'Military'},'similarity':0.8,'reviewOnly':True,'modelVersion':'synthetic-test'}


class QueueTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.q=Queue(self.tmp.name)
    def tearDown(self): self.tmp.cleanup()
    def test_dedup_and_isolation(self):
        a=self.q.enqueue('a','media1',crop()); b=self.q.enqueue('a','media1',crop()); c=self.q.enqueue('b','media1',crop())
        self.assertEqual(a['id'],b['id']); self.assertTrue(b['duplicate']); self.assertNotEqual(a['id'],c['id']); self.assertEqual(len(self.q.list('a')),1)
        self.assertTrue(run_once(self.q,model)); self.assertFalse(self.q.review('b',a['id'],'approved')); self.assertTrue(self.q.review('a',a['id'],'approved'))
        self.assertEqual(self.q.list('a')[0]['prediction']['modelVersion'],'synthetic-test')
    def test_restart_recovery(self):
        self.q.enqueue('a','media2',crop()); self.assertIsNotNone(self.q.claim()); restored=Queue(self.tmp.name); self.assertEqual(restored.counts('a')['running'],1); restored.recover(); self.assertEqual(restored.counts('a')['queued'],1); self.assertTrue(run_once(restored,model)); self.assertEqual(restored.counts('a')['complete'],1)
    def test_corrupt_file_does_not_stop_queue(self):
        self.q.enqueue('a','bad',b'not an image'); self.q.enqueue('a','good',crop()); self.assertTrue(run_once(self.q,model)); self.assertTrue(run_once(self.q,model)); self.assertEqual(self.q.counts('a')['failed'],1); self.assertEqual(self.q.counts('a')['complete'],1)
    def test_no_model_fails_closed(self):
        self.q.enqueue('a','media',crop())
        def missing(*args): raise ModelUnavailable()
        run_once(self.q,missing); row=self.q.list('a')[0]; self.assertEqual(row['state'],'failed'); self.assertIsNone(row['prediction'])


class ApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.q=Queue(self.tmp.name)
        def auth(header):
            if header not in ('Bearer test-a','Bearer test-b'): raise ValueError('denied')
            return header[-1]
        self.client=httpx.AsyncClient(transport=httpx.ASGITransport(app=build_app(self.q,auth)),base_url='http://test')
        self.headers={'Authorization':'Bearer test-a','Content-Type':'image/png','X-Uniform-Only':'verified-non-explicit'}
    async def asyncTearDown(self):
        await self.client.aclose();self.tmp.cleanup()
    async def test_auth_and_private_queue(self):
        self.assertEqual((await self.client.get('/api/jobs')).status_code,403)
        self.assertEqual((await self.client.post('/api/jobs/media1',content=crop())).status_code,403)
        r=await self.client.post('/api/jobs/media1',content=crop(),headers=self.headers);self.assertEqual(r.status_code,202);ident=r.json()['id']
        run_once(self.q,model)
        b={'Authorization':'Bearer test-b'}
        self.assertEqual((await self.client.get('/api/jobs',headers=b)).json()['jobs'],[])
        self.assertEqual((await self.client.post(f'/api/jobs/{ident}/review/approved',headers=b)).status_code,404)
        self.assertEqual((await self.client.get('/uploads/private.jpg')).status_code,404)
        r=await self.client.get('/api/report.csv',headers=self.headers);self.assertIn('media1',r.text);self.assertEqual(r.headers['cache-control'],'no-store, private')
    async def test_size_and_attestation(self):
        r=await self.client.post('/api/jobs/media1',content=b'x'*(MAX_BODY+1),headers=self.headers);self.assertEqual(r.status_code,413)
        h=dict(self.headers);h.pop('X-Uniform-Only');self.assertEqual((await self.client.post('/api/jobs/media1',content=crop(),headers=h)).status_code,400)
        self.assertEqual(self.q.counts('a')['queued'],0)

if __name__=='__main__': unittest.main()

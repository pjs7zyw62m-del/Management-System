import unittest,tempfile,threading,sqlite3,time
from types import SimpleNamespace
from unittest.mock import patch
import neural_core as n
OLLAMA='http://ollama:11434'
VOSTEK='local'
class Tests(unittest.TestCase):
 def setUp(self):
    tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
    prev=n.DB;self.addCleanup(setattr,n,'DB',prev);n.DB=tmp.name+'/db'
    n.events.clear();n.bind('owner')
 def test_settings(self):
    b=dict(config=dict(n.DEFAULT,temperature=.33),revision=0,action='neural_save')
    n.settings('owner',b)
    self.assertRaises(ValueError,n.settings,'owner',b)
    self.assertEqual(n.settings('other')['revision'],0)
    self.assertEqual(n.options({})['temperature'],.33)
    self.assertEqual(n.context(lambda *_:['x','vision','policy: secure','fabric'],'owner',''),['policy: secure','fabric','x','vision'])
    for x in (True,-1,1.1,float('nan'),'1'):
        self.assertRaises(ValueError,n.settings,'owner',dict(b,revision=1,config=dict(n.DEFAULT,temperature=x)))
 def test_observe(self):
    @n.observe
    def post(url,body):
        n.local.http=200
        return dict(eval_count=20,eval_duration=500000000,message='private',prediction={'pattern':'sample','score':.71})
    post(OLLAMA+'/api/chat',{'prompt':'private'})
    self.assertEqual(n.events[-1][1]['tps'],40)
    post(VOSTEK,{'action':'compare'})
    self.assertNotIn('private',str(n.events))
    self.assertEqual(n.events[-1][1]['similarity'],.71)
    self.assertNotIn('ocr',n.events[-1][1])
 def test_prune(self):
    row={'id':'test','user_id':'other','metadata':{'expires_at':'2000-01-01T00:00:00+00:00','transient_cache':True}}
    deleted=[];mem=SimpleNamespace(get=lambda i:row,delete=deleted.append)
    b=dict(action='neural_prune',id='test',confirm='expire-one')
    self.assertRaises(ValueError,n.prune,mem,'owner',b)
    row['user_id']='owner';row['metadata']['transient_cache']=False
    self.assertRaises(ValueError,n.prune,mem,'owner',b)
    row['metadata']['transient_cache']=True
    n.prune(mem,'owner',b);self.assertEqual(deleted,['test'])
 def test_status(self):
    jobs=SimpleNamespace(memory_lock=threading.Lock(),connect=lambda:sqlite3.connect(':memory:'))
    with patch.object(n,'ollama',return_value=[]),patch.object(n,'vectors',return_value=0):
        n.bind('other');n.record('memory','secret',time.monotonic())
        d=n.dispatch('owner',{'action':'neural_status'},jobs,None,lambda:{'captured_at':'2000-01-01T00:00:00+00:00'})
        self.assertNotIn('host',d);self.assertEqual(d['events'],[]);self.assertEqual(d['vectors'],0)

 def test_versions(self):
    import sys
    class Jobs:pass
    module=sys.modules[Jobs.__module__]
    with patch.object(module,'GENERATION_VERSION','fixture-v9',create=True),patch.object(module,'MODEL','fixture-model',create=True):
        self.assertEqual(n.runtime_versions(Jobs())['generation'],'fixture-v9')
        self.assertEqual(n.runtime_versions(Jobs())['model'],'fixture-model')
        module.GENERATION_VERSION='fixture-v10'
        self.assertEqual(n.runtime_versions(Jobs())['generation'],'fixture-v10')
    self.assertIsNone(n.runtime_versions(Jobs())['generation'])

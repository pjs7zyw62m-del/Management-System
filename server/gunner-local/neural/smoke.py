"""Offline test with the candidate runtime. Never opens the service or production volumes."""
import runtime as r,neural_core as n,tempfile,io
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    n.DB=str(Path(tmp)/'settings.db')
    n.bind('fixture')
    n.settings('fixture',dict(action='neural_save',revision=0,config=dict(n.DEFAULT,temperature=.19)))
    def chat(url,body,**kw):
        assert body['options']['temperature']==.19
        return {'message':{'content':'Test complete.'},'done':True}
    answer,meta=r.generate_chat([{'role':'user','content':'test'}],'test',chat,lambda:None)
    assert answer=='Test complete.'
    class Response(io.BytesIO):
        status=200
    class Fixture:
        def open(self,*a,**kw):
            return Response(b'{"message":{"content":"hello"},"done":true,"eval_count":7,"eval_duration":500000000}\n')
    r.stream_chat({'model':r.MODEL},lambda _:None,opener=Fixture())
    assert n.events[-1][1]['http']==200 and n.events[-1][1]['tps']==14
    assert 'hello' not in str(n.events)
    print('PASS: actual runtime with isolated Ollama fixture and persisted chat temperature')

versions=n.runtime_versions(r.Jobs.__new__(r.Jobs))
assert versions["generation"]==r.GENERATION_VERSION and versions["model"]==r.MODEL and versions["policy"]==r.ACCESS_POLICY_VERSION
print("PASS: active runtime reports its own generation and model")

import ast,sys
from pathlib import Path
def patch(s):
    def change(a,b):
        nonlocal s
        if s.count(a)!=1:raise ValueError('Unexpected runtime around '+a[:55])
        s=s.replace(a,b)
    if 'import neural_core' in s or 'def infrastructure_status(' not in s:raise ValueError('Need unmodified infrastructure gateway')
    owner='                owner=auth.owner(header)'
    action='                action=body.get("action")'
    branch='                elif action=="infrastructure_status":'
    if not s.index('        def do_POST(self):')<s.index(owner)<s.index(action)<s.index(branch):raise ValueError('Unexpected authentication order')
    change(owner,owner+'\n                neural_core.bind(owner)')
    change(action,action+'\n                _core_start=time.monotonic()')
    change(branch,'''                elif action in ("neural_status","neural_save","neural_preview","neural_prune"):
                    if n>8192:raise ValueError("Invalid request")
                    data={"neural":neural_core.dispatch(owner,body,jobs,memory,infrastructure_status)}
'''+branch)
    send='                self.send(200,{"ok":True,"provider":"Ollama / Mem0 local pilot",**data})'
    change(send,'''                if action in ("uniform_scan_detect","uniform_detect"):
                    neural_core.record("vision",action,_core_start)
'''+send)
    change('def post(url,body,token=None,timeout=120):','import neural_core\n@neural_core.observe\ndef post(url,body,token=None,timeout=120):')
    change('def stream_chat(body,on_text,opener=None):','@neural_core.observe\ndef stream_chat(body,on_text,opener=None):')
    for a in ('with opener.open(req,timeout=300) as response:', 'with opener.open(Request(url,data=json.dumps(body).encode(),headers=headers),timeout=timeout) as response:'):
        change(a,a+'\n        neural_core.local.http=getattr(response,"status",None)')
    change('    result=memory.get_all(filters={"user_id":owner},top_k=100)','''    _memory_start=time.monotonic()
    result=memory.get_all(filters={"user_id":owner},top_k=100)
    neural_core.record("memory","Mem0 retrieval",_memory_start,count=len(result["results"]))''')
    change('        def progress(text,stage):','        neural_core.bind(job["owner"])\n        def progress(text,stage):')
    change('self.learning.context(job["owner"],job["question"])','neural_core.context(self.learning.context,job["owner"],job["question"])')
    a='    opts={"num_ctx":CONTEXT,"num_predict":1100,"num_thread":3,"temperature":0.4}'
    change(a,a+'\n    opts=neural_core.options(opts)')
    compile(s,'runtime.py','exec')
    return s
if __name__=='__main__':Path(sys.argv[2]).write_text(patch(Path(sys.argv[1]).read_text()))

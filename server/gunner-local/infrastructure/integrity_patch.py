from pathlib import Path
import ast,sys

def patch(s):
    def change(old,new):
        nonlocal s
        if s.count(old)!=1:raise ValueError("Incompatible Learning Core: "+old[:70])
        s=s.replace(old,new,1)
    if "import integrity_core" in s:raise ValueError("Already installed")
    change("import learning_core\n","import learning_core\nimport integrity_core\n")
    change('def access_rules():','ACCESS_DISPATCH=ACCESS_DISPATCH.union(("integrity.evaluate",))\n\ndef access_rules():')
    change('    ("identity.read","available","Verified Director session"),','    ("identity.read","available","Verified Director session"),\n    ("integrity.evaluate","available","Owner-only server scoring, evidence and review. Integrity help"),')
    change('    def connect(self):','        integrity_core.schema(self.connect)\n    def connect(self):')
    anchor='            cmd=learning_core.command(job["question"]) if job["mode"]=="chat" else None'
    change(anchor,'''            integrity=integrity_core.command(job["question"]) if job["mode"]=="chat" else None
            prior=[r for r in prior if not integrity_core.command(r["question"])]
            if integrity:
                def evaluate():
                    return integrity_core.execute(self,job,integrity,lambda body:chat(OLLAMA+"/api/chat",body,timeout=300),guard,MODEL,ACCESS_POLICY_VERSION,grounded_health)
                text,receipt=self.access.invoke(job["owner"],"integrity.evaluate",evaluate)
                with closing(self.connect()) as db,db:
                    db.execute("UPDATE jobs SET state='completed',answer=?,snapshot=?,memory_status='Integrity evaluation',progress='',partial_answer='' WHERE owner=? AND id=?",(text[:MAX_ANSWER_CHARS],json.dumps({"integrity":receipt}),job["owner"],job["id"]))
                return True
'''+anchor)
    change('if isinstance(question,str) and learning_core.command(question) and learning_core.sensitive(question):','if isinstance(question,str) and (learning_core.command(question) or integrity_core.command(question)) and learning_core.sensitive(question):')
    change('and not learning_core.command(r["question"])]','and not learning_core.command(r["question"]) and not integrity_core.command(r["question"])]')
    change('                    memories=self.intel.context(job["owner"],job["question"])+memories','''                    matched=integrity_core.notes(self,job["owner"],job["question"])[:3]
                    memories=[("Correction " if r["parent"] else "")+self.intel.line(r) for r in matched]+memories''')
    change("Do not claim that your model weights have changed.","Do not claim that your model weights have changed. Do not invent teams, evaluations, statistics, installed upgrades or access. Label estimates and uncertainty. Use Integrity report for measurements.")
    change('            self.update_progress(job["owner"],job["id"],text,stage)','''            if integrity_core.review(text,matched_notes):
                text=""
            self.update_progress(job["owner"],job["id"],text,stage)''')
    change('        def progress(text,stage):','        matched_notes=[]\n        def progress(text,stage):')
    change('                    memories=[("Correction "', '                    matched_notes=matched\n                    memories=[("Correction "')
    anchor='            if not isinstance(answer,str) or not answer.strip(): raise ValueError("Empty model response")'
    change(anchor,'''            if job["mode"]=="chat" and "generation" in locals():
                answer,integrity_receipt=integrity_core.filter_answer(self,job,answer,matched_notes,prior)
                with closing(self.connect()) as db,db:
                    db.execute("UPDATE jobs SET snapshot=json_set(snapshot,'$.integrity',json(?)) WHERE owner=? AND id=?",(json.dumps(integrity_receipt),job["owner"],job["id"]))
'''+anchor)
    ast.parse(s)
    return s
if __name__=="__main__":
    src,dst=map(Path,sys.argv[1:])
    output=patch(src.read_text())
    with dst.open("x") as f:f.write(output)

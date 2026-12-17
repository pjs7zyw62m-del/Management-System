import ast,sys
from pathlib import Path
def patch(s):
    def edit(a,b):
        nonlocal s
        if s.count(a)!=1:raise ValueError("Unexpected Integrity Core runtime: "+a[:70])
        s=s.replace(a,b,1)
    if "import reasoning_core" in s:raise ValueError("Already installed")
    edit("import integrity_core\n","import integrity_core\nimport reasoning_core\n")
    edit("        integrity_core.schema(self.connect)","        integrity_core.schema(self.connect)\n        reasoning_core.schema(self.connect)")
    edit('or integrity_core.command(question))','or integrity_core.command(question) or reasoning_core.command(question))')
    edit('and not integrity_core.command(r["question"])]','and not integrity_core.command(r["question"]) and not reasoning_core.command(r["question"])]')
    anchor='            integrity=integrity_core.command(job["question"]) if job["mode"]=="chat" else None'
    edit(anchor,'''            prior=[r for r in prior if not reasoning_core.command(r["question"])]
            reasoning=reasoning_core.command(job["question"]) if job["mode"]=="chat" else None
            if reasoning:
                def run_paired():
                    return reasoning_core.execute(self,job,reasoning,lambda body:chat(OLLAMA+"/api/chat",body,timeout=180),guard,MODEL,progress)
                text,receipt=self.access.invoke(job["owner"],"integrity.evaluate",run_paired)
                with closing(self.connect()) as db,db:
                    db.execute("UPDATE jobs SET state='completed',answer=?,snapshot=?,memory_status='Reasoning evaluation',progress='',partial_answer='' WHERE owner=? AND id=?",(text[:MAX_ANSWER_CHARS],json.dumps({"reasoning":receipt}),job["owner"],job["id"]))
                return True
'''+anchor)
    line=next(x for x in s.splitlines() if x.startswith("            calculation=") and 'recall is None' in x)
    edit(line,line+'\n            if job["mode"]=="chat" and recall is None and (calculation is None or "error" in calculation[1] or "=" in job["question"]):\n                calculation=reasoning_core.extra_math(job["question"]) or calculation')
    edit('Owner-only server scoring, evidence and review. Integrity help','Owner-only scoring, evidence and paired tests. Integrity help / Reasoning help')
    ast.parse(s)
    return s
if __name__=="__main__":
    a,b=map(Path,sys.argv[1:])
    result=patch(a.read_text())
    with b.open("x") as f:f.write(result)

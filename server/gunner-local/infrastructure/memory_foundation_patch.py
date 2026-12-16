"""Improve owner-scoped durable recall using the existing learning and jobs tables."""
import argparse
import ast
from pathlib import Path
import re

HELPERS=r'''
RECALL_STOP=frozenset("the and that this with from about what which when where have does your you are was were how can could would should tell please gunner remember recall previous earlier conversation conversations discussion discussions discuss know our for not into".split())
def recall_terms(text):
    return list(dict.fromkeys(w for w in re.findall(r"[a-z0-9]{3,}",text.lower()) if w not in RECALL_STOP))

def query_terms(text):
    return recall_terms(text)[:12]

def matching_rows(db,table,owner,terms):
    if not owner or not terms:return []
    if table=="learning_records":
        sql="SELECT id,kind,text,updated FROM learning_records WHERE owner=? AND state='approved' AND kind IN ('fact','policy','preference','correction','lesson')"
        field="text"
        order="updated"
    elif table=="jobs":
        sql="SELECT id,question,answer,created FROM jobs WHERE owner=? AND state='completed' AND mode='chat'"
        field="question"
        order="created"
    else:raise ValueError("Invalid recall source")
    clauses=" OR ".join("instr(lower("+field+"),?)>0" for _ in terms)
    return list(db.execute(sql+" AND ("+clauses+") ORDER BY "+order+" DESC,id DESC LIMIT 150",(owner,*terms)))

def ranked_learning(db,owner,question):
    terms=set(query_terms(question))
    rows=matching_rows(db,"learning_records",owner,list(sorted(terms)))
    def score(r):
        hits=terms.intersection(recall_terms(r["text"]))
        return (len(hits),r["kind"]=="correction",r["updated"])
    rows=[r for r in rows if score(r)[0]>0]
    rows.sort(key=score,reverse=True)
    return rows[:4]

def memory_request(question):
    q=re.sub(r"^\s*gunner[,:]\s*","",question.strip(),flags=re.I)
    m=re.fullmatch(r"(?:please\s+)?(?:recall|search|find)\s+(?:our\s+|my\s+|your\s+)?(?:previous\s+|earlier\s+)?(?:conversations?|discussions?|memory|memories|knowledge)(?:\s+(?:about|for|on))?\s*:\s*(.{1,300})",q,re.I)
    if m:return ("recall",m.group(1))
    m=re.fullmatch(r"(?:please\s+)?save approved (fact|correction|preference|policy|lesson)\s*:\s*(.{1,900})",q,re.I)
    if m:return ("save",m.group(1).lower(),m.group(2))
    return None

def archive_recall(jobs,owner,query):
    terms=query_terms(query)
    with closing(jobs.learning.db()) as db:
        knowledge=ranked_learning(db,owner,query)
    with closing(jobs.connect()) as db:
        rows=matching_rows(db,"jobs",owner,terms)
    termset=set(terms)
    rows=[r for r in rows if termset.intersection(recall_terms(r["question"])) and memory_request(r["question"]) is None]
    rows.sort(key=lambda r:(len(termset.intersection(recall_terms(r["question"]))),r["created"]),reverse=True)
    lines=["Director, here are matching saved records for your request. These are archived, not fresh operational evidence."]
    for r in knowledge:
        lines.append("Approved "+r["kind"]+" ["+r["id"]+"]: "+r["text"][:500])
    for r in rows[:3]:
        lines.append("Conversation "+r["created"]+" ["+r["id"]+"]: "+r["question"][:300])
        a=r["answer"] or ""
        if a and not UNVERIFIED_RESEARCH.search(a):
            lines.append("Historical response (not independently verified): "+normalize_core_name(a)[:500])
    if not knowledge and not rows:lines.append("No matching approved knowledge or earlier conversation questions found.")
    return "\n\n".join(lines)
'''

def patch(source):
    if not re.search(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3[cd]-browser-policy1-corp1-admin1-context1"$',source,re.M):
        raise ValueError("Expected installed cognitive foundation runtime")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime structure: "+old[:90])
        source=source.replace(old,new,1)
    replace("def library_command(question):",HELPERS+"\ndef library_command(question):")
    start=source.index("    def context(self,owner,question):")
    end=source.index("\ndef legacy_memories(",start)
    source=source[:start]+'''    def context(self,owner,question):
        with closing(self.db()) as db:
            rows=ranked_learning(db,owner,question)
            # Ordinary conversation also respects one global approved owner preference.
            # Explicit archive recall remains strictly topic-matched.
            if len(rows)<4 and not any(r["kind"]=="preference" for r in rows):
                pref=db.execute("SELECT id,kind,text,updated FROM learning_records WHERE owner=? AND state='approved' AND kind='preference' ORDER BY updated DESC,id DESC LIMIT 1",(owner,)).fetchone()
                if pref is not None:rows.append(pref)
        return [r["kind"]+": "+r["text"][:300] for r in rows]
'''+source[end:]
    replace('            if deterministic_health or deterministic_correction:memories=[]','            recall=memory_request(job["question"]) if job["mode"]=="chat" else None\n            if deterministic_health or deterministic_correction or recall is not None:memories=[]')
    replace('            if job["mode"]=="chat" and not web_command and library is None and infrastructure_question(job["question"]):','''            if recall is not None:
                if recall[0]=="save":
                    try:
                        record=self.learning.add(job["owner"],recall[1],recall[2],"explicit-owner-chat:"+job["id"],"approved")
                        answer="Director, saved as an owner-approved "+recall[1]+". Record: "+record+". It is available in Learning & Memory for review or archiving."
                    except ValueError:
                        answer="Director, this entry could not be saved. Use Learning & Memory to submit an eligible entry."
                else:
                    answer=archive_recall(self,job["owner"],recall[1])
            elif job["mode"]=="chat" and not web_command and library is None and infrastructure_question(job["question"]):''')
    replace('if job["remember"] and not web_command and library is None:','if job["remember"] and not web_command and library is None and recall is None:')
    replace('and infrastructure_question(question)):memory_guard()','and (infrastructure_question(question) or memory_request(question) is not None)):memory_guard()')
    source=re.sub(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3([cd])-browser-policy1-corp1-admin1-context1"$',r'ACCESS_POLICY_VERSION="gunner-access-v2.3\1-browser-policy1-corp1-admin1-context1-memory1"',source,flags=re.M)
    ast.parse(source)
    return source

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("source",type=Path)
    p.add_argument("destination",type=Path)
    args=p.parse_args()
    args.destination.write_text(patch(args.source.read_text()))

"""Improve Gunner's conversation grounding without replacing the local model."""
import argparse
import ast
from pathlib import Path
import re

HELPERS=r'''
CORE_TERMINOLOGY="Core Intelligence Engine"
CORE_TYPO=re.compile(r"\b(?:court|count|counting)\s+intelligence\s+engine\b",re.I)
def normalize_core_name(text):
    return CORE_TYPO.sub(CORE_TERMINOLOGY,text) if isinstance(text,str) else text

def recent_dialogue(prior):
    # Preserve question/answer pairing, newest turns first in selection.
    # Exclude unsupported retrieval claims and keep the prompt bounded.
    result=[]
    budget=1500
    for row in prior:
        q=str(row["question"] or "")[:300]
        a=str(row["answer"] or "")
        if UNVERIFIED_RESEARCH.search(a):a="[Earlier unverified retrieval claim omitted.]"
        a=normalize_core_name(a)[:650]
        if budget<=0:break
        q=q[:min(300,budget)]
        a=a[:max(0,budget-len(q))]
        result.append({"question":q,"answer":a})
        budget-=len(q)+len(a)
    return list(reversed(result))

def infrastructure_question(question):
    q=re.sub(r"^\s*(?:gunner[,:]\s*|please\s+)","",question.strip(),flags=re.I)
    q=re.sub(r"[^a-z0-9 ]+"," ",q.lower())
    q=" ".join(q.split())
    return bool(re.fullmatch(r"(?:how (?:are|is) (?:your|the|gunner s) (?:systems?|infrastructure|core intelligence engine) (?:operating|running|doing|performing)|how (?:are|is) (?:your|the|gunner s) (?:systems?|infrastructure)|(?:check|show|report|tell me about|give me) (?:me )?(?:your|the|gunner s) (?:system health|system status|infrastructure status|operational status|server resources)|(?:what is|what s) (?:your|the|gunner s) (?:system health|system status|infrastructure status|operational status))",q))

def terminology_answer(question,prior):
    q=" ".join(re.sub(r"[^a-z0-9 ]+"," ",question.lower()).split())
    if q in ("what is your core intelligence engine","what is the core intelligence engine"):
        return "Director, the Core Intelligence Engine is my local language model and inference runtime. It is distinct from my memory, database and infrastructure monitoring services."
    if not re.search(r"\b(?:core|court|count|counting) intelligence\b",q):return None
    correction=bool(re.search(r"\b(?:do you mean|did you mean|you mean|you meant|which|or|not|correct)\b",q))
    previous=str(prior[0]["answer"] or "") if prior else ""
    contrasted=bool(re.search(r"\bcore intelligence\b",q) and re.search(r"\b(?:court|count|counting) intelligence\b",q))
    if correction and (contrasted or CORE_TYPO.search(previous)):
        return "Director, I meant Core Intelligence Engine. If I previously called it court or count intelligence, that was a terminology error, not a separate capability."
    return None

def grounded_health():
    try:
        data=infrastructure_status()
        if data.get("state")=="stale":
            return "Director, my infrastructure report is stale (captured "+str(data.get("captured_at","unknown"))+"). I cannot verify current system health.",data
        checks=data.get("core_readiness",{})
        services=data.get("services",{})
        if not isinstance(checks,dict) or not isinstance(services,dict) or not checks or not services:
            raise ValueError("Incomplete infrastructure evidence")
        lines=["Director, my latest server-reported infrastructure status is "+str(data.get("state","unknown")).replace("_"," ")+".",
               "Report captured: "+str(data.get("captured_at","unknown"))+".",
               "Core Intelligence Engine: "+str(services.get("ollama",{}).get("state","unknown"))+"; language model "+str(checks.get("language_model","unknown"))+".",
               "Database: "+str(checks.get("database","unknown"))+".",
               "Owner gateway: "+str(checks.get("owner_gateway","unknown"))+"."]
        available=data.get("memory",{}).get("MemAvailable_kib")
        free=data.get("disk",{}).get("free")
        if type(available) is int and available>=0:lines.append("Available host RAM: %.2f GiB."%(available/1048576))
        if type(free) is int and free>=0:lines.append("Available disk: %.2f GiB."%(free/1073741824))
        cpu=data.get("resource_stats",{}).get("gunner",{}).get("cpu")
        if isinstance(cpu,str):lines.append("Gunner container CPU at sample: "+cpu+".")
        backup=data.get("latest_database_backup") or {}
        lines.append("Latest SQLite backup integrity: "+str(backup.get("integrity","not reported"))+".")
        issues=data.get("issues")
        if isinstance(issues,list):lines.append("Detected issues: "+(", ".join(map(str,issues)) if issues else "None reported by configured checks")+".")
        lines.append("These are sampled readiness checks, not proof that every capability, memory record or authenticated integration is working.")
        return "\n".join(lines),data
    except (OSError,ValueError,TypeError,KeyError,AttributeError):
        return "Director, my infrastructure report is unavailable. I cannot confirm current operational health.",None
'''

def patch(source):
    if not re.search(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3[cd]-browser-policy1-corp1-admin1"$',source,re.M):
        raise ValueError("Expected installed administration runtime")
    def replace(old,new):
        nonlocal source
        if source.count(old)!=1:raise ValueError("Unexpected runtime structure: "+old[:90])
        source=source.replace(old,new,1)
    replace("def library_command(question):",HELPERS+"\ndef library_command(question):")
    replace("    return re.sub(r\"\\s*\\d+\\s*$\",\"\",text)","    return normalize_core_name(re.sub(r\"\\s*\\d+\\s*$\",\"\",text))")
    replace("ORDER BY created DESC LIMIT 2\",(job[\"owner\"],)).fetchall()","ORDER BY created DESC,id DESC LIMIT 4\",(job[\"owner\"],)).fetchall()")
    replace('            guard()\n            memories=self.learning.context(job["owner"],job["question"])','            deterministic_health=job["mode"]=="chat" and infrastructure_question(job["question"])\n            deterministic_correction=job["mode"]=="chat" and terminology_answer(job["question"],prior) is not None\n            if deterministic_health or deterministic_correction:memories=[]\n            else:\n                guard()\n                memories=self.learning.context(job["owner"],job["question"])')
    replace('                    memory_guard()\n                    mode=body.get("mode")','                    if not (body.get("mode") in (None,"chat") and infrastructure_question(question)):memory_guard()\n                    mode=body.get("mode")')
    replace('            if factual is not None:', '''            correction=terminology_answer(job["question"],prior) if job["mode"]=="chat" else None
            if job["mode"]=="chat" and not web_command and library is None and infrastructure_question(job["question"]):
                answer,health=grounded_health()
                if health is not None:
                    with closing(self.connect()) as db,db:
                        db.execute("UPDATE jobs SET snapshot=? WHERE owner=? AND id=?",(json.dumps({"infrastructure_report":health}),job["owner"],job["id"]))
            elif correction is not None and not web_command and library is None:
                answer=correction
            elif factual is not None:''')
    replace('This is ordinary conversation. For long numbered lists,','This is ordinary conversation, not an operational briefing: do not introduce quotas unless requested. Official BLACKCELL term: Core Intelligence Engine; court/count intelligence engine are not alternate capabilities. Treat follow-up questions as references to the preceding paired dialogue; if you made an error acknowledge and correct it directly. Do not invent definitions to justify a typo. For long numbered lists,')
    replace('If asked for live statistics direct the owner to Executive Briefing.','For VOSTEK live statistics direct the owner to Executive Briefing; system health is reported only through the server infrastructure route.')
    replace('"prior_questions":[x["question"][:250] for x in reversed(prior)],"prior_answers":[(x["answer"] or "")[:250] for x in reversed(prior) if not UNVERIFIED_RESEARCH.search(x["answer"] or "")]','"prior_dialogue":recent_dialogue(prior)')
    replace('                if isinstance(answer,str) and UNVERIFIED_RESEARCH.search(answer):','                answer=normalize_core_name(answer)\n                if isinstance(answer,str) and UNVERIFIED_RESEARCH.search(answer):')
    source=re.sub(r'^ACCESS_POLICY_VERSION="gunner-access-v2\.3([cd])-browser-policy1-corp1-admin1"$',r'ACCESS_POLICY_VERSION="gunner-access-v2.3\1-browser-policy1-corp1-admin1-context1"',source,flags=re.M)
    ast.parse(source)
    return source

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("source",type=Path)
    p.add_argument("destination",type=Path)
    args=p.parse_args()
    args.destination.write_text(patch(args.source.read_text()))

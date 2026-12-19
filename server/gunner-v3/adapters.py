"""Optional, bounded adapters. No LLM endpoint, no automatic calls."""
import json
import sys
import time
from pathlib import Path
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

# Reuse the existing repository's security-reviewed URL and DNS policy.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "gunner-local"))
from web_research import validate_url

def validate_source(url):
    parts, host = validate_url(url)
    # Restrict approved URLs to exact, credential-free resources.
    if parts.query or parts.fragment:
        raise ValueError("Query strings and fragments are not allowed")
    return parts, host

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise ValueError("Redirect blocked")

class Gateway:
    """Manual, owner-authenticated request to the existing local gateway only."""
    URL="http://127.0.0.1:8789/gunner-local/v1"
    def __init__(self, token, transport=None):
        if not token or any(c.isspace() for c in token) or len(token)>4096: raise ValueError("A verified owner session token is required")
        self.token=token
        self.transport=transport or self.post
    def post(self, body):
        request=Request(self.URL,data=json.dumps(body).encode(),headers={"Content-Type":"application/json","Authorization":"Bearer "+self.token},method="POST")
        opener=build_opener(ProxyHandler({}),NoRedirect())
        with opener.open(request,timeout=15) as response:
            raw=response.read(1048577)
            if len(raw)>1048576: raise ValueError("Gateway response limit exceeded")
            result=json.loads(raw)
        if not isinstance(result,dict) or result.get("ok") is not True: raise ValueError("Gateway rejected request")
        return result
    def job(self, question, timeout=180, delay=2):
        if len(question)>1000: raise ValueError("Gateway question too long")
        # Existing gateway owns permissions, resource guard, queue and model selection.
        result=self.transport({"action":"start","mode":"chat","question":question,"remember":False})
        job=result["job"]; identifier=job["id"]
        deadline=time.monotonic()+timeout
        while job.get("state") in ("queued","running") and time.monotonic()<deadline:
            time.sleep(delay)
            job=self.transport({"action":"status","id":identifier})["job"]
            if job.get("id")!=identifier: raise ValueError("Gateway returned wrong job")
        return job

    def draft(self, question, timeout=180, delay=2):
        job=self.job("Draft a conversational answer (no external tools or system actions): "+question,timeout,delay)
        identifier=job["id"]
        if job.get("state")!="completed" or not isinstance(job.get("answer"),str) or not job["answer"].strip():
            return {"state":"unavailable_or_pending","job_id":identifier}
        return {"state":"unverified","job_id":identifier,"answer":job["answer"][:12000]}

    def browse(self, url):
        validate_source(url)
        job=self.job("Read "+url)
        if job.get("state")!="completed": raise ValueError("Research unavailable or pending")
        snapshot=json.loads(job["snapshot"])
        research=snapshot["public_research"]
        if research["operation"]!="internet.browse": raise ValueError("Unverified research operation")
        sources=research["sources"]
        if len(sources)!=1 or sources[0].get("requested_url")!=url or sources[0].get("url")!=url:
            raise ValueError("Source mismatch or redirect")
        excerpt=sources[0]["excerpt"]
        if not isinstance(excerpt,str) or not excerpt.strip(): raise ValueError("No excerpt")
        return json.dumps({"gateway_job":job["id"],"source":url,"captured_at":research["captured_at"],"excerpt":excerpt[:1600]},ensure_ascii=False)

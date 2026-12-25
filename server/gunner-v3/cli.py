"""Private candidate operator CLI. No service, listener, cron job or installation."""
import argparse
import getpass
import json
import os
import sys
from core import Store, reason, decision
from adapters import Gateway

def main():
    os.umask(0o077)
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data",required=True,help="Separate private candidate directory")
    p.add_argument("command",choices=["status","reason","propose","review","records","schedule","approve-job","recover-job","jobs","run-due","evidence","decision","backup"])
    p.add_argument("--input",help="JSON file (private); default stdin for commands requiring input")
    p.add_argument("--allow-network",action="store_true")
    p.add_argument("--live-model",action="store_true")
    a=p.parse_args()
    if a.allow_network and a.command!="run-due" or a.live_model and a.command!="reason":
        p.error("Opt-in flags are restricted to their corresponding commands")
    s=Store(a.data)
    if a.command=="status": result={"candidate":"GUNNER V3","audit_chain_valid":s.verify_audit(),"production_model_changed":False,"server_verification":"not performed"}
    elif a.command=="records": result=s.records()
    elif a.command=="jobs": result=s.jobs()
    elif a.command=="run-due":
        if not a.allow_network: p.error("Explicit --allow-network required to retrieve approved public sources")
        result=s.run_due(Gateway(getpass.getpass("Existing Level 7 session token (not saved): ")).browse)
    else:
        if a.input:
            with open(a.input,encoding="utf8") as f: raw=f.read(65537)
        else: raw=sys.stdin.read(65537)
        if len(raw)>65536: p.error("Input too large")
        v=json.loads(raw)
        if a.command=="reason":
            if a.live_model and v.get("mode")!="draft": p.error("Live model only supports explicit draft mode")
            m=Gateway(getpass.getpass("Existing Level 7 session token (not saved): ")).draft if a.live_model else None
            result=reason(s,v,m)
        elif a.command=="propose": result={"id":s.propose(v["kind"],v["body"],v["source"])}
        elif a.command=="review": result=s.review(v["id"],v["decision"])
        elif a.command=="schedule": result={"id":s.schedule(v["question"],v["urls"],v["due"])}
        elif a.command=="approve-job": result=s.approve_job(v["id"])
        elif a.command=="recover-job": result=s.recover_job(v["id"])
        elif a.command=="evidence": result=s.evidence(v["ids"])
        elif a.command=="decision": result=decision(s,v["criteria"],v["options"])
        elif a.command=="backup": result=s.backup(v["name"])
    print(json.dumps(result,ensure_ascii=False,indent=2))

if __name__=="__main__":
    try: main()
    except Exception as exc:
        print("Candidate operation failed: "+type(exc).__name__,file=sys.stderr)
        sys.exit(1)

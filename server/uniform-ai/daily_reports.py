"""Owner-scoped daily operational reports. UTC day boundaries; no invented scan counts."""
import json
import sqlite3
import time
from contextlib import closing
from datetime import datetime, timezone, timedelta, date

METRICS = {"comparisons":("Garment crop comparisons",5,100),
           "reference_reviews":("Reference submissions",3,50),
           "validations":("Validation runs",1,10),
           "inventory_jobs":("Completed inventory audits",1,10)}
VERSION = "daily-report-v1"

class DailyReports:
    def __init__(self,path):
        self.path=path
        with closing(self.connect()) as db, db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS daily_report_owners(owner TEXT PRIMARY KEY, first_day TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS daily_report_events(seq INTEGER PRIMARY KEY,owner TEXT NOT NULL,kind TEXT NOT NULL,day TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS daily_report_events_idx ON daily_report_events(owner,day,kind);
            CREATE TABLE IF NOT EXISTS daily_reports(owner TEXT NOT NULL,day TEXT NOT NULL,quota TEXT NOT NULL,final TEXT,PRIMARY KEY(owner,day));
            """)
    def connect(self):
        return sqlite3.connect(self.path,timeout=10)
    def today(self):
        return datetime.now(timezone.utc).date().isoformat()
    def enroll(self,db,owner,day):
        db.execute("INSERT OR IGNORE INTO daily_report_owners VALUES(?,?)",(owner,day))
    def event(self,owner,kind):
        if kind not in METRICS or kind=="inventory_jobs":
            raise ValueError("Unknown report metric")
        day=self.today()
        with closing(self.connect()) as db, db:
            self.enroll(db,owner,day)
            db.execute("INSERT INTO daily_report_events(owner,kind,day) VALUES(?,?,?)",(owner,kind,day))
    def counts(self,db,owner,day):
        counts={k:0 for k in METRICS}
        for kind,n in db.execute("SELECT kind,count(*) FROM daily_report_events WHERE owner=? AND day=? GROUP BY kind",(owner,day)):
            if kind in counts: counts[kind]=n
        counts["inventory_jobs"]=db.execute("SELECT count(DISTINCT id) FROM archive_job_events WHERE owner=? AND state='completed' AND substr(at,1,10)=?",(owner,day)).fetchone()[0]
        return counts
    def quota(self,db,owner,day,first):
        previous=date.fromisoformat(day)
        history=[self.counts(db,owner,d.isoformat()) for i in range(1,8) if (d:=previous-timedelta(days=i)).isoformat()>=first]
        return {k:max(base,min(cap,round(sum(x[k] for x in history)/len(history)*1.1))) if history else base for k,(_,base,cap) in METRICS.items()}
    def report(self,db,owner,day,first,final=False):
        row=db.execute("SELECT quota,final FROM daily_reports WHERE owner=? AND day=?",(owner,day)).fetchone()
        if row and row[1]: return json.loads(row[1])
        quotas=json.loads(row[0]) if row else self.quota(db,owner,day,first)
        if not row: db.execute("INSERT INTO daily_reports(owner,day,quota) VALUES(?,?,?)",(owner,day,json.dumps(quotas)))
        counts=self.counts(db,owner,day)
        metrics=[dict(key=k,label=label,completed=counts[k],target=quotas[k]) for k,(label,_,_) in METRICS.items()]
        reached=sum(m["completed"]>=m["target"] for m in metrics)
        missing=[m["label"] for m in metrics if m["completed"]<m["target"]]
        assessment=f"{reached} of {len(metrics)} operational targets reached. "
        assessment+=("No recorded operations in the monitored categories." if not any(counts.values()) else "Recorded operations are summarized below; counts do not establish recognition accuracy.")
        recommendations=["Review outstanding targets: "+", ".join(missing)+"."] if missing else ["Maintain quality review before expanding daily targets."]
        recommendations.append("Use independently verified garment references and validation before accepting classifications.")
        quote=("Evidence before conclusions." if missing else "Consistent verification builds a dependable archive.")
        result=dict(version=VERSION,day=day,timezone="UTC",state="final" if final else "live",trackingStarted=first,assessmentMethod="Deterministic rules using recorded server activity; not a generative language model.",metrics=metrics,assessment=assessment,recommendations=recommendations,dailyQuote=quote,limitations=["Comparisons count successful crop comparison requests, not unique photographs or confirmed identifications.","Reference submissions and validation runs count successful operations, not distinct references or accuracy.","Inventory audits check catalog metadata, not photo or video contents.","Photo/video scan totals and verified classification totals are not instrumented.","The first tracking day may be partial; service downtime can limit recorded activity."])
        if final: db.execute("UPDATE daily_reports SET final=? WHERE owner=? AND day=?",(json.dumps(result),owner,day))
        return result
    def advance(self,db,owner,today):
        self.enroll(db,owner,today)
        first=db.execute("SELECT first_day FROM daily_report_owners WHERE owner=?",(owner,)).fetchone()[0]
        last=db.execute("SELECT max(day) FROM daily_reports WHERE owner=? AND final IS NOT NULL",(owner,)).fetchone()[0]
        d=date.fromisoformat(last)+timedelta(days=1) if last else date.fromisoformat(first)
        while d.isoformat()<today:
            self.report(db,owner,d.isoformat(),first,True)
            d+=timedelta(days=1)
        return self.report(db,owner,today,first)
    def list(self,owner):
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            current=self.advance(db,owner,self.today())
            rows=db.execute("SELECT final FROM daily_reports WHERE owner=? AND final IS NOT NULL ORDER BY day DESC LIMIT 366",(owner,))
            return {"today":current,"history":[json.loads(r[0]) for r in rows]}
    def tick(self):
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            for (owner,) in db.execute("SELECT owner FROM daily_report_owners").fetchall():
                self.advance(db,owner,self.today())
    def work(self):
        while True:
            try: self.tick()
            except sqlite3.Error: pass
            time.sleep(60)

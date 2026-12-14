import tempfile
import unittest
import uuid
from engine import Store
from service import dispatch

class ArchiveJobTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store=Store(self.tmp.name)
        self.jobs=self.store.archive_jobs
        self.job=str(uuid.uuid4())
        self.items=[["a"*64,12],["a"*64,12],["a"*64,13],["",0],["b"*64,4]]
    def submit(self,owner="owner-a",job=None,items=None):
        return dispatch(self.store,owner,{"action":"archive_job_submit","id":job or self.job,"items":self.items if items is None else items})["job"]
    def test_inventory_persistence_isolation_and_idempotency(self):
        self.assertEqual(self.submit()["state"],"queued")
        self.assertEqual(self.submit()["id"],self.job)
        self.assertEqual(len(self.jobs.list("owner-a")),1)
        self.assertEqual(self.jobs.list("owner-b"),[])
        self.assertTrue(self.jobs.run_one())
        self.assertFalse(self.jobs.run_one())
        row=Store(self.tmp.name).archive_jobs.list("owner-a")[0]
        self.assertEqual((row["state"],row["processed"]),("completed",5))
        self.assertEqual(row["result"],{"recordedBytes":"41","uniqueRecordedHashes":2,"repeatedRecordedHashes":2,"conflictingRecordedSizes":1,"missingRecordedHashes":1,"zeroRecordedSizes":1,"contentVerified":False,"originalsChanged":False})
        self.assertEqual(self.submit()["state"],"completed")
        with self.assertRaises(ValueError): self.submit(items=[["",1]])
    def test_validation_and_queue_bound(self):
        for items in ([],[["bad",1]],[["",True]],[["",-1]],[[None,0]],[["",1]]*5001):
            with self.assertRaises(ValueError): self.submit(items=items)
        for _ in range(3): self.submit(job=str(uuid.uuid4()))
        with self.assertRaises(ValueError): self.submit(job=str(uuid.uuid4()))
    def test_restart_recovery_keeps_history(self):
        self.submit()
        with self.jobs.connect() as db:
            db.execute("UPDATE archive_jobs SET state='running',processed=2")
        self.jobs.recover()
        self.assertEqual(self.jobs.list("owner-a")[0]["state"],"queued")
        self.assertTrue(self.jobs.run_one())
        with self.jobs.connect() as db:
            self.assertEqual([x[0] for x in db.execute("SELECT state FROM archive_job_events ORDER BY seq")],["queued","recovered","running","completed"])
    def test_status_and_dispatch_owner_scope(self):
        self.submit()
        self.assertTrue(dispatch(self.store,"owner-a",{"action":"status"})["archiveInventoryJobs"])
        self.assertEqual(dispatch(self.store,"owner-b",{"action":"archive_job_list"})["jobs"],[])

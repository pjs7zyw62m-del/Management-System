import tempfile
import unittest
from pathlib import Path
from policy import digest
from assisted_annotation import mask_proposal, review_mask, teacher_proposal, freeze_plan
from acquisition import screen, gap_plan
from registry import Registry
from governor import resource_gate, stability_gate

class ExpansionTests(unittest.TestCase):
    def test_mask_review_and_teacher_provenance(self):
        h=digest(b"crop")
        a=digest(b"assistant")
        p=mask_proposal(h,4,4,[4,8,4],"assistant-v1",a)
        self.assertFalse(p["approved"])
        self.assertFalse(p["trainingEligible"])
        flags=dict(uniform_only=True,no_personal_identifiers=True,rights_reviewed=True,approved=True)
        r=review_mask(p,[3,8,5],"owner",**flags)
        self.assertTrue(r["approved"])
        self.assertFalse(r["trainingEligible"])
        with self.assertRaises(ValueError):
            review_mask({**p,"runs":[3,8,5]},[3,8,5],"owner",**flags)
        with self.assertRaises(ValueError):
            mask_proposal(h,4,4,[1,2],"assistant-v1",a)
        with self.assertRaises(ValueError):
            teacher_proposal(h,a,{"rank":"example"})
        self.assertFalse(teacher_proposal(h,a,{"fabric":"cotton"})["verified"])
        self.assertFalse(freeze_plan(pretrained_backbone_verified=False,phase="heads")["freezeBackbone"])

    def test_duplicate_screen_and_category_balance(self):
        a={"sha256":digest(b"a"),"dhash":"0000000000000000"}
        b={"sha256":digest(b"b"),"dhash":"0000000000000001"}
        self.assertEqual(screen(a,[a])["status"],"exact_duplicate")
        result=screen(a,[b])
        self.assertEqual(result["status"],"duplicate_review")
        self.assertFalse(result["delete"])
        r={**a,"category":"Fire & Rescue","approved":True,"rightsReviewed":True,"split":"train"}
        p=gap_plan([r,r,{**r,"split":"test"}],{"Fire & Rescue":3,"EMS":3})
        self.assertEqual(p[0]["category"],"EMS")
        self.assertEqual(p[1]["approvedTraining"],1)

    def test_registry_lineage_and_tamper_detection(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            file=root/"sample.pth"
            file.write_bytes(b"synthetic artifact, never loaded")
            h=digest(b"metadata")
            m={"datasetId":h,"architecture":"sample","codeCommit":"a"*40,
               "dependenciesSha256":h,"config":{"epochs":1},"benchmarkId":h,"reportSha256":h}
            reg=Registry(root/"private")
            a=reg.register(file,m)
            self.assertEqual(reg.get(a["candidateId"]),a)
            self.assertEqual(reg.register(file,m),a)
            self.assertFalse(a["autoDeploy"])
            with self.assertRaises(Exception):
                with reg.db() as c:
                    c.execute("DELETE FROM candidates")
            (reg.artifacts/a["artifactSha256"]).write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError,"integrity"):
                reg.get(a["candidateId"])

    def test_resource_and_replay_gates(self):
        s={"cpuPercent":20,"availableRamMiB":8192,"freeDiskMiB":20000,
           "websiteHealthy":True,"backupHealthy":True}
        self.assertTrue(resource_gate(s)["allowNewJob"])
        self.assertFalse(resource_gate(s)["enforced"])
        self.assertFalse(resource_gate({**s,"cpuPercent":90})["allowNewJob"])
        self.assertFalse(resource_gate(s,job_running=True)["allowNewJob"])
        samples=[{"time":i*900,"rssMiB":500,"latencyMs":10,"healthy":True} for i in range(193)]
        self.assertTrue(stability_gate(samples)["eligibleForOwnerReview"])
        self.assertFalse(stability_gate([samples[0],samples[-1]])["eligibleForOwnerReview"])
        samples[-1]["rssMiB"]=900
        self.assertFalse(stability_gate(samples)["eligibleForOwnerReview"])

if __name__=="__main__":
    unittest.main()

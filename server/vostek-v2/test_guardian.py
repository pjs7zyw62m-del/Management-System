import copy
import unittest
from policy import digest
from guardian import _index, benchmark_identity, compare_benchmark, context_note, review_priority

class GuardianTests(unittest.TestCase):
    def setUp(self):
        self.rows=[]
        for i in range(200):
            labels={"country":"US" if i<100 else "CA","category":"Fire & Rescue",
                    "branch":"Municipal Fire","style":"Turnout","era":"Modern","pattern":"Plain"}
            self.rows.append({"caseId":digest(str(i).encode()),"group":str(i),
                              "expected":labels,"prediction":dict(labels)})
        self.identity=benchmark_identity(_index(self.rows))

    def test_same_cases_and_no_auto_promotion(self):
        r=compare_benchmark(self.rows,list(reversed(self.rows)),self.identity)
        self.assertEqual(r["status"],"eligible_for_owner_review")
        self.assertEqual(r["resolutionPercentagePoints"],.5)
        self.assertFalse(r["autoDeploy"])
        self.assertFalse(r["productionChanged"])

    def test_regression_and_abstention(self):
        candidate=copy.deepcopy(self.rows)
        candidate[0]["prediction"]=None
        r=compare_benchmark(self.rows,candidate,self.identity)
        self.assertEqual(r["status"],"keep_existing_model")
        self.assertEqual(r["metrics"]["fullLabel"]["deltaPercentagePoints"],-.5)
        self.assertTrue(r["regressedStrata"])

    def test_aggregate_improvement_cannot_hide_stratum_regression(self):
        baseline=copy.deepcopy(self.rows)
        baseline[150]["prediction"]=None
        baseline[151]["prediction"]=None
        candidate=copy.deepcopy(self.rows)
        candidate[0]["prediction"]=None
        r=compare_benchmark(baseline,candidate,self.identity)
        self.assertGreater(r["metrics"]["fullLabel"]["deltaPercentagePoints"],0)
        self.assertEqual(r["status"],"keep_existing_model")

    def test_changed_truth_or_cases_rejected(self):
        candidate=copy.deepcopy(self.rows)
        candidate[0]["expected"]["style"]="Different"
        with self.assertRaisesRegex(ValueError,"changed"):
            compare_benchmark(self.rows,candidate,self.identity)

    def test_context_and_uncertainty_are_not_verification(self):
        r=review_priority({"verified":False,"conflict":True,"status":"needs_review"})
        self.assertEqual(r["priority"],"high")
        self.assertFalse(r["trainingApproved"])
        note=context_note({"category":"Fire & Rescue"},"Archive caption, context only")
        self.assertFalse(note["confidenceAdjusted"])
        self.assertFalse(note["verified"])

if __name__=="__main__":
    unittest.main()

import json
import tempfile
import unittest
from pathlib import Path
from calculation_router import route_calculation
from runtime import Jobs
from test_runtime import FakeMemory

PROBLEM="BLACKCELL invests $1,000,000 at an annual interest rate of 7.5%, compounded monthly for 15 years, with no additional deposits or withdrawals. Calculate the final balance and total interest earned."

class CalculationRouterTests(unittest.TestCase):
    def test_exact_financial_problem(self):
        answer,receipt=route_calculation(PROBLEM)
        self.assertEqual(receipt["balance"],"$3,069,451.73")
        self.assertEqual(receipt["interest"],"$2,069,451.73")
        self.assertEqual(receipt["frequency"],12)
        self.assertIn("Final balance: $3,069,451.73",answer)

    def test_verification_from_owner_question_not_model_answer(self):
        prior=[{"question":"What is 23456 times 213?","answer":"49987168"}]
        for query in ("Are you sure?","Recalculate your previous answer.","Please verify that.","Double-check 23456 * 213"):
            answer,receipt=route_calculation(query,prior)
            self.assertEqual(receipt["numerator"],"4996128",query)
            self.assertIn("4,996,128",answer)
        self.assertEqual(route_calculation("Are you sure?",[{"question":"Are you sure?"},*prior])[1]["numerator"],"4996128")
        self.assertIsNone(route_calculation("Are you sure?",[{"question":"Tell me about uniforms"},*prior]))

    def test_unsupported_financial_assumptions(self):
        for q in (PROBLEM.replace("with no additional deposits or withdrawals","with monthly contributions of $500"),PROBLEM.replace("15 years","0 years"),PROBLEM.replace("15 years","999 years")):
            self.assertIn("error",route_calculation(q)[1])
        self.assertIsNone(route_calculation("How are your systems operating?"))
        self.assertIsNone(route_calculation("Recall memory: Uniform Dominion"))

    def test_chat_route_and_owner_isolation(self):
        with tempfile.TemporaryDirectory() as tmp:
            j=Jobs(Path(tmp)/"jobs.db")
            def no_model(*args,**kwargs):self.fail("Verified mathematics invoked inference")
            for q in (PROBLEM,"Are you sure?","Verify 23456 * 213","Recalculate your previous answer"):
                job=j.start("owner",q,{},False,"chat")
                self.assertTrue(j.run_one(FakeMemory(),no_model,lambda:None))
                row=j.get("owner",job["id"])
                self.assertEqual(row["state"],"completed")
                receipt=json.loads(row["snapshot"])["calculation"]
                self.assertNotIn("error",receipt)
                if q==PROBLEM or q=="Are you sure?":self.assertEqual(receipt["balance"],"$3,069,451.73")
                else:self.assertEqual(receipt["numerator"],"4996128")
            job=j.start("other","Recalculate your previous answer",{},False,"chat")
            j.run_one(FakeMemory(),no_model,lambda:None)
            self.assertIn("No supported previous calculation",j.get("other",job["id"])["snapshot"])

if __name__=="__main__":unittest.main()

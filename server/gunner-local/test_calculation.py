import json
import tempfile
import unittest
from pathlib import Path
from calculation_engine import calculate
from runtime import Jobs
from test_runtime import FakeMemory

class CalculationTests(unittest.TestCase):
    def assertValue(self,query,n,d=1):
        answer,receipt=calculate(query)
        self.assertEqual(receipt["numerator"],str(n),answer)
        self.assertEqual(receipt["denominator"],str(d),answer)
    def test_reported_multiplication(self):
        for q in ("23456 * 213","What is 23,456 times 213?","Multiply 23456 by 213","Recalculate the multiplication of 23456 by 213"):
            self.assertValue(q,4996128)
    def test_exact_arithmetic(self):
        for q,n,d in (("0.1 + 0.2",3,10),("1 / 3",1,3),("(2+3)*4",20,1),("2^10",1024,1),("12.5% of 80",10,1),("100 decreased by 20%",80,1),("subtract 2 from 10",8,1)):
            self.assertValue(q,n,d)
    def test_equations_statistics_and_units(self):
        for q,n,d in (("Solve 2x + 3 = 7",2,1),("Solve 3x - 1 = 1",2,3),("mean of 1, 2, 6",3,1),("median of 1, 2, 6, 9",4,1),("sqrt(81)",9,1),("convert 2 km to m",2000,1),("convert 1 in to cm",127,50)):
            self.assertValue(q,n,d)
    def test_rejects_invalid_and_oversized_calculations(self):
        for q in ("calculate 1/0","calculate 2**999999","calculate __import__('os').system('id')","solve x^2 = 9","calculate 9 // 2"):
            result=calculate(q)
            self.assertIsNotNone(result,q)
            self.assertIn("error",result[1],q)
        self.assertIsNone(calculate("How are your systems operating?"))
        self.assertIsNone(calculate("Recall memory: Uniform Dominion"))
    def test_math_chat_persists_verified_receipt_without_inference(self):
        with tempfile.TemporaryDirectory() as tmp:
            j=Jobs(Path(tmp)/"jobs.db")
            job=j.start("owner","What is 23456 times 213?",{},False,"chat")
            def no_model(*a,**k):self.fail("Calculation invoked language model")
            self.assertTrue(j.run_one(FakeMemory(),no_model,lambda:None))
            row=j.get("owner",job["id"])
            self.assertEqual(row["state"],"completed")
            self.assertIn("4,996,128",row["answer"])
            self.assertEqual(json.loads(row["snapshot"])["calculation"]["numerator"],"4996128")
            with self.assertRaises(ValueError):j.get("other",job["id"])
if __name__=="__main__":unittest.main()

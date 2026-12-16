import base64
import unittest
from unittest.mock import patch
from service import dispatch

class FakeStore:
    def model(self,owner):
        if owner!="owner":raise ValueError("Unknown owner")
        return {"trainedAt":"2026-12-16T00:00:00Z"}

class CandidateDispatchTests(unittest.TestCase):
    def test_separate_consent_and_review(self):
        crop=base64.b64encode(bytes(96*96*3)).decode()
        body={"action":"compare_auto_candidates","crops":[crop],"nonExplicit":True,"automaticCropConsent":True}
        with patch("service.predict",return_value={"reviewOnly":True,"supported":False,"mode":"reference_similarity"}):
            out=dispatch(FakeStore(),"owner",body)
            self.assertTrue(out["automatic"])
            self.assertTrue(out["reviewRequired"])
            self.assertEqual(len(out["predictions"]),1)
            for invalid in ({**body,"automaticCropConsent":False},{**body,"crops":[crop]*5},{**body,"uniformOnly":True}):
                with self.assertRaises(ValueError):dispatch(FakeStore(),"owner",invalid)
            with self.assertRaises(ValueError):dispatch(FakeStore(),"other",body)
if __name__=="__main__":unittest.main()

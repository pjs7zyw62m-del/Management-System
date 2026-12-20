import base64
import io
import unittest
from PIL import Image
from uniform_auto_detect import detect,torso_candidates,MODEL_PATH
from runtime import AccessGateway
from pathlib import Path
import tempfile

class AutoDetectTests(unittest.TestCase):
    def test_bounded_independent_regions(self):
        r=torso_candidates([(10,10,80,200,.9),(110,10,80,200,.8),(210,10,80,200,.7),(310,10,80,200,.6),(410,10,80,200,.5)],640,640)
        self.assertEqual(len(r),4)
        self.assertEqual(r[0]["y"],70/640)
        self.assertTrue(all(0<=v["x"]<v["x"]+v["w"]<=1 and 0<=v["y"]<v["y"]+v["h"]<=1 for v in r))
    def test_reject_invalid_preview(self):
        for payload in ("", "bad",base64.b64encode(b"not an image").decode()):
            with self.assertRaises(ValueError):detect(payload)
    def test_real_model_blank_image(self):
        buf=io.BytesIO();Image.new("RGB",(320,320),(114,114,114)).save(buf,format="JPEG")
        result=detect(base64.b64encode(buf.getvalue()).decode())
        self.assertTrue(result["reviewRequired"])
        self.assertEqual(result["regions"],[])
    def test_policy(self):
        with tempfile.TemporaryDirectory() as d:
            g=AccessGateway(Path(d)/"access.db")
            g.set_policy("owner","vostek.uniform.detect",False)
            with self.assertRaises(ValueError):g.invoke("owner","vostek.uniform.detect",lambda:self.fail("Disabled detector invoked"))
if __name__=="__main__":unittest.main()

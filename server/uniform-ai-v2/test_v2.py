import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from PIL import Image
import torch
from dataset import load_records, crop_visible
from model import VostekNet

class V2Tests(unittest.TestCase):
    def test_original_identity_and_split(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp); (root/"images").mkdir(); (root/"annotations").mkdir()
            p=root/"images"/"tmp.png"; Image.new("RGB",(64,64)).save(p)
            h=hashlib.sha256(p.read_bytes()).hexdigest();p.rename(root/"images"/(h+".png"))
            data={"schema":"blackcell.uniform.ensemble.v2","originalHash":h,"width":64,"height":64,"split":"train","license":"test","annotations":[{"box":[.1,.1,.8,.9],"visibility":"full","attributes":{"country":"US","category":"Military"}}]}
            (root/"annotations"/"one.ensemble.json").write_text(json.dumps(data))
            self.assertEqual(len(load_records(root)),1)
            data["split"]="holdout"
            (root/"annotations"/"two.ensemble.json").write_text(json.dumps(data))
            with self.assertRaisesRegex(ValueError,"Duplicate original"):load_records(root)

    def test_torso_crop_clips_and_keeps_labels(self):
        image=Image.new("RGB",(128,128))
        boxes=torch.tensor([[10.,35.,45.,100.],[55.,40.,90.,110.],[20.,105.,50.,125.]])
        _,b,y,a=crop_visible(image,boxes,torch.tensor([1,2,3]),torch.tensor([0,1,2]),(0,30,128,50))
        self.assertEqual(len(b),2);self.assertEqual(y.tolist(),[1,2]);self.assertEqual(a.tolist(),[0,1])
        self.assertTrue((b[:,3]<=50).all())

    def test_two_overlapping_outfits_and_embedding_gradient(self):
        torch.set_num_threads(2)
        model=VostekNet(2,2)
        model.train()
        images=[torch.rand(3,128,128)]
        targets=[{"boxes":torch.tensor([[10.,12.,95.,115.],[38.,18.,112.,105.]]),"labels":torch.tensor([1,2]),"attributes":torch.tensor([0,1])}]
        losses=model(images,targets)
        self.assertIn("attribute_loss",losses);self.assertIn("metric_loss",losses)
        loss=sum(losses.values());self.assertTrue(torch.isfinite(loss));loss.backward()
        self.assertIsNotNone(model.attr.weight.grad)
        model.eval()
        with torch.no_grad():
            result=model(images)
        self.assertEqual(len(result),1);self.assertIn("boxes",result[0])

if __name__=="__main__": unittest.main()

"""Synthetic runtime tests. No reference media, network access or trained weights."""
import unittest
try:
    import torch
    from PIL import Image
except ImportError:
    torch = None

@unittest.skipIf(torch is None, "CPU PyTorch and Pillow required for runtime test")
class MultiTaskTests(unittest.TestCase):
    def setUp(self):
        from vostek_net import VostekNet
        torch.set_num_threads(2)
        torch.manual_seed(9)
        self.model = VostekNet(3, {"style":3, "pattern":4, "era":2})
        self.x=torch.rand(2,3,128,128)

    def test_four_heads_and_training_step(self):
        from vostek_net import multitask_loss
        model=self.model
        out=model(self.x)
        self.assertEqual(tuple(out["service"].shape),(2,3))
        self.assertEqual(tuple(out["fabric"].shape),(2,1,128,128))
        self.assertEqual(tuple(out["attributes"]["pattern"].shape),(2,4))
        self.assertEqual(tuple(out["embedding"].shape),(2,128))
        self.assertTrue(torch.allclose(out["embedding"].norm(dim=1),torch.ones(2),atol=1e-5))
        mask=torch.zeros_like(out["fabric"])
        mask[:,:,32:96,32:96]=1
        mask[:,:,:8,:]=-1
        targets={"service":torch.tensor([0,1]),"fabric":mask,
                 "attributes":{"style":torch.tensor([1,-1]),"pattern":torch.tensor([2,1])},
                 "pairs":torch.tensor([[0,1,0]])}
        loss,details=multitask_loss(out,targets)
        self.assertEqual(set(details),{"service","fabric","attributes","embedding"})
        self.assertTrue(bool(torch.isfinite(loss)))
        opt=torch.optim.AdamW(model.parameters(),lr=.001)
        before=model.service_head.weight.detach().clone()
        opt.zero_grad()
        loss.backward()
        opt.step()
        self.assertFalse(torch.equal(before,model.service_head.weight))

    def test_missing_and_invalid_labels(self):
        from vostek_net import multitask_loss
        out=self.model(self.x)
        with self.assertRaisesRegex(ValueError,"reviewed training target"):
            multitask_loss(out,{"service":torch.tensor([-1,-1])})
        with self.assertRaisesRegex(ValueError,"outside vocabulary"):
            multitask_loss(out,{"service":torch.tensor([0,3])})

    def test_gradcam_is_diagnostic_only_and_restores_state(self):
        from vostek_net import garment_gradcam
        self.model.train()
        before={k:v.detach().clone() for k,v in self.model.state_dict().items()}
        out=garment_gradcam(self.model,self.x[:1])
        self.assertEqual(tuple(out["heatmap"].shape),(1,1,128,128))
        self.assertTrue(bool(torch.isfinite(out["heatmap"]).all()))
        self.assertTrue(bool(((out["heatmap"]>=0)&(out["heatmap"]<=1)).all()))
        self.assertTrue(self.model.training)
        self.assertTrue(all(torch.equal(before[k],v) for k,v in self.model.state_dict().items()))
        self.assertTrue(all(p.grad is None for p in self.model.parameters()))

    def test_augmentation_preserves_mask_and_split(self):
        from augmentation import augment
        im=Image.new("RGB",(32,32),(70,90,110))
        mask=Image.new("L",(32,32),1)
        a,m,meta=augment(im,mask,seed=17,split="train")
        b,_,_=augment(im,mask,seed=17,split="train")
        self.assertEqual(a.tobytes(),b.tobytes())
        self.assertEqual(m.tobytes(),mask.tobytes())
        self.assertTrue(meta["synthetic"])
        self.assertFalse(meta["verified"])
        with self.assertRaisesRegex(ValueError,"training partition"):
            augment(im,mask,seed=17,split="test")

if __name__=="__main__":
    unittest.main()

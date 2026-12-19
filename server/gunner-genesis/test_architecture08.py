import unittest
import random
from data08 import build_fresh, fresh_pairs, old_addition, place_ids, row, trace

try:
    import torch
except ModuleNotFoundError as exc:
    if exc.name != "torch":
        raise
    torch = None

class DataTests(unittest.TestCase):
    def test_disjoint_unordered_pairs(self):
        pairs=fresh_pairs(81001,100,1000,2080)
        self.assertEqual(len({tuple(sorted(p)) for p in pairs}),2080)
        data,stretch,digest=build_fresh()
        self.assertEqual(digest,build_fresh()[2])
        for task,s in data.items():
            self.assertEqual(list(map(len,s)),[1600,240,240])
            self.assertEqual(len({q for part in s for q,_ in part}),2080)
            self.assertFalse({q for part in s for q,_ in part}&{q for q,_ in stretch[task]})
            self.assertEqual(len(stretch[task]),240)

    def test_old_addition_disjoint(self):
        s=old_addition()
        self.assertEqual(sum(map(len,s)),4230)
        self.assertEqual(len({q for part in s for q,_ in part}),4230)

    def test_place_prompt_only(self):
        self.assertEqual(place_ids("12+345=",10),[0,2,1,0,3,2,1,0,0,0])
        self.assertEqual(place_ids("9+9=",9),[0,1,0,1,0,0,0,0,0])

    def test_trace(self):
        self.assertEqual(trace(42,58),"01,01;100")
        self.assertEqual(trace(999,1),"01,01,01;1000")
        self.assertEqual(trace(12,23),"50,30;35")
        self.assertEqual(row("addition",999,1),("999+1=","1000"))

@unittest.skipIf(torch is None,"PyTorch not installed")
class TorchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from architecture08 import Candidate, CFG
        from model import Gunner
        torch.set_num_threads(1)
        if hasattr(torch.backends,"mha"):
            torch.backends.mha.set_fastpath_enabled(False)
        torch.manual_seed(81)
        cls.base=Gunner(**CFG).eval()
        cls.cls=Candidate

    def test_weight_migration_and_causality(self):
        from architecture08 import batch
        x,y,p=batch([("12+34=","46"),("12+34=","49")])
        for variant in ((),("place",),("aligned",),("place","aligned")):
            model=self.cls(variant).eval()
            missing,unexpected=model.load_state_dict(self.base.state_dict(),strict=False)
            self.assertEqual(set(missing),{"places.weight"} if "place" in variant else set())
            self.assertFalse(unexpected)
            with torch.no_grad():
                logits=model(x,p)
                self.assertTrue(torch.isfinite(logits).all())
                # Only answer's second digit differs; earlier logits must agree.
                self.assertTrue(torch.allclose(logits[0,:8],logits[1,:8],atol=1e-5,rtol=1e-5))
                if "aligned" not in variant:
                    self.assertTrue(torch.allclose(logits,self.base(x),atol=1e-5,rtol=1e-5))
            self.assertTrue((y[:,:6]==-100).all())
            self.assertTrue((p[:,7:]==0).all())

    def test_gradient_and_optimizer(self):
        from architecture08 import loss, gradients, merge_grads, importance
        a=[torch.tensor([1.,0.])]
        b=[torch.tensor([-1.,1.])]
        plain,cos=merge_grads(a,b,False)
        projected,other=merge_grads(a,b,True)
        self.assertLess(cos,0)
        self.assertEqual(cos,other)
        self.assertFalse(torch.equal(plain[0],projected[0]))
        m=self.cls(("place","aligned","carry","pcgrad","ewc"))
        params=list(m.parameters())
        rows=[("12+34=","46"),("trace 42+58=","01,01;100")]
        anchor,diag=importance(m,params,rows,random.Random(9))
        self.assertTrue(all(torch.isfinite(x).all() and (x>=0).all() for x in diag))
        self.assertTrue(all(torch.equal(x,p) for x,p in zip(anchor,params)))
        opt=torch.optim.AdamW(params,lr=.0003)
        g1=gradients(loss(m,rows),params)
        g2=gradients(loss(m,[("8>3?","1")]),params)
        merged,_=merge_grads(g1,g2,True)
        for p,g in zip(params,merged):
            p.grad=g
        opt.step()
        self.assertTrue(any(not torch.equal(x,p) for x,p in zip(anchor,params)))

if __name__=="__main__":
    unittest.main(verbosity=2)

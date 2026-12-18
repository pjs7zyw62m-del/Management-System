import tempfile
import unittest
from pathlib import Path
import numpy as np
from PIL import Image
from perception import Box, clip_box, filter_people, clothes_mask, exclude_overlap, interior_patches, load_photo

class PerceptionTests(unittest.TestCase):
    def test_clipping(self):
        self.assertEqual(clip_box(-10,0,60,50,100,100),Box(0,0,50,50))
        self.assertIsNone(clip_box(150,0,40,40,100,100))
        self.assertIsNone(clip_box(float("nan"),0,40,40,100,100))
    def test_people_only_and_duplicate(self):
        people,truncated=filter_people([(5,5,50,80,.9,"person"),(6,5,50,80,.8,"person"),
                           (60,5,35,80,.85,"person"),(0,0,30,30,.99,"dog"),
                           (10,10,40,50,.2,"person")],100,100)
        self.assertEqual(len(people),2)
        self.assertFalse(truncated)
    def test_overlap_not_incorrectly_merged(self):
        people,_=filter_people([(0,0,60,80,.9,"person"),(35,0,60,80,.8,"person")],100,100)
        self.assertEqual(len(people),2)
    def test_clothes_only(self):
        cat=np.ones((80,80),np.uint8)*4
        cat[:20,:]=3
        probs=np.ones((80,80),np.float32)
        probs[20:30,:]=.2
        m=clothes_mask(cat,probs,(80,80))
        self.assertFalse(m[:31,:].any())
        self.assertTrue(m[40,40])
        self.assertFalse(m[-1,:].any())
    def test_invalid_mask_fails(self):
        with self.assertRaises(ValueError):
            clothes_mask(np.zeros((10,10)),np.full((10,10),np.nan),(10,10))
        with self.assertRaises(ValueError):
            clothes_mask(np.zeros((10,10)),np.ones((9,10)),(10,10))
        with self.assertRaises(ValueError):
            clothes_mask(np.full((10,10),9),np.ones((10,10)),(10,10))
    def test_overlap_pixels_excluded(self):
        b=Box(0,0,80,100)
        mask=exclude_overlap(np.ones((100,80),bool),b,[Box(40,0,100,100)])
        self.assertTrue(mask[:,:40].all())
        self.assertFalse(mask[:,40:].any())
        for patch in interior_patches(mask):
            self.assertLessEqual(patch.x1,40)
    def test_patches_all_inside_nonoverlapping(self):
        m=np.zeros((120,120),bool);m[10:110,10:110]=True;m[50:70,50:70]=False
        patches=interior_patches(m)
        self.assertTrue(patches)
        used=np.zeros_like(m)
        for p in patches:
            self.assertTrue(m[p.y0:p.y1,p.x0:p.x1].all())
            self.assertFalse(used[p.y0:p.y1,p.x0:p.x1].any())
            used[p.y0:p.y1,p.x0:p.x1]=True
    def test_abstains_when_no_safe_patch(self):
        self.assertEqual(interior_patches(np.zeros((100,100),bool)),[])
        self.assertEqual(interior_patches(np.ones((20,20),bool)),[])
        self.assertEqual(interior_patches(np.ones((100,100),bool),limit=0),[])
    def test_photo_limits(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"fixture.png"
            Image.new("RGB",(1300,600)).save(p)
            im=load_photo(p)
            self.assertEqual(im.width,1200)
            self.assertEqual(im.mode,"RGB")
    def test_cap_is_explicit(self):
        people,truncated=filter_people([(i*30,0,25,60,.8,"person") for i in range(30)],1000,100)
        self.assertEqual(len(people),30)
        self.assertTrue(truncated)

if __name__=="__main__":
    unittest.main()

"""Private, original-linked ensemble dataset; never read the live V1 database."""
import hashlib
import json
import random
from pathlib import Path
from PIL import Image, ImageOps
import torch
from torch.utils.data import Dataset
from torchvision.transforms import functional as F

SCHEMA = "blackcell.uniform.ensemble.v2"
VISIBILITY = {"full", "upper", "lower", "partial"}
FIELDS = ("country", "category", "branch", "style", "era", "pattern")

def load_records(root):
    root = Path(root)
    records, seen = [], set()
    for path in sorted((root / "annotations").glob("*.ensemble.json")):
        obj = json.loads(path.read_text())
        h = obj["originalHash"]
        if obj["schema"] != SCHEMA or len(h) != 64 or any(c not in "0123456789abcdef" for c in h):
            raise ValueError("Invalid manifest identity")
        if h in seen:
            raise ValueError("Duplicate original; consolidate boxes into one manifest and one split")
        seen.add(h)
        if obj["split"] not in {"train", "holdout"} or not obj.get("license"):
            raise ValueError("Missing split or usage rights")
        candidates = [p for p in (root / "images").glob(h + ".*") if p.suffix.lower() in {".jpg",".jpeg",".png",".webp",".avif"}]
        if len(candidates) != 1 or hashlib.sha256(candidates[0].read_bytes()).hexdigest() != h:
            raise ValueError("Exact original photograph required: " + h)
        with Image.open(candidates[0]) as im:
            if ImageOps.exif_transpose(im).size != (obj["width"], obj["height"]):
                raise ValueError("Original orientation or dimensions mismatch")
        for a in obj["annotations"]:
            x1,y1,x2,y2 = a["box"]
            if not (0 <= x1 < x2 <= 1 and 0 <= y1 < y2 <= 1) or a["visibility"] not in VISIBILITY:
                raise ValueError("Invalid uniform box")
            if not a["attributes"].get("category") or not a["attributes"].get("country"):
                raise ValueError("Missing classification")
        if not obj["annotations"] and not obj.get("verifiedNegative"):
            raise ValueError("Empty annotations require verifiedNegative=true")
        records.append((candidates[0], obj))
    if not records:
        raise ValueError("No private dataset manifests")
    return records

def class_key(a):
    return tuple(a["attributes"].get(k, "") for k in FIELDS)

def crop_visible(image, boxes, labels, attributes, rect):
    x,y,w,h = rect
    clipped = boxes.clone()
    clipped[:, 0::2] = (clipped[:, 0::2] - x).clamp(0,w)
    clipped[:, 1::2] = (clipped[:, 1::2] - y).clamp(0,h)
    area = (boxes[:,2]-boxes[:,0])*(boxes[:,3]-boxes[:,1])
    visible = (clipped[:,2]-clipped[:,0])*(clipped[:,3]-clipped[:,1])
    keep = (clipped[:,2]-clipped[:,0]>=12)&(clipped[:,3]-clipped[:,1]>=12)&(visible>=.2*area)
    return F.crop(image,y,x,h,w), clipped[keep], labels[keep], attributes[keep]

class UniformDataset(Dataset):
    def __init__(self, records, categories, attribute_keys, training=False):
        self.records = records
        self.categories = categories
        self.attribute_keys = attribute_keys
        self.training = training

    def __len__(self):
        return len(self.records)

    def __getitem__(self, index):
        path, obj = self.records[index]
        with Image.open(path) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
        w,h = image.size
        anns = obj["annotations"]
        boxes = torch.tensor([[a["box"][0]*w,a["box"][1]*h,a["box"][2]*w,a["box"][3]*h] for a in anns],dtype=torch.float32).reshape(-1,4)
        labels = torch.tensor([self.categories[a["attributes"]["category"]] for a in anns],dtype=torch.int64)
        attrs = torch.tensor([self.attribute_keys.get(class_key(a),-1) for a in anns],dtype=torch.int64)
        if self.training:
            # Avoid mirroring asymmetric insignia or text; modest lighting jitter only.
            if len(boxes) and random.random()<.35:
                b=boxes[random.randrange(len(boxes))]
                x1,y1,x2,y2=b.tolist()
                # Upper-body crop relative to a selected outfit, not the image top.
                if y2-y1>=32:
                    top=max(0,int(y1-.10*(y2-y1)))
                    bottom=min(h,int(y1+random.uniform(.55,.8)*(y2-y1)))
                    if bottom-top>=16:
                        proposed=crop_visible(image,boxes,labels,attrs,(0,top,w,bottom-top))
                        if len(proposed[1]): image,boxes,labels,attrs=proposed
            if random.random()<.5:
                image=F.adjust_brightness(image,random.uniform(.8,1.2))
                image=F.adjust_contrast(image,random.uniform(.85,1.15))
        return F.to_tensor(image), {"boxes":boxes,"labels":labels,"attributes":attrs,"image_id":torch.tensor(index)}

def collate(batch):
    return tuple(zip(*batch))

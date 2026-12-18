"""Offline person detection and clothing-pixel proposals; no identity or uniform classification."""
import argparse
import json
import math
import time
import warnings
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

MAX_IMAGE_PIXELS = 16_000_000
MAX_SIDE = 1200
MAX_PEOPLE = 24
MAX_REGIONS = 24
PERSON_THRESHOLD = 0.35
CLOTH_THRESHOLD = 0.70
Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS


@dataclass(frozen=True)
class Box:
    x0: int
    y0: int
    x1: int
    y1: int

    @property
    def area(self):
        return (self.x1-self.x0)*(self.y1-self.y0)

    def normalized(self, width, height):
        return {
            "x": self.x0/width, "y": self.y0/height,
            "w": (self.x1-self.x0)/width, "h": (self.y1-self.y0)/height,
        }


def clip_box(x, y, w, h, width, height):
    if not all(math.isfinite(v) for v in (x,y,w,h)) or w <= 0 or h <= 0:
        return None
    box = Box(max(0,math.floor(x)),max(0,math.floor(y)),
              min(width,math.ceil(x+w)),min(height,math.ceil(y+h)))
    if box.x1-box.x0 < 24 or box.y1-box.y0 < 24:
        return None
    return box


def iou(a,b):
    area = max(0,min(a.x1,b.x1)-max(a.x0,b.x0))*max(0,min(a.y1,b.y1)-max(a.y0,b.y0))
    return area/(a.area+b.area-area)


def filter_people(raw,width,height):
    valid=[]
    for x,y,w,h,score,label in raw:
        if label != "person" or not math.isfinite(score) or not PERSON_THRESHOLD <= score <= 1:
            continue
        box=clip_box(x,y,w,h,width,height)
        if box is not None:
            valid.append((box,score))
    kept=[]
    for box,score in sorted(valid,key=lambda item:item[1],reverse=True):
        if all(iou(box,b)<0.85 for b,_ in kept):
            kept.append((box,score))
    truncated=len(kept)>MAX_PEOPLE
    # Do not discard overlap evidence from people beyond the processing cap.
    return sorted(kept,key=lambda item:(item[0].x0,item[0].y0)),truncated


def clothes_mask(categories, confidence, size):
    """Keep only pixels classified as clothes AND above confidence threshold."""
    cat=np.asarray(categories)
    prob=np.asarray(confidence,dtype=np.float32)
    if cat.ndim==3 and cat.shape[-1]==1:
        cat=cat[...,0]
    if prob.ndim==3 and prob.shape[-1]==1:
        prob=prob[...,0]
    if cat.ndim!=2 or prob.ndim!=2 or cat.shape!=prob.shape or not np.isfinite(prob).all():
        raise ValueError("Unexpected segmentation output")
    if prob.min()<0 or prob.max()>1 or not np.isin(cat,np.arange(6)).all():
        raise ValueError("Unexpected segmentation categories or confidence")
    cat=np.asarray(Image.fromarray(cat.astype(np.uint8)).resize(size,Image.Resampling.NEAREST))
    prob=np.asarray(Image.fromarray(prob).resize(size,Image.Resampling.BILINEAR))
    mask=(cat==4)&(prob>=CLOTH_THRESHOLD)
    # Erode one pixel so boundary predictions do not become reference proposals.
    pad=np.pad(mask,1,constant_values=False)
    return np.logical_and.reduce([pad[dy:dy+mask.shape[0],dx:dx+mask.shape[1]]
                                  for dy in range(3) for dx in range(3)])


def exclude_overlap(mask,owner,others):
    clean=mask.copy()
    if clean.shape!=(owner.y1-owner.y0,owner.x1-owner.x0):
        raise ValueError("Mask does not match its person box")
    for other in others:
        x0=max(owner.x0,other.x0)-owner.x0
        y0=max(owner.y0,other.y0)-owner.y0
        x1=min(owner.x1,other.x1)-owner.x0
        y1=min(owner.y1,other.y1)-owner.y0
        if x0<x1 and y0<y1:
            clean[y0:y1,x0:x1]=False
    return clean


def interior_patches(mask,limit=2):
    """Propose square textile patches fully within the predicted clothes mask."""
    remaining=mask.copy()
    result=[]
    height,width=remaining.shape
    for _ in range(limit):
        best=None
        for side in (96,72,48,32,24):
            if side>min(width,height):
                continue
            sums=np.pad(remaining.astype(np.int32),((1,0),(1,0))).cumsum(0).cumsum(1)
            areas=sums[side:,side:]-sums[:-side,side:]-sums[side:,:-side]+sums[:-side,:-side]
            ys,xs=np.where(areas==side*side)
            if len(xs):
                idx=int(np.argmin((xs+side/2-width/2)**2+(ys+side/2-height/2)**2))
                best=Box(int(xs[idx]),int(ys[idx]),int(xs[idx])+side,int(ys[idx])+side)
                break
        if best is None:
            break
        result.append(best)
        remaining[best.y0:best.y1,best.x0:best.x1]=False
    return result


def load_photo(path):
    p=Path(path)
    if p.stat().st_size>20_000_000:
        raise ValueError("Photo exceeds 20 MB")
    with warnings.catch_warnings():
        warnings.simplefilter("error",Image.DecompressionBombWarning)
        with Image.open(p) as im:
            if im.format not in ("JPEG","PNG","WEBP") or im.width*im.height>MAX_IMAGE_PIXELS:
                raise ValueError("Unsupported photo")
            if getattr(im,"n_frames",1)!=1:
                raise ValueError("Animated image not supported")
            image=ImageOps.exif_transpose(im).convert("RGB")
    image.thumbnail((MAX_SIDE,MAX_SIDE),Image.Resampling.LANCZOS)
    return image


class Engine:
    def __init__(self,models):
        import mediapipe as mp
        self.mp=mp
        options=mp.tasks.vision.ObjectDetectorOptions(
            base_options=mp.tasks.BaseOptions(model_asset_path=str(models/"person.tflite")),
            running_mode=mp.tasks.vision.RunningMode.IMAGE,
            score_threshold=PERSON_THRESHOLD,max_results=64,category_allowlist=["person"])
        self.detector=mp.tasks.vision.ObjectDetector.create_from_options(options)
        try:
            options=mp.tasks.vision.ImageSegmenterOptions(
                base_options=mp.tasks.BaseOptions(model_asset_path=str(models/"clothing.tflite")),
                running_mode=mp.tasks.vision.RunningMode.IMAGE,
                output_category_mask=True,output_confidence_masks=True)
            self.segmenter=mp.tasks.vision.ImageSegmenter.create_from_options(options)
        except Exception:
            self.detector.close()
            raise

    def close(self):
        try: self.segmenter.close()
        finally: self.detector.close()

    def mpimage(self,im):
        return self.mp.Image(image_format=self.mp.ImageFormat.SRGB,
                             data=np.ascontiguousarray(im,dtype=np.uint8))

    def scan(self,image):
        start=time.monotonic()
        width,height=image.size
        detections=self.detector.detect(self.mpimage(image))
        raw=[]
        for d in detections.detections:
            b=d.bounding_box
            for c in d.categories:
                raw.append((b.origin_x,b.origin_y,b.width,b.height,float(c.score),c.category_name))
        all_people,truncated=filter_people(raw,width,height)
        people=sorted(all_people,key=lambda item:item[1],reverse=True)[:MAX_PEOPLE]
        people.sort(key=lambda item:(item[0].x0,item[0].y0))
        others=[b for b,_ in all_people]
        mask_union=np.zeros((height,width),dtype=bool)
        records=[]
        regions=[]
        for i,(box,score) in enumerate(people,1):
            cropped=image.crop((box.x0,box.y0,box.x1,box.y1))
            seg=self.segmenter.segment(self.mpimage(cropped))
            if seg.category_mask is None or len(seg.confidence_masks or [])!=6:
                raise ValueError("Expected six-category clothing model")
            m=clothes_mask(seg.category_mask.numpy_view(),seg.confidence_masks[4].numpy_view(),cropped.size)
            clean=exclude_overlap(m,box,[b for b in others if b!=box])
            mask_union[box.y0:box.y1,box.x0:box.x1]|=clean
            patches=interior_patches(clean,limit=min(2,MAX_REGIONS-len(regions)))
            person_id=f"P{i:02d}"
            records.append({
                "id":person_id,"box":box.normalized(width,height),
                "detector_score":round(score,4),"clothing_pixels":int(clean.sum()),
                "overlap_excluded_pixels":int(m.sum()-clean.sum()),
                "region_count":len(patches),"verified":False,
            })
            for p in patches:
                full=Box(p.x0+box.x0,p.y0+box.y0,p.x1+box.x0,p.y1+box.y0)
                regions.append({"person_id":person_id,**full.normalized(width,height),
                                "kind":"predicted_textile_patch","garment_type":"unknown",
                                "country":"","branch":"","pattern":"","verified":False})
        return {"schema":"gunner-perception-41-preview","review_only":True,
                "person_proposals":len(records),"person_limit_reached":truncated or len(raw)>=64,
                "persons":records,"regions":regions,
                "width":width,"height":height,"elapsed_seconds":round(time.monotonic()-start,3),
                "notes":["Counts and masks are proposals, not ground truth.",
                         "The mask class is clothing, not shirt/trouser classification.",
                         "Overlapping person boxes are conservatively excluded from textile crops."]},mask_union


def save_output(report,mask,output):
    output.mkdir(parents=True,exist_ok=True)
    (output/"result.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
    Image.fromarray(mask.astype(np.uint8)*255).save(output/"clothing-mask.png")


def benchmark(engine,photo,output):
    # Public example only; blank and two-person composites complement the real photo.
    blank=Image.new("RGB",(320,320),(240,240,240))
    b,bm=engine.scan(blank)
    save_output(b,bm,output/"blank")
    assert b["person_proposals"]==0 and not b["regions"],"Blank-image false positive"
    print("[PASS] Blank image produced no proposals",flush=True)
    one,mask=engine.scan(photo)
    save_output(one,mask,output/"public-photo")
    print("Public photo persons:",one["person_proposals"],"textile patches:",len(one["regions"]),flush=True)
    assert one["person_proposals"]>=1,"No person on public example"
    assert len(one["regions"])>=1,"No clothing patch on public example"
    print("[PASS] Public photo yielded person and clothing proposals",flush=True)
    # Duplicate a manually known single-person public sample only after one detector result.
    assert one["person_proposals"]==1,"Public fixture needs single-person review"
    box=one["persons"][0]["box"]
    w,h=photo.size
    crop=photo.crop((int(box["x"]*w),int(box["y"]*h),
                     math.ceil((box["x"]+box["w"])*w),math.ceil((box["y"]+box["h"])*h)))
    crop.thumbnail((280,360),Image.Resampling.LANCZOS)
    pair=Image.new("RGB",(crop.width*2+72,crop.height+32),(225,225,225))
    pair.paste(crop,(12,16));pair.paste(crop,(crop.width+60,16))
    two,tm=engine.scan(pair)
    save_output(two,tm,output/"two-person-composite")
    print("Composite persons:",two["person_proposals"],"textile patches:",len(two["regions"]),flush=True)
    assert two["person_proposals"]==2,"Two-person composite count did not match"
    assert len({r["person_id"] for r in two["regions"]})==2,"Both composite persons need clothing proposals"
    print("[PASS] Two separate people received clothing proposals",flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models",type=Path,required=True)
    parser.add_argument("--photo",type=Path,required=True)
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--benchmark",action="store_true")
    args=parser.parse_args()
    photo=load_photo(args.photo)
    engine=Engine(args.models)
    try:
        if args.benchmark:
            benchmark(engine,photo,args.output)
        else:
            report,mask=engine.scan(photo)
            save_output(report,mask,args.output)
            print(json.dumps(report,allow_nan=False))
    finally:
        engine.close()


if __name__=="__main__":
    main()

"""Offline manual annotation helper for an already authorized, uniform-only crop.
The human annotator selects the rectangle in oriented image coordinates.
No automatic person detection, identification or private archive access.
"""
import argparse
import io
import json
import os
import tempfile
from pathlib import Path
from policy import digest, MAX_BYTES

MAX_ORIGINAL_BYTES=32*1024*1024
MAX_PIXELS=24_000_000

def crop(original, target_dir, box):
    from PIL import Image, ImageOps
    Image.MAX_IMAGE_PIXELS=MAX_PIXELS
    original=Path(original)
    if not original.is_file() or not 0<original.stat().st_size<=MAX_ORIGINAL_BYTES:
        raise ValueError("Invalid or oversized source image")
    raw=original.read_bytes()
    with Image.open(io.BytesIO(raw)) as im:
        if im.format not in {"JPEG","PNG","WEBP"} or im.width*im.height>MAX_PIXELS or getattr(im,"n_frames",1)!=1:
            raise ValueError("Unsupported source image")
        oriented=ImageOps.exif_transpose(im)
        x0,y0,x1,y1=box
        if not 0<=x0<x1<=oriented.width or not 0<=y0<y1<=oriented.height or min(x1-x0,y1-y0)<24:
            raise ValueError("Invalid crop rectangle")
        image=oriented.crop(box).convert("RGB")
        image.thumbnail((1600,1600))
        out=io.BytesIO()
        image.save(out,format="PNG")
        data=out.getvalue()
    if len(data)>MAX_BYTES:
        raise ValueError("Crop too large")
    # Re-encoding strips source metadata, including EXIF and GPS.
    target_dir=Path(target_dir)
    target_dir.mkdir(parents=True,exist_ok=True,mode=0o700)
    h=digest(data)
    path=target_dir/(h+".png")
    if path.exists():
        if digest(path.read_bytes())!=h:
            raise ValueError("Existing crop hash mismatch")
    else:
        fd,name=tempfile.mkstemp(prefix=".crop-",dir=target_dir)
        try:
            with os.fdopen(fd,"wb") as f:
                f.write(data)
                f.flush()
                os.fsync(f.fileno())
            os.replace(name,path)
        finally:
            if os.path.exists(name):
                os.unlink(name)
    return {"crop":path.name,"sha256":h,"sourceHash":digest(raw),"box":list(box),
            "approved":False,"note":"Inspect the saved crop and approve its contents and rights separately."}

if __name__=="__main__":
    os.umask(0o077)
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("original",type=Path)
    p.add_argument("target_dir",type=Path)
    p.add_argument("--box",type=int,nargs=4,required=True)
    p.add_argument("--authorized-uniform-only",action="store_true",required=True)
    a=p.parse_args()
    print(json.dumps(crop(a.original,a.target_dir,tuple(a.box)),indent=2))

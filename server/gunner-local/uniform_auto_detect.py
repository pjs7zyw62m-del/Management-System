"""Local bounded person detection; proposes torso crops, not uniform segmentation.
YOLOX decoding follows the Apache-2.0 OpenCV Zoo model interface.
https://github.com/opencv/opencv_zoo/tree/main/models/object_detection_yolox
"""
import base64
import hashlib
import io
import math
from pathlib import Path

MODEL_SHA="c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063"
MODEL_PATH=Path(__file__).with_name("person-yolox.onnx")
OPERATION="vostek.uniform.detect"
MAX_REGIONS=4
MAX_JPEG=112000

def torso_candidates(boxes,width,height):
    """Conservative center torso rectangles from person boxes, normalized to source."""
    result=[]
    for x,y,w,h,score in sorted(boxes,key=lambda r:r[4],reverse=True):
        if not all(math.isfinite(float(v)) for v in (x,y,w,h,score)) or score<.45 or w<25 or h<60:continue
        # Reject truncated top/bottom or implausibly narrow/wide boxes.
        if y<0 or y+h>height+2 or not .18<=w/h<=.85:continue
        left=max(0,x+.25*w);right=min(width,x+.75*w)
        top=max(0,y+.30*h);bottom=min(height,y+.55*h)
        if right-left<16 or bottom-top<16:continue
        result.append({"x":left/width,"y":top/height,"w":(right-left)/width,"h":(bottom-top)/height,"person_score":round(float(score),3)})
        if len(result)>=MAX_REGIONS:break
    return sorted(result,key=lambda r:r["x"])

def detect(image,model_path=MODEL_PATH):
    import os
    os.environ["OMP_NUM_THREADS"]="1"
    import cv2
    import numpy as np
    from PIL import Image
    if not isinstance(image,str) or not 1<=len(image)<=MAX_JPEG*4//3+4:raise ValueError("Invalid bounded JPEG preview")
    try:
        raw=base64.b64decode(image,validate=True)
        if len(raw)>MAX_JPEG:raise ValueError("Preview too large")
        with Image.open(io.BytesIO(raw)) as im:
            if im.format!="JPEG" or not 64<=min(im.size)<=max(im.size)<=640:raise ValueError("Expected JPEG preview 64–640 pixels")
            width,height=im.size
            rgb=np.array(im.convert("RGB"))
    except (OSError,ValueError,Image.DecompressionBombError):raise ValueError("Invalid JPEG preview") from None
    model_path=Path(model_path)
    if hashlib.sha256(model_path.read_bytes()).hexdigest()!=MODEL_SHA:raise ValueError("Person detector model integrity failure")
    cv2.setNumThreads(1)
    cv2.ocl.setUseOpenCL(False)
    net=cv2.dnn.readNetFromONNX(str(model_path))
    net.setPreferableBackend(cv2.dnn.DNN_BACKEND_OPENCV)
    net.setPreferableTarget(cv2.dnn.DNN_TARGET_CPU)
    ratio=min(640/width,640/height)
    new_w,new_h=max(1,int(width*ratio)),max(1,int(height*ratio))
    padded=np.full((640,640,3),114,dtype=np.float32)
    padded[:new_h,:new_w]=cv2.resize(rgb,(new_w,new_h))
    net.setInput(np.ascontiguousarray(padded.transpose(2,0,1)[None]))
    out=net.forward()
    if out.shape!=(1,8400,85):raise ValueError("Unexpected person detector output")
    det=out[0].copy()
    grids=[];strides=[]
    for step in (8,16,32):
        gx,gy=np.meshgrid(np.arange(640//step),np.arange(640//step))
        grids.append(np.stack((gx,gy),axis=-1).reshape(-1,2))
        strides.append(np.full((gx.size,1),step))
    stride=np.concatenate(strides)
    det[:,:2]=(det[:,:2]+np.concatenate(grids))*stride
    det[:,2:4]=np.exp(np.clip(det[:,2:4],-10,10))*stride
    scores=det[:,4]*det[:,5] # COCO class 0: person
    valid=np.flatnonzero((scores>=.45)&(np.argmax(det[:,5:],axis=1)==0)&np.isfinite(det[:,:5]).all(axis=1))
    boxes=det[valid,:4].copy()
    boxes[:,:2]-=boxes[:,2:4]/2
    keep=cv2.dnn.NMSBoxes(boxes.tolist(),scores[valid].tolist(),.45,.45)
    found=[]
    for idx in np.asarray(keep).reshape(-1):
        box=boxes[int(idx)]/ratio
        found.append((*map(float,box),float(scores[valid[int(idx)]])))
    return {"regions":torso_candidates(found,width,height),"detector":"OpenCV YOLOX COCO person detector","reviewRequired":True,"limits":"Estimated torso regions, not garment segmentation. Review every crop for faces, identifying details, exposed skin and background. A missed person is not evidence of absence."}

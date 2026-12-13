"""From-scratch uniform detector and supervised outfit embedding; no pretrained weights."""
import torch
from torch import nn
from torch.nn import functional as F
from torchvision.models.detection import FasterRCNN
from torchvision.models.detection.rpn import AnchorGenerator
from torchvision.ops import MultiScaleRoIAlign, roi_align

def block(a,b,stride=1):
    return nn.Sequential(nn.Conv2d(a,b,3,stride,1,bias=False),nn.GroupNorm(8,b),nn.SiLU())

class UniformBackbone(nn.Sequential):
    out_channels=128
    def __init__(self):
        super().__init__(block(3,32,2),block(32,64,2),block(64,96,2),block(96,128,2),block(128,128))

class VostekNet(nn.Module):
    def __init__(self,num_categories,num_attributes,embed_dim=128):
        super().__init__()
        self.detector=FasterRCNN(UniformBackbone(),num_classes=num_categories+1,
            min_size=384,max_size=640,
            rpn_anchor_generator=AnchorGenerator(((24,48,96,192,384),),((.4,.7,1.,1.5,2.),)),
            box_roi_pool=MultiScaleRoIAlign(["0"],7,2),
            rpn_pre_nms_top_n_train=1000,rpn_post_nms_top_n_train=500,
            rpn_pre_nms_top_n_test=500,rpn_post_nms_top_n_test=200)
        self.embed=nn.Sequential(UniformBackbone(),nn.AdaptiveAvgPool2d(1),nn.Flatten(),nn.Linear(128,embed_dim))
        self.attr=nn.Linear(embed_dim,num_attributes)

    def embeddings(self,images,boxes):
        # ROI crops individually: multiple outfits in a photograph never share one embedding.
        crops=[roi_align(im.unsqueeze(0),[b],output_size=(128,96),spatial_scale=1.,aligned=True) for im,b in zip(images,boxes) if len(b)]
        if not crops: return None
        return F.normalize(self.embed(torch.cat(crops)),dim=1)

    def forward(self,images,targets=None):
        if targets is None:
            return self.detector(images)
        detection=self.detector(images,[{"boxes":t["boxes"],"labels":t["labels"]} for t in targets])
        emb=self.embeddings(images,[t["boxes"] for t in targets])
        if emb is None: return detection
        y=torch.cat([t["attributes"] for t in targets])
        valid=y>=0
        if valid.any():
            z=emb[valid]; y=y[valid]
            detection["attribute_loss"]=F.cross_entropy(self.attr(z)*10,y)
            if len(z)>1:
                scores=z@z.T
                eye=torch.eye(len(z),dtype=torch.bool,device=z.device)
                positive=(y[:,None]==y[None,:])&~eye
                negative=(y[:,None]!=y[None,:])&~eye
                metric=scores.sum()*0
                if positive.any(): metric=metric+(1-scores[positive]).mean()
                if negative.any(): metric=metric+F.relu(scores[negative]-.3).mean()
                detection["metric_loss"]=.25*metric
        return detection

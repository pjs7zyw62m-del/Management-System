"""Experimental shared-backbone model for reviewed archival garment crops.

No person detection, weapons, personal insignia/rank inference, surveillance
feeds or operational role inference. Not wired into the V1 or V2 live service.
Training inputs must be authorized, non-identifying garment-only regions.
"""
import torch
from torch import nn
from torch.nn import functional as F

ARCHITECTURE = "vostek-garment-multitask-v1"
EMBEDDING_DIM = 128
SIDE = 128
ATTRIBUTE_NAMES = ("style", "pattern", "era")


class VostekNet(nn.Module):
    """One feature map, four heads. Random initialization, no external weights."""
    def __init__(self, services, attributes):
        super().__init__()
        if type(services) is not int or not 2 <= services <= 32:
            raise ValueError("Invalid service vocabulary size")
        if set(attributes) != set(ATTRIBUTE_NAMES) or any(type(v) is not int or not 2 <= v <= 512 for v in attributes.values()):
            raise ValueError("Invalid archival attribute vocabulary")
        layers = []
        channels = 3
        for outgoing in (16, 32, 64, 96):
            layers.extend((nn.Conv2d(channels, outgoing, 3, stride=2, padding=1, bias=False),
                           nn.BatchNorm2d(outgoing), nn.ReLU(inplace=False)))
            channels = outgoing
        self.backbone = nn.Sequential(*layers)
        self.pool = nn.AdaptiveAvgPool2d((2, 2))
        self.service_head = nn.Linear(384, services)
        self.fabric_head = nn.Sequential(nn.Conv2d(96, 32, 3, padding=1), nn.ReLU(), nn.Conv2d(32, 1, 1))
        self.attribute_heads = nn.ModuleDict({k: nn.Linear(384, attributes[k]) for k in ATTRIBUTE_NAMES})
        self.embedding_head = nn.Linear(384, EMBEDDING_DIM)

    def forward(self, images):
        if images.ndim != 4 or tuple(images.shape[1:]) != (3, SIDE, SIDE):
            raise ValueError("Expected N x 3 x 128 x 128 garment crops")
        features = self.backbone(images)
        pooled = self.pool(features).flatten(1)
        mask = F.interpolate(self.fabric_head(features), size=(SIDE, SIDE), mode="bilinear", align_corners=False)
        return {"service": self.service_head(pooled), "fabric": mask,
                "attributes": {k: head(pooled) for k, head in self.attribute_heads.items()},
                "embedding": F.normalize(self.embedding_head(pooled), dim=1),
                "features": features}


def _classification(logits, target):
    # -1 means no verified label; never train missing annotations as negatives.
    if target.shape != (logits.shape[0],) or target.dtype != torch.long:
        raise ValueError("Invalid class targets")
    if bool(((target < -1) | (target >= logits.shape[1])).any()):
        raise ValueError("Class target outside vocabulary")
    valid = target >= 0
    return F.cross_entropy(logits[valid], target[valid]) if bool(valid.any()) else None


def multitask_loss(output, targets):
    """Partial annotation support; omit unavailable tasks instead of inventing labels.
    Fabric masks: 0/1 annotated pixels and -1 ignored pixels.
    Embedding pairs: explicitly reviewed garment-equivalence labels, not identity.
    """
    terms = {}
    if "service" in targets:
        loss = _classification(output["service"], targets["service"])
        if loss is not None:
            terms["service"] = loss
    if "fabric" in targets:
        mask = targets["fabric"]
        pred = output["fabric"]
        if mask.shape != pred.shape or not bool(((mask == -1) | (mask == 0) | (mask == 1)).all()):
            raise ValueError("Invalid fabric mask")
        valid = mask >= 0
        if bool(valid.any()):
            terms["fabric"] = F.binary_cross_entropy_with_logits(pred[valid], mask[valid].to(pred.dtype))
    attrs = targets.get("attributes", {})
    if set(attrs) - set(ATTRIBUTE_NAMES):
        raise ValueError("Unsupported attribute")
    attr_terms = []
    for k, target in attrs.items():
        loss = _classification(output["attributes"][k], target)
        if loss is not None:
            attr_terms.append(loss)
    if attr_terms:
        terms["attributes"] = torch.stack(attr_terms).mean()
    if "pairs" in targets:
        pairs = targets["pairs"]
        if pairs.ndim != 2 or pairs.shape[1] != 3 or pairs.dtype != torch.long:
            raise ValueError("Expected reviewed pair indices and binary relation")
        embedding = output["embedding"]
        if len(pairs):
            a, b, same = pairs.unbind(1)
            if bool(((a < 0) | (b < 0) | (a >= len(embedding)) | (b >= len(embedding)) | (a == b) | ((same != 0) & (same != 1))).any()):
                raise ValueError("Invalid embedding pair")
            cosine = (embedding[a] * embedding[b]).sum(1)
            terms["embedding"] = torch.where(same.bool(), 1-cosine, (cosine-.2).clamp_min(0)).mean()
    if not terms:
        raise ValueError("At least one reviewed training target required")
    total = torch.stack(tuple(terms.values())).mean()
    return total, {k: float(v.detach()) for k, v in terms.items()}


def garment_gradcam(model, image, class_index=None):
    """Diagnostic attribution of the service head, not a proof of classification.
    Only accepts a single reviewed garment crop. Does not change model weights.
    """
    if image.shape != (1, 3, SIDE, SIDE):
        raise ValueError("Expected one garment crop")
    prior = model.training
    model.eval()
    try:
        with torch.enable_grad():
            x = image.detach().requires_grad_(True)
            output = model(x)
            logits = output["service"]
            idx = int(logits[0].argmax()) if class_index is None else class_index
            if type(idx) is not int or not 0 <= idx < logits.shape[1]:
                raise ValueError("Invalid attribution class")
            fmap = output["features"]
            grad, = torch.autograd.grad(logits[0, idx], fmap)
            weights = grad.mean(dim=(2, 3), keepdim=True)
            cam = (fmap * weights).sum(1, keepdim=True).relu()
            cam = F.interpolate(cam, size=(SIDE, SIDE), mode="bilinear", align_corners=False)
            cam = cam - cam.amin()
            cam = cam / cam.amax().clamp_min(1e-8)
            return {"classIndex": idx, "heatmap": cam.detach().cpu(),
                    "interpretation": "Diagnostic feature attribution; not verified evidence"}
    finally:
        model.train(prior)

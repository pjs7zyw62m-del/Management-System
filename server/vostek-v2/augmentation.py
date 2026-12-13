"""Reproducible archival image augmentation; training partitions only.
No insignia swapping, synthetic verified labels, or surveillance transformations.
"""
import random
import io
from PIL import Image, ImageEnhance, ImageFilter

def augment(image, mask=None, *, seed, split):
    if split != "train":
        raise ValueError("Augmentation is restricted to the training partition")
    if image.mode != "RGB" or image.width * image.height > 12_000_000:
        raise ValueError("Expected a bounded RGB garment crop")
    if mask is not None and (mask.mode != "L" or mask.size != image.size):
        raise ValueError("Mask must match the crop")
    rng = random.Random(seed)
    # Photometric changes preserve mask geometry and original label meaning.
    result = ImageEnhance.Brightness(image).enhance(rng.uniform(.92, 1.08))
    result = ImageEnhance.Contrast(result).enhance(rng.uniform(.92, 1.08))
    if rng.random() < .25:
        result = result.filter(ImageFilter.GaussianBlur(rng.uniform(.15, .6)))
    if rng.random() < .25:
        buf = io.BytesIO()
        result.save(buf, format="JPEG", quality=rng.randint(80, 96))
        buf.seek(0)
        with Image.open(buf) as compressed:
            result = compressed.convert("RGB")
    return result, mask.copy() if mask is not None else None, {
        "synthetic": True, "verified": False, "seed": seed, "split": "train",
        "policy": "archival-photometric-v1"
    }

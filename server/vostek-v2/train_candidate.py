"""Offline VOSTEK candidate classifier. CPU only, random initialization.
Install torch and Pillow in an isolated environment. No downloads at runtime.
No server API, automatic deployment, or archive access.
"""
import argparse
import hashlib
import io
import json
import os
import random
from contextlib import contextmanager
from pathlib import Path

from policy import atomic_json, canonical, checked_file, digest, evaluation, freeze, label, read_manifest, promotion_check

SIDE = 128
MAX_PIXELS = 12_000_000
MAX_EPOCHS = 60
BATCH = 16
VERSION = "vostek-small-cnn-v2-pilot"

@contextmanager
def exclusive(directory):
    # Linux staging host only. OS releases lock on process failure.
    import fcntl
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    with open(directory / "job.lock", "a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError("A VOSTEK candidate job is already running") from None
        yield

def dependencies():
    import torch
    from PIL import Image, ImageOps, ImageEnhance
    torch.set_num_threads(2)
    torch.set_num_interop_threads(1)
    Image.MAX_IMAGE_PIXELS = MAX_PIXELS
    return torch, Image, ImageOps, ImageEnhance

def architecture(torch, classes):
    nn = torch.nn
    class Model(nn.Module):
        def __init__(self):
            super().__init__()
            layers = []
            incoming = 3
            for outgoing in (16, 32, 64, 96):
                layers.extend((nn.Conv2d(incoming, outgoing, 3, stride=2, padding=1, bias=False),
                               nn.BatchNorm2d(outgoing), nn.ReLU(inplace=True)))
                incoming = outgoing
            self.encoder = nn.Sequential(*layers, nn.AdaptiveAvgPool2d((2, 2)), nn.Flatten())
            self.classifier = nn.Linear(96 * 4, classes)
        def embedding(self, x):
            return torch.nn.functional.normalize(self.encoder(x), dim=1)
        def forward(self, x):
            return self.classifier(self.encoder(x))
    return Model()

def crop_tensor(torch, Image, ImageOps, ImageEnhance, root, row, augment=False):
    raw = checked_file(root, row["crop"]).read_bytes()
    if digest(raw) != row["sha256"]:
        raise ValueError("Frozen crop changed")
    with Image.open(io.BytesIO(raw)) as original:
        if original.format not in {"JPEG", "PNG", "WEBP"} or original.width * original.height > MAX_PIXELS:
            raise ValueError("Unsupported or oversized crop")
        if getattr(original, "n_frames", 1) != 1:
            raise ValueError("Animated images are not accepted")
        photo = ImageOps.pad(ImageOps.exif_transpose(original).convert("RGB"), (SIDE, SIDE), color=(16,16,16))
    if augment:
        photo = ImageEnhance.Brightness(photo).enhance(random.uniform(.88, 1.12))
        photo = ImageEnhance.Contrast(photo).enhance(random.uniform(.9, 1.1))
    tensor = torch.frombuffer(bytearray(photo.tobytes()), dtype=torch.uint8)
    return tensor.reshape(SIDE, SIDE, 3).permute(2, 0, 1).float().div_(255)

def dataset(torch, Image, ImageOps, ImageEnhance, root, rows, indices, augment):
    class Crops(torch.utils.data.Dataset):
        def __len__(self):
            return len(rows)
        def __getitem__(self, i):
            row = rows[i]
            return crop_tensor(torch,Image,ImageOps,ImageEnhance,root,row,augment), indices[label(row)]
    return Crops()

def loader(torch, ds, shuffle=False):
    return torch.utils.data.DataLoader(ds, batch_size=BATCH, shuffle=shuffle, num_workers=0)

def save_checkpoint(torch, path, state):
    # Never publish a partially written checkpoint.
    temp = path.with_suffix(".tmp")
    with open(temp, "wb") as f:
        torch.save(state, f)
        f.flush()
        os.fsync(f.fileno())
    os.replace(temp, path)

def evaluate_loader(torch, model, batches, labels):
    model.eval()
    truth, guesses = [], []
    with torch.inference_mode():
        for images, target in batches:
            outputs = model(images)
            pred = outputs.argmax(dim=1)
            truth.extend(labels[int(x)] for x in target)
            guesses.extend(labels[int(x)] for x in pred)
    return evaluation(truth, guesses)

def train(args):
    torch, Image, ImageOps, ImageEnhance = dependencies()
    manifest = read_manifest(args.manifest, args.root)
    rows = manifest["rows"]
    labels = sorted({label(r) for r in rows if r["split"] == "train"})
    indices = {l:i for i,l in enumerate(labels)}
    # Separate validation from untouched final test. No early test inspection.
    train_rows = [r for r in rows if r["split"] == "train"]
    val_rows = [r for r in rows if r["split"] == "val"]
    # Inverse frequency weighting reduces dominance; does not replace balanced data.
    from collections import Counter
    counts = Counter(label(r) for r in train_rows)
    weights = torch.tensor([len(train_rows)/(len(labels)*counts[l]) for l in labels])
    config = {"datasetId":manifest["datasetId"], "architecture":VERSION, "labels":[list(l) for l in labels], "epochs":args.epochs, "side":SIDE, "batch":BATCH, "torch":str(torch.__version__)}
    with exclusive(args.output):
        checkpoint = args.output / "checkpoint.pth"
        candidate = args.output / "candidate.json"
        if candidate.exists():
            raise ValueError("Candidate already sealed; choose a new output directory")
        torch.manual_seed(731)
        model = architecture(torch,len(labels))
        optimizer = torch.optim.AdamW(model.parameters(), lr=.001)
        criterion = torch.nn.CrossEntropyLoss(weight=weights)
        start, best, best_state = 0, -1.0, None
        if checkpoint.exists():
            if not args.resume:
                raise ValueError("Checkpoint exists; explicitly request --resume")
            state = torch.load(checkpoint,map_location="cpu",weights_only=True)
            if state["config"] != config:
                raise ValueError("Resume requires identical dataset, architecture and training settings")
            model.load_state_dict(state["model"])
            optimizer.load_state_dict(state["optimizer"])
            start,best,best_state = state["epoch"],state["best"],state["bestModel"]
        elif args.resume:
            raise ValueError("No checkpoint to resume")
        train_set = dataset(torch,Image,ImageOps,ImageEnhance,args.root,train_rows,indices,True)
        val_set = dataset(torch,Image,ImageOps,ImageEnhance,args.root,val_rows,indices,False)
        for epoch in range(start,args.epochs):
            torch.manual_seed(731+epoch)
            random.seed(731+epoch)
            model.train()
            loss_sum, n = 0.0, 0
            for images, target in loader(torch,train_set,True):
                optimizer.zero_grad(set_to_none=True)
                loss = criterion(model(images),target)
                if not torch.isfinite(loss):
                    raise RuntimeError("Non-finite training loss")
                loss.backward()
                optimizer.step()
                loss_sum += float(loss.detach())*len(target)
                n += len(target)
            val = evaluate_loader(torch,model,loader(torch,val_set),labels)
            if val["accuracy"] > best:
                best = val["accuracy"]
                best_state = {k:v.detach().cpu().clone() for k,v in model.state_dict().items()}
            save_checkpoint(torch,checkpoint,{"config":config,"epoch":epoch+1,"model":model.state_dict(),"optimizer":optimizer.state_dict(),"best":best,"bestModel":best_state})
            atomic_json(args.output/"progress.json",{"epoch":epoch+1,"epochs":args.epochs,"trainLoss":loss_sum/n,"validation":val,"stage":"candidate-training","autoDeploy":False})
            print("Epoch",epoch+1,"/",args.epochs,"validation accuracy",round(val["accuracy"],4),flush=True)
        model_path = args.output/"candidate.pth"
        save_checkpoint(torch,model_path,{"config":config,"model":best_state})
        atomic_json(candidate,{"config":config,"modelSha256":digest(model_path.read_bytes()),"bestValidationAccuracy":best,"status":"candidate-only","autoDeploy":False})
        print("Candidate sealed; independent test and manual approval required.")

def test_candidate(args):
    torch, Image, ImageOps, ImageEnhance = dependencies()
    manifest = read_manifest(args.manifest,args.root)
    with exclusive(args.output):
        report_path = args.output/"independent-test.json"
        if report_path.exists():
            raise ValueError("Final test report already exists; do not tune against it")
        meta = json.loads((args.output/"candidate.json").read_text())
        path = args.output/"candidate.pth"
        if digest(path.read_bytes()) != meta["modelSha256"] or meta["config"]["datasetId"] != manifest["datasetId"]:
            raise ValueError("Candidate or dataset identity changed")
        state = torch.load(path,map_location="cpu",weights_only=True)
        if state["config"] != meta["config"] or state["config"]["architecture"] != VERSION:
            raise ValueError("Candidate mismatch")
        labels = [tuple(l) for l in state["config"]["labels"]]
        model = architecture(torch,len(labels))
        model.load_state_dict(state["model"])
        ds = dataset(torch,Image,ImageOps,ImageEnhance,args.root,[r for r in manifest["rows"] if r["split"]=="test"],{l:i for i,l in enumerate(labels)},False)
        report = evaluate_loader(torch,model,loader(torch,ds),labels)
        atomic_json(report_path,{"datasetId":manifest["datasetId"],"modelSha256":meta["modelSha256"],"report":report,"eligibleForReview":promotion_check(report),"autoDeploy":False,"note":"Closed-set pilot evaluation only; not calibrated or tested against unknown classes."})
        print("Independent test complete; no production changes.")

def build_gallery(args):
    from gallery import LIMIT
    from policy import FIELDS, validate_row
    torch,Image,ImageOps,ImageEnhance = dependencies()
    manifest = read_manifest(args.manifest,args.root)
    with exclusive(args.output):
        if args.gallery.exists():
            raise ValueError("Choose a new gallery version file")
        meta = json.loads((args.output/"candidate.json").read_text())
        path = args.output/"candidate.pth"
        if digest(path.read_bytes()) != meta["modelSha256"] or meta["config"]["datasetId"] != manifest["datasetId"]:
            raise ValueError("Candidate or dataset identity changed")
        state = torch.load(path,map_location="cpu",weights_only=True)
        if state["config"] != meta["config"] or state["config"]["architecture"] != VERSION:
            raise ValueError("Candidate mismatch")
        model = architecture(torch,len(state["config"]["labels"]))
        model.load_state_dict(state["model"])
        model.eval()
        rows = [r for r in manifest["rows"] if r["split"] == "train"]
        heldout_groups = {r["group"] for r in manifest["rows"] if r["split"] != "train"}
        heldout_originals = {r["sourceHash"] for r in manifest["rows"] if r["split"] != "train"}
        seen = {r["sha256"] for r in manifest["rows"]}
        if args.additions:
            if args.additions.stat().st_size > 128*1024*1024:
                raise ValueError("Additional manifest too large")
            for raw in json.loads(args.additions.read_text()):
                r = validate_row(raw,args.root)
                if r["split"] != "train" or r["group"] in heldout_groups or r["sourceHash"] in heldout_originals or r["sha256"] in seen:
                    raise ValueError("Gallery addition duplicates or leaks held-out material")
                seen.add(r["sha256"])
                rows.append(r)
                if len(rows)>LIMIT:
                    raise ValueError("Gallery capacity exceeded")
        if len(rows)>LIMIT:
            raise ValueError("Gallery capacity exceeded")
        gallery = []
        with torch.inference_mode():
            for r in rows:
                image = crop_tensor(torch,Image,ImageOps,ImageEnhance,args.root,r)
                vector = model.embedding(image.unsqueeze(0))[0].tolist()
                gallery.append({**{k:r[k] for k in FIELDS},"sha256":r["sha256"],"approved":True,"embedding":vector})
        atomic_json(args.gallery,{"modelSha256":meta["modelSha256"],"datasetId":manifest["datasetId"],"rows":gallery,"autoSort":False})
        print("Review-only gallery saved. Candidate weights unchanged.")

def main():
    os.umask(0o077)
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="action",required=True)
    f = sub.add_parser("freeze")
    f.add_argument("--root",type=Path,required=True)
    f.add_argument("--references",type=Path,required=True)
    f.add_argument("--taxonomy",required=True)
    f.add_argument("--output",type=Path,required=True)
    for action in ("train","test"):
        x = sub.add_parser(action)
        x.add_argument("--root",type=Path,required=True)
        x.add_argument("--manifest",type=Path,required=True)
        x.add_argument("--output",type=Path,required=True)
        if action=="train":
            x.add_argument("--epochs",type=int,default=25)
            x.add_argument("--resume",action="store_true")
    g = sub.add_parser("gallery")
    g.add_argument("--root",type=Path,required=True)
    g.add_argument("--manifest",type=Path,required=True)
    g.add_argument("--output",type=Path,required=True)
    g.add_argument("--gallery",type=Path,required=True)
    g.add_argument("--additions",type=Path)
    args=p.parse_args()
    if args.action=="freeze":
        if args.references.stat().st_size>128*1024*1024 or args.output.exists():
            raise ValueError("Input too large or output already exists")
        atomic_json(args.output,freeze(json.loads(args.references.read_text()),args.root,args.taxonomy))
    elif args.action=="train":
        if not 1<=args.epochs<=MAX_EPOCHS:
            raise ValueError("Epochs outside pilot limits")
        train(args)
    elif args.action=="gallery":
        build_gallery(args)
    else:
        test_candidate(args)

if __name__=="__main__":
    main()

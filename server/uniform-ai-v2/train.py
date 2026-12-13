"""Offline research runner. Never replaces the production V1 model."""
import argparse
import json
from pathlib import Path
import torch
from torch.utils.data import DataLoader
from torchvision.ops import box_iou
from dataset import load_records, UniformDataset, collate, class_key
from model import VostekNet

@torch.no_grad()
def evaluate(model,loader):
    model.eval()
    tp=fp=fn=0
    for images,targets in loader:
        for pred,t in zip(model(list(images)),targets):
            used=set()
            for i in pred["scores"].argsort(descending=True):
                if pred["scores"][i]<.5: continue
                match=-1; best=.5
                for j in range(len(t["boxes"])):
                    if j in used or pred["labels"][i]!=t["labels"][j]: continue
                    score=float(box_iou(pred["boxes"][i:i+1],t["boxes"][j:j+1])[0,0])
                    if score>=best: best=score;match=j
                if match>=0: tp+=1;used.add(match)
                else: fp+=1
            fn+=len(t["boxes"])-len(used)
    return {"true_positives":tp,"false_positives":fp,"false_negatives":fn,
            "precision":tp/(tp+fp) if tp+fp else None,"recall":tp/(tp+fn) if tp+fn else None,
            "iou_threshold":.5,"score_threshold":.5}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--dataset",required=True,type=Path)
    p.add_argument("--output",required=True,type=Path)
    p.add_argument("--epochs",type=int,default=5)
    p.add_argument("--threads",type=int,default=2)
    args=p.parse_args()
    if not 1<=args.threads<=3 or not 1<=args.epochs<=100: raise ValueError("Invalid research resource limits")
    torch.set_num_threads(args.threads)
    torch.manual_seed(123)
    records=load_records(args.dataset)
    train=[r for r in records if r[1]["split"]=="train"]
    holdout=[r for r in records if r[1]["split"]=="holdout"]
    if len(train)<3 or not holdout: raise ValueError("Need at least 3 independent train originals and a separate holdout for an experimental run")
    cats={c:i+1 for i,c in enumerate(sorted({a["attributes"]["category"] for _,r in train for a in r["annotations"]}))}
    attrs={k:i for i,k in enumerate(sorted({class_key(a) for _,r in train for a in r["annotations"]}))}
    if not cats: raise ValueError("No positive training annotations")
    if any(a["attributes"]["category"] not in cats for _,r in holdout for a in r["annotations"]): raise ValueError("Holdout contains an unsupported detector category")
    # Refuse to overwrite another research run.
    args.output.mkdir(parents=True,exist_ok=False)
    model=VostekNet(len(cats),len(attrs))
    optimizer=torch.optim.AdamW(model.parameters(),lr=.0003)
    tr=DataLoader(UniformDataset(train,cats,attrs,True),batch_size=2,shuffle=True,num_workers=0,collate_fn=collate)
    va=DataLoader(UniformDataset(holdout,cats,attrs),batch_size=1,num_workers=0,collate_fn=collate)
    for e in range(args.epochs):
        model.train()
        for images,targets in tr:
            optimizer.zero_grad()
            losses=model(list(images),list(targets))
            loss=sum(losses.values())
            if not torch.isfinite(loss): raise RuntimeError("Nonfinite training loss")
            loss.backward();optimizer.step()
        print(f"epoch {e+1}/{args.epochs}",flush=True)
    metrics=evaluate(model,va)
    report={"mode":"research_only","train_originals":len(train),"holdout_originals":len(holdout),"detector":metrics,"segmentation":"not implemented; verified masks required","attribute_accuracy":"not evaluated"}
    torch.save({"model":model.state_dict(),"categories":cats,"attribute_keys":[list(k) for k in attrs],"report":report},args.output/"candidate.pt")
    (args.output/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
if __name__=="__main__":
    main()

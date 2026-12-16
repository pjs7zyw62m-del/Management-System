"""Separate automatic candidate action for the existing VOSTEK service."""
import argparse
import ast
from pathlib import Path

def patch(source):
    anchor='    if action=="compare":'
    if source.count(anchor)!=1:raise ValueError("Unexpected VOSTEK comparison implementation")
    extra='''    if action=="compare_auto_candidates":
        if set(body)!={"action","crops","nonExplicit","automaticCropConsent"} or body["nonExplicit"] is not True or body["automaticCropConsent"] is not True:
            raise ValueError("Explicit automatic crop processing consent required.")
        crops=body["crops"]
        if not isinstance(crops,list) or not 1<=len(crops)<=4:
            raise ValueError("Expected one to four automatic torso crops.")
        decoded=[decode_crop(crop) for crop in crops]
        model=store.model(owner)
        predictions=[predict(model,features(raw)) for raw in decoded]
        return {"predictions":predictions,"trainedAt":model["trainedAt"],"automatic":True,"reviewRequired":True}
'''
    source=source.replace(anchor,extra+anchor,1)
    ast.parse(source)
    return source
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("source",type=Path);p.add_argument("destination",type=Path)
    a=p.parse_args();a.destination.write_text(patch(a.source.read_text()))

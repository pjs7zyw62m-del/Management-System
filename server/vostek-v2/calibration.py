"""Offline split-conformal calibration for reviewed archival garment categories.
No claim of coverage under distribution shift, unknown categories, or per-class
guarantees. No automatic verification or deployment.
"""
import math
from policy import HEX, canonical, digest, SERVICES

def _hash(value):
    if not isinstance(value,str) or not HEX.fullmatch(value):
        raise ValueError("Expected a SHA-256 identity")
    return value

def _vocabulary(labels):
    if not isinstance(labels,list) or len(labels)<2 or len(labels)>len(SERVICES) or any(not isinstance(x,str) or x not in SERVICES for x in labels) or len(set(labels))!=len(labels):
        raise ValueError("Expected broad archival service vocabulary")
    return labels

def _scores(scores,labels):
    if not isinstance(scores,dict) or set(scores)!=set(labels):
        raise ValueError("Score vocabulary mismatch")
    if any(type(v) not in (float,int) or not math.isfinite(v) or not 0<=v<=1 for v in scores.values()):
        raise ValueError("Invalid scores")
    if not math.isclose(sum(scores.values()),1,abs_tol=1e-5):
        raise ValueError("Expected normalized scores")
    return scores

def fit(rows, labels, alpha, *, model_id, dataset_id, knowledge_id):
    labels=_vocabulary(labels)
    for h in (model_id,dataset_id,knowledge_id):
        _hash(h)
    if type(alpha) not in (float,int) or not 0<alpha<1:
        raise ValueError("Invalid miscoverage target")
    if not isinstance(rows,list) or not 1<=len(rows)<=100000:
        raise ValueError("Invalid calibration set size")
    seen=set()
    groups=set()
    values=[]
    for r in rows:
        case=_hash(r["caseId"])
        group=r["group"]
        if r.get("split")!="calibration" or r.get("approved") is not True or case in seen:
            raise ValueError("Use distinct approved calibration cases only")
        if not isinstance(group,str) or not group.strip() or len(group)>512 or group in groups:
            raise ValueError("One representative per independent source group required")
        if r["expected"] not in labels:
            raise ValueError("Unknown calibration label")
        scores=_scores(r["scores"],labels)
        values.append(1-scores[r["expected"]])
        seen.add(case)
        groups.add(group)
    n=len(values)
    rank=math.ceil((n+1)*(1-alpha))
    # If sample size cannot support the requested coverage, return all classes.
    q=sorted(values)[rank-1] if rank<=n else 1.0
    body={"modelId":model_id,"datasetId":dataset_id,"knowledgeId":knowledge_id,
          "labels":labels[:],"alpha":alpha,"quantile":q,"n":n,
          "calibrationCases":sorted(seen),"calibrationGroups":sorted(groups)}
    return {**body,"calibrationId":digest(canonical(body))}

def _checked(calibration):
    body={k:v for k,v in calibration.items() if k!="calibrationId"}
    if digest(canonical(body))!=calibration.get("calibrationId"):
        raise ValueError("Calibration identity changed")
    return body

def predict(calibration,scores,*, model_id,dataset_id,knowledge_id,distribution_supported=False):
    body=_checked(calibration)
    if (model_id,dataset_id,knowledge_id)!=(body["modelId"],body["datasetId"],body["knowledgeId"]):
        raise ValueError("Calibration version mismatch")
    return _predict_checked(body,scores,distribution_supported)

def _predict_checked(body,scores,distribution_supported):
    labels=_vocabulary(body["labels"])
    scores=_scores(scores,labels)
    result=[k for k in labels if 1-scores[k]<=body["quantile"]+1e-12]
    return {"candidates":result,"status":"supported_suggestion" if len(result)==1 and distribution_supported is True else "needs_review",
            "nominalCoverage":1-body["alpha"],"verified":False,"autoSort":False,
            "note":"Marginal coverage under exchangeability; not individual confidence or unknown-class guarantee."}

def evaluate(calibration,rows):
    if not isinstance(rows,list) or not 1<=len(rows)<=100000:
        raise ValueError("Independent benchmark required")
    body=_checked(calibration)
    seen=set(body["calibrationCases"])
    groups=set(calibration["calibrationGroups"])
    covered=answered=correct=total_size=0
    for r in rows:
        case=_hash(r["caseId"])
        group=r["group"]
        if r.get("split")!="test" or r.get("approved") is not True or case in seen or group in groups:
            raise ValueError("Calibration/test leakage or duplicate benchmark group")
        if not isinstance(group,str) or not group.strip() or r["expected"] not in calibration["labels"]:
            raise ValueError("Unknown or invalid benchmark case")
        seen.add(case)
        groups.add(group)
        p=_predict_checked(body,r["scores"],r.get("distributionSupported") is True)
        candidates=p["candidates"]
        covered+=r["expected"] in candidates
        total_size+=len(candidates)
        if p["status"]=="supported_suggestion":
            answered+=1
            correct+=candidates[0]==r["expected"]
    n=len(rows)
    return {"n":n,"empiricalCoverage":covered/n,"averageSetSize":total_size/n,"answeredRate":answered/n,
            "answeredPrecision":correct/answered if answered else None,"fullAccuracy":correct/n,
            "verified":False,"autoDeploy":False}

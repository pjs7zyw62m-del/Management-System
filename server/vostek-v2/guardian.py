"""VOSTEK Guardian: review queue priority and paired benchmark regression gates.
No scheduling, model promotion, live pointer changes, or archive moves.
"""
from collections import Counter
from policy import FIELDS, HEX, canonical, digest

METRICS = (*FIELDS, "fullLabel")

def _labels(value, expected=False):
    if value is None and not expected:
        return None
    if not isinstance(value, dict) or set(value) != set(FIELDS):
        raise ValueError("Expected complete archival classification")
    if any(not isinstance(value[k], str) or not value[k].strip() or len(value[k]) > 512 for k in FIELDS):
        raise ValueError("Invalid archival label")
    return {k: value[k] for k in FIELDS}

def _index(rows):
    if not isinstance(rows, list) or not 1 <= len(rows) <= 100000:
        raise ValueError("Invalid benchmark size")
    indexed = {}
    for r in rows:
        case = r.get("caseId")
        if not isinstance(case, str) or not HEX.fullmatch(case) or case in indexed:
            raise ValueError("Missing or duplicate benchmark case hash")
        group = r.get("group")
        if not isinstance(group, str) or not group.strip() or len(group) > 512:
            raise ValueError("Benchmark source group required")
        indexed[case] = {"group": group, "expected": _labels(r["expected"], True),
                         "prediction": _labels(r.get("prediction"))}
    return indexed

def benchmark_identity(indexed):
    return digest(canonical([{"caseId": k, "group": indexed[k]["group"],
                              "expected": indexed[k]["expected"]} for k in sorted(indexed)]))

def _correct(row, metric):
    pred, expected = row["prediction"], row["expected"]
    return pred is not None and (pred == expected if metric == "fullLabel" else pred[metric] == expected[metric])

def compare_benchmark(baseline_rows, candidate_rows, locked_benchmark_id):
    """Compare exact same reviewed held-out cases. Abstentions count as errors.
    Reject any observed regression; 0.1 pp cannot be resolved with 200 cases.
    This is a conservative engineering gate, not a statistical significance test.
    """
    baseline = _index(baseline_rows)
    candidate = _index(candidate_rows)
    if benchmark_identity(baseline) != locked_benchmark_id or benchmark_identity(candidate) != locked_benchmark_id:
        raise ValueError("Benchmark cases, truth, or groups changed")
    total = len(baseline)
    metrics = {}
    regression = []
    for metric in METRICS:
        old = sum(_correct(r, metric) for r in baseline.values())
        new = sum(_correct(r, metric) for r in candidate.values())
        metrics[metric] = {"total": total, "baselineCorrect": old, "candidateCorrect": new,
                           "deltaPercentagePoints": 100 * (new-old)/total}
        if new < old:
            regression.append(metric)
    # Per-country/service strata detect regressions hidden by aggregate improvements.
    sizes, old_correct, new_correct = Counter(), Counter(), Counter()
    for case, row in baseline.items():
        key = (row["expected"]["country"], row["expected"]["category"])
        sizes[key] += 1
        old_correct[key] += _correct(row, "fullLabel")
        new_correct[key] += _correct(candidate[case], "fullLabel")
    strata = [{"country": k[0], "category": k[1], "total": n,
               "baselineCorrect": old_correct[k], "candidateCorrect": new_correct[k]}
              for k, n in sorted(sizes.items())]
    bad_strata = [r for r in strata if r["candidateCorrect"] < r["baselineCorrect"]]
    enough = total >= 200 and all(n >= 20 for n in sizes.values())
    groups = len({r["group"] for r in baseline.values()})
    eligible = enough and groups >= 200 and not regression and not bad_strata
    return {"benchmarkId": locked_benchmark_id, "total": total, "sourceGroups": groups,
            "resolutionPercentagePoints": 100/total, "metrics": metrics, "strata": strata,
            "regressions": regression, "regressedStrata": bad_strata,
            "status": "eligible_for_owner_review" if eligible else "keep_existing_model",
            "autoDeploy": False, "productionChanged": False,
            "note": "Regression gate only; separate calibration, unknown-class and absolute accuracy gates required."}

def review_priority(fusion, *, unfamiliar=False, missing_annotation=False):
    """Prioritize archival review, never convert predictions into training labels."""
    if not isinstance(fusion, dict) or fusion.get("verified") is not False:
        raise ValueError("Expected unverified fusion output")
    reasons = []
    if fusion.get("conflict") is True:
        reasons.append("conflicting archival evidence")
    if unfamiliar:
        reasons.append("unfamiliar garment classification")
    if missing_annotation:
        reasons.append("missing reviewed annotation")
    if fusion.get("status") != "suggested":
        reasons.append("insufficient corroboration")
    return {"priority": "high" if reasons else "normal", "reasons": reasons,
            "requiresOwnerReview": True, "trainingApproved": False, "autoSort": False}

def context_note(candidate, source_context):
    """Context is provenance for human review, never a confidence boost."""
    if not isinstance(source_context, str) or len(source_context) > 1000:
        raise ValueError("Invalid archival context note")
    return {"classification": candidate, "contextNote": source_context,
            "confidenceAdjusted": False, "verified": False, "autoSort": False}

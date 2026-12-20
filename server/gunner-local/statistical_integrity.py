"""OMEGA 4.8.8 statistical integrity screening."""

import re

SYSTEM = re.compile(
    r"\b(?:VOSTEK|BLACKCELL)\b", re.I
)

METRIC = re.compile(
    r"\b(?:\d+(?:\.\d+)?\s*"
    r"(?:%|percent\b|percentage points\b)|"
    r"\d+(?:\.\d+)?\s*"
    r"(?:accuracy|confidence|concealment|"
    r"improvement|success rate))",
    re.I
)

def inspect_statistics(answer):
    findings = []

    segments = re.split(
        r"(?<=[.!?])\s+|\n+", answer
    )

    for segment in segments:
        if SYSTEM.search(segment) and METRIC.search(segment):
            findings.append({
                "claim": segment.strip(),
                "reason": "System metric requires verified evidence",
                "status": "review_required",
            })

    return findings

def enforce_statistics(answer):
    findings = inspect_statistics(answer)

    if findings:
        return {
            "accepted": False,
            "answer": (
                "Director, this draft contains a numerical "
                "claim attributed to a BLACKCELL system. "
                "I cannot substantiate that measurement "
                "from verified evidence. The draft requires "
                "review before it can be released."
            ),
            "findings": findings,
        }

    return {
        "accepted": True,
        "answer": answer,
        "findings": [],
    }

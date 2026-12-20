"""OMEGA 4.8.8 curated uniform knowledge foundation."""

import re
from copy import deepcopy

REGISTRY_VERSION = "1.0.0"

RECORDS = {
    "USA-USMC-MARPAT-WOODLAND": {
        "country": "United States",
        "branch": "United States Marine Corps",
        "pattern": "Woodland MARPAT",
        "family": "Digital camouflage",
        "colors": ["green", "brown", "black", "tan"],
        "environment": "Vegetated and woodland environments",
        "status": "curated_reference",
        "source": "USMC uniform regulations, MCO 1020.34 series",
        "source_verified_live": False,
        "performance_metrics": None,
    },
    "USA-USMC-MARPAT-DESERT": {
        "country": "United States",
        "branch": "United States Marine Corps",
        "pattern": "Desert MARPAT",
        "family": "Digital camouflage",
        "colors": ["tan", "brown", "sand"],
        "environment": "Arid and desert environments",
        "status": "curated_reference",
        "source": "USMC uniform regulations, MCO 1020.34 series",
        "source_verified_live": False,
        "performance_metrics": None,
    },
}

def lookup(question):
    q = " ".join(question.lower().split())

    if not re.search(r"\bmarpat\b", q):
        return []

    woodland = bool(re.search(r"\bwoodland\b", q))
    desert = bool(re.search(r"\bdesert\b", q))

    if woodland and not desert:
        keys = ["USA-USMC-MARPAT-WOODLAND"]
    elif desert and not woodland:
        keys = ["USA-USMC-MARPAT-DESERT"]
    else:
        keys = list(RECORDS)

    return [deepcopy(RECORDS[k]) for k in keys]

def evidence_context(question):
    records = lookup(question)

    if not records:
        return ""

    lines = [
        "BLACKCELL curated uniform reference.",
        "Not a live VOSTEK registry retrieval.",
    ]

    for r in records:
        lines.append(
            f"{r['pattern']}: associated military branch: "
            f"{r['branch']}; "
            f"pattern family: {r['family']}; "
            f"colors: {', '.join(r['colors'])}; "
            f"environment: {r['environment']}."
        )

    lines.append(
        "Do not invent concealment percentages, "
        "VOSTEK measurements, or performance statistics. "
        "No verified performance metrics are available "
        "in these records."
    )

    return "\n".join(lines)

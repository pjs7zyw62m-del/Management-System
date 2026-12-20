"""BLACKCELL OMEGA 4.8.8 verified identity authority."""

import re

VERSION = "4.8.8"
EXPECTED_MODEL = "qwen3:8b"

def identity_record(runtime_model, configured_model):
    verified = (
        runtime_model == EXPECTED_MODEL
        and configured_model == EXPECTED_MODEL
    )
    return {
        "name": "Gunner Thompson",
        "organization": "BLACKCELL Corporation",
        "role": "Executive Intelligence Assistant",
        "architecture_version": VERSION,
        "foundation_model": runtime_model if verified else None,
        "foundation_developer": "Alibaba Cloud" if verified else None,
        "architecture_developer": "BLACKCELL Corporation",
        "configuration_verified": verified,
    }

def identity_question(question):
    q = " ".join(question.lower().split())
    return bool(re.search(
        r"\b(who are you|identify yourself|"
        r"your foundation model|your base model|"
        r"what model are you|which model are you|"
        r"what model do you use|"
        r"who developed your model)\b", q
    ))

def render_identity(runtime_model, configured_model):
    record = identity_record(runtime_model, configured_model)

    if not record["configuration_verified"]:
        return (
            "Director, my model configuration could not be "
            "verified. Runtime inspection is required before "
            "I can identify my foundation model."
        )

    return (
        "Director, I am Gunner Thompson, the Executive "
        "Intelligence Assistant for BLACKCELL Corporation. "
        "My configured foundation model is Qwen3 8B, "
        "developed by Alibaba Cloud. BLACKCELL develops "
        "my surrounding intelligence architecture, "
        "including reasoning, knowledge integration, "
        "memory and integrity systems. BLACKCELL did not "
        "develop the original Qwen3 foundation weights."
    )

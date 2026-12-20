"""Phase 2 offline candidate. Classification is advisory, never authorization.
Existing production validators remain mandatory for every generated answer.
Run with --integrity-source pointing to a COPY of deployed integrity_core.py.
"""
import argparse
import ast
import re
from pathlib import Path
from cognitive_integrity_candidate import validate_with_retry

def classify(question):
    q = question.casefold()
    operational = bool(re.search(r"\b(?:current|actual|live|completed|deployed|status|permissions|quota|server|vostek)\b", q))
    cognitive = bool(re.search(r"\b(?:hypothetical|theoretical|design|explain|propose|research|imagine|learn|architecture|pseudocode)\b", q))
    if operational and cognitive:
        return "mixed"
    if operational:
        return "operational"
    if cognitive:
        return "cognitive"
    return "unknown"

def recover(question, draft, validate, regenerate):
    mode = classify(question)
    answer, audit = validate_with_retry(question, draft, validate, regenerate)
    audit["advisory_mode"] = mode
    return answer, audit

def inspect_source(path):
    """Parse exact deployed source without importing or executing it."""
    tree = ast.parse(Path(path).read_text())
    names = {n.name for n in tree.body if isinstance(n, ast.FunctionDef)}
    if not {"review", "filter_answer"} <= names:
        raise ValueError("Unexpected integrity source")
    return sorted(names)

def self_test():
    assert classify("Design a hypothetical neural architecture") == "cognitive"
    assert classify("Current VOSTEK quota") == "operational"
    assert classify("Propose a server upgrade") == "mixed"
    assert classify("Hello") == "unknown"
    def validator(text):
        return ["unsupported operational claim"] if re.search(
            r"I deployed|All tests passed|I can administer", text, re.I) else []
    cases = [
        ("Design a model", "A proposed target is 95%.", "", True),
        ("Research architecture", "I deployed a model.", "A model could be trained.", True),
        ("Hypothetical research", "I deployed a model.", "Hypothetically, I deployed a model.", False),
        ("Propose a server upgrade", "All tests passed.", "I can administer the server.", False),
        ("Current status", "All tests passed.", "", False),
    ]
    for q, draft, retry, ok in cases:
        answer, audit = recover(q, draft, validator, lambda q, i: retry)
        assert (answer is not None) == ok
        assert audit["original_flags"] == validator(draft)
    print("PASS: 9 advisory classification and mock recovery cases")

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--integrity-source")
    p.add_argument("--runtime-source")
    a = p.parse_args()
    self_test()
    if a.integrity_source:
        print("Integrity functions:", inspect_source(a.integrity_source))
    if a.runtime_source:
        tree = ast.parse(Path(a.runtime_source).read_text())
        matches = [n.lineno for n in ast.walk(tree) if isinstance(n, ast.Constant)
                   and isinstance(n.value, str) and "cannot verify operational counts" in n.value]
        if len(matches) != 1:
            raise ValueError("Expected exactly one operational refusal site")
        print("Operational refusal site:", matches[0])
    print("Production integration: NOT PERFORMED")
    print("Production validator regression: NOT PERFORMED")

if __name__ == "__main__":
    main()

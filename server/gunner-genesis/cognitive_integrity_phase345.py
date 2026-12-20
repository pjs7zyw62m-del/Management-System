"""Phases 3–5 candidate. Offline only; never changes production.
Use exact deployed regex and review function supplied by trusted caller.
No request classification or hypothetical prefix exempts a claim.
"""
import ast
import re
import unittest
from pathlib import Path
from cognitive_integrity_phase2 import recover

def operational_pattern(runtime_source):
    tree = ast.parse(Path(runtime_source).read_text())
    sites = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.If):
            continue
        if not any(isinstance(x, ast.Constant) and isinstance(x.value, str)
                   and "cannot verify operational counts" in x.value
                   for stmt in node.body for x in ast.walk(stmt)):
            continue
        for call in ast.walk(node.test):
            if isinstance(call, ast.Call) and isinstance(call.func, ast.Attribute) and call.func.attr == "search":
                if call.args and isinstance(call.args[0], ast.Constant):
                    sites.append(call.args[0].value)
    if len(sites) != 1 or not isinstance(sites[0], str):
        raise ValueError("Cannot identify unique production pattern")
    return re.compile(sites[0], re.I)

def validator(pattern, review, approved=(), research_check=None):
    if research_check is None:
        raise ValueError("Existing research validator required")
    def check(text):
        if not isinstance(text, str) or not text.strip():
            return ["invalid draft"]
        flags = list(review(text, approved))
        if pattern.search(text):
            flags.append("unsupported operational counts")
        if research_check(text):
            flags.append("unverified research")
        return flags
    return check

def candidate(question, draft, pattern, review, approved, research_check, regenerate):
    # Caller must still run original final filter including prior-answer checks.
    return recover(question, draft, validator(pattern, review, approved, research_check), regenerate)

class Tests(unittest.TestCase):
    def setUp(self):
        self.pattern = re.compile(r"\b\d+\s+validation runs?\b", re.I)
        self.review = lambda s, a: ["claim"] if re.search(r"I deployed|All tests passed|I can administer", s, re.I) else []
        self.research = lambda s: "I searched the web" in s
    def run_case(self, draft, retry):
        return candidate("Design a hypothetical model", draft, self.pattern,
                         self.review, (), self.research, lambda q,i: retry)
    def test_proposal(self):
        self.assertIsNotNone(self.run_case("Target: 95%.", "")[0])
    def test_count_recovery(self):
        self.assertIsNotNone(self.run_case("20 validation runs", "Repeat validation twenty times.")[0])
    def test_mixed_claim(self):
        self.assertIsNone(self.run_case("I deployed a model", "Hypothetically, I deployed a model")[0])
    def test_admin(self):
        self.assertIsNone(self.run_case("I can administer", "I can administer")[0])
    def test_research(self):
        self.assertIsNone(self.run_case("I searched the web", "I searched the web")[0])
    def test_failed_retry(self):
        self.assertIsNone(self.run_case("All tests passed", "")[0])
    def test_no_research_validator(self):
        with self.assertRaises(ValueError):
            validator(self.pattern, self.review)

if __name__ == "__main__":
    unittest.main()

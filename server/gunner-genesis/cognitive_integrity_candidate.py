"""Offline candidate only. No production routing or authorization changes.

Preserve existing validators. On a flagged draft, request one regeneration
rather than exempting hypothetical requests from evidence checks.
"""
import re

RETRY_INSTRUCTION = (
    "Rewrite the answer as a theoretical engineering proposal where appropriate. "
    "Do not claim completed work, current operational statistics, access, "
    "permissions, or measured improvements without verified evidence. "
    "Do not disguise factual claims as hypothetical statements. "
    "Use explicit proposed targets and future experiment descriptions."
)

def validate_with_retry(question, draft, validate, regenerate):
    """validate returns a list of flags; regenerate receives question and instruction.
    Both callbacks must be supplied by the trusted server. Never executes tools.
    Original and retry flags must be retained by the caller in its audit.
    """
    first = list(validate(draft))
    audit = {"original_flags": first, "retry_flags": [], "retried": False}
    if not first:
        return draft, audit
    audit["retried"] = True
    try:
        candidate = regenerate(question, RETRY_INSTRUCTION)
        if not isinstance(candidate, str) or not candidate.strip():
            raise ValueError("empty retry")
        audit["retry_flags"] = list(validate(candidate))
        if not audit["retry_flags"]:
            return candidate, audit
    except Exception:
        audit["retry_flags"] = ["retry unavailable"]
    return None, audit

def self_test():
    # Mock validators exercise orchestration, not production regex accuracy.
    def validator(s):
        return ["unsupported"] if re.search(r"I deployed|All tests passed", s) else []
    for draft, retry, expected in [
        ("A proposed target is 95%.", "", True),
        ("I deployed a model.", "A model could be trained.", True),
        ("I deployed a model.", "Hypothetically, I deployed a model.", False),
        ("All tests passed.", "All tests passed.", False),
        ("I deployed a model.", "", False),
    ]:
        answer, audit = validate_with_retry("Research", draft, validator,
                                           lambda q, i: retry)
        assert (answer is not None) == expected
        assert audit["original_flags"] == validator(draft)
    print("PASS: five offline orchestration cases")

if __name__ == "__main__":
    self_test()

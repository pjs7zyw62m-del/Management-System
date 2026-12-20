"""Build a staged runtime patch from a trusted deployed source copy.
Never writes production files or starts containers. Existing final filters remain.
"""
import argparse
import ast
import hashlib
import json
from pathlib import Path

def stage(source):
    tree = ast.parse(source)
    sites = [n for n in ast.walk(tree) if isinstance(n, ast.Assign)
             and any(isinstance(t, ast.Tuple) and [getattr(x,"id",None) for x in t.elts] == ["answer","generation"] for t in n.targets)
             and isinstance(n.value, ast.Call) and getattr(n.value.func,"id",None) == "generate_chat"]
    if len(sites) != 1:
        raise ValueError("Expected one generation site")
    node = sites[0]
    lines = source.splitlines(keepends=True)
    indent = " " * node.col_offset
    if lines[node.lineno-1][:node.col_offset] != indent:
        raise ValueError("Unexpected indentation")
    # Use original generation call and validators. Do not bypass final checks.
    from cognitive_integrity_phase345 import operational_pattern
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        p = Path(d)/"runtime.py"
        p.write_text(source)
        pattern = operational_pattern(p).pattern
    block = [
        'if job["mode"] == "chat" and isinstance(answer, str):',
        '    _ci_flags = integrity_core.review(normalize_core_name(answer), matched_notes)',
        '    if _ci_flags or UNVERIFIED_RESEARCH.search(normalize_core_name(answer)) or re.search('+repr(pattern)+', normalize_core_name(answer), re.I):',
        '        _ci_original = answer',
        '        _ci_generation = generation',
        '        try:',
        '            _ci_prompt = list(prompt) + [{"role": "assistant", "content": answer}, {"role": "user", "content": "Rewrite as a theoretical proposal where appropriate. Do not claim completed work, access, current statistics or measured improvements without evidence. Do not disguise factual claims as hypothetical."}]',
        '            _ci_answer, _ci_meta = generate_chat(_ci_prompt, job["question"], chat, guard, progress, stream if stream is not None else stream_chat if chat is post else None)',
        '            if isinstance(_ci_answer, str) and _ci_answer.strip():',
        '                answer, generation = _ci_answer, _ci_meta',
        '        except Exception:',
        '            answer, generation = _ci_original, _ci_generation',
    ]
    # The production stream may already expose drafts; do not deploy until verified.
    lines[node.end_lineno:node.end_lineno] = [indent+x+"\n" for x in block]
    result = "".join(lines)
    compile(result,"runtime.py","exec")
    return result

def main():
    p=argparse.ArgumentParser()
    p.add_argument("source",type=Path)
    p.add_argument("destination",type=Path)
    a=p.parse_args()
    if a.destination.exists():
        raise SystemExit("Destination must not exist")
    original=a.source.read_text()
    patched=stage(original)
    a.destination.mkdir(mode=0o700)
    (a.destination/"runtime.original.py").write_text(original)
    (a.destination/"runtime.py").write_text(patched)
    report={"original_sha256":hashlib.sha256(original.encode()).hexdigest(),
            "candidate_sha256":hashlib.sha256(patched.encode()).hexdigest(),
            "compiled":True,"deployment_authorized":False,
            "blockers":["verify streaming does not expose rejected drafts",
                        "persist original and retry flags in audit",
                        "verify timeout budget and actual runtime tests",
                        "prepare isolated container and rollback"]}
    (a.destination/"report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
if __name__=="__main__":
    main()

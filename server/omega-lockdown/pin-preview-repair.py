#!/usr/bin/env python3
"""Reproduce and audit the owner-preview PIN patch without exposing server secrets.

Default operation is verification only. Compare the live files with the exact
transformation of a trusted, pre-repair backup. Does not write or restart services.
"""
import argparse
from pathlib import Path
import hashlib

PREVIEW = "https://preview.blackcellcorp.com"
NAMES = ("blackcell-pin-boards", "blackcell-pin-media")

def transform(source):
    if PREVIEW in source:
        raise ValueError("Expected a pre-repair original")
    changes = (
        ("const origins=new Set([",
         'const origins=new Set(["' + PREVIEW + '",'),
        ('.select("role,active,password_activated_at")',
         '.select("role,active,password_activated_at,clearance_level")'),
        ("  const verified=await db.rpc(",
         '  if(origin==="' + PREVIEW + '" && '
         '(m.role!=="owner" || Number(m.clearance_level)!==7))'
         'return respond(403,{ok:false,code:"OWNER_PREVIEW_ONLY"});\n'
         "  const verified=await db.rpc("),
    )
    for old, new in changes:
        if source.count(old) != 1:
            raise ValueError("Unexpected source version")
        source = source.replace(old, new, 1)
    return source

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--backup", type=Path, required=True)
    p.add_argument("--live", type=Path, default=Path("/opt/blackcell/supabase-project/volumes/functions"))
    args = p.parse_args()
    failed = False
    for name in NAMES:
        try:
            expected = transform((args.backup / (name + ".ts")).read_text()).encode()
            actual = (args.live / name / "index.ts").read_bytes()
            if actual != expected:
                raise ValueError("Live source differs from recorded repair")
            print(name + ": MATCH sha256=" + hashlib.sha256(actual).hexdigest())
        except (OSError, ValueError) as error:
            print(name + ": FAIL (" + str(error) + ")")
            failed = True
    return int(failed)

if __name__ == "__main__":
    raise SystemExit(main())

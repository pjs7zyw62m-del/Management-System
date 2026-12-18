"""Call only after existing owner authorization succeeds."""
import psycopg
from psycopg.rows import dict_row
import json

ACTIONS = frozenset(("global_country_list", "global_country_detail", "global_uniform_detail"))

def registry_dispatch(owner, body):
    if not owner:
        raise ValueError("Owner authorization required")
    action = body.get("action")
    if action not in ACTIONS:
        raise ValueError("Unknown registry action")
    with psycopg.connect("", connect_timeout=5, options="-c statement_timeout=5000 -c default_transaction_read_only=on", row_factory=dict_row) as conn:
        def rows(sql, args=()):
            return json.loads(json.dumps(conn.execute(sql, args).fetchall(), default=str))
        if action == "global_country_list":
            return {"countries": rows("SELECT code, name, military_status FROM vostek_global.countries ORDER BY name")}
        if action == "global_country_detail":
            code = body.get("country_code")
            if not isinstance(code, str) or len(code) != 3 or not code.isascii() or not code.isalpha():
                raise ValueError("Invalid country code")
            branches = rows("SELECT id, name, category, verified FROM vostek_global.military_branches WHERE country_code=%s ORDER BY name", (code.upper(),))
            for branch in branches:
                branch["uniforms"] = rows("SELECT id, name, category, verified FROM vostek_global.uniform_types WHERE branch_id=%s ORDER BY name", (branch["id"],))
            return {"branches": branches}
        uid = body.get("uniform_id")
        if not isinstance(uid, (str, int)) or isinstance(uid, bool) or len(str(uid)) > 128:
            raise ValueError("Invalid uniform ID")
        uniforms = rows("SELECT id, name, category, valid_from, valid_to, verified, source_url FROM vostek_global.uniform_types WHERE id::text=%s", (str(uid),))
        if not uniforms:
            raise ValueError("Uniform not found")
        patterns = rows("SELECT p.name FROM vostek_global.camouflage_patterns p JOIN vostek_global.uniform_pattern_links l ON l.pattern_id=p.id WHERE l.uniform_id::text=%s ORDER BY p.name", (str(uid),))
        anchors = rows("SELECT kind FROM vostek_global.identification_anchors WHERE uniform_id::text=%s", (str(uid),))
        return {"uniform": uniforms[0], "patterns": patterns, "anchors": anchors, "reference_access": "not_granted", "calibration": None}

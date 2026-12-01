#!/usr/bin/env python3
"""Check balance.py against the verdict rules written in SKILL.md (Phase 5)."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from balance import check

ok = total = 0
def t(label, cond, detail=""):
    global ok, total
    total += 1; ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail else ""))

d = lambda f: json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", f)))
cases = [
    ("no input at all is NOT ASSESSED, not HEALTHY", {}, "NOT ASSESSED"),
    ("every value inside its target range is HEALTHY", d("healthy.json"), "HEALTHY"),
    ("player_damage_base 140 against 90-110 is an outlier: CONCERNS", d("outlier.json"), "CONCERNS"),
    ("a weapon better on DPS, range and cost than all others is CRITICAL", d("dominant.json"), "CRITICAL ISSUES"),
    ("currency faucets with no sink is CRITICAL", d("no_sink.json"), "CRITICAL ISSUES"),
    ("a flat stretch and a jump in the power curve are CONCERNS", d("progression.json"), "CONCERNS"),
    ("values with no targets anywhere are NOT ASSESSED", d("no_targets.json"), "NOT ASSESSED"),
    ("a value with no stated range is not judged: NOT ASSESSED", d("unjudged.json"), "NOT ASSESSED"),
    ("first match wins: an outlier outranks an unjudged value", d("mixed.json"), "CONCERNS"),
]
for label, data, want in cases:
    got = check(data)["verdict"]
    t(label, got == want, got)

r = check(d("outlier.json"))
t("the outlier row names value, range and actual", r["outliers"] == [{"value": "player_damage_base", "expected": [90, 110], "actual": 140}])
r = check(d("unjudged.json"))
t("the unjudged value is listed as 'no stated range — not judged'", r["not_judged"] == ["crit_chance: no stated range — not judged"])
r = check(d("progression.json"))
t("the dead zone is located (levels 4-6 gain nothing)", "dead zone ending at level 6" in r["progression"], r["progression"])
t("the power spike is located (level 8, +38)", any(s.startswith("power spike at level 8") for s in r["progression"]))
r = check(d("healthy.json"))
t("economy projection: +70 per hour, +700 after 10 h", r["economy"] == {"in_per_hour": 420, "out_per_hour": 350, "after_10h": 700}, r["economy"])
t("sword and bow trade off, so no dominant weapon", r["degenerate"] == [])
print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)

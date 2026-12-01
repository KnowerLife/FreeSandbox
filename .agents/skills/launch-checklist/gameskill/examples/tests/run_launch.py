#!/usr/bin/env python3
"""Check launch.py against the rules in the launch-checklist SKILL.md."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from launch import scan, decide
FX = os.path.join(os.path.dirname(HERE), "fixtures")
ok = total = 0
def t(label, cond, detail=""):
    global ok, total
    total += 1; ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail else ""))

g = scan(os.path.join(FX, "game"))
t("TODO/FIXME found with locations", g["todo"]["hits"] == ["src/player.gd:2", "src/save.gd:2"], g["todo"].get("line"))
t("print() debug output found", g["debug"]["hits"] == ["src/player.gd:5"], g["debug"].get("line"))
t("hardcoded localhost found", g["devvalues"]["hits"] == ["src/player.gd:3"], g["devvalues"].get("line"))
t("temp_ and placeholder assets found", g["placeholder"]["hits"] == ["assets/placeholder_tiles.png", "assets/temp_boss.png"], g["placeholder"].get("line"))
t("every scan reports its denominator", all(v["line"].startswith("scanned ") for v in g.values()))
c = scan(os.path.join(FX, "clean"))
t("clean project: scanned with 0 hits, not NOT ASSESSED", all(v["status"] == "scanned" and not v["hits"] for v in c.values()), c["todo"]["line"])
e = scan(os.path.join(FX, "empty"))
t("empty project: every scan is NOT ASSESSED, never a green zero", all(v["status"] == "NOT ASSESSED" for v in e.values()), e["todo"]["why"])
for name, want in [("ready", "READY"), ("conditional", "CONDITIONAL"), ("blocked", "NOT READY"),
                   ("unknown", "NOT ASSESSED"), ("unconfirmed", "NOT ASSESSED")]:
    got = decide(open(os.path.join(FX, name + ".md"), encoding="utf-8").read())
    t(f"{name}.md decides {want}", got == want, got)
print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)

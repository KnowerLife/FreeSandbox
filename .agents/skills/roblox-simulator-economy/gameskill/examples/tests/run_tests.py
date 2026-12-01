#!/usr/bin/env python3
"""GameSkill checks for roblox-simulator-economy with Lune 0.11.0 (outside Roblox Studio): the skill's own tests,
the pacing calculator on the default config and on our tuned Lantern Orchard config, its input errors, and our
property checks of economy_math.luau. Prints PASS/FAIL lines. LUNE= path to the lune binary (default: lune)."""
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

LUNE = os.environ.get("LUNE", "lune")
EX = Path(__file__).resolve().parent.parent
ROOT = EX.parent.parent
SKILL = ROOT if (ROOT / "SKILL.md").exists() else ROOT / "upstream"
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok)
    failed += not ok
    print(f"PASS {name}" if ok else f"FAIL {name}: {str(detail)[-600:]}")


def lune(*args):
    p = subprocess.run([LUNE, "run", *args], cwd=SKILL, capture_output=True, text=True, timeout=120)
    return p.returncode, p.stdout + p.stderr


def ratios(out):
    sec = out.split("Rebirth pacing", 1)[-1].split("Offline", 1)[0]
    return [float(x) for x in re.findall(r"x(\d+\.\d+)\s*$", sec, re.M)]


rc, out = lune("scripts/test_economy_math.luau")
m = re.search(r"(\d+) passed, (\d+) failed", out)
check(f"the skill's own economy_math tests pass ({m.group(1) if m else '?'} tests)", rc == 0 and m and m.group(2) == "0", out)

rc, out = lune("scripts/balance.luau", "--help")
check("balance.luau --help exits 0 and lists the fields", rc == 0 and "requirementGrowth" in out, out)

with tempfile.TemporaryDirectory() as td:
    td = Path(td)
    rc, defaults = lune("scripts/balance.luau", "--print-defaults")
    (td / "defaults.json").write_text(defaults)
    rc, out = lune("scripts/balance.luau", str(td / "defaults.json"))
    r = ratios(out)
    check("default numbers are flagged by the skill's own target: rebirth waits grow x2.0+ (rebirth 8 takes months)",
          rc == 0 and len(r) == 7 and min(r) >= 2.0 and "137d" in out, out)

    rc1, o1 = lune("scripts/balance.luau", str(td / "missing.json"))
    (td / "bad.json").write_text("{ not json")
    rc2, o2 = lune("scripts/balance.luau", str(td / "bad.json"))
    (td / "range.json").write_text(defaults.replace('"costGrowth": 1.15', '"costGrowth": -2'))
    rc3, o3 = lune("scripts/balance.luau", str(td / "range.json"))
    check("balance.luau exits 1 on a missing file, invalid JSON and an out-of-range field", rc1 == 1 and rc2 == 1 and rc3 == 1, o1 + o2 + o3)

rc, out = lune("scripts/balance.luau", str(EX / "lantern-orchard.json"))
r = ratios(out)
check(f"Lantern Orchard tuned: every rebirth takes x1.0-x1.5 the last ({', '.join(f'x{v:.2f}' for v in r)})",
      rc == 0 and len(r) == 7 and all(1.0 <= v <= 1.5 for v in r), out)
waits = re.findall(r"^\s+(\d+)\s+\S+\s+\S+\s+\S+\s+(\d+)s\s*$", out.split("Rebirth pacing")[0], re.M)
early = [int(w) for lvl, w in waits if int(lvl) <= 10]
check("Lantern Orchard: the first 10 upgrades take 3-10 s each", len(early) == 10 and all(3 <= w <= 10 for w in early), out)
check("Lantern Orchard: offline is capped at 10 h at 35% efficiency", "10 h cap at 35% efficiency" in out, out)
rows = [l.split() for l in out.split("Rebirth pacing")[1].splitlines()[2:10]]
print("INFO Lantern Orchard rebirth waits: " + ", ".join(" ".join(r[3:-1]) for r in rows if len(r) >= 5))

with tempfile.TemporaryDirectory() as td:
    shutil.copy(SKILL / "scripts" / "economy_math.luau", Path(td) / "economy_math.luau")
    shutil.copy(EX / "tests" / "orchard_props.luau", Path(td) / "orchard_props.luau")
    rc, out = lune(str(Path(td) / "orchard_props.luau"))
for line in out.splitlines():
    if line.startswith(("PASS ", "FAIL ")):
        print(line)
        passed += line.startswith("PASS ")
        failed += line.startswith("FAIL ")
if rc != 0 or "PASS" not in out:
    check("orchard_props.luau runs", False, out)

print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)

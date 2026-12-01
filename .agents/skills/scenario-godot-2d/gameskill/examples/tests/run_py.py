#!/usr/bin/env python3
"""Check the Python side of gd_2d.py against the numbers SKILL.md states."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
SK = ROOT if os.path.isfile(os.path.join(ROOT, "SKILL.md")) else os.path.join(ROOT, "upstream")
sys.path.insert(0, os.path.join(SK, "scripts"))
import gd_2d  # noqa: E402

ok = total = 0
def check(label, cond, detail=""):
    global ok, total
    total += 1; ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail != "" else ""))

j = gd_2d.jump_params(56, 0.35, 0.28)
check("jump_params: gravity_up = 2h/t^2 = 914.3", abs(j["gravity_up"] - 914.2857) < 0.01, round(j["gravity_up"], 2))
check("jump_params: take-off speed -2h/t = -320", abs(j["jump_velocity"] + 320) < 1e-6, j["jump_velocity"])
check("jump_params: compensated speed adds g*dt/2 at 60 ticks", abs(j["jump_velocity_compensated_60"] - (-320 - 914.2857 / 120)) < 0.01, round(j["jump_velocity_compensated_60"], 3))
sizes = [(1280, 720), (1920, 1080), (2560, 1440), (3840, 2160)]
for base in ((640, 360), (320, 180)):
    r = gd_2d.integer_scales(base, sizes)
    check(f"{base[0]}x{base[1]} integer-scales to 720p/1080p/1440p/4K with no bars",
          all(x["bars"] == [0, 0] and x["scale"] == x["fractional"] for x in r), [x["scale"] for x in r])
r = gd_2d.integer_scales((640, 360), [(3840, 2159)])[0]
check("a 1 px strip drops 640x360 on 4K from 6x to 5x", r["scale"] == 5, r)
r = gd_2d.integer_scales((320, 180), [(1366, 768)])[0]
check("1366x768 at 320x180: 4x with 43 px and 24 px bars", r["scale"] == 4 and r["bars"] == [43, 24], r)
m = gd_2d.blob47_masks()
check("blob47_masks gives 47 distinct masks", len(m) == 47 and len(set(m)) == 47, len(m))
print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)

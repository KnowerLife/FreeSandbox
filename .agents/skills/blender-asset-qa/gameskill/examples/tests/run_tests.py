#!/usr/bin/env python3
"""Exercise blender-asset-qa's qa_check.py and review_shots.py on the Lantern Moth scene.

  BLENDER=/path/to/blender python3 tests/run_tests.py
"""
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EX = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(EX, "..", ".."))
SCRIPTS = os.path.join(ROOT, "scripts") if os.path.isfile(os.path.join(ROOT, "SKILL.md")) \
    else os.path.join(ROOT, "upstream", "scripts")
B = os.environ.get("BLENDER", "blender")
OUT = os.path.join(EX, "out")
BLEND = os.path.join(OUT, "test.blend")
ok = total = 0


def check(label, cond, detail=""):
    global ok, total
    total += 1
    ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail != "" else ""), flush=True)


def blender(*args):
    r = subprocess.run([B, "-b", *args], capture_output=True, text=True, timeout=300)
    lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
    return r.returncode, (json.loads(lines[-1][8:]) if lines else {"raw": r.stdout[-800:] + r.stderr[-800:]})


def qa(profile, *objs, extra=()):
    return blender(BLEND, "-P", os.path.join(SCRIPTS, "qa_check.py"), "--",
                   "--objects", *objs, "--profile", profile, *extra)


def inspect(path, *names):
    return blender("--factory-startup", "-P", os.path.join(HERE, "inspect.py"), "--", path, *names)[1]


shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT, exist_ok=True)
r = subprocess.run([B, "-b", "--factory-startup", "-P", os.path.join(HERE, "build_scene.py"), "--", BLEND],
                   capture_output=True, text=True, timeout=300)
check("scene builds and saves", r.returncode == 0 and os.path.exists(BLEND), r.stderr[-300:])
print("INFO", subprocess.run([B, "--version"], capture_output=True, text=True).stdout.split("\n")[0])

# --- inspect the built scene ---------------------------------------------------------
info = inspect(BLEND)
objs = info.get("objects", {})
check("Lantern is grounded at z=0 (ground_z rule)", objs.get("Lantern", {}).get("min_z", 1) >= -1e-4
      and objs.get("Lantern", {}).get("min_z", 1) <= 1e-3, str(objs.get("Lantern", {}).get("min_z")))
check("Lantern has UVs and materials (uv_maps rule)", objs.get("Lantern", {}).get("uv_maps", 0) >= 1
      and objs.get("Lantern", {}).get("materials", 0) >= 1)
check("Moth has armature + vertex groups (weights rule)", objs.get("Moth", {}).get("has_armature")
      and objs.get("Moth", {}).get("vertex_groups", 0) >= 3)
check("BadProp has unapplied scale (unapplied scale rule)", any(abs(s - 1) > 1e-3
      for s in objs.get("BadProp", {}).get("scale", [1, 1, 1])))

# --- qa_check: clean assets pass -----------------------------------------------------
code, res = qa("game", "Lantern")
check("qa_check Lantern passes game profile", code == 0 and res.get("pass") is True,
      str(res.get("errors", res))[:300])
code, res = qa("game", "Stone")
check("qa_check Stone passes game profile", code == 0 and res.get("pass") is True,
      str(res.get("errors", res))[:300])
code, res = qa("game", "Moth")
check("qa_check Moth passes game profile (weights ok)", code == 0 and res.get("pass") is True,
      str(res.get("errors", res))[:300])

# --- qa_check: broken prop is caught -------------------------------------------------
code, res = qa("game", "BadProp")
errs = " ".join(res.get("errors", []))
check("qa_check flags unapplied scale on BadProp", "unapplied scale" in errs, errs[:300])
check("qa_check flags inward normals on BadProp", "normals pointing inward" in errs, errs[:300])
check("qa_check flags missing UV map on BadProp", "no UV map" in errs, errs[:300])
check("qa_check flags n-gons on BadProp", "n-gons" in errs or "n-gons" in " ".join(res.get("warnings", [])),
      errs[:300])
check("qa_check flags floating island on BadProp", "floating" in errs.lower(), errs[:300])
check("qa_check flags z-fighting on BadProp", "z-fighting" in errs.lower(), errs[:300])
check("qa_check returns pass=false for BadProp", res.get("pass") is False)

# --- profile differences -------------------------------------------------------------
code, res = qa("game", "Shade")
check("open shade passes game profile (boundary skipped, n-gon only a warning)",
      res.get("pass") is True and any("n-gon" in w for w in res.get("warnings", [])),
      str(res)[:300])
code, res = qa("print", "Shade")
check("print profile requires watertight (boundary rule)", res.get("pass") is False
      and any("boundary" in e for e in res.get("errors", [])), str(res.get("errors"))[:300])
code, res = qa("roblox", "Shade")
check("roblox profile rejects n-gons (ngons rule)", res.get("pass") is False
      and any("n-gon" in e for e in res.get("errors", [])), str(res.get("errors"))[:300])

# --- review_shots: renders a contact sheet -------------------------------------------
sheet = os.path.join(OUT, "review.png")
code, res = blender(BLEND, "-P", os.path.join(SCRIPTS, "review_shots.py"), "--",
                    "--objects", "Lantern", "Moth", "Stone", "--mode", "random",
                    "--views", "front", "three_quarter", "--out", sheet, "--res", "256")
check("review_shots random mode writes a sheet", code == 0 and os.path.exists(sheet)
      and os.path.getsize(sheet) > 1000, str(res)[:300])
code, res = blender(BLEND, "-P", os.path.join(SCRIPTS, "review_shots.py"), "--",
                    "--objects", "Lantern", "--mode", "wire", "--views", "front",
                    "--out", os.path.join(OUT, "wire.png"), "--res", "256")
check("review_shots wire mode writes a sheet", code == 0 and os.path.exists(os.path.join(OUT, "wire.png")))

# --- fix loop: apply scale, recalc normals, unwrap, weld, then re-check --------------
fix = os.path.join(HERE, "fix_bad.py")
r = subprocess.run([B, "-b", BLEND, "-P", fix, "--", os.path.join(OUT, "fixed.blend")],
                   capture_output=True, text=True, timeout=300)
check("fix script runs", r.returncode == 0 and os.path.exists(os.path.join(OUT, "fixed.blend")),
      r.stderr[-300:])
code, res = blender(os.path.join(OUT, "fixed.blend"), "-P", os.path.join(SCRIPTS, "qa_check.py"), "--",
                    "--objects", "BadProp", "--profile", "game")
check("fixed BadProp passes game profile (fix loop)", res.get("pass") is True,
      str(res.get("errors"))[:300])

print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)

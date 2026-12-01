#!/usr/bin/env python3
"""Exercise the blender-facial-shapekeys skill scripts on the Lantern Moth scene.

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
SK = os.path.join(SCRIPTS, "shapekeys.py")
ok = total = 0

ARKIT = [
    "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
    "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
    "eyeBlinkLeft", "eyeBlinkRight", "eyeLookDownLeft", "eyeLookDownRight", "eyeLookInLeft",
    "eyeLookInRight", "eyeLookOutLeft", "eyeLookOutRight", "eyeLookUpLeft", "eyeLookUpRight",
    "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight",
    "jawForward", "jawLeft", "jawOpen", "jawRight",
    "mouthClose", "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight",
    "mouthFunnel", "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight", "mouthPressLeft",
    "mouthPressRight", "mouthPucker", "mouthRight", "mouthRollLower", "mouthRollUpper",
    "mouthShrugLower", "mouthShrugUpper", "mouthSmileLeft", "mouthSmileRight", "mouthStretchLeft",
    "mouthStretchRight", "mouthUpperUpLeft", "mouthUpperUpRight", "noseSneerLeft", "noseSneerRight",
    "tongueOut",
]
VISEMES = ["viseme_sil", "viseme_PP", "viseme_FF", "viseme_TH", "viseme_DD", "viseme_kk", "viseme_CH",
           "viseme_SS", "viseme_nn", "viseme_RR", "viseme_aa", "viseme_E", "viseme_I", "viseme_O", "viseme_U"]


def check(label, cond, detail=""):
    global ok, total
    total += 1
    ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail != "" else ""), flush=True)


def blender(*args):
    r = subprocess.run([B, "-b", *args], capture_output=True, text=True, timeout=300)
    lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
    return r.returncode, (json.loads(lines[-1][8:]) if lines else
                          {"raw": r.stdout[-800:] + r.stderr[-800:]})


def sk(*args, src=None, save=None):
    """Run shapekeys.py on a blend (default: the plain test scene); optionally save to a new file."""
    extra = ["--save", save] if save else []
    return blender(src or BLEND, "-P", SK, "--", "--mesh", "Head", *args, *extra)


def inspect(path):
    return blender("--factory-startup", "-P", os.path.join(HERE, "inspect.py"), "--", path)[1]


shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT, exist_ok=True)
r = subprocess.run([B, "-b", "--factory-startup", "-P", os.path.join(HERE, "build_scene.py"), "--", BLEND],
                   capture_output=True, text=True, timeout=300)
check("scene builds and saves", r.returncode == 0 and os.path.exists(BLEND), r.stderr[-300:])
print("INFO", subprocess.run([B, "--version"], capture_output=True, text=True).stdout.split("\n")[0])

# 1. --create arkit makes exactly the 52 ARKit keys, named case-sensitively.
code, res = sk("--create", "arkit", save=os.path.join(OUT, "arkit.blend"))
check("create arkit: script reports ok and 52 keys", code == 0 and res.get("ok") and res.get("created") == 52,
      str(res)[:300])
info = inspect(os.path.join(OUT, "arkit.blend"))
names = info.get("names", [])
check("create arkit: all 52 ARKit names present, exact case", all(n in names for n in ARKIT) and len(ARKIT) == 52,
      f"missing={[n for n in ARKIT if n not in names][:5]}")
check("create arkit: no extra keys beyond Basis + ARKit", sorted(names) == sorted(["Basis"] + ARKIT),
      f"count={len(names)}")
check("create arkit: keys are relative (exportable)", info.get("relative") is True, str(info.get("relative")))

# 2. --report lists every key as unsculpted right after creation.
code, res = sk("--report", src=os.path.join(OUT, "arkit.blend"))
check("report: fresh keys all unsculpted", code == 0 and len(res.get("unsculpted", [])) == 52,
      f"unsculpted={len(res.get('unsculpted', []))}")
check("report: arkit_missing empty", res.get("arkit_missing") == [], str(res.get("arkit_missing"))[:200])

# 3. Sculpt one key (jawOpen) by hand, then report must see it as done.
sculpt = os.path.join(OUT, "sculpt.py")
with open(sculpt, "w") as f:
    f.write(
        "import bpy, sys\n"
        "bpy.ops.wm.open_mainfile(filepath=bpy.path.abspath(sys.argv[sys.argv.index('--')+1]))\n"
        "ob = bpy.data.objects['Head']\n"
        "kbs = ob.data.shape_keys.key_blocks\n"
        "# mesh coords are local: the head sphere is centred on 0, radius 0.5, face towards -Y\n"
        "for v in kbs['jawOpen'].data:\n"
        "    if v.co.z < -0.15:\n"
        "        v.co.z -= 0.08\n"
        "blink = ob.shape_key_add(name='eyeBlink', from_mix=False)  # symmetric source key to split\n"
        "for v in blink.data:\n"
        "    if 0.05 < v.co.z < 0.25 and v.co.y < -0.3:\n"
        "        v.co.z -= 0.03\n"
        "for v in kbs['browDownLeft'].data:  # character left = +X\n"
        "    if v.co.x > 0.05 and v.co.z > 0.2 and v.co.y < -0.2:\n"
        "        v.co.z -= 0.03\n"
        "bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(sys.argv[sys.argv.index('--')+2]))\n")
r = subprocess.run([B, "-b", "--factory-startup", "-P", sculpt, "--", os.path.join(OUT, "arkit.blend"),
                    os.path.join(OUT, "sculpted.blend")], capture_output=True, text=True, timeout=300)
check("sculpt helper runs", r.returncode == 0, r.stderr[-300:])
code, res = blender(os.path.join(OUT, "sculpted.blend"), "-P", SK, "--", "--mesh", "Head", "--report")
check("report: sculpted jawOpen has max offset > 0", res.get("max_offset", {}).get("jawOpen", 0) > 0.05,
      str(res.get("max_offset", {}).get("jawOpen")))
check("report: jawOpen no longer unsculpted", "jawOpen" not in res.get("unsculpted", []),
      str(res.get("unsculpted", []))[:120])

# 4. --split eyeBlink -> eyeBlinkLeft/Right with a soft blend across X=0.
SCULPTED = os.path.join(OUT, "sculpted.blend")
code, res = sk("--split", "eyeBlink", "--falloff", "0.05", src=SCULPTED, save=os.path.join(OUT, "split.blend"))
check("split: returns Left/Right names", code == 0 and res.get("split") == ["eyeBlinkLeft", "eyeBlinkRight"],
      str(res.get("split")))
info = inspect(os.path.join(OUT, "split.blend"))
check("split: both halves exist and are sculpted", all(info.get("max_offset", {}).get(n, 0) > 0
      for n in ("eyeBlinkLeft", "eyeBlinkRight")), str(info.get("max_offset", {}))[:200])
# The split must be complementary: Left + Right == original delta on every vertex.
comp = os.path.join(OUT, "complement.py")
with open(comp, "w") as f:
    f.write(
        "import bpy, sys, json\n"
        "bpy.ops.wm.open_mainfile(filepath=bpy.path.abspath(sys.argv[sys.argv.index('--')+1]))\n"
        "kb = bpy.data.objects['Head'].data.shape_keys.key_blocks\n"
        "b, s, l, r = kb[0], kb['eyeBlink'], kb['eyeBlinkLeft'], kb['eyeBlinkRight']\n"
        "err = max(((l.data[i].co - b.data[i].co) + (r.data[i].co - b.data[i].co)\n"
        "           - (s.data[i].co - b.data[i].co)).length for i in range(len(b.data)))\n"
        "print('@@JSON@@' + json.dumps({'err': err}))\n")
r = subprocess.run([B, "-b", "--factory-startup", "-P", comp, "--", os.path.join(OUT, "split.blend")],
                   capture_output=True, text=True, timeout=300)
lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
err = json.loads(lines[-1][8:])["err"] if lines else 1.0
check("split: Left + Right reconstruct the source delta", err < 1e-4, f"err={err}")

# 5. --mirror browDownLeft -> browDownRight, topology-independent.
code, res = sk("--mirror", "browDownLeft", src=SCULPTED, save=os.path.join(OUT, "mirror.blend"))
check("mirror: reports from/to", code == 0 and res.get("mirrored", {}).get("to") == "browDownRight",
      str(res.get("mirrored"))[:200])
info = inspect(os.path.join(OUT, "mirror.blend"))
check("mirror: browDownRight exists and is sculpted", info.get("max_offset", {}).get("browDownRight", 0) > 0,
      str(info.get("max_offset", {}).get("browDownRight")))

# 6. --drivers FaceCtrl: one 0..1 custom property per key, SINGLE_PROP driver on the Key ID.
code, res = sk("--drivers", "FaceCtrl", src=os.path.join(OUT, "arkit.blend"), save=os.path.join(OUT, "drivers.blend"))
check("drivers: controller created with one prop per key", code == 0 and res.get("drivers", {}).get("count") == 52,
      str(res.get("drivers"))[:200])
info = inspect(os.path.join(OUT, "drivers.blend"))
props = info.get("ctrl_props", [])
check("drivers: FaceCtrl has 52 custom properties", len(props) == 52, f"props={len(props)}")
drv = info.get("drivers", {})
check("drivers: every key has a SINGLE_PROP driver on the Key ID",
      len(drv) == 52 and all(d["type"] == "AVERAGE" and "SINGLE_PROP" in d["vars"] for d in drv.values()),
      f"drivers={len(drv)}")

# 7. --create visemes makes the 15 Oculus visemes.
code, res = sk("--create", "visemes", save=os.path.join(OUT, "visemes.blend"))
info = inspect(os.path.join(OUT, "visemes.blend"))
names = info.get("names", [])
check("create visemes: 15 viseme keys present", code == 0 and all(n in names for n in VISEMES),
      f"missing={[n for n in VISEMES if n not in names][:5]}")

# 8. Skill rule: applying a modifier on a mesh with shape keys fails; use modifier_apply_as_shapekey.
mod = os.path.join(OUT, "modifier.py")
with open(mod, "w") as f:
    f.write(
        "import bpy, sys, json\n"
        "bpy.ops.wm.open_mainfile(filepath=bpy.path.abspath(sys.argv[sys.argv.index('--')+1]))\n"
        "ob = bpy.data.objects['Head']\n"
        "bpy.context.view_layer.objects.active = ob\n"
        "ob.select_set(True)\n"
        "m = ob.modifiers.new('Subsurf', 'SUBSURF')\n"
        "m.levels = 1\n"
        "try:\n"
        "    bpy.ops.object.modifier_apply(modifier=m.name)\n"
        "    plain = 'applied'\n"
        "except RuntimeError:\n"
        "    plain = 'failed'\n"
        "ob.modifiers.remove(m)\n"
        "n = len(ob.data.shape_keys.key_blocks)\n"
        "c = ob.modifiers.new('Squash', 'CAST')  # a deforming modifier can become a key\n"
        "c.factor = 0.3\n"
        "bpy.ops.object.modifier_apply_as_shapekey(modifier=c.name, keep_modifier=False)\n"
        "print('@@JSON@@' + json.dumps({'plain': plain, 'keys_before': n,\n"
        "      'keys_after': len(ob.data.shape_keys.key_blocks)}))\n")
r = subprocess.run([B, "-b", "--factory-startup", "-P", mod, "--", os.path.join(OUT, "arkit.blend")],
                   capture_output=True, text=True, timeout=300)
lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
mres = json.loads(lines[-1][8:]) if lines else {}
check("rule: modifier_apply fails on a shape-keyed mesh", mres.get("plain") == "failed", str(mres)[:200])
check("rule: modifier_apply_as_shapekey adds a key instead",
      mres.get("keys_after", 0) == mres.get("keys_before", -1) + 1, str(mres)[:200])

# 9. Skill rule: combination key jawOpen_mouthSmile driven by SCRIPTED a*b from the two key values.
combo = os.path.join(OUT, "combo.py")
with open(combo, "w") as f:
    f.write(
        "import bpy, sys, json\n"
        "bpy.ops.wm.open_mainfile(filepath=bpy.path.abspath(sys.argv[sys.argv.index('--')+1]))\n"
        "ob = bpy.data.objects['Head']\n"
        "kb = ob.data.shape_keys.key_blocks\n"
        "combo = ob.shape_key_add(name='jawOpen_mouthSmile', from_mix=False)\n"
        "for i, v in enumerate(combo.data):\n"
        "    v.co.z -= 0.02\n"
        "fc = combo.driver_add('value')\n"
        "d = fc.driver\n"
        "d.type = 'SCRIPTED'\n"
        "for name in ('jawOpen', 'mouthSmileLeft'):\n"
        "    var = d.variables.new()\n"
        "    var.name = 'a' if name == 'jawOpen' else 'b'\n"
        "    var.type = 'SINGLE_PROP'\n"
        "    var.targets[0].id_type = 'KEY'\n"
        "    var.targets[0].id = ob.data.shape_keys\n"
        "    var.targets[0].data_path = 'key_blocks[\"%s\"].value' % name\n"
        "d.expression = 'a*b'\n"
        "kb['jawOpen'].value = 1.0\n"
        "kb['mouthSmileLeft'].value = 0.5\n"
        "bpy.context.view_layer.update()\n"
        "print('@@JSON@@' + json.dumps({'value': round(combo.value, 4),\n"
        "      'expr': d.expression, 'simple': d.is_simple_expression}))\n")
r = subprocess.run([B, "-b", "--factory-startup", "-P", combo, "--", os.path.join(OUT, "sculpted.blend")],
                   capture_output=True, text=True, timeout=300)
lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
cres = json.loads(lines[-1][8:]) if lines else {}
check("rule: combination key driven by a*b evaluates to 0.5", abs(cres.get("value", -1) - 0.5) < 1e-3,
      str(cres)[:200])
check("rule: combination expression is simple (no Python auto-run)", cres.get("simple") is True, str(cres)[:200])

# 10. Skill rule: head <= 4000 tris for Roblox dynamic heads.
info = inspect(os.path.join(OUT, "arkit.blend"))
check("rule: head mesh under 4000 tris", 0 < info.get("tris", 10 ** 9) <= 4000, f"tris={info.get('tris')}")

print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)

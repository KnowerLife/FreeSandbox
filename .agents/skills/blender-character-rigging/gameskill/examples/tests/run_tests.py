#!/usr/bin/env python3
"""Exercise the blender-character-rigging skill scripts on a 'Lantern Moth' scene.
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


def blender(*args, timeout=300):
    r = subprocess.run([B, "-b", *args], capture_output=True, text=True, timeout=timeout)
    lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
    return r.returncode, (json.loads(lines[-1][8:]) if lines else
                          {"raw": (r.stdout[-800:] + r.stderr[-800:])})


def script(name, *args):
    return blender(BLEND, "-P", os.path.join(SCRIPTS, name), "--", *args)


def inspect(path, armature=None):
    extra = ["--armature", armature] if armature else []
    return blender("--factory-startup", "-P", os.path.join(HERE, "inspect.py"), "--", path, *extra)[1]


shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT, exist_ok=True)
r = subprocess.run([B, "-b", "--factory-startup", "-P", os.path.join(HERE, "build_scene.py"), "--", BLEND],
                   capture_output=True, text=True, timeout=300)
check("build_scene.py builds the Lantern Moth scene", r.returncode == 0 and os.path.exists(BLEND),
      r.stderr[-300:])
print("INFO", subprocess.run([B, "--version"], capture_output=True, text=True).stdout.split("\n")[0])

# 1. rigify_build --add basic_human --fit Body
code, res = script("rigify_build.py", "--add", "basic_human", "--fit", "Body", "--save", BLEND)
check("rigify_build --add basic_human --fit Body returns ok", code == 0 and res.get("ok") is True, res)
check("rigify_build --fit scales metarig to mesh height (fit_scale > 0)",
      isinstance(res.get("fit_scale"), (int, float)) and res["fit_scale"] > 0, res.get("fit_scale"))
meta_name = res.get("metarig")
check("rigify_build names the metarig META_Body", meta_name == "META_Body", meta_name)

# 2. generate the control rig
code, res = script("rigify_build.py", "--metarig", meta_name, "--fit", "Body", "--generate", "--save", BLEND)
check("rigify_build --generate produces RIG_Body", code == 0 and res.get("rig") == "RIG_Body", res)
rig_name = res.get("rig")
check("generated rig has DEF deform bones", isinstance(res.get("deform_bones"), int) and res["deform_bones"] > 0,
      res.get("deform_bones"))

# 3. bind the mesh
code, res = script("bind_mesh.py", "--armature", rig_name, "--meshes", "Body", "--limit", "4", "--save", BLEND)
check("bind_mesh returns ok for Body", code == 0 and res.get("ok") is True, res)
body_info = (res.get("meshes") or {}).get("Body", {})
check("bind_mesh leaves no unweighted verts on Body", body_info.get("unweighted_verts") == 0, body_info)
check("bind_mesh limits influences to <= 4", isinstance(body_info.get("max_influences"), int)
      and body_info["max_influences"] <= 4, body_info.get("max_influences"))

# 4. rig_check on the control rig
code, res = script("rig_check.py", "--armature", rig_name, "--meshes", "Body", "--profile", "game")
check("rig_check reports pass on skinned Body", code == 0 and res.get("pass") is True, res.get("errors"))
skin = (res.get("skin") or {}).get("Body", {})
check("rig_check sees 0 unweighted verts on Body", skin.get("unweighted") == 0, skin.get("unweighted"))
check("rig_check sees 0 verts over 4 influences", skin.get("over_4") == 0, skin.get("over_4"))

# 5. game skeleton
code, res = script("rigify_build.py", "--rig", rig_name, "--game-skeleton", "--save", BLEND)
gs = res.get("game_skeleton") or {}
check("rigify_build --game-skeleton builds GAME_RIG_Body", code == 0 and gs.get("name") == "GAME_RIG_Body", res)
check("game skeleton re-targets the skinned Body mesh", "Body" in (gs.get("retargeted_meshes") or []), gs)

# 6. inspect the saved file
info = inspect(BLEND, armature="GAME_RIG_Body")
g = info.get("armatures", {}).get("GAME_RIG_Body", {})
check("GAME_RIG_Body has a single root bone named 'root'", g.get("roots") == ["root"], g.get("roots"))
check("GAME_RIG_Body DEF bones have no DEF- prefix", all(not n.startswith("DEF-") for n in g.get("names", [])),
      [n for n in g.get("names", []) if n.startswith("DEF-")][:5])
check("GAME_RIG_Body armature object scale is 1", all(abs(s - 1) < 1e-4 for s in g.get("scale", [1])),
      g.get("scale"))
body = info.get("objects", {}).get("Body", {})
check("Body armature modifier points at GAME_RIG_Body",
      any(m.get("object") == "GAME_RIG_Body" for m in body.get("modifiers", [])), body.get("modifiers"))

# 7. rig_check on the game skeleton with unity profile
code, res = script("rig_check.py", "--armature", "GAME_RIG_Body", "--meshes", "Body", "--profile", "unity")
check("rig_check --profile unity returns ok on GAME_RIG_Body", code == 0 and res.get("ok") is True, res)
check("rig_check unity maps Hips and Head humanoid bones",
      (res.get("profile", {}).get("humanoid_map", {}) or {}).get("Hips") is not None
      and (res.get("profile", {}).get("humanoid_map", {}) or {}).get("Head") is not None,
      res.get("profile", {}).get("humanoid_map"))

# 8. stress poses
code, res = script("stress_poses.py", "--armature", rig_name, "--save", BLEND)
check("stress_poses creates QA_Stress action", code == 0 and res.get("action") == "QA_Stress", res)
check("stress_poses covers frames 1..50", res.get("frames") == [1, 10, 20, 30, 40, 50], res.get("frames"))
info2 = inspect(BLEND)
check("QA_Stress action is saved in the .blend", "QA_Stress" in info2.get("actions", []), info2.get("actions"))

# 9. clear stress poses
code, res = script("stress_poses.py", "--armature", rig_name, "--clear", "--save", BLEND)
check("stress_poses --clear removes QA_Stress", code == 0 and res.get("cleared") is True
      and "QA_Stress" not in inspect(BLEND).get("actions", []), res)

print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)

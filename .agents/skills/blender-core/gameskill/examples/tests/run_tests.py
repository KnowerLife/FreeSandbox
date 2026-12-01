#!/usr/bin/env python3
"""Exercise the blender-core skill's own scripts (env_report.py, run_in_blender.py)
on the Lantern Moth scene, plus the skill's stated procedures (data API, temp_override,
enum discovery, channelbag fcurves, evaluated mesh, save/abspath).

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
BLEND = os.path.join(OUT, "lantern_moth.blend")
ok = total = 0


def check(label, cond, detail=""):
    global ok, total
    total += 1
    ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail != "" else ""), flush=True)


def run(cmd, env=None):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=300, env=env)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(cmd, 124, "", "timeout")


def blender(*args):
    """Run Blender headless; return (code, last @@JSON@@ dict or raw tail)."""
    r = run([B, "-b", *args])
    lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
    data = json.loads(lines[-1][8:]) if lines else {"raw": (r.stdout + r.stderr)[-800:]}
    return r.returncode, data


def inspect(path):
    return blender("--factory-startup", "-P", os.path.join(HERE, "inspect.py"), "--", path)[1]


def close(a, b, tol=0.01):
    return a is not None and all(abs(x - y) <= tol * max(1, abs(y)) for x, y in zip(a, b))


shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT, exist_ok=True)

# --- Build the scene ---
r = run([B, "-b", "--factory-startup", "-P", os.path.join(HERE, "build_scene.py"), "--", BLEND])
check("build_scene.py writes the .blend (data API, no operators for meshes)",
      r.returncode == 0 and os.path.exists(BLEND) and os.path.getsize(BLEND) > 0,
      (r.stdout + r.stderr)[-300:])
info = inspect(BLEND)
objs = info.get("objects", {})

# --- Rule: 1 unit = 1 m, metric units ---
check("units: metric, scale_length 1.0 (rule 'Scale: 1 unit = 1 m')",
      info.get("units", {}).get("system") == "METRIC" and close([info["units"]["scale"]], [1.0]))

# --- Rule: never trust default names; explicit names + collections ---
need = {"SM_MothBody", "SM_Wing_L", "SM_Wing_R", "SM_Lantern", "SM_Ground", "RIG_Moth", "CAM_Main"}
check("naming: explicit SM_/RIG_/CAM_ names exist (rule 'Never trust default names')",
      need <= set(objs), sorted(need - set(objs)))
check("collections: CHR_Moth and PROP_Garden hold the right objects (scene-setup routing)",
      "CHR_Moth" in info.get("collections", []) and "PROP_Garden" in info.get("collections", [])
      and "CHR_Moth" in objs.get("SM_MothBody", {}).get("collections", [])
      and "PROP_Garden" in objs.get("SM_Lantern", {}).get("collections", []))

# --- Rule: data API over operators -> meshes exist with real geometry ---
check("data API: moth body is a real mesh with tris and a material",
      objs.get("SM_MothBody", {}).get("tris", 0) > 0 and objs["SM_MothBody"].get("materials"))

# --- Rule: apply scale before rigging/export (stones were scaled) ---
stones = [n for n in objs if n.startswith("SM_Stone_")]
check("scale: garden stones are non-uniformly scaled in the source (needs transform_apply)",
      len(stones) == 3 and any(not close(objs[s]["scale"], [1, 1, 1]) for s in stones))

# --- Rule: armature parenting + vertex group weights ---
check("rigging: body parented to RIG_Moth with ARMATURE modifier and 'body' vgroup",
      objs.get("SM_MothBody", {}).get("parent") == "RIG_Moth"
      and "ARMATURE" in objs["SM_MothBody"].get("modifiers", [])
      and "body" in objs["SM_MothBody"].get("vgroups", []))
check("rigging: RIG_Moth has root+body bones (bone collections era, no bone layers)",
      objs.get("RIG_Moth", {}).get("bones") == ["root", "body"], objs.get("RIG_Moth", {}).get("bones"))

# --- Rule: 5.x action fcurves live in channelbags ---
acts = info.get("actions", {})
lan_paths = acts.get("SM_LanternAction", [])
check("animation: lantern action has location fcurves via channelbag (5.x action slots)",
      any(p == "location" for p in lan_paths), lan_paths)
check("animation: frame range 1-60 at 24 fps",
      info.get("frame_range") == [1, 60, 24], info.get("frame_range"))

# --- Skill script: env_report.py (real CLI, prints @@JSON@@) ---
code, env = blender(BLEND, "-P", os.path.join(SCRIPTS, "env_report.py"))
check("env_report.py: returns ok JSON with version, engines, units (skill 'First call')",
      code == 0 and env.get("ok") is True and env.get("blender", "").startswith("5.")
      and "BLENDER_WORKBENCH" in env.get("engines", [])
      and env.get("units", {}).get("scale_length") == 1.0, env.get("raw", env))
check("env_report.py: reports scene object counts and data counts",
      env.get("objects", {}).get("MESH", 0) >= 6 and env.get("data", {}).get("actions", 0) >= 1,
      env.get("objects"))

# --- Skill script: run_in_blender.py (host-side driver, --expr and script mode) ---
RIN = os.path.join(SCRIPTS, "run_in_blender.py")
env2 = dict(os.environ, BLENDER_EXE=B)
r = run([sys.executable, RIN, "--expr", "import bpy; print(bpy.app.version_string)"], env=env2)
check("run_in_blender.py --expr: prints the Blender version (host driver works)",
      r.returncode == 0 and r.stdout.strip().startswith("5."), (r.stdout + r.stderr)[-300:])
r = run([sys.executable, RIN, "--blend", BLEND, os.path.join(SCRIPTS, "env_report.py")], env=env2)
check("run_in_blender.py: runs env_report.py on the .blend and forwards its JSON",
      r.returncode == 0 and '"ok":true' in r.stdout.replace(" ", ""), (r.stdout + r.stderr)[-300:])

# --- Rule: enum discovery + set_enum via _bpyx (dynamic enums under-report) ---
probe = os.path.join(OUT, "probe_enum.py")
with open(probe, "w") as f:
    f.write(
        "import sys, os, json\n"
        "sys.path.insert(0, %r)\n"
        "import bpy, _bpyx as bx\n"
        "ids = bx.enum_ids(bpy.types.RenderSettings, 'engine')\n"
        "bx.set_enum(bpy.context.scene.render, 'engine', 'BLENDER_WORKBENCH')\n"
        "try:\n"
        "    bx.set_enum(bpy.context.scene.render, 'engine', 'NOT_AN_ENGINE')\n"
        "    bad = ''\n"
        "except ValueError as e:\n"
        "    bad = str(e)\n"
        "bx.emit({'ok': True, 'ids': ids, 'engine': bpy.context.scene.render.engine, 'bad': bad})\n" % SCRIPTS)
code, en = blender("--factory-startup", "-P", probe)
# render.engine is a dynamic enum: enum_ids under-reports it, set_enum still assigns it
check("_bpyx.set_enum assigns a dynamic enum enum_ids under-reports (rule 'Enums')",
      code == 0 and en.get("engine") == "BLENDER_WORKBENCH" and isinstance(en.get("ids"), list)
      and len(en["ids"]) >= 1, en)
check("_bpyx.set_enum rejects a bad value with a message naming the valid ones",
      "invalid" in en.get("bad", "") and "BLENDER_WORKBENCH" in en.get("bad", ""), en.get("bad"))

# --- Rule: temp_override operator + evaluated mesh (bpy-patterns.md) ---
probe2 = os.path.join(OUT, "probe_override.py")
with open(probe2, "w") as f:
    f.write(
        "import sys, os\n"
        "sys.path.insert(0, %r)\n"
        "import bpy, _bpyx as bx\n"
        "ob = bpy.data.objects['SM_MothBody']\n"
        "ob.modifiers.new('Sub', 'SUBSURF').levels = 2\n"
        "with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob],\n"
        "                               selected_editable_objects=[ob]):\n"
        "    res = bpy.ops.object.modifier_apply(modifier='Sub')\n"
        "tris = bx.mesh_tris(ob)\n"
        "bx.emit({'ok': res == {'FINISHED'}, 'tris': tris, 'mods': [m.type for m in ob.modifiers]})\n"
        % SCRIPTS)
code, ov = blender(BLEND, "-P", probe2)
check("temp_override: modifier_apply returns FINISHED and evaluated tris grow (rule 'Operators')",
      code == 0 and ov.get("ok") is True and ov.get("tris", 0) > objs["SM_MothBody"]["tris"]
      and "SUBSURF" not in ov.get("mods", []), ov)

# --- Rule: save_as_mainfile(copy=True) backup + bpy.path.abspath ---
backup = os.path.join(OUT, "backup.blend")
probe3 = os.path.join(OUT, "probe_save.py")
with open(probe3, "w") as f:
    f.write(
        "import bpy\n"
        "bpy.ops.wm.save_as_mainfile(filepath=%r, copy=True)\n"
        "print('@@JSON@@' + __import__('json').dumps({'ok': True, 'abs': bpy.path.abspath('//x')}))\n"
        % backup)
code, sv = blender(BLEND, "-P", probe3)
check("paths: save_as_mainfile(copy=True) writes a backup and abspath resolves // (rule 'Paths')",
      code == 0 and os.path.exists(backup) and os.path.getsize(backup) > 0
      and os.path.isabs(sv.get("abs", "")), sv)

# --- Rule: GPU module needs gpu.init() in background (5.2) ---
probe4 = os.path.join(OUT, "probe_gpu.py")
with open(probe4, "w") as f:
    f.write(
        "import bpy\n"
        "try:\n"
        "    import gpu\n"
        "    gpu.init()\n"
        "    ok = True\n"
        "except Exception as e:\n"
        "    ok = False\n"
        "print('@@JSON@@' + __import__('json').dumps({'ok': ok, 'has_bgl': hasattr(bpy, 'bgl')}))\n")
code, gp = blender("--factory-startup", "-P", probe4)
check("gpu: gpu.init() works in background and bgl is gone (rule 'GPU module in background')",
      code == 0 and gp.get("ok") is True and gp.get("has_bgl") is False, gp)

# --- Rule: Rigify is bundled; enable with fallback ---
probe5 = os.path.join(OUT, "probe_rigify.py")
with open(probe5, "w") as f:
    f.write(
        "import bpy\n"
        "try:\n"
        "    bpy.ops.preferences.addon_enable(module='rigify')\n"
        "    ok = 'rigify' in bpy.context.preferences.addons\n"
        "except Exception:\n"
        "    ok = False\n"
        "print('@@JSON@@' + __import__('json').dumps({'ok': ok}))\n")
code, rg = blender("--factory-startup", "-P", probe5)
check("rigify: addon_enable(module='rigify') succeeds or falls back gracefully (bundled add-on)",
      code == 0 and isinstance(rg.get("ok"), bool), rg)

# --- Rule: verify output files exist and are non-zero ---
check("verify: the saved .blend exists and is non-zero (rule 'Re-read your own output')",
      os.path.exists(BLEND) and os.path.getsize(BLEND) > 1024, os.path.getsize(BLEND) if os.path.exists(BLEND) else "missing")

print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)

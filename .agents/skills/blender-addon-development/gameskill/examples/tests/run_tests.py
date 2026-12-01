#!/usr/bin/env python3
"""Exercise the blender-addon-development skill: validate/build/install the
template addon, register it in-process, call its operator, and check the
manifest/property/undo rules the skill states.

  BLENDER=/path/to/blender python3 tests/run_tests.py
"""
import json, os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
EX = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(EX, "..", ".."))
SKILL = os.path.join(ROOT, "SKILL.md")
if os.path.isfile(SKILL):
    UP = ROOT
else:
    UP = os.path.join(ROOT, "upstream")
ASSETS = os.path.join(UP, "assets")
TEMPLATE = os.path.join(ASSETS, "addon_template")
B = os.environ.get("BLENDER", "blender")
OUT = os.path.join(EX, "out")
BLEND = os.path.join(OUT, "test.blend")
DIST = os.path.join(OUT, "dist")
ok = total = 0


def check(label, cond, detail=""):
    global ok, total
    total += 1; ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail != "" else ""), flush=True)


def blender(*args, timeout=300):
    r = subprocess.run([B, "-b", *args], capture_output=True, text=True, timeout=timeout)
    lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
    return r.returncode, (json.loads(lines[-1][8:]) if lines else
                          {"raw": (r.stdout[-800:] + r.stderr[-800:])})


def inspect(path, *extra):
    return blender("--factory-startup", "-P", os.path.join(HERE, "inspect.py"), "--", path, *extra)[1]


# keep extension installs inside out/ instead of the user's real Blender config
ENV = dict(os.environ, BLENDER_USER_RESOURCES=os.path.join(OUT, "user"))


def cli(*args):
    r = subprocess.run([B, "-b", "--factory-startup", "--command", *args],
                       capture_output=True, text=True, timeout=300, env=ENV)
    return r.returncode, r.stdout + r.stderr


shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(DIST, exist_ok=True)

# 0. Build the test scene
r = subprocess.run([B, "-b", "--factory-startup", "-P", os.path.join(HERE, "build_scene.py"), "--", BLEND],
                   capture_output=True, text=True, timeout=300)
check("scene builds and saves", r.returncode == 0 and os.path.exists(BLEND),
      r.stderr[-300:] if r.returncode else "")
print("INFO", subprocess.run([B, "--version"], capture_output=True, text=True).stdout.split("\n")[0])

# 1. Template exists with the files the skill names
check("template ships manifest + __init__ + operators + ui",
      all(os.path.isfile(os.path.join(TEMPLATE, f))
          for f in ("blender_manifest.toml", "__init__.py", "operators.py", "ui.py")))

# 2. Manifest has required fields per skill Procedure step 1
man = open(os.path.join(TEMPLATE, "blender_manifest.toml")).read()
for field in ("id", "name", "tagline", "maintainer", "version", "license", "blender_version_min"):
    check(f"manifest declares {field}", f"{field} =" in man or f"{field}=" in man)
check("manifest id is lowercase_underscores", "id = \"my_tool\"" in man)
check("manifest license is SPDX GPL-3.0-or-later", "SPDX:GPL-3.0-or-later" in man)
check("manifest tagline has no trailing period",
      not any(l.strip().endswith(".") for l in man.splitlines() if l.strip().startswith("tagline")))

# 3. CLI validate the template
code, log = cli("extension", "validate", TEMPLATE)
check("extension validate accepts the template", code == 0, log[-400:] if code else "")

# 4. CLI build the template
code, log = cli("extension", "build", "--source-dir", TEMPLATE, "--output-dir", DIST)
zips = [f for f in os.listdir(DIST) if f.endswith(".zip")] if os.path.isdir(DIST) else []
check("extension build produces a zip", code == 0 and len(zips) == 1, log[-400:] if code else "")

# 5. CLI install the built zip
if zips:
    code, log = cli("extension", "install-file", "-r", "user_default", "-e", os.path.join(DIST, zips[0]))
    check("extension install-file succeeds", code == 0, log[-400:] if code else "")

# 6. Register the package in-process and call the operator
info = inspect(BLEND, "--addon", TEMPLATE, "--call", "my_tool.offset_selected")
addon = info.get("addon", {})
check("addon registers in-process", addon.get("registered") is True, addon.get("error", ""))
check("addon unregisters cleanly", addon.get("unregistered") is True, addon.get("error", ""))
check("operator call returns FINISHED", addon.get("call_result") == ["FINISHED"], str(addon.get("call_result")))
check("operator moved selected objects", bool(addon.get("after")), str(addon.get("after")))

# 7. Skill rule: relative imports only (no absolute import of the package)
init_src = open(os.path.join(TEMPLATE, "__init__.py")).read()
check("__init__ uses relative imports", "from . import" in init_src and "import my_tool" not in init_src)

# 8. Skill rule: no bl_info in extension
check("no bl_info in __init__", "bl_info" not in init_src)

# 9. Skill rule: preferences use __package__
ui_src = open(os.path.join(TEMPLATE, "ui.py")).read()
check("preferences bl_idname uses __package__", "bl_idname = __package__" in ui_src)

# 10. Skill rule: operator has UNDO + REGISTER
ops_src = open(os.path.join(TEMPLATE, "operators.py")).read()
check("operator declares REGISTER+UNDO", '"REGISTER"' in ops_src and '"UNDO"' in ops_src)

# 11. Skill rule: operator has poll()
check("operator defines poll()", "def poll(" in ops_src)

# 12. Skill rule: unregister reverses order
check("unregister reverses class order", "reversed(classes)" in init_src)

# 13. Skill rule: menu append/remove
check("menu appended and removed", "VIEW3D_MT_object.append" in init_src and "VIEW3D_MT_object.remove" in init_src)

# 14. Skill rule: property group registered via PointerProperty on an ID type
check("PointerProperty(type=PG) on Scene", "PointerProperty(type=operators.MYTOOL_PG_settings)" in init_src
      and "bpy.types.Scene.my_tool" in init_src)

# 15. Skill rule: del the property on unregister
check("property deleted on unregister", "del bpy.types.Scene.my_tool" in init_src)

# 16. Skill rule: no network/file access at import time
check("no network/file access at import", "urllib" not in init_src and "requests" not in init_src
      and "open(" not in init_src)

# 17. Skill rule: no bgl
all_src = init_src + ops_src + ui_src
check("no bgl import", "import bgl" not in all_src and "from bgl" not in all_src)

# 18. Skill rule: no bl_ui_utils / rna_info imports
check("no private bundled modules", "bl_ui_utils" not in all_src and "rna_info" not in all_src)

# 19. Scene has the Lantern Moth content we built
check("scene has Lantern and Moth_Body", "Lantern" in info.get("objects", {})
      and "Moth_Body" in info.get("objects", {}))

# 20. Scene has the animation action
check("scene has LanternBob action", any(a["name"] == "LanternBob" for a in info.get("actions", [])))

print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)

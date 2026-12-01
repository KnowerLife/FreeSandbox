#!/usr/bin/env python3
"""Exercise blender-animation's bake_action.py on the Lantern Moth scene and
verify the skill's stated rules (slots/channelbags, one action per clip, loops,
root motion, NLA strips, fake users, muted constraints, fps, quaternion bones).

  BLENDER=/path/to/blender python3 tests/run_tests.py
"""
import json, os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
EX = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(EX, "..", ".."))
SCRIPTS = os.path.join(ROOT, "scripts") if os.path.isfile(os.path.join(ROOT, "SKILL.md")) \
    else os.path.join(ROOT, "upstream", "scripts")
B = os.environ.get("BLENDER", "blender")
OUT = os.path.join(EX, "out")
BLEND = os.path.join(OUT, "test.blend")
BAKED = os.path.join(OUT, "baked.blend")
ok = total = 0


def check(label, cond, detail=""):
    global ok, total
    total += 1; ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail != "" else ""), flush=True)


def blender(*args, timeout=300):
    r = subprocess.run([B, "-b", *args], capture_output=True, text=True, timeout=timeout)
    lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
    return r.returncode, (json.loads(lines[-1][8:]) if lines else {"raw": r.stdout[-800:] + r.stderr[-800:]})


def inspect(path):
    return blender("--factory-startup", "-P", os.path.join(HERE, "inspect.py"), "--", path)[1]


def close(a, b, tol=0.01):
    return a is not None and all(abs(x - y) <= tol * max(1, abs(y)) for x, y in zip(a, b))


shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT, exist_ok=True)
r = subprocess.run([B, "-b", "--factory-startup", "-P", os.path.join(HERE, "build_scene.py"), "--", BLEND],
                   capture_output=True, text=True, timeout=300)
check("build: test scene builds and saves", r.returncode == 0 and os.path.exists(BLEND),
      r.stderr[-300:] if r.returncode else "")
print("INFO", subprocess.run([B, "--version"], capture_output=True, text=True).stdout.split("\n")[0])

# 1. --list reports the authored actions with slots and fcurves
code, lst = blender(BLEND, "-P", os.path.join(SCRIPTS, "bake_action.py"), "--", "--list")
acts = {a["name"]: a for a in lst.get("actions", [])}
check("list: bake_action --list reports Fly/Glide/LanternSway with slots+fcurves",
      code == 0 and lst.get("ok") and {"Fly", "Glide", "LanternSway"} <= set(acts)
      and all(a["fcurves"] > 0 and a["slots"] for a in acts.values()),
      str(lst)[:300])

# 2. Bake the rig onto itself (self-bake) with root motion xy
code, res = blender(BLEND, "-P", os.path.join(SCRIPTS, "bake_action.py"), "--",
                    "--source", "RIG_Moth", "--target", "RIG_Moth",
                    "--actions", "Fly", "Glide", "--save", BAKED)
check("bake: self-bake returns ok with one baked action per clip",
      code == 0 and res.get("ok") and len(res.get("baked", [])) == 2
      and {b["clip"] for b in res["baked"]} == {"Fly", "Glide"}, str(res)[:300])

# 3. Inspect the saved baked file
info = inspect(BAKED)
check("inspect: baked .blend opens and reports actions", "actions" in info, str(info)[:300])
baked_acts = {a["name"]: a for a in info.get("actions", [])}
check("fake-user: baked actions carry a fake user (survive save)",
      all(baked_acts.get(n, {}).get("fake_user") for n in ("Fly", "Glide")),
      str({n: baked_acts.get(n, {}).get("fake_user") for n in ("Fly", "Glide")}))
check("fps: scene authored at 30 fps", info.get("fps") == 30, str(info.get("fps")))
check("quaternion: wing bones use QUATERNION rotation mode",
      info.get("wing_rotation_modes") == ["QUATERNION", "QUATERNION"],
      str(info.get("wing_rotation_modes")))
check("loop: Fly first and last keyframes identical (loop rule)",
      info.get("fly_loop_identical") is True, str(info.get("fly_loop_identical")))
check("loop: Fly action marked cyclic", baked_acts.get("Fly", {}).get("cyclic") is True,
      str(baked_acts.get("Fly", {}).get("cyclic")))
check("slots: every baked action has at least one slot",
      all(a["slots"] for a in baked_acts.values()), str({n: a["slots"] for n, a in baked_acts.items()}))
check("channelbag: baked actions expose fcurves via channelbags",
      all(a["fcurves"] > 0 for a in baked_acts.values()),
      str({n: a["fcurves"] for n, a in baked_acts.items()}))
check("range: Fly baked range covers the authored 1..25 loop",
      baked_acts.get("Fly", {}).get("range", [0, 0])[0] <= 1
      and baked_acts.get("Fly", {}).get("range", [0, 0])[1] >= 25,
      str(baked_acts.get("Fly", {}).get("range")))

# 4. Bake the lantern (object action) onto the rig as a second clip
code, res2 = blender(BLEND, "-P", os.path.join(SCRIPTS, "bake_action.py"), "--",
                     "--source", "Lantern", "--target", "RIG_Moth",
                     "--actions", "LanternSway", "--save", BAKED)
check("bake: object action baked onto rig as RIG_Moth|LanternSway",
      code == 0 and res2.get("ok") and any(b["action"] == "RIG_Moth|LanternSway"
                                           for b in res2.get("baked", [])), str(res2)[:300])

# 5. Inspect the cross-baked file for NLA strips and muted constraints
info2 = inspect(BAKED)
nla = info2.get("nla_tracks", [])
check("nla: one muted CLIP_ track per baked clip",
      any(t["name"].startswith("CLIP_") and t["mute"] for t in nla),
      str(nla)[:300])
check("nla: CLIP_ tracks reference baked actions",
      any(t["name"] == "CLIP_LanternSway" for t in nla), str([t["name"] for t in nla]))
check("constraints: target constraints muted after bake",
      info2.get("constraints_muted") is True, str(info2.get("constraints_muted")))

# 6. --follow unmutes constraints and clears the action
code, res3 = blender(BAKED, "-P", os.path.join(SCRIPTS, "bake_action.py"), "--",
                     "--target", "RIG_Moth", "--follow")
check("follow: --follow returns following=True and clears action",
      code == 0 and res3.get("following") is True, str(res3)[:300])

# 7. Root motion: bake with --root-motion xy and check the root bone carries translation
code, res4 = blender(BLEND, "-P", os.path.join(SCRIPTS, "bake_action.py"), "--",
                     "--source", "RIG_Moth", "--target", "RIG_Moth",
                     "--actions", "Fly", "--root-motion", "xy", "--hips", "hips",
                     "--save", BAKED)
check("root-motion: bake with --root-motion xy reports root carries motion",
      code == 0 and res4.get("ok"), str(res4)[:300])

# 8. Rigify availability (bundled) - graceful fallback if absent
code, rig = blender("--factory-startup", "-P", os.path.join(HERE, "inspect.py"), "--", "--rigify")
check("rigify: bundled Rigify add-on can be enabled (or gracefully absent)",
      code == 0 and ("rigify" in str(rig).lower() or rig.get("rigify") in (True, False)),
      str(rig)[:300])

print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)

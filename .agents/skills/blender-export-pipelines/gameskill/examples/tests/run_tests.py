#!/usr/bin/env python3
"""Run the skill's export_asset.py on a generated scene with every preset,
re-import each file into an empty Blender scene and check scale, origin,
armature scale and clips. With GODOT set, also imports the Godot GLB into Godot.

  BLENDER=/path/to/blender [GODOT=/path/to/godot] python3 tests/run_tests.py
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
ok = total = 0


def check(label, cond, detail=""):
    global ok, total
    total += 1; ok += bool(cond)
    print(("PASS " if cond else "FAIL ") + label + (f": {detail}" if detail != "" else ""), flush=True)


def blender(*args):
    r = subprocess.run([B, "-b", *args], capture_output=True, text=True)
    lines = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
    return r.returncode, (json.loads(lines[-1][8:]) if lines else {"raw": r.stdout[-800:] + r.stderr[-800:]})


def export(preset, *sel, out):
    return blender(BLEND, "-P", os.path.join(SCRIPTS, "export_asset.py"), "--",
                   "--preset", preset, *sel, "--out", out)


def inspect(path):
    return blender("--factory-startup", "-P", os.path.join(HERE, "inspect_file.py"), "--", path)[1]


def close(a, b, tol=0.01):
    return a is not None and all(abs(x - y) <= tol * max(1, abs(y)) for x, y in zip(a, b))


shutil.rmtree(OUT, ignore_errors=True)
r = subprocess.run([B, "-b", "--factory-startup", "-P", os.path.join(HERE, "build_scene.py"), "--", BLEND],
                   capture_output=True, text=True)
check("test scene builds", r.returncode == 0 and os.path.exists(BLEND))
print("INFO", subprocess.run([B, "--version"], capture_output=True, text=True).stdout.split("\n")[0])

# 1. Every preset exports the crate prop and the file re-imports at 1 x 1 x 2 m
ext = {"roblox": ".fbx", "roblox_gltf": ".glb", "unity": ".fbx", "unity_skeletal": ".fbx", "unreal": ".fbx",
       "unreal_skeletal": ".fbx", "godot": ".glb", "web": ".glb", "gltf": ".glb", "usd": ".usdz"}
results = {}
for preset, e in ext.items():
    code, res = export(preset, "--objects", "SM_Crate", out=f"//export/crate_{preset}{e}")
    results[preset] = res
    f = res.get("files", [{}])[0]
    check(f"{preset}: export returns ok with a file", code == 0 and res.get("ok") and f.get("kb", 0) > 0,
          f"{f.get('kb')} KB")
    back = inspect(f.get("file", ""))
    meshes = [o for o in back.get("objects", {}).values() if o["type"] == "MESH"]
    size = sorted(meshes[0]["size"]) if meshes else None
    check(f"{preset}: re-imported crate is 1 x 1 x 2 m", close(size, [1, 1, 2]), size)

# Static props through FBX presets also get a baked take (bake_anim=True)
back = inspect(results["unreal"]["files"][0]["file"])
print(f"INFO unreal preset on a static prop: actions in the FBX = {back['actions']}")
code, res = export("unreal", "--objects", "SM_Crate", "--no-anim", out="//export/crate_unreal_noanim.fbx")
back = inspect(res["files"][0]["file"])
check("--no-anim drops the baked take from a static prop", back["actions"] == [], back["actions"])

# 2. Materials and textures in glTF; the web preset adds meshopt and WebP
g = results["gltf"]["files"][0]["summary"]
check("gltf: one mesh, one material, one image", g["meshes"] == 1 and g["materials"] == 1 and g["images"] == 1,
      {k: g[k] for k in ("meshes", "materials", "images")})
check("glTF always triangulates: 12 triangles for a box", g["tris"] == 12, g["tris"])
w = results["web"]["files"][0]["summary"]
check("web: EXT_meshopt_compression and EXT_texture_webp are used",
      {"EXT_meshopt_compression", "EXT_texture_webp"} <= set(w["extensions"]), w["extensions"])
_, rw = export("web", "--objects", "SM_Rock", out="//export/rock_web.glb")
_, rg = export("gltf", "--objects", "SM_Rock", out="//export/rock_gltf.glb")
kw, kg = rw["files"][0]["kb"], rg["files"][0]["kb"]
check("web: a 20k-triangle mesh is under half the plain GLB size (meshopt)", kw < kg / 2, f"{kw} vs {kg} KB")
back = inspect(results["gltf"]["files"][0]["file"])
mats = [m for o in back["objects"].values() for m in o.get("materials", [])]
check("gltf: material name M_Crate kept on re-import", "M_Crate" in mats, mats)

# 3. Skeletal presets: armature scale 1 (not 100), bones and clip kept, feet at the origin
for preset, e in (("unreal_skeletal", ".fbx"), ("unity_skeletal", ".fbx"), ("godot", ".glb")):
    code, res = export(preset, "--objects", "Rig", out=f"//export/hero_{preset}{e}")
    back = inspect(res["files"][0]["file"])
    arms = [o for o in back["objects"].values() if o["type"] == "ARMATURE"]
    sc = arms[0]["scale"] if arms else None
    check(f"{preset}: armature comes back at scale 1, not 100", close(sc, [1, 1, 1]), sc)
    check(f"{preset}: 3 deform bones, no leaf bones", bool(arms) and arms[0]["bones"] == 3, arms and arms[0]["bones"])
    acts = back["actions"]
    if e == ".fbx":
        check(f"{preset}: the active action is exported as one take", len(acts) == 1, acts)
        print(f"INFO {preset}: the FBX take comes back named {acts[0] if acts else None!r}, not 'Rig_Wave'")
    else:
        check(f"{preset}: clip Rig_Wave exported by name", any("Wave" in a for a in acts), acts)
    body = [o for o in back["objects"].values() if o["type"] == "MESH"]
    check(f"{preset}: character is 1.8 m tall with feet at z=0",
          bool(body) and abs(sorted(body[0]["size"])[-1] - 1.8) < 0.02 and abs(body[0]["min_z"]) < 0.01,
          body and (body[0]["size"], body[0]["min_z"]))
godot_hero = os.path.join(OUT, "export", "hero_godot.glb")

# 4. --batch: one file per object, each at the world origin, scene unchanged
code, res = export("unity", "--collection", "Export", "--batch", out="//export/batch/x.fbx")
names = sorted(os.path.basename(f["file"]) for f in res.get("files", []))
check("--batch writes one file per top-level object", names == ["SM_Barrel.fbx", "SM_Crate.fbx"], names)
back = inspect(os.path.join(OUT, "export", "batch", "SM_Crate.fbx"))
c = back["objects"].get("SM_Crate", {})
check("--batch exports each object at the origin", bool(c) and close(c["center_xy"] + [c["min_z"]], [0, 0, 0]),
      c.get("center_xy"))
check("unity: static mesh comes back with scale 1 (Apply Transform)", bool(c) and close(c["scale"], [1, 1, 1]),
      c.get("scale"))
code, loc = blender(BLEND, "--python-expr",
                    "import bpy,json;print('@@JSON@@'+json.dumps(list(bpy.data.objects['SM_Crate'].location)))")
check("the .blend keeps the crate at its original place", close(loc, [3, 0, 0]), loc)

# 5. Warnings and errors
code, res = export("unreal", "--objects", "SM_Scaled", out="//export/scaled.fbx")
check("unapplied scale is reported as a warning", any("unapplied scale" in x for x in res.get("warnings", [])),
      res.get("warnings"))
code, res = export("unreal", "--objects", "SM_Hex", "--set", "use_triangles=false", out="//export/hex.fbx")
check("n-gon + tangents without triangulation is reported", any("n-gons" in x for x in res.get("warnings", [])),
      res.get("warnings"))
code, res = export("gltf", "--objects", "Nope", out="//export/none.glb")
check("a missing object fails with ok:false and exit 1, not a traceback",
      code == 1 and res.get("ok") is False and "objects not found" in res.get("error", ""), res.get("error"))
code, res = export("gltf", "--objects", "SM_Crate", out="//export/noext")
f = res["files"][0]
print("INFO --out without .glb: the glTF exporter writes noext.glb, but the script checks 'noext' and reports ok:"
      f" {res['ok']} (noext.glb exists: {os.path.exists(f['file'] + '.glb')})")

# 6. Godot 4.7 imports the Godot-preset GLB with the clip
godot = os.environ.get("GODOT")
if godot:
    proj = os.path.join(OUT, "godot")
    os.makedirs(proj, exist_ok=True)
    open(os.path.join(proj, "project.godot"), "w").write('config_version=5\n[application]\nconfig/name="glb"\n')
    shutil.copy(godot_hero, os.path.join(proj, "hero.glb"))
    open(os.path.join(proj, "check.gd"), "w").write('''extends SceneTree
func _initialize() -> void:
	var s: Node = (load("res://hero.glb") as PackedScene).instantiate()
	var ap: AnimationPlayer = s.find_children("*", "AnimationPlayer", true, false)[0]
	var sk: Skeleton3D = s.find_children("*", "Skeleton3D", true, false)[0]
	var mi: MeshInstance3D = s.find_children("*", "MeshInstance3D", true, false)[0]
	var aabb := mi.get_aabb()
	print("@@JSON@@", JSON.stringify({"anims": ap.get_animation_list(), "bones": sk.get_bone_count(), "size": [aabb.size.x, aabb.size.y, aabb.size.z]}))
	quit()
''')
    subprocess.run([godot, "--headless", "--path", proj, "--import"], capture_output=True, text=True)
    r = subprocess.run([godot, "--headless", "--path", proj, "-s", "check.gd"], capture_output=True, text=True)
    line = [l for l in r.stdout.splitlines() if l.startswith("@@JSON@@")]
    gd = json.loads(line[0][8:]) if line else {}
    print("INFO", subprocess.run([godot, "--version"], capture_output=True, text=True).stdout.strip())
    check("Godot 4.7 imports the GLB with clip Rig_Wave", any("Wave" in a for a in gd.get("anims", [])), gd.get("anims"))
    check("Godot sees 3 bones", gd.get("bones") == 3, gd.get("bones"))
    check("Godot: character is 1.8 m tall on +Y (Y-up conversion)", bool(gd) and abs(gd["size"][1] - 1.8) < 0.02,
          gd.get("size"))

print(f"RESULT {ok}/{total}")
sys.exit(0 if ok == total else 1)

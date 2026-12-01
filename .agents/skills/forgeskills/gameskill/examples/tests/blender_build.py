"""Blender side of GameSkill's ForgeSkills test (run headless, Blender 4.2+/5.x).

    blender -b --factory-startup -P tests/blender_build.py -- --tools <tools dir> \
        --mode target|blockout|fixed|capped|final|stray|kit --spec moss_courier.json --out <dir>

It drives ForgeSkills' own scripts the way gamedev-blender-headless and
gamedev-reference-reconstruction say: character_blockout.py loaded without its
__main__ (tunables overridden, then build()), validate_scene.validate() as the gate,
render_compare_views.render_turnaround() with transparent film for an exact silhouette.
  target   - our Moss Courier: measured fractions + a flat cap + coloured materials,
             front and side renders for the concept sheet, .glb for Godot
  blockout - pass 0: the script's default human fractions
  fixed    - pass 1, one change: the fractions measured off our sheet
  capped   - pass 2, one change: + the flat cap
  final    - pass 3, one change: + the sheet's palette as materials
  stray    - fixed + a parcel left floating 1.4 m away (the gate must fail)
  kit      - two modular crates for uv_density.py: one at the kit's texel density,
             one scaled 3x without rescaling its UVs; exported as OBJ
Prints one line @@JSON@@{...} with the gate report.
"""
import json
import math
import os
import sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
opt = {argv[i].lstrip("-"): argv[i + 1] for i in range(0, len(argv) - 1, 2)}
TOOLS = os.path.abspath(opt["tools"])
MODE = opt["mode"]
OUT = os.path.abspath(opt["out"])
os.makedirs(OUT, exist_ok=True)
sys.path.insert(0, os.path.join(TOOLS, "blender"))
spec = json.load(open(opt["spec"], encoding="utf-8")) if "spec" in opt else {}

import render_compare_views as rcv  # noqa: E402
import validate_scene  # noqa: E402


def load_blockout():
    ns = {"__name__": "not_main"}
    path = os.path.join(TOOLS, "blender", "character_blockout.py")
    exec(compile(open(path, encoding="utf-8").read(), path, "exec"), ns)
    return ns


def mat(name, hexcol):
    m = bpy.data.materials.new(name)
    h = hexcol.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    m.diffuse_color = (*lin, 1.0)
    if hasattr(m, "use_nodes"):
        m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF") if m.node_tree else None
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*lin, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.8
    return m


def colour_target(H):
    pal = spec["palette"]
    mats = {k: mat(k, v) for k, v in pal.items()}
    part = {"Head": "skin", "Neck": "skin", "Hand": "skin", "Torso": "coat", "Deltoid": "coat",
            "UpperArm": "coat", "Forearm": "coat", "Thigh": "trousers", "Calf": "trousers",
            "Foot": "boots", "Cap": "cap"}
    for ob in bpy.data.objects:
        if ob.type != "MESH":
            continue
        key = next((v for k, v in part.items() if ob.name.startswith(k)), "coat")
        ob.data.materials.clear()
        ob.data.materials.append(mats[key])


def add_cap(H, ns):
    # flat courier cap sitting on the head (our design element, not in the blockout)
    S, P = ns["SPANS"], ns["PROPORTIONS"]
    top = P["chin"] * H + S["head_w"] * H * 1.24
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=S["head_w"] * H * 0.62,
                                        depth=0.035, location=(0, -0.01, top - 0.02))
    cap = bpy.context.active_object
    cap.name = "Cap"
    for c in list(cap.users_collection):
        c.objects.unlink(cap)
    bpy.data.collections["Explorer_Body"].objects.link(cap)


def render_front_side(views):
    orig = rcv.setup_render
    rcv.setup_render = lambda **k: orig(transparent=True, samples=16)
    sc = bpy.context.scene
    sc.render.resolution_x = sc.render.resolution_y = 768
    return rcv.render_turnaround(OUT, views=views)


STEPS = {"blockout": (), "fixed": ("fractions",), "capped": ("fractions", "cap"),
         "final": ("fractions", "cap", "colour"), "target": ("fractions", "cap", "colour"),
         "stray": ("fractions", "parcel")}


def character():
    ns = load_blockout()
    H = spec["height_m"]
    steps = STEPS[MODE]
    if "fractions" in steps:
        ns["PROPORTIONS"].update(spec["proportions"])
        ns["SPANS"].update(spec["spans"])
    ns["purge_scene"]()
    ns["build"](H)
    if "cap" in steps:
        add_cap(H, ns)
    if "colour" in steps:
        colour_target(H)
    if "parcel" in steps:
        bpy.ops.mesh.primitive_cube_add(size=0.2, location=(1.4, 0.0, 0.6))
        bpy.context.active_object.name = "Parcel_lost"
    ns["report"](H)
    hx, hy, hz = spec["envelope_m"]
    rep = validate_scene.validate(frame=(hx, hy, hz), expect_height=H, max_gap=0.6)
    validate_scene.print_report(rep)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f"{MODE}.blend"))
    shots = {}
    if MODE != "stray":
        shots = render_front_side(["front", "side"] if MODE == "target" else ["front"])
    if MODE == "target":
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "moss_courier.glb"),
                                  export_format="GLB", export_apply=True)
    return {"mode": MODE, "validate": rep, "shots": shots}


def kit():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    made = []
    for name, size, loc in (("Crate_kit", 1.0, (0, 0, 0.5)), ("Crate_scaled", 3.0, (3, 0, 1.5))):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        ob = bpy.context.active_object
        ob.name = name
        # unit cube with the default 0..1 UV per face, i.e. one tile per metre
        ob.scale = (size, size, size)
        made.append(ob.name)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    path = os.path.join(OUT, "crates.obj")
    bpy.ops.wm.obj_export(filepath=path, export_selected_objects=False, export_uv=True,
                          export_materials=False, forward_axis="NEGATIVE_Z", up_axis="Y")
    return {"mode": "kit", "obj": path, "objects": made}


result = kit() if MODE == "kit" else character()
print("@@JSON@@" + json.dumps(result, default=str))

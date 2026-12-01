# Fix a rigged hero GLB in Blender, headless: scale to a target height, feet on the ground,
# centred, facing +Z in glTF (-Y in Blender), clips renamed to idle/walk/run/jump/action.
# Run: blender -b --factory-startup -P tools/fix-hero.py -- in.glb out.glb [--height 1.8]
import json
import math
import os
import re
import sys

import bpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
src, dst = args[0], args[1]
height = float(args[args.index("--height") + 1]) if "--height" in args else 1.8
aliases = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "clip-aliases.json")))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
meshes = [o for o in bpy.context.scene.objects  # skinned meshes only, not bone-shape helpers
          if o.type == "MESH" and (o.parent == rig or any(m.type == "ARMATURE" for m in o.modifiers))]
rig.data.pose_position = "REST"  # measure the rest pose, not whatever clip is playing
bpy.context.view_layer.update()

def world_bounds():
    """Bounds of the evaluated (skinned, rest-pose) vertices in world space."""
    dg = bpy.context.evaluated_depsgraph_get()
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for m in meshes:
        ev = m.evaluated_get(dg)
        me = ev.to_mesh()
        for v in me.vertices:
            p = ev.matrix_world @ v.co
            lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
        ev.to_mesh_clear()
    return lo, hi

def bone_head(pattern):
    for b in rig.data.bones:
        if re.search(pattern, b.name, re.I):
            return rig.matrix_world @ b.head_local
    return None

# 1. facing: forward = left x up; turn it to -Y
hand = bone_head(r"(left.?hand|hand.?l(eft)?)$|hand[._]?l\b") or bone_head(r"left.*(arm|shoulder)|(arm|shoulder).*[._]l$")
hips = bone_head(r"hips|pelvis|root") or rig.matrix_world.translation
yaw = 0.0
if hand is not None:
    left = Vector((hand.x - hips.x, hand.y - hips.y, 0))
    fwd = left.cross(Vector((0, 0, 1)))
    yaw = math.atan2(fwd.x, -fwd.y)  # angle from -Y
    yaw = round(yaw / (math.pi / 2)) * (math.pi / 2)  # snap to 90 degrees
rot = Matrix.Rotation(-yaw, 4, "Z")

# 2. scale and ground
lo, hi = world_bounds()
s = height / (hi.z - lo.z)
rig.matrix_world = Matrix.Scale(s, 4) @ rot @ rig.matrix_world
bpy.context.view_layer.update()
lo, hi = world_bounds()
rig.matrix_world = Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)) @ rig.matrix_world
bpy.context.view_layer.update()

# 3. bake the transform into the rig so the root is clean; pose locations scale with it
scale = rig.matrix_world.to_scale().x
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True)
for m in meshes:
    m.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for act in bpy.data.actions:
    for fc in getattr(act, "fcurves", []) or []:
        if fc.data_path.endswith(".location"):
            for kp in fc.keyframe_points:
                kp.co.y *= scale; kp.handle_left.y *= scale; kp.handle_right.y *= scale
    for layer in getattr(act, "layers", []):  # Blender 4.4+ layered actions
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    if fc.data_path.endswith(".location"):
                        for kp in fc.keyframe_points:
                            kp.co.y *= scale; kp.handle_left.y *= scale; kp.handle_right.y *= scale


# 4. rename clips by role
names = [a.name for a in bpy.data.actions]
taken = {}
for role in aliases["roles"]:
    for p in aliases["patterns"][role]:
        hit = next((n for n in names if n not in taken.values() and re.search(p, n.split("|")[-1], re.I)), None)
        if hit:
            taken[role] = hit
            break
for role, old in taken.items():
    bpy.data.actions[old].name = role
for o in bpy.context.scene.objects:
    if o.animation_data:
        for t in o.animation_data.nla_tracks:
            if t.strips and t.strips[0].action and t.strips[0].action.name in taken:
                t.name = t.strips[0].action.name

rig.data.pose_position = "POSE"
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_animations=True,
                          export_animation_mode="NLA_TRACKS", export_yup=True)
print(json.dumps({"out": dst, "yaw_deg": round(math.degrees(yaw)), "scale": round(scale, 5), "clips": taken}))

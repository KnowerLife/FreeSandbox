# Build "Bram", a stand-in for what an image-to-3D + auto-rig step hands you: a skinned
# low-poly figure with five clips, saved with the usual problems of raw AI output
# (centimetre scale, facing away from the camera, origin at the waist, tool-style clip names).
# Run: blender -b --factory-startup -P example/make-hero.py -- example/hero-raw.glb
import math
import sys

import bpy
from mathutils import Euler, Quaternion, Vector

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "hero-raw.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30

# ---- armature (metres, faces -Y = glTF +Z while building) ----
arm_data = bpy.data.armatures.new("rig")
rig = bpy.data.objects.new("rig", arm_data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
BONES = {  # name: (head, tail, parent)
    "hips": ((0, 0, 0.92), (0, 0, 1.05), None),
    "spine": ((0, 0, 1.05), (0, 0, 1.45), "hips"),
    "head": ((0, 0, 1.45), (0, 0, 1.78), "spine"),
    "upper_arm.L": ((0.26, 0, 1.43), (0.31, 0, 1.16), "spine"),
    "hand.L": ((0.31, 0, 1.16), (0.31, 0, 1.04), "upper_arm.L"),
    "upper_arm.R": ((-0.26, 0, 1.43), (-0.31, 0, 1.16), "spine"),
    "hand.R": ((-0.31, 0, 1.16), (-0.31, 0, 1.04), "upper_arm.R"),
    "thigh.L": ((0.1, 0, 0.92), (0.1, 0, 0.48), "hips"),
    "shin.L": ((0.1, 0, 0.48), (0.1, -0.02, 0.06), "thigh.L"),
    "thigh.R": ((-0.1, 0, 0.92), (-0.1, 0, 0.48), "hips"),
    "shin.R": ((-0.1, 0, 0.48), (-0.1, -0.02, 0.06), "thigh.R"),
}
for name, (h, t, p) in BONES.items():
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = h, t
    if p:
        b.parent = arm_data.edit_bones[p]
        b.use_connect = Vector(arm_data.edit_bones[p].tail) == Vector(h)
bpy.ops.object.mode_set(mode="OBJECT")

# ---- mesh: one box per bone, rigidly weighted ----
PARTS = {  # bone: (centre, size, colour)
    "hips": ((0, 0, 0.98), (0.34, 0.2, 0.16), (0.22, 0.27, 0.42)),
    "spine": ((0, 0, 1.24), (0.4, 0.22, 0.42), (0.85, 0.45, 0.2)),
    "head": ((0, 0, 1.6), (0.24, 0.24, 0.28), (0.93, 0.78, 0.62)),
    "upper_arm.L": ((0.31, 0, 1.3), (0.12, 0.12, 0.3), (0.85, 0.45, 0.2)),
    "hand.L": ((0.31, 0, 1.1), (0.1, 0.1, 0.12), (0.93, 0.78, 0.62)),
    "upper_arm.R": ((-0.31, 0, 1.3), (0.12, 0.12, 0.3), (0.85, 0.45, 0.2)),
    "hand.R": ((-0.31, 0, 1.1), (0.1, 0.1, 0.12), (0.93, 0.78, 0.62)),
    "thigh.L": ((0.1, 0, 0.7), (0.15, 0.16, 0.44), (0.22, 0.27, 0.42)),
    "shin.L": ((0.1, -0.02, 0.27), (0.14, 0.15, 0.42), (0.22, 0.27, 0.42)),
    "thigh.R": ((-0.1, 0, 0.7), (0.15, 0.16, 0.44), (0.22, 0.27, 0.42)),
    "shin.R": ((-0.1, -0.02, 0.27), (0.14, 0.15, 0.42), (0.22, 0.27, 0.42)),
}
NOSE = ((0, -0.14, 1.6), (0.06, 0.06, 0.06), (0.75, 0.3, 0.25))  # marks the front
verts, faces, groups, mat_idx, mats = [], [], [], [], {}
def box(centre, size, colour, group):
    c, s = Vector(centre), Vector(size) / 2
    base = len(verts)
    for dx in (-1, 1):
        for dy in (-1, 1):
            for dz in (-1, 1):
                verts.append(c + Vector((dx * s.x, dy * s.y, dz * s.z)))
                groups.append(group)
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
        faces.append(tuple(base + i for i in f))
        mat_idx.append(mats.setdefault(colour, len(mats)))
for bone, (c, s, col) in PARTS.items():
    box(c, s, col, bone)
box(*NOSE, "head")
me = bpy.data.meshes.new("bram")
me.from_pydata([tuple(v) for v in verts], [], faces)
body = bpy.data.objects.new("bram", me)
scene.collection.objects.link(body)
for colour, i in sorted(mats.items(), key=lambda kv: kv[1]):
    m = bpy.data.materials.new(f"m{i}")
    m.diffuse_color = (*colour, 1)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*colour, 1)
    me.materials.append(m)
for poly, i in zip(me.polygons, mat_idx):
    poly.material_index = i
for bone in BONES:
    body.vertex_groups.new(name=bone)
for vi, g in enumerate(groups):
    body.vertex_groups[g].add([vi], 1.0, "REPLACE")
body.parent = rig
mod = body.modifiers.new("rig", "ARMATURE")
mod.object = rig

# ---- five clips ----
def key(action_name, frames, length):
    act = bpy.data.actions.new(action_name)
    rig.animation_data_create()
    rig.animation_data.action = act
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
    for f, pose in frames:
        for pb in rig.pose.bones:
            e = pose.get(pb.name, (0, 0, 0))
            pb.rotation_quaternion = Euler(tuple(math.radians(a) for a in e)).to_quaternion()
            pb.keyframe_insert("rotation_quaternion", frame=f)
            pb.location = pose.get(pb.name + "@loc", (0, 0, 0))
            pb.keyframe_insert("location", frame=f)
    act.use_fake_user = True
    track = rig.animation_data.nla_tracks.new()
    track.name = action_name
    track.strips.new(action_name, 1, act)
    rig.animation_data.action = None
    return act

def gait(swing, arm, n):
    a = {"thigh.L": (swing, 0, 0), "thigh.R": (-swing, 0, 0), "shin.L": (-swing * 0.6 if swing < 0 else 0, 0, 0),
         "shin.R": (swing * 0.6 if swing > 0 else 0, 0, 0), "upper_arm.L": (-arm, 0, 0), "upper_arm.R": (arm, 0, 0)}
    b = {k: tuple(-x for x in v) for k, v in a.items()}
    return [(1, a), (1 + n // 2, b), (1 + n, a)]

key("Idle_Loop", [(1, {"spine": (2, 0, 0)}), (31, {"spine": (-2, 0, 0), "head": (0, 0, 4)}), (61, {"spine": (2, 0, 0)})], 60)
key("Walk_Loop", gait(25, 20, 30), 30)
key("Sprint_Loop", gait(45, 40, 20), 20)
key("Jump", [(1, {}), (8, {"thigh.L": (-40, 0, 0), "thigh.R": (-40, 0, 0), "shin.L": (60, 0, 0), "shin.R": (60, 0, 0)}),
             (16, {"upper_arm.L": (0, 0, 0), "upper_arm.R": (0, 0, 0), "hips@loc": (0, 0.3, 0)}), (30, {})], 30)
key("Wave", [(1, {}), (10, {"upper_arm.R": (0, 0, 150)}), (20, {"upper_arm.R": (0, 0, 125)}), (30, {"upper_arm.R": (0, 0, 150)}), (40, {})], 40)

# ---- the usual raw-output problems ----
rig.rotation_euler = (0, 0, math.pi)  # faces away (+Y in Blender = -Z in glTF)
rig.scale = (100, 100, 100)           # centimetres
rig.location = (0, 0, -92)            # origin at the waist
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_animations=True,
                          export_animation_mode="NLA_TRACKS", export_apply=False, export_yup=True)
print(f"wrote {out}")

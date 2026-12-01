"""Blender: rebuild the armature from rig_info.json and give it a plain box body (one rigid box per bone), so the
repo's apply_motion.py can run without the Tripo mesh from the release. Ours, written for this test."""
import bpy, sys, json, math
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:]
rig_info_path, out_blend = argv[0], argv[1]

with open(rig_info_path) as f:
    info = json.load(f)
bones = info["bones"]

for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)

arm_data = bpy.data.armatures.new("rig")
rig = bpy.data.objects.new("rig", arm_data)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")

edit_bones = arm_data.edit_bones
for b in bones:
    eb = edit_bones.new(b["name"])
    M = Matrix(b["matrix_local"])
    head = M.translation.copy()
    y = M.col[1].xyz.normalized()
    z = M.col[2].xyz.normalized()
    eb.head = head
    eb.tail = head + y * b["length"]
    eb.align_roll(z)
    eb.use_connect = False
for b in bones:
    if b["parent"] >= 0:
        edit_bones[b["name"]].parent = edit_bones[bones[b["parent"]]["name"]]

bpy.ops.object.mode_set(mode="OBJECT")

verts = []
faces = []
groups = {}
for b in bones:
    M = Matrix(b["matrix_local"])
    head = M.translation.copy()
    x = M.col[0].xyz.normalized()
    z = M.col[2].xyz.normalized()
    y = M.col[1].xyz.normalized()
    L = b["length"]
    hw = max(0.02, 0.18 * L)
    tw = 0.7 * hw
    base = len(verts)
    for (w, along) in ((hw, 0.0), (tw, L)):
        c = head + y * along
        verts.append(c + x * w + z * w)
        verts.append(c - x * w + z * w)
        verts.append(c - x * w - z * w)
        verts.append(c + x * w - z * w)
    f = base
    faces += [
        (f+0, f+1, f+2, f+3),
        (f+4, f+7, f+6, f+5),
        (f+0, f+4, f+5, f+1),
        (f+1, f+5, f+6, f+2),
        (f+2, f+6, f+7, f+3),
        (f+3, f+7, f+4, f+0),
    ]
    groups[b["name"]] = list(range(base, base + 8))

mesh = bpy.data.meshes.new("body")
mesh.from_pydata(verts, [], faces)
mesh.update()
body = bpy.data.objects.new("body", mesh)
bpy.context.scene.collection.objects.link(body)

for name, idxs in groups.items():
    vg = body.vertex_groups.new(name=name)
    vg.add(idxs, 1.0, "REPLACE")

mod = body.modifiers.new("Armature", "ARMATURE")
mod.object = rig
body.parent = rig
body.matrix_parent_inverse = Matrix.Identity(4)

mat = bpy.data.materials.new("standin")
mat.use_nodes = True
bsdf = mat.node_tree.nodes.get("Principled BSDF")
if bsdf:
    bsdf.inputs["Base Color"].default_value = (0.85, 0.55, 0.25, 1.0)
mesh.materials.append(mat)

max_err = 0.0
for b in bones:
    ref = Matrix(b["matrix_local"])
    got = rig.data.bones[b["name"]].matrix_local
    for i in range(4):
        for j in range(4):
            max_err = max(max_err, abs(got[i][j] - ref[i][j]))

print(f"STANDIN max_matrix_err={max_err:.6g} bones={len(bones)} verts={len(verts)}")
bpy.ops.wm.save_as_mainfile(filepath=out_blend)

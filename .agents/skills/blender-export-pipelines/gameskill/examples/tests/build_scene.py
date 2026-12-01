"""Build the test scene: a crate prop, a skinned character with one action,
an n-gon mesh, a dense rock and an object with unapplied scale. Run:
  blender -b --factory-startup -P tests/build_scene.py -- out/test.blend"""
import math, os, sys
import bpy, bmesh

out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)

# Texture T_Crate (written as PNG next to the blend) and material M_Crate
img = bpy.data.images.new("T_Crate", 64, 64)
img.pixels = [0.6, 0.4, 0.2, 1.0] * 64 * 64
img.filepath_raw = os.path.join(os.path.dirname(os.path.abspath(out)), "T_Crate.png")
img.file_format = "PNG"
img.save()
mat = bpy.data.materials.new("M_Crate")
mat.use_nodes = True
bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
tex.image = img
mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])


def box(name, sx, sy, sz, loc):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx; v.co.y *= sy; v.co.z = v.co.z * sz + sz / 2  # origin at bottom centre
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    scene.collection.objects.link(ob)
    return ob


# Export collection: 1 x 1 x 2 m crate with M_Crate, and a barrel
col = bpy.data.collections.new("Export")
scene.collection.children.link(col)
crate = box("SM_Crate", 1, 1, 2, (3, 0, 0))
crate.data.materials.append(mat)
crate.data.uv_layers.new(name="UVMap")
scene.collection.objects.unlink(crate); col.objects.link(crate)
barrel = box("SM_Barrel", 0.6, 0.6, 1, (-3, 2, 0))
scene.collection.objects.unlink(barrel); col.objects.link(barrel)

# Hexagon n-gon
me = bpy.data.meshes.new("SM_Hex")
me.from_pydata([(math.cos(a * math.pi / 3), math.sin(a * math.pi / 3), 0) for a in range(6)], [], [list(range(6))])
scene.collection.objects.link(bpy.data.objects.new("SM_Hex", me))

# A 20k-triangle rock to compare compressed and plain GLB sizes
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0)
rme = bpy.data.meshes.new("SM_Rock"); bm.to_mesh(rme); bm.free()
rock = bpy.data.objects.new("SM_Rock", rme); rock.location = (6, 0, 0)
scene.collection.objects.link(rock)

# Object with unapplied scale
box("SM_Scaled", 1, 1, 1, (0, -4, 0)).scale = (2, 2, 2)

# Armature Rig (root at origin), skinned 0.5 x 0.5 x 1.8 m body, action Rig_Wave
arm = bpy.data.armatures.new("Rig")
rig = bpy.data.objects.new("Rig", arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
root = arm.edit_bones.new("root"); root.head = (0, 0, 0); root.tail = (0, 0, 0.3)
spine = arm.edit_bones.new("spine"); spine.head = (0, 0, 0.3); spine.tail = (0, 0, 1.2); spine.parent = root
head = arm.edit_bones.new("head"); head.head = (0, 0, 1.2); head.tail = (0, 0, 1.8); head.parent = spine
bpy.ops.object.mode_set(mode="OBJECT")
body = box("SK_Hero", 0.5, 0.5, 1.8, (0, 0, 0))
body.parent = rig
mod = body.modifiers.new("Armature", "ARMATURE"); mod.object = rig
for b in ("root", "spine", "head"):
    body.vertex_groups.new(name=b)
for v in body.data.vertices:
    g = "root" if v.co.z < 0.3 else "spine" if v.co.z < 1.2 else "head"
    body.vertex_groups[g].add([v.index], 1.0, "REPLACE")
rig.animation_data_create()
act = bpy.data.actions.new("Rig_Wave")
rig.animation_data.action = act
pb = rig.pose.bones["head"]
pb.rotation_mode = "XYZ"
for f, ang in ((1, 0.0), (12, 0.5), (24, 0.0)):
    pb.rotation_euler = (0, ang, 0)
    pb.keyframe_insert("rotation_euler", frame=f)
scene.frame_start, scene.frame_end = 1, 24
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out))
print("BUILT", out)

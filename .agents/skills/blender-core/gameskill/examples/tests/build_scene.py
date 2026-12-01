"""Build the "Lantern Moth" test scene and save it.
  blender -b --factory-startup -P tests/build_scene.py -- <out.blend>
"""
import math
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "//lantern_moth.blend"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1.0

# Collections: one for the character, one for the garden props.
char_col = bpy.data.collections.new("CHR_Moth")
prop_col = bpy.data.collections.new("PROP_Garden")
scene.collection.children.link(char_col)
scene.collection.children.link(prop_col)


def link(ob, col):
    col.objects.link(ob)
    return ob


def mat(name, rgba):
    m = bpy.data.materials.new(name)
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = rgba
    return m


# --- Low-poly moth body (icosphere, flat shaded) ---
me = bpy.data.meshes.new("SM_MothBody")
import bmesh  # noqa: E402
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.25)
bm.to_mesh(me)
bm.free()
body = link(bpy.data.objects.new("SM_MothBody", me), char_col)
body.data.materials.append(mat("M_MothFur", (0.55, 0.45, 0.35, 1)))
body.location = (0, 0, 0.6)

# --- Wings: two flat quads, angled up ---
for side, sx in (("L", -1), ("R", 1)):
    wm = bpy.data.meshes.new(f"SM_Wing_{side}")
    wm.from_pydata([(0, 0, 0), (0.5 * sx, 0.1, 0), (0.45 * sx, 0.35, 0), (0, 0.25, 0)],
                   [], [(0, 1, 2, 3)])
    wm.validate()
    w = link(bpy.data.objects.new(f"SM_Wing_{side}", wm), char_col)
    w.data.materials.append(mat(f"M_Wing_{side}", (0.85, 0.78, 0.55, 1)))
    w.location = (0, 0, 0.62)
    w.rotation_euler = (0, math.radians(25 * sx), 0)

# --- Lantern prop: a small cube body + handle torus ---
lm = bpy.data.meshes.new("SM_Lantern")
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=0.18)
bm.to_mesh(lm)
bm.free()
lantern = link(bpy.data.objects.new("SM_Lantern", lm), prop_col)
lantern.data.materials.append(mat("M_LanternGlass", (1.0, 0.75, 0.25, 1)))
lantern.location = (0, 0, 0.95)

# --- Garden stones: three flattened icospheres ---
for i, (x, y, s) in enumerate([(-0.6, 0.3, 0.18), (0.7, -0.2, 0.22), (0.1, 0.8, 0.15)]):
    sm = bpy.data.meshes.new(f"SM_Stone_{i}")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=s)
    bm.to_mesh(sm)
    bm.free()
    st = link(bpy.data.objects.new(f"SM_Stone_{i}", sm), prop_col)
    st.data.materials.append(mat(f"M_Stone_{i}", (0.35, 0.38, 0.33, 1)))
    st.location = (x, y, s * 0.5)
    st.scale = (1.0, 1.0, 0.6)

# --- A simple armature for the moth (root + body bone) ---
arm_data = bpy.data.armatures.new("RIG_Moth")
arm = link(bpy.data.objects.new("RIG_Moth", arm_data), char_col)
arm.location = (0, 0, 0)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
eb = arm_data.edit_bones.new("root")
eb.head = (0, 0, 0)
eb.tail = (0, 0, 0.3)
eb2 = arm_data.edit_bones.new("body")
eb2.head = (0, 0, 0.3)
eb2.tail = (0, 0, 0.7)
eb2.parent = eb
bpy.ops.object.mode_set(mode="OBJECT")

# Parent body to armature with an armature modifier (no auto weights needed).
body.parent = arm
mod = body.modifiers.new("Armature", "ARMATURE")
mod.object = arm
vg = body.vertex_groups.new(name="body")
vg.add(list(range(len(body.data.vertices))), 1.0, "REPLACE")

# --- A tiny animation: lantern bobs up and down (action + slot aware) ---
lantern.keyframe_insert(data_path="location", frame=1)
lantern.location.z = 1.05
lantern.keyframe_insert(data_path="location", frame=30)
lantern.location.z = 0.95
lantern.keyframe_insert(data_path="location", frame=60)
scene.frame_start = 1
scene.frame_end = 60
scene.render.fps = 24

# --- Camera + sun so the file is renderable ---
cam_data = bpy.data.cameras.new("CAM_Main")
cam = link(bpy.data.objects.new("CAM_Main", cam_data), scene.collection)
cam.location = (2.2, -2.6, 1.6)
cam.rotation_euler = (math.radians(70), 0, math.radians(40))
scene.camera = cam
sun_data = bpy.data.lights.new("LGT_Moon", "SUN")
sun = link(bpy.data.objects.new("LGT_Moon", sun_data), scene.collection)
sun.rotation_euler = (math.radians(50), math.radians(20), 0)

# --- A ground plane ---
gm = bpy.data.meshes.new("SM_Ground")
gm.from_pydata([(-5, -5, 0), (5, -5, 0), (5, 5, 0), (-5, 5, 0)], [], [(0, 1, 2, 3)])
gm.validate()
ground = link(bpy.data.objects.new("SM_Ground", gm), scene.collection)
ground.data.materials.append(mat("M_Ground", (0.08, 0.10, 0.12, 1)))

bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(OUT))
print("BUILT", OUT)

"""Build the Lantern Moth test scene: a low-poly moth head with clean loops around
eyes and mouth, plus a lantern prop and garden stones. Saves to the given path.

  blender -b --factory-startup -P tests/build_scene.py -- <out.blend>
"""
import math
import sys

import bpy
from mathutils import Vector

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "scene.blend"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def mat(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    m.diffuse_color = (*color, 1.0)
    return m


# --- Head: a UV sphere with enough loops around eyes/mouth for shape keys ---
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.5, location=(0, 0, 1.5))
head = bpy.context.object
head.name = "Head"
head.data.name = "HeadMesh"
head.data.materials.append(mat("MothFur", (0.55, 0.45, 0.35)))
# Flatten the front a little so the face reads as a face.
for v in head.data.vertices:
    if v.co.y < -0.2:
        v.co.y *= 0.85
head.data.update()

# --- Eyes: two small spheres, separate objects (per skill: eyes are separate) ---
for side, x in (("Left", 0.18), ("Right", -0.18)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.09,
                                         location=(x, -0.42, 1.62))
    eye = bpy.context.object
    eye.name = f"Eye{side}"
    eye.data.materials.append(mat(f"Eye{side}Mat", (0.05, 0.05, 0.08)))

# --- Lantern prop: a small cylinder body + handle torus ---
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.12, depth=0.28, location=(0.9, 0.0, 0.35))
lantern = bpy.context.object
lantern.name = "Lantern"
lantern.data.materials.append(mat("LanternGlass", (0.95, 0.75, 0.25)))
bpy.ops.mesh.primitive_torus_add(major_radius=0.1, minor_radius=0.015, location=(0.9, 0.0, 0.55))
handle = bpy.context.object
handle.name = "LanternHandle"
handle.data.materials.append(mat("LanternMetal", (0.3, 0.3, 0.32)))

# --- Garden stones: a few low-poly rocks ---
for i, (x, y, s) in enumerate([(-0.9, 0.3, 0.18), (-0.7, -0.4, 0.12), (0.6, 0.6, 0.15)]):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=s, location=(x, y, s * 0.6))
    st = bpy.context.object
    st.name = f"Stone{i}"
    st.scale = (1.0, 0.8, 0.6)
    st.data.materials.append(mat(f"Stone{i}Mat", (0.4, 0.42, 0.4)))

# --- Ground plane ---
bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0))
ground = bpy.context.object
ground.name = "Ground"
ground.data.materials.append(mat("GroundMat", (0.12, 0.14, 0.18)))

# --- A simple armature so the head can be posed (jaw bone) ---
bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 1.5))
arm = bpy.context.object
arm.name = "MothRig"
eb = arm.data.edit_bones
eb[0].name = "root"
eb[0].head = (0, 0, 1.0)
eb[0].tail = (0, 0, 1.5)
jaw = eb.new("jaw")
jaw.head = (0, -0.1, 1.35)
jaw.tail = (0, -0.35, 1.25)
jaw.parent = eb["root"]
bpy.ops.object.mode_set(mode="OBJECT")

# Parent head to the rig with automatic weights so a jaw bone exists for correctives.
bpy.ops.object.select_all(action="DESELECT")
head.select_set(True)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type="ARMATURE_AUTO")

# Frame the scene for later renders.
scene.render.engine = "BLENDER_WORKBENCH"
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(out))
print("BUILT", out)

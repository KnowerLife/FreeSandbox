import bpy
import bmesh
import math
import random
import sys
import os

# Parse args after "--"
argv = sys.argv
if "--" in argv:
    args = argv[argv.index("--") + 1:]
else:
    args = []

out_path = args[0] if args else "scene.blend"

# Delete all default objects
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

# Also purge orphan data
for block in bpy.data.meshes:
    bpy.data.meshes.remove(block)
for block in bpy.data.materials:
    bpy.data.materials.remove(block)
for block in bpy.data.armatures:
    bpy.data.armatures.remove(block)

# Create materials
mat_iron = bpy.data.materials.new("M_Iron")
mat_iron.use_nodes = True
mat_glass = bpy.data.materials.new("M_Glass")
mat_glass.use_nodes = True
mat_base = bpy.data.materials.new("M_Base")
mat_base.use_nodes = True

# Create images
img_iron = bpy.data.images.new("T_Iron_2k", width=2048, height=2048, alpha=True, float_buffer=False)
img_glass = bpy.data.images.new("T_Glass_1k", width=1024, height=1024, alpha=True, float_buffer=False)
img_iron.use_fake_user = True
img_glass.use_fake_user = True
img_iron.pack()
img_glass.pack()

# Add image texture nodes to materials
for mat, img in [(mat_iron, img_iron), (mat_glass, img_glass)]:
    nodes = mat.node_tree.nodes
    tex_node = nodes.new(type='ShaderNodeTexImage')
    tex_node.image = img
    tex_node.location = (-300, 0)
    bsdf = nodes.get("Principled BSDF")
    if bsdf:
        mat.node_tree.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])

# --- SM_LanternPost ---
mesh = bpy.data.meshes.new("SM_LanternPost")
obj = bpy.data.objects.new("SM_LanternPost", mesh)
bpy.context.collection.objects.link(obj)

bm = bmesh.new()

# Sphere at z=2.0
bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=0.4)
for v in bm.verts:
    v.co.z += 2.0

# Cylinder at z=1.0 (cone with equal radii)
res = bmesh.ops.create_cone(bm, segments=32, radius1=0.08, radius2=0.08, depth=2.0, cap_ends=True)
for v in res["verts"]:
    v.co.z += 1.0

# First grid at z=0.05
res = bmesh.ops.create_grid(bm, x_segments=3, y_segments=3, size=0.2)
for v in res["verts"]:
    v.co.z += 0.05

# Second identical grid at same location (duplicate verts)
res = bmesh.ops.create_grid(bm, x_segments=3, y_segments=3, size=0.2)
for v in res["verts"]:
    v.co.z += 0.05

# Add 10 loose vertices
random.seed(42)
for _ in range(10):
    bm.verts.new((random.uniform(-0.5, 0.5), random.uniform(-0.5, 0.5), random.uniform(0.0, 3.0)))

bm.to_mesh(mesh)
bm.free()

# Assign materials
obj.data.materials.append(mat_iron)
obj.data.materials.append(mat_glass)
obj.data.materials.append(mat_base)

# Assign faces: sphere -> Glass (1), cylinder -> Iron (0), grids -> Base (2)
# Sphere faces: first 48*(24-2)*2 + 2*48 = 2208 faces
# Cylinder faces: 32 side quads + 2 caps (32-gons) = 34 faces
# Grid faces: 3x3 grid = 9 quads each, 18 total
sphere_face_count = 48 * (24 - 2) * 2 + 2 * 48
cylinder_face_count = 32 + 2
grid_face_count = 9 * 2

for i, poly in enumerate(mesh.polygons):
    if i < sphere_face_count:
        poly.material_index = 1  # Glass
    elif i < sphere_face_count + cylinder_face_count:
        poly.material_index = 0  # Iron
    else:
        poly.material_index = 2  # Base

# Record expected removed verts: 10 loose + 16 duplicate grid verts
obj["expected_removed"] = 10 + 16

# --- SM_Crate_Sub ---
mesh_crate = bpy.data.meshes.new("SM_Crate_Sub")
obj_crate = bpy.data.objects.new("SM_Crate_Sub", mesh_crate)
bpy.context.collection.objects.link(obj_crate)
obj_crate.location.x = 3.0

bm_crate = bmesh.new()
bmesh.ops.create_cube(bm_crate, size=1.0)
bm_crate.to_mesh(mesh_crate)
bm_crate.free()

obj_crate.data.materials.append(mat_base)
for poly in mesh_crate.polygons:
    poly.material_index = 0

# Add Subdivision Surface modifier
subsurf = obj_crate.modifiers.new("Subdivision", 'SUBSURF')
subsurf.levels = 2
subsurf.render_levels = 2

# --- Critter ---
mesh_critter = bpy.data.meshes.new("Critter")
obj_critter = bpy.data.objects.new("Critter", mesh_critter)
bpy.context.collection.objects.link(obj_critter)
obj_critter.location.x = -3.0
obj_critter.location.z = 0.6

bm_critter = bmesh.new()
bmesh.ops.create_uvsphere(bm_critter, u_segments=64, v_segments=32, radius=0.6)
bm_critter.to_mesh(mesh_critter)
bm_critter.free()

obj_critter.data.materials.append(mat_base)
for poly in mesh_critter.polygons:
    poly.material_index = 0

# Create armature with 80 bones in a chain
arm_data = bpy.data.armatures.new("Critter_Rig")
arm_obj = bpy.data.objects.new("Critter_Rig", arm_data)
bpy.context.collection.objects.link(arm_obj)
arm_obj.location.x = -3.0
arm_obj.location.z = 0.6

bpy.context.view_layer.objects.active = arm_obj
bpy.ops.object.mode_set(mode='EDIT')

prev_bone = None
for i in range(80):
    bone = arm_data.edit_bones.new(f"Bone_{i:03d}")
    bone.head = (0, 0, i * 0.02)
    bone.tail = (0, 0, (i + 1) * 0.02)
    if prev_bone:
        bone.parent = prev_bone
    prev_bone = bone

bpy.ops.object.mode_set(mode='OBJECT')

# Add Armature modifier to Critter
arm_mod = obj_critter.modifiers.new("Armature", 'ARMATURE')
arm_mod.object = arm_obj

# Parent mesh to armature (object parent only)
obj_critter.parent = arm_obj

# Save
bpy.ops.wm.save_as_mainfile(filepath=out_path)
print(f"BUILT {out_path}")

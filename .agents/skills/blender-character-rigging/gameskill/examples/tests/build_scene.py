"""Build the 'Lantern Moth' test scene: a low-poly moth character (A-pose, facing -Y,
feet at Z=0, centred on X=0, symmetric), a lantern prop, and garden stones.
  blender -b --factory-startup -P tests/build_scene.py -- <out.blend>
"""
import math
import sys

import bpy
from mathutils import Vector

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "test.blend"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def mat(name, rgb):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1.0)
    m.use_nodes = True
    bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    return m


def add_box(name, center, size, material):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=center)
    ob = bpy.context.object
    ob.name = name
    ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(material)
    return ob


def add_cyl(name, center, radius, depth, material, verts=10):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=center)
    ob = bpy.context.object
    ob.name = name
    ob.data.materials.append(material)
    return ob


# --- materials
m_body = mat("MothBody", (0.55, 0.50, 0.42))
m_wing = mat("MothWing", (0.80, 0.72, 0.55))
m_lamp = mat("LanternGlow", (1.0, 0.75, 0.25))
m_metal = mat("LanternMetal", (0.25, 0.22, 0.20))
m_stone = mat("GardenStone", (0.45, 0.47, 0.50))

# --- moth character: torso, head, arms (A-pose ~35 deg), legs, wings
# Character faces -Y. Feet at Z=0. Centred on X=0.
parts = []
parts.append(add_box("Moth_Torso", (0, 0, 1.05), (0.42, 0.26, 0.55), m_body))
parts.append(add_box("Moth_Head", (0, -0.02, 1.45), (0.30, 0.28, 0.26), m_body))
# arms: A-pose, angled down/out ~35 deg from vertical
for side, sx in (("L", 1), ("R", -1)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(sx * 0.42, 0, 1.18))
    arm = bpy.context.object
    arm.name = f"Moth_UpperArm.{side}"
    arm.scale = (0.11, 0.11, 0.34)
    arm.rotation_euler = (0, math.radians(-35 * sx), 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    arm.data.materials.append(m_body)
    parts.append(arm)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(sx * 0.62, 0, 0.86))
    fore = bpy.context.object
    fore.name = f"Moth_Forearm.{side}"
    fore.scale = (0.09, 0.09, 0.30)
    fore.rotation_euler = (0, math.radians(-35 * sx), 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    fore.data.materials.append(m_body)
    parts.append(fore)
    # legs
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(sx * 0.14, 0, 0.55))
    thigh = bpy.context.object
    thigh.name = f"Moth_Thigh.{side}"
    thigh.scale = (0.13, 0.13, 0.42)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    thigh.data.materials.append(m_body)
    parts.append(thigh)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(sx * 0.14, 0, 0.16))
    shin = bpy.context.object
    shin.name = f"Moth_Shin.{side}"
    shin.scale = (0.11, 0.11, 0.30)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    shin.data.materials.append(m_body)
    parts.append(shin)
    # wings: flat plates behind the torso
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(sx * 0.40, 0.14, 1.10))
    wing = bpy.context.object
    wing.name = f"Moth_Wing.{side}"
    wing.scale = (0.55, 0.04, 0.42)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    wing.data.materials.append(m_wing)
    parts.append(wing)

# join the moth parts into one skinnable mesh "Body"
bpy.ops.object.select_all(action="DESELECT")
for p in parts:
    p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
body = bpy.context.object
body.name = "Body"
# ensure feet at Z=0 and centred on X=0
bpy.context.view_layer.update()
pts = [body.matrix_world @ Vector(c) for c in body.bound_box]
minz = min(p.z for p in pts)
cx = (max(p.x for p in pts) + min(p.x for p in pts)) / 2
body.location.x -= cx
body.location.z -= minz
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# --- lantern prop (rigid, will be weighted 100% to one bone)
add_cyl("Lantern_Body", (0.9, -0.2, 0.35), 0.16, 0.30, m_lamp, verts=8)
add_cyl("Lantern_Cap", (0.9, -0.2, 0.53), 0.10, 0.06, m_metal, verts=8)
bpy.ops.mesh.primitive_torus_add(location=(0.9, -0.2, 0.60), major_radius=0.06, minor_radius=0.015)
bpy.context.object.name = "Lantern_Handle"
bpy.context.object.data.materials.append(m_metal)

# --- garden stones
for i, (x, y, r) in enumerate([(-1.2, 0.4, 0.22), (1.4, 0.6, 0.18), (-0.6, -0.9, 0.15)]):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=r, location=(x, y, r * 0.6))
    st = bpy.context.object
    st.name = f"Stone_{i}"
    st.data.materials.append(m_stone)

# --- ground plane (light)
bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
ground = bpy.context.object
ground.name = "Ground"
ground.data.materials.append(mat("GroundMat", (0.80, 0.82, 0.85)))

# --- camera + light for later screenshots
cam_data = bpy.data.cameras.new("Cam")
cam = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam)
cam.location = (0, -5.0, 2.2)
cam.rotation_euler = (math.radians(72), 0, 0)
cam_data.lens = 35
scene.camera = cam

light_data = bpy.data.lights.new("Key", type="SUN")
light = bpy.data.objects.new("Key", light_data)
scene.collection.objects.link(light)
light.location = (2, -3, 5)
light.rotation_euler = (math.radians(50), 0, math.radians(30))

scene.frame_start, scene.frame_end = 1, 50
bpy.ops.wm.save_as_mainfile(filepath=out)
print("BUILT", out)

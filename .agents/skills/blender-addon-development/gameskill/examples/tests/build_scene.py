"""Build the "Lantern Moth" test scene and save it.
  blender -b --factory-startup -P tests/build_scene.py -- <out.blend>
"""
import math, os, sys
import bpy
from mathutils import Vector

out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "LanternMoth"


def mat(name, rgba):
    m = bpy.data.materials.new(name)
    m.diffuse_color = rgba
    return m


# --- low-poly moth character (body + two wings), origin at feet ---
bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.25, location=(0, 0, 0.35))
body = bpy.context.object
body.name = "Moth_Body"
body.data.materials.append(mat("MothBody", (0.55, 0.45, 0.35, 1)))
for side, sx in (("L", 1), ("R", -1)):
    bpy.ops.mesh.primitive_plane_add(size=0.6, location=(sx * 0.35, 0, 0.45))
    w = bpy.context.object
    w.name = f"Moth_Wing_{side}"
    w.rotation_euler = (0, math.radians(sx * 25), 0)
    w.data.materials.append(mat(f"Wing{side}", (0.85, 0.75, 0.55, 1)))
    w.parent = body
# antennae
for sx in (1, -1):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.01, depth=0.25,
                                        location=(sx * 0.06, 0.05, 0.62))
    a = bpy.context.object
    a.name = f"Moth_Antenna_{'L' if sx > 0 else 'R'}"
    a.parent = body

# --- lantern prop (carried by the moth) ---
bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.12, depth=0.3, location=(0, 0.35, 0.55))
lantern = bpy.context.object
lantern.name = "Lantern"
lantern.data.materials.append(mat("LanternGlass", (1.0, 0.75, 0.25, 1)))
bpy.ops.mesh.primitive_torus_add(major_radius=0.13, minor_radius=0.02, location=(0, 0.35, 0.72))
handle = bpy.context.object
handle.name = "Lantern_Handle"
handle.parent = lantern

# --- garden stones ---
for i in range(5):
    ang = i * math.tau / 5
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.18,
                                          location=(math.cos(ang) * 1.2, math.sin(ang) * 1.2, 0.1))
    s = bpy.context.object
    s.name = f"Stone_{i}"
    s.scale = (1.0, 0.8, 0.6)
    s.data.materials.append(mat(f"Stone{i}", (0.35, 0.38, 0.42, 1)))

# --- ground plane ---
bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
ground = bpy.context.object
ground.name = "Ground"
ground.data.materials.append(mat("Ground", (0.12, 0.16, 0.12, 1)))

# --- a simple armature for the moth (Rigify-style bone naming) ---
bpy.ops.object.armature_add(location=(0, 0, 0))
arm = bpy.context.object
arm.name = "Moth_Rig"
arm.data.name = "Moth_RigData"
bpy.ops.object.mode_set(mode="EDIT")  # edit_bones exist only in Edit Mode
eb = arm.data.edit_bones
eb[0].name = "root"
eb[0].head, eb[0].tail = (0, 0, 0), (0, 0, 0.2)
b = eb.new("spine")
b.head, b.tail = (0, 0, 0.2), (0, 0, 0.5)
b.parent = eb["root"]
b = eb.new("lantern_socket")
b.head, b.tail = (0, 0.2, 0.5), (0, 0.35, 0.55)
b.parent = eb["spine"]
bpy.ops.object.mode_set(mode="OBJECT")
body.parent = arm
body.parent_type = "OBJECT"

# --- a small animation on the lantern (bob up/down) ---
# keyframe_insert creates the action (and, in Blender 4.4+, its slot and channelbag)
z0 = lantern.location.z
for frame, dz in ((1, 0.0), (15, 0.1), (30, 0.0)):
    lantern.location.z = z0 + dz
    lantern.keyframe_insert(data_path="location", index=2, frame=frame)
lantern.location.z = z0
lantern.animation_data.action.name = "LanternBob"

scene.frame_start, scene.frame_end = 1, 30
scene.render.fps = 24

# --- camera + light ---
cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
scene.collection.objects.link(cam)
cam.location = (3.5, -3.5, 2.5)
cam.rotation_euler = (math.radians(65), 0, math.radians(45))
scene.camera = cam
light = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
scene.collection.objects.link(light)
light.location = (2, -2, 4)
light.rotation_euler = (math.radians(40), 0, math.radians(30))

# select the lantern and stones so the addon operator has work to do
bpy.ops.object.select_all(action="DESELECT")
for o in scene.objects:
    if o.name == "Lantern" or o.name.startswith("Stone_"):
        o.select_set(True)
bpy.context.view_layer.objects.active = lantern

# --- custom scene property (for the addon to read) ---
scene["lantern_moth_version"] = "1.0"

bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out))
print("BUILT", out)

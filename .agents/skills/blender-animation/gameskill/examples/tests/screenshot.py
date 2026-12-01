"""Render the baked Lantern Moth result (Workbench), the page screenshot.
  blender -b --factory-startup -P tests/screenshot.py -- out ../screenshot.png"""
import math, os, sys

import bpy
from mathutils import Vector

src, png = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Load the baked file produced by run_tests.py
blend = os.path.join(src, "baked.blend")
if os.path.exists(blend):
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend))
else:
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(os.path.join(src, "test.blend")))

scene = bpy.context.scene  # the old Scene is freed when a file is opened

# Frame the moth at a mid-flap pose
scene.frame_set(7)
arm = bpy.data.objects.get("RIG_Moth")
if arm and arm.animation_data and arm.animation_data.action:
    pass

# Ground plane
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0))
ground = bpy.context.object
ground.name = "Ground"
ground.color = (0.82, 0.84, 0.86, 1)

# Colour objects
for o in scene.objects:
    if o.type != "MESH" or o.name == "Ground":
        continue
    if o.name.startswith("Moth_Body"):
        o.color = (0.55, 0.42, 0.30, 1)
    elif o.name.startswith("Moth_Wing"):
        o.color = (0.90, 0.85, 0.55, 1)
    elif o.name == "Lantern":
        o.color = (1.0, 0.75, 0.25, 1)
    elif o.name.startswith("Stone"):
        o.color = (0.35, 0.38, 0.42, 1)

# Text labels
def label(body, loc, size=0.18):
    bpy.ops.object.text_add(location=loc, rotation=(math.radians(70), 0, 0))
    t = bpy.context.object
    t.data.body = body
    t.data.size = size
    t.data.align_x = "CENTER"
    t.color = (0.05, 0.05, 0.08, 1)

label("Lantern Moth", (0, -1.6, 0.02), 0.22)
label("Fly clip (frame 7)", (0, -1.2, 0.02), 0.14)

# Camera
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.location = (2.2, -3.2, 2.0)
cam.rotation_euler = (math.radians(70), 0, math.radians(35))
cam.data.lens = 35
scene.camera = cam

scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "OBJECT"
scene.render.resolution_x, scene.render.resolution_y = 1280, 520
scene.render.filepath = os.path.abspath(png)
bpy.ops.render.render(write_still=True)

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _shrink import shrink  # noqa: E402

shrink(os.path.abspath(png))
print("SCREENSHOT", png)

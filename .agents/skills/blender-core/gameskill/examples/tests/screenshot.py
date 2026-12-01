"""Render the Lantern Moth result (Workbench) as the page screenshot.
  blender -b --factory-startup -P tests/screenshot.py -- out ../screenshot.png
"""
import math
import os
import sys

import bpy
from mathutils import Vector

src, png = sys.argv[sys.argv.index("--") + 1:][:2]
blend = os.path.join(src, "lantern_moth.blend")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend))
scene = bpy.context.scene

# Frame the moth + lantern + stones; drop the ground so we can lay our own.
keep = [o for o in scene.objects if o.type == "MESH" and o.name != "SM_Ground"]
pts = [o.matrix_world @ Vector(c) for o in keep for c in o.bound_box]
cx = (max(p.x for p in pts) + min(p.x for p in pts)) / 2
cy = (max(p.y for p in pts) + min(p.y for p in pts)) / 2
mz = min(p.z for p in pts)

# Light ground plane.
bpy.ops.mesh.primitive_plane_add(size=8, location=(cx, cy, mz - 0.001))
ground = bpy.context.object
ground.name = "Ground"
ground.color = (0.82, 0.84, 0.86, 1)

# Object colours for Workbench OBJECT shading.
palette = {
    "SM_MothBody": (0.55, 0.45, 0.35, 1),
    "SM_Wing_L": (0.85, 0.78, 0.55, 1),
    "SM_Wing_R": (0.85, 0.78, 0.55, 1),
    "SM_Lantern": (1.0, 0.75, 0.25, 1),
    "RIG_Moth": (0.3, 0.3, 0.35, 1),
}
for o in scene.objects:
    if o.type == "MESH":
        o.color = palette.get(o.name, (0.35, 0.38, 0.33, 1))

# Camera framing the result.
cam_data = bpy.data.cameras.new("ShotCam")
cam = bpy.data.objects.new("ShotCam", cam_data)
scene.collection.objects.link(cam)
cam.location = (cx + 1.6, cy - 2.4, mz + 1.4)
cam.rotation_euler = (math.radians(72), 0, math.radians(33))
cam.data.lens = 35
scene.camera = cam

# Short text labels as text objects.
labels = [("Lantern Moth", cx, cy - 1.2, mz + 0.02, 0.22),
          ("moth + lantern + stones", cx, cy - 1.2, mz - 0.18, 0.12)]
for body, x, y, z, size in labels:
    bpy.ops.object.text_add(location=(x, y, z), rotation=(math.radians(60), 0, 0))
    t = bpy.context.object
    t.data.body = body
    t.data.size = size
    t.data.align_x = "CENTER"
    t.color = (0.05, 0.05, 0.08, 1)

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

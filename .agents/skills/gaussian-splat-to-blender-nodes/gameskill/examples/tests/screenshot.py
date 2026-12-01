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
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend))
scene = bpy.context.scene

# Hide the reference stand-in so the screenshot shows the native result.
ref = bpy.data.collections.get("GS_REFERENCE")
if ref:
    ref.hide_render = True
    ref.hide_viewport = True

# Light ground plane.
bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
ground = bpy.context.object
ground.name = "ScreenshotGround"
ground.color = (0.82, 0.84, 0.86, 1)

# Object colours for Workbench OBJECT shading.
palette = {"Lantern_Body": (1.0, 0.72, 0.28, 1),
           "Moth_Body": (0.55, 0.42, 0.30, 1),
           "Garden_Stone": (0.42, 0.44, 0.46, 1)}
for name, col in palette.items():
    ob = bpy.data.objects.get(name)
    if ob:
        ob.color = col

# Camera framing the result.
cam = bpy.data.objects.new("ScreenshotCam", bpy.data.cameras.new("ScreenshotCam"))
scene.collection.objects.link(cam)
cam.location = (2.6, -2.8, 1.9)
target = Vector((0.15, 0.0, 0.95))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
cam.data.lens = 45
scene.camera = cam

# Short text labels as text objects.
labels = [("Lantern_Body", (0.0, 0.0, 1.35), "Lantern (GN)"),
          ("Moth_Body", (0.55, 0.0, 1.45), "Moth (GN)"),
          ("Garden_Stone", (0.0, -0.9, 0.25), "Garden stones (GN)")]
for _, loc, body in labels:
    bpy.ops.object.text_add(location=loc)
    t = bpy.context.object
    t.data.body = body
    t.data.size = 0.12
    t.data.align_x = "CENTER"
    t.color = (0.05, 0.05, 0.08, 1)
    t.rotation_euler = (math.radians(75), 0, 0)

# Workbench render.
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "OBJECT"
scene.display.shading.show_shadows = True
scene.render.resolution_x, scene.render.resolution_y = 1280, 520
scene.render.filepath = os.path.abspath(png)
bpy.ops.render.render(write_still=True)

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _shrink import shrink  # noqa: E402

shrink(os.path.abspath(png))
print("SCREENSHOT", png)

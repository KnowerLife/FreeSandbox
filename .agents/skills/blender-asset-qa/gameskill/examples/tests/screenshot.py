"""Render the QA result (clean assets + fixed BadProp) as a Workbench image.
  blender -b --factory-startup -P tests/screenshot.py -- out ../screenshot.png
"""
import math
import os
import sys

import bpy
from mathutils import Vector

src, png = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# open the fixed scene produced by run_tests.py
fixed = os.path.join(src, "fixed.blend")
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(fixed))
scene = bpy.context.scene  # the old Scene is freed when a file is opened

# hide the broken original, keep the fixed BadProp
if "BadProp" in bpy.data.objects:
    bpy.data.objects["BadProp"].hide_render = False

# lay the assets out in a row
items = [("Lantern", "Lantern"), ("Moth", "Moth"), ("Stone", "Stone"), ("Shade", "Shade (open)"), ("BadProp", "BadProp (fixed)")]
x = 0.0
for name, label in items:
    ob = bpy.data.objects.get(name)
    if ob is None:
        continue
    bpy.context.view_layer.update()
    pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    cx = (max(p.x for p in pts) + min(p.x for p in pts)) / 2
    cy = (max(p.y for p in pts) + min(p.y for p in pts)) / 2
    mz = min(p.z for p in pts)
    ob.location += Vector((x - cx, -cy, -mz))
    bpy.ops.object.text_add(location=(x, -0.45, 0.01), rotation=(math.radians(60), 0, 0))
    t = bpy.context.object
    t.data.body = label
    t.data.size = 0.09
    t.data.align_x = "CENTER"
    t.color = (0.05, 0.05, 0.08, 1)
    x += 0.8

bpy.ops.mesh.primitive_plane_add(size=30, location=(x / 2 - 0.4, 0, 0))
ground = bpy.context.object
ground.color = (0.82, 0.84, 0.86, 1)

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.location = (x / 2 - 0.4, -4.4, 1.75)
cam.rotation_euler = (math.radians(70), 0, 0)
cam.data.lens = 40
scene.camera = cam

scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "OBJECT"
PALETTE = {"Lantern": (0.95, 0.62, 0.2, 1), "Moth": (0.62, 0.5, 0.82, 1), "Stone": (0.55, 0.57, 0.6, 1),
           "Shade": (0.98, 0.86, 0.45, 1), "BadProp": (0.4, 0.75, 0.45, 1)}
for o in scene.objects:
    if o.type == "MESH" and o.name != "Plane":
        o.color = PALETTE.get(o.name, (0.85, 0.55, 0.3, 1))
scene.render.resolution_x, scene.render.resolution_y = 1280, 520
scene.render.filepath = os.path.abspath(png)
bpy.ops.render.render(write_still=True)

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _shrink import shrink  # noqa: E402

shrink(os.path.abspath(png))
print("SCREENSHOT", png)

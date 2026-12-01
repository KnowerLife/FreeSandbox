"""Render the rigged Lantern Moth result (Workbench) as the page screenshot.
  blender -b --factory-startup -P tests/screenshot.py -- out ../screenshot.png
"""
import math
import os
import sys

import bpy
from mathutils import Vector

src, png = sys.argv[sys.argv.index("--") + 1:][:2]
blend = os.path.join(src, "test.blend")
bpy.ops.wm.open_mainfile(filepath=blend)
scene = bpy.context.scene

# hide the metarig (it is hidden already) and any helper objects
for ob in list(bpy.data.objects):
    if ob.name.startswith("META_") or ob.name in ("Cam", "Key"):
        ob.hide_render = True

# frame the character + lantern
pts = []
for ob in bpy.data.objects:
    if ob.type == "MESH" and ob.name != "Ground" and ob.visible_get():
        pts += [ob.matrix_world @ Vector(c) for c in ob.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
center = (lo + hi) / 2

cam_data = bpy.data.cameras.new("ShotCam")
cam = bpy.data.objects.new("ShotCam", cam_data)
scene.collection.objects.link(cam)
cam.location = (center.x, center.y - 5.5, center.z + 1.2)
cam.rotation_euler = (math.radians(78), 0, 0)
cam_data.lens = 32
scene.camera = cam

# light ground plane
bpy.ops.mesh.primitive_plane_add(size=20, location=(center.x, center.y, 0))
ground = bpy.context.object
ground.name = "ShotGround"
ground.color = (0.82, 0.84, 0.86, 1)

# colour objects
for ob in bpy.data.objects:
    if ob.type == "MESH":
        if ob.name == "Body":
            ob.color = (0.62, 0.55, 0.42, 1)
        elif ob.name.startswith("Lantern"):
            ob.color = (1.0, 0.72, 0.22, 1)
        elif ob.name.startswith("Stone"):
            ob.color = (0.45, 0.47, 0.50, 1)
        elif ob.name == "ShotGround":
            ob.color = (0.82, 0.84, 0.86, 1)

# text labels
def label(text, loc, size=0.22):
    bpy.ops.object.text_add(location=loc, rotation=(math.radians(70), 0, 0))
    t = bpy.context.object
    t.data.body = text
    t.data.size = size
    t.data.align_x = "CENTER"
    t.color = (0.05, 0.05, 0.08, 1)
    return t

label("Lantern Moth - rigged", (center.x, center.y - 1.2, hi.z + 0.35), 0.28)
label("GAME_RIG_Body", (center.x, center.y - 1.2, lo.z - 0.35), 0.22)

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

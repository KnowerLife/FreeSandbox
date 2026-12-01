"""Render the addon at work: the template's "Offset Selected" operator lifts the
selected garden stones. Ghost copies show where they started.
  blender -b --factory-startup -P tests/screenshot.py -- out ../screenshot.png
"""
import math
import os
import sys

import bpy

sys.dont_write_bytecode = True
src, png = sys.argv[sys.argv.index("--") + 1:][:2]
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
UP = ROOT if os.path.isfile(os.path.join(ROOT, "SKILL.md")) else os.path.join(ROOT, "upstream")
sys.path.insert(0, os.path.join(UP, "assets"))

bpy.ops.wm.open_mainfile(filepath=os.path.abspath(os.path.join(src, "test.blend")))
scene = bpy.context.scene
import addon_template  # noqa: E402  (the skill's template, registered like Blender would)

addon_template.register()
stones = [o for o in scene.objects if o.name.startswith("Stone_")]
for o in scene.objects:
    o.select_set(o in stones)
for s in stones:  # ghosts at the start position
    g = s.copy()
    g.data = s.data.copy()
    scene.collection.objects.link(g)
    g.select_set(False)
    g.color = (0.75, 0.77, 0.8, 1)
scene.my_tool.distance = 0.45
res = bpy.ops.my_tool.offset_selected("EXEC_DEFAULT", distance=0.45, axis="Z")
print("OPERATOR", res)
addon_template.unregister()

for o in scene.objects:
    if o.name.startswith("Stone_") and "." not in o.name:
        o.color = (0.3, 0.55, 0.95, 1)
    elif o.name.startswith(("Moth", "Lantern")):
        o.color = (0.95, 0.65, 0.25, 1)
    elif o.name == "Ground":
        o.color = (0.86, 0.88, 0.86, 1)
    o.hide_render = o.type == "ARMATURE"


def label(text, loc, size=0.16):
    bpy.ops.object.text_add(location=loc, rotation=(math.radians(55), 0, 0))
    t = bpy.context.object
    t.data.body = text
    t.data.size = size
    t.data.align_x = "CENTER"
    t.color = (0.08, 0.08, 0.12, 1)


label("my_tool.offset_selected: selected stones +0.45 Z (grey = before)", (0, -2.1, 0.02), 0.14)
cam = scene.camera
cam.location = (0, -4.6, 3.0)
cam.rotation_euler = (math.radians(58), 0, 0)
cam.data.lens = 32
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

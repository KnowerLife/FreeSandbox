"""Render the Lantern Moth head with its ARKit shape keys (Workbench), the page screenshot.
  blender -b --factory-startup -P tests/screenshot.py -- out ../screenshot.png"""
import math
import os
import sys

import bpy
from mathutils import Vector

src, png = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Open the sculpted result (has jawOpen sculpted) and show a few expressions side by side.
base = os.path.join(src, "split.blend")  # sculpted keys + the split eyeBlinkLeft/Right
bpy.ops.wm.open_mainfile(filepath=bpy.path.abspath(base))
scene = bpy.context.scene  # the old Scene is freed when a file is opened
head = bpy.data.objects["Head"]
keys = head.data.shape_keys.key_blocks
poses = [("Basis", {}), ("jawOpen", {"jawOpen": 1.0}), ("eyeBlink L+R (split)", {"eyeBlinkLeft": 1.0, "eyeBlinkRight": 1.0}),
         ("browDownLeft", {"browDownLeft": 1.0})]
x = 0.0
for label, values in poses:
    for kb in keys:
        kb.value = values.get(kb.name, 0.0)
    bpy.context.view_layer.update()
    # Duplicate the evaluated head so each pose stays visible.
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(head.evaluated_get(dg))
    ob = bpy.data.objects.new(f"Pose_{label}", me)
    scene.collection.objects.link(ob)
    ob.location = (x, 0, 0)
    ob.color = (0.62, 0.5, 0.36, 1)
    bpy.ops.object.text_add(location=(x, -0.6, -0.75), rotation=(math.radians(90), 0, 0))
    t = bpy.context.object
    t.data.body = label
    t.data.size = 0.15
    t.data.align_x = "CENTER"
    t.color = (0.05, 0.05, 0.08, 1)
    x += 1.4
for o in list(scene.objects):  # show only the pose copies and their labels
    if not (o.name.startswith("Pose_") or o.type == "FONT"):
        o.hide_render = True

bpy.ops.mesh.primitive_plane_add(size=20, location=(x / 2 - 0.7, 0, -0.9))
ground = bpy.context.object
ground.color = (0.82, 0.84, 0.86, 1)

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.location = (x / 2 - 0.7, -6.4, 0.1)
cam.rotation_euler = (math.radians(88), 0, 0)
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

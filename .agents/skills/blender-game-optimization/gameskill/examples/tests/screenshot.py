import bpy
import sys
import json

argv = sys.argv
if "--" in argv:
    args = argv[argv.index("--") + 1:]
else:
    args = []

out_path = args[0] if args else "screenshot.png"

# Unhide LOD objects, hide everything else
lod_names = [f"SM_LanternPost_LOD{i}" for i in range(4)]
for obj in bpy.data.objects:
    if obj.name in lod_names:
        obj.hide_set(False)
        obj.hide_render = False
    elif obj.type == 'MESH':
        obj.hide_set(True)
        obj.hide_render = True

# Position LODs in a row
for i, name in enumerate(lod_names):
    obj = bpy.data.objects.get(name)
    if obj:
        obj.location.x = i * 1.2
        obj.location.y = 0
        obj.location.z = 0

# Add camera
cam_data = bpy.data.cameras.new("Camera")
cam_obj = bpy.data.objects.new("Camera", cam_data)
bpy.context.collection.objects.link(cam_obj)
cam_obj.location = (1.8, -6, 1.35)
cam_data.type = 'ORTHO'
cam_data.ortho_scale = 8.0

# Add empty for track-to
empty = bpy.data.objects.new("Empty", None)
bpy.context.collection.objects.link(empty)
empty.location = (1.8, 0, 1.35)

track = cam_obj.constraints.new(type='TRACK_TO')
track.target = empty
track.track_axis = 'TRACK_NEGATIVE_Z'
track.up_axis = 'UP_Y'

bpy.context.scene.camera = cam_obj

# Workbench settings
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'SINGLE'
scene.display.shading.single_color = (0.8, 0.8, 0.8)
scene.display.shading.show_cavity = True
scene.display.shading.cavity_type = 'BOTH'
scene.display.shading.show_object_outline = True

# World color
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs[0].default_value = (0.15, 0.15, 0.15, 1.0)

# Add text labels
for i, name in enumerate(lod_names):
    obj = bpy.data.objects.get(name)
    if not obj:
        continue
    obj.data.calc_loop_triangles()
    tris = len(obj.data.loop_triangles)
    text_data = bpy.data.curves.new(f"Label_{i}", type='FONT')
    text_obj = bpy.data.objects.new(f"Label_{i}", text_data)
    bpy.context.collection.objects.link(text_obj)
    text_data.body = f"LOD{i} ({tris} tris)"
    text_data.size = 0.15
    text_obj.location = (i * 1.2 - 0.45, -0.5, 2.6)
    text_obj.rotation_euler = (1.5708, 0, 0)  # stand the label up to face the camera
    text_obj.hide_set(False)
    text_obj.hide_render = False

# Render settings
scene.render.resolution_x = 960
scene.render.resolution_y = 400
scene.render.film_transparent = False
scene.render.filepath = out_path

bpy.ops.render.render(write_still=True)

import os  # noqa: E402
import sys  # noqa: E402

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _shrink import shrink  # noqa: E402

shrink(os.path.abspath(out_path))
print(f"SHOT {out_path}")

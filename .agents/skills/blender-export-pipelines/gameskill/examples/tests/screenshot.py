"""Render the re-imported exports side by side (Workbench), the page screenshot.
  blender -b --factory-startup -P tests/screenshot.py -- out/export ../screenshot.png"""
import math, os, sys
import bpy
from mathutils import Vector

src, png = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
items = [("crate_unreal.fbx", "FBX unreal"), ("crate_unity.fbx", "FBX unity"), ("crate_godot.glb", "GLB godot"),
         ("crate_web.glb", "GLB web"), ("crate_usd.usdz", "USDZ"), ("hero_godot.glb", "GLB rig")]
x = 0.0
for f, label in items:
    before = set(bpy.data.objects)
    p = os.path.join(src, f)
    if f.endswith(".fbx"):
        bpy.ops.import_scene.fbx(filepath=p)
    elif f.endswith(".glb"):
        bpy.ops.import_scene.gltf(filepath=p)
    else:
        bpy.ops.wm.usd_import(filepath=p)
    new = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in new if o.parent is None]
    for o in new:
        if o.type != "ARMATURE":
            o.animation_data_clear()  # FBX bakes a take onto static props; it would pin them in place
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == "MESH" and o.visible_get() and o.parent_type != "BONE" and o.name != "Icosphere" for c in o.bound_box]
    cx = (max(p.x for p in pts) + min(p.x for p in pts)) / 2
    cy = (max(p.y for p in pts) + min(p.y for p in pts)) / 2
    mz = min(p.z for p in pts)
    for o in roots:
        o.location += Vector((x - cx, -cy, -mz))
    bpy.ops.object.text_add(location=(x, -1.0, 0.01), rotation=(math.radians(60), 0, 0))
    t = bpy.context.object
    t.data.body = label
    t.data.size = 0.3
    t.data.align_x = "CENTER"
    t.color = (0.05, 0.05, 0.08, 1)
    x += 1.8
bpy.ops.mesh.primitive_plane_add(size=30, location=(x / 2 - 0.9, 0, 0))
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.location = (x / 2 - 0.9, -14, 4.5)
cam.rotation_euler = (math.radians(78), 0, 0)
cam.data.lens = 30
scene.camera = cam
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "OBJECT"
for i, o in enumerate(scene.objects):
    if o.type == "MESH":
        o.color = (0.85, 0.55, 0.3, 1) if o.name != "Plane" else (0.82, 0.84, 0.86, 1)
scene.render.resolution_x, scene.render.resolution_y = 1280, 520
scene.render.filepath = os.path.abspath(png)
bpy.ops.render.render(write_still=True)

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _shrink import shrink  # noqa: E402

shrink(os.path.abspath(png))
print("SCREENSHOT", png)

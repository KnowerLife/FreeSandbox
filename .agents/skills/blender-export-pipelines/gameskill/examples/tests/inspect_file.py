"""Re-import an exported file into an empty scene and print what came back.
  blender -b --factory-startup -P tests/inspect_file.py -- <file>"""
import json, sys
import bpy
from mathutils import Vector

path = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
if path.endswith(".fbx"):
    bpy.ops.import_scene.fbx(filepath=path)
elif path.endswith(".glb"):
    bpy.ops.import_scene.gltf(filepath=path)
else:
    bpy.ops.wm.usd_import(filepath=path)
out = {"objects": {}, "actions": sorted(a.name for a in bpy.data.actions)}
for o in bpy.context.scene.objects:
    rec = {"type": o.type, "scale": [round(s, 4) for s in o.matrix_world.to_scale()],
           "location": [round(v, 4) for v in o.matrix_world.translation]}
    if o.type == "MESH":
        pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
        rec["size"] = [round(max(p[i] for p in pts) - min(p[i] for p in pts), 4) for i in range(3)]
        rec["min_z"] = round(min(p[2] for p in pts), 4)
        rec["center_xy"] = [round((max(p[i] for p in pts) + min(p[i] for p in pts)) / 2, 4) for i in range(2)]
        rec["materials"] = [m.name for m in o.data.materials if m]
    if o.type == "ARMATURE":
        rec["bones"] = len(o.data.bones)
    out["objects"][o.name] = rec
print("@@JSON@@" + json.dumps(out))

"""Inspect a saved .blend and print one @@JSON@@ line with QA-relevant facts.
  blender -b --factory-startup -P tests/inspect.py -- <file.blend> [objects...]
"""
import json
import sys

import bmesh
import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
path, names = argv[0], argv[1:]
bpy.ops.wm.open_mainfile(filepath=path)
out = {"objects": {}}
for ob in bpy.data.objects:
    if ob.type != "MESH":
        continue
    if names and ob.name not in names:
        continue
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.transform(ob.matrix_world)
    ecount = {}
    for e in bm.edges:
        ecount[len(e.link_faces)] = ecount.get(len(e.link_faces), 0) + 1
    zs = [v.co.z for v in bm.verts] or [0.0]
    out["objects"][ob.name] = {
        "verts": len(bm.verts), "faces": len(bm.faces),
        "tris": sum(len(f.verts) - 2 for f in bm.faces),
        "ngons": sum(1 for f in bm.faces if len(f.verts) > 4),
        "boundary_edges": ecount.get(1, 0),
        "nonmanifold_edges": sum(c for k, c in ecount.items() if k > 2),
        "uv_maps": len(ob.data.uv_layers),
        "scale": list(ob.scale),
        "min_z": round(min(zs), 5),
        "materials": len(ob.material_slots),
        "has_armature": any(m.type == "ARMATURE" for m in ob.modifiers),
        "vertex_groups": len(ob.vertex_groups),
    }
    bm.free()
out["armatures"] = [o.name for o in bpy.data.objects if o.type == "ARMATURE"]
print("@@JSON@@" + json.dumps(out, separators=(",", ":")))

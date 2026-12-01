"""Apply the skill's documented fixes to BadProp, then save.
  blender -b <in.blend> -P tests/fix_bad.py -- <out.blend>
"""
import sys

import bmesh
import bpy

out = sys.argv[sys.argv.index("--") + 1]
ob = bpy.data.objects["BadProp"]
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.remove_doubles(threshold=1e-4)
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.mesh.dissolve_degenerate(threshold=1e-4)
bpy.ops.mesh.delete_loose()
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.quads_convert_to_tris(quad_method="BEAUTY", ngon_method="BEAUTY")
bpy.ops.uv.smart_project(angle_limit=1.0, island_margin=0.02)
bpy.ops.object.mode_set(mode="OBJECT")
# remove the floating pentagon island (detached part)
bm = bmesh.new()
bm.from_mesh(ob.data)
bm.verts.ensure_lookup_table()
# find islands
parent = list(range(len(bm.verts)))
def find(i):
    while parent[i] != i:
        parent[i] = parent[parent[i]]
        i = parent[i]
    return i
for e in bm.edges:
    a, b = find(e.verts[0].index), find(e.verts[1].index)
    if a != b:
        parent[a] = b
groups = {}
for v in bm.verts:
    groups.setdefault(find(v.index), []).append(v)
# keep the largest island
big = max(groups.values(), key=len)
keep = {v.index for v in big}
doomed = [v for v in bm.verts if v.index not in keep]
bmesh.ops.delete(bm, geom=doomed, context="VERTS")
bm.to_mesh(ob.data)
bm.free()
bpy.ops.wm.save_as_mainfile(filepath=out)
print("FIXED", out)

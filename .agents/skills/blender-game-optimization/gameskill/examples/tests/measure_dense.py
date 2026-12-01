"""Compare a decimated LOD against its dense source: triangles, bounds, surface distance, open edges.
Usage: blender -b lods.blend --factory-startup -P measure_dense.py -- SRC LOD
"""
import json
import random
import sys

import bmesh
import bpy
from mathutils.bvhtree import BVHTree

src_name, lod_name = sys.argv[sys.argv.index("--") + 1:][:2]
src = bpy.data.objects[src_name]
lod = bpy.data.objects[lod_name]


def bounds(ob):
    xs = [v.co for v in ob.data.vertices]
    lo = [min(c[i] for c in xs) for i in range(3)]
    hi = [max(c[i] for c in xs) for i in range(3)]
    return lo, hi


slo, shi = bounds(src)
llo, lhi = bounds(lod)
diag = sum((shi[i] - slo[i]) ** 2 for i in range(3)) ** 0.5
bound_err = max(max(abs(slo[i] - llo[i]), abs(shi[i] - lhi[i])) for i in range(3))

bm = bmesh.new()
bm.from_mesh(lod.data)
open_edges = sum(1 for e in bm.edges if not e.is_manifold)
tree = BVHTree.FromBMesh(bm)
lod.data.calc_loop_triangles()
tris = len(lod.data.loop_triangles)

rng = random.Random(7)
verts = src.data.vertices
dists = []
for _ in range(20000):
    co = verts[rng.randrange(len(verts))].co
    hit = tree.find_nearest(co)
    dists.append(hit[3] if hit[0] is not None else diag)
bm.free()
print("@@JSON@@" + json.dumps({
    "tris": tris, "diag": round(diag, 5), "bound_err_rel": round(bound_err / diag, 6),
    "mean_dist_rel": round(sum(dists) / len(dists) / diag, 6), "max_dist_rel": round(max(dists) / diag, 6),
    "open_edges": open_edges}))

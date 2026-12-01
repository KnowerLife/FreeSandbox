"""Build an 'AI-generated' dense rock: a noise-displaced icosphere with 1.3M triangles (SM_GenRock),
plus the same mesh as an unwelded triangle soup (SM_GenRock_Soup), the way many generators export.
Usage: blender -b --factory-startup -P build_dense.py -- out.blend
"""
import sys

import bmesh
import bpy
from mathutils import Vector, noise

out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)

bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=9, radius=1.0)  # 20 * 4^8 = 1,310,720 triangles
for v in bm.verts:
    n = v.co.normalized()
    # broad lumps plus fine grain, deterministic (no random seed)
    d = 0.18 * noise.noise(n * 1.7) + 0.05 * noise.noise(n * 6.0) + 0.012 * noise.noise(n * 24.0)
    v.co = n * (1.0 + d)
me = bpy.data.meshes.new("SM_GenRock")
bm.to_mesh(me)
bm.free()
rock = bpy.data.objects.new("SM_GenRock", me)
bpy.context.scene.collection.objects.link(rock)

# triangle soup: every face gets its own vertices
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.split_edges(bm, edges=bm.edges[:])
soup_me = bpy.data.meshes.new("SM_GenRock_Soup")
bm.to_mesh(soup_me)
bm.free()
soup = bpy.data.objects.new("SM_GenRock_Soup", soup_me)
soup.location = Vector((3.0, 0.0, 0.0))
bpy.context.scene.collection.objects.link(soup)

bpy.ops.wm.save_as_mainfile(filepath=out)
print("@@JSON@@{\"ok\": true}")

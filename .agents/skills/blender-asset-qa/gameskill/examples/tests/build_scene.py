"""Build the "Lantern Moth" QA test scene and save it.
  blender -b --factory-startup -P tests/build_scene.py -- <out.blend>

Objects (one asset each, so qa_check can be run per asset):
  Lantern   - clean prop: body + handle + glass, grounded at z=0, UVs, materials.
  Moth      - low-poly character: body + two wings, armature with weights.
  Stone     - garden stone, clean.
  BadProp   - deliberately broken: unapplied scale, inward normals, duplicate verts,
              n-gon, no UVs, floating part, coplanar z-fighting plate.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/lantern_moth.blend"


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, rgb):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    return m


def uv_unwrap(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")


def new_mesh(name, bm, materials):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for m in materials:
        ob.data.materials.append(m)
    return ob


def box(bm, center, size):
    """Axis-aligned box as 6 quads."""
    cx, cy, cz = center
    sx, sy, sz = (s / 2 for s in size)
    vs = [bm.verts.new((cx + x * sx, cy + y * sy, cz + z * sz))
          for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    # index layout: (x,y,z) bits -> 0..7
    idx = {(x, y, z): i for i, (x, y, z) in enumerate(
        [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)])}
    faces = [((-1, -1, -1), (-1, 1, -1), (1, 1, -1), (1, -1, -1)),   # bottom
             ((-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)),       # top
             ((-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)),   # -y
             ((1, 1, -1), (-1, 1, -1), (-1, 1, 1), (1, 1, 1)),       # +y
             ((1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)),       # +x
             ((-1, 1, -1), (-1, -1, -1), (-1, -1, 1), (-1, 1, 1))]   # -x
    for f in faces:
        bm.faces.new([vs[idx[c]] for c in f])


def build_lantern():
    m_metal = mat("Lantern_Metal", (0.25, 0.22, 0.18))
    m_glass = mat("Lantern_Glass", (1.0, 0.75, 0.30))
    bm = bmesh.new()
    box(bm, (0, 0, 0.10), (0.20, 0.20, 0.20))          # body, bottom at z=0
    box(bm, (0, 0, 0.22), (0.16, 0.16, 0.04))          # top cap
    box(bm, (0, 0, 0.30), (0.04, 0.04, 0.12))          # handle post
    box(bm, (0, 0, 0.37), (0.14, 0.04, 0.03))          # handle bar
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    ob = new_mesh("Lantern", bm, [m_metal, m_glass])
    # assign glass to the body faces (material index 1)
    for p in ob.data.polygons:
        if p.center.z < 0.21:
            p.material_index = 1
    uv_unwrap(ob)
    return ob


def build_moth():
    m_body = mat("Moth_Body", (0.55, 0.45, 0.30))
    m_wing = mat("Moth_Wing", (0.85, 0.80, 0.65))
    bm = bmesh.new()
    # body: elongated box
    box(bm, (0, 0, 0.10), (0.10, 0.30, 0.10))
    # wings: thin flat boxes attached to the body sides
    box(bm, (0.14, 0.05, 0.12), (0.18, 0.22, 0.02))
    box(bm, (-0.14, 0.05, 0.12), (0.18, 0.22, 0.02))
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    ob = new_mesh("Moth", bm, [m_body, m_wing])
    for p in ob.data.polygons:
        if abs(p.center.x) > 0.06:
            p.material_index = 1
    uv_unwrap(ob)
    # armature: root + two wing bones
    arm_data = bpy.data.armatures.new("MothRig")
    arm = bpy.data.objects.new("MothRig", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    root = arm_data.edit_bones.new("root")
    root.head, root.tail = (0, 0, 0), (0, 0, 0.2)
    wl = arm_data.edit_bones.new("wing.L")
    wl.head, wl.tail = (0.05, 0.05, 0.12), (0.23, 0.05, 0.12)
    wl.parent = root
    wr = arm_data.edit_bones.new("wing.R")
    wr.head, wr.tail = (-0.05, 0.05, 0.12), (-0.23, 0.05, 0.12)
    wr.parent = root
    bpy.ops.object.mode_set(mode="OBJECT")
    # weights: every vertex gets root; wing verts also get their wing bone
    for name in ("root", "wing.L", "wing.R"):
        ob.vertex_groups.new(name=name)
    for v in ob.data.vertices:
        co = v.co
        ob.vertex_groups["root"].add([v.index], 1.0, "REPLACE")
        if co.x > 0.06:
            ob.vertex_groups["wing.L"].add([v.index], 0.5, "REPLACE")
        elif co.x < -0.06:
            ob.vertex_groups["wing.R"].add([v.index], 0.5, "REPLACE")
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    ob.parent = arm
    return ob


def build_stone():
    m = mat("Stone", (0.35, 0.36, 0.38))
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.15)
    # squash into a stone and sit on the ground
    for v in bm.verts:
        v.co.z = v.co.z * 0.6 + 0.09
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    ob = new_mesh("Stone", bm, [m])
    uv_unwrap(ob)
    return ob


def build_bad_prop():
    """Deliberately broken prop to prove qa_check catches the documented findings."""
    m = mat("BadProp", (0.6, 0.2, 0.2))
    bm = bmesh.new()
    box(bm, (0, 0, 0.10), (0.20, 0.20, 0.20))
    # duplicate verts: a second box sharing a face but not welded
    box(bm, (0, 0, 0.20), (0.20, 0.20, 0.20))
    # n-gon: a flat pentagon plate floating above (also a detached island)
    vs = [bm.verts.new((math.cos(a) * 0.08, math.sin(a) * 0.08, 0.55))
          for a in [i * 2 * math.pi / 5 for i in range(5)]]
    bm.faces.new(vs)
    # z-fighting plate: coplanar with the top of the lower box
    box(bm, (0, 0, 0.20), (0.10, 0.10, 0.001))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    # invert normals of the lower box only (first 6 faces)
    for f in list(bm.faces)[:6]:
        f.normal_flip()
    ob = new_mesh("BadProp", bm, [m])
    # unapplied scale
    ob.scale = (1.5, 1.5, 1.5)
    # no UVs on purpose
    return ob


def build_shade():
    """Paper lantern shade: open at the bottom (boundary edges) with an 8-sided
    top cap (one n-gon). Fine for a game prop, wrong for print and Roblox."""
    m = mat("Shade", (0.95, 0.85, 0.55))
    bm = bmesh.new()
    n = 8
    lo = [bm.verts.new((0.6 + math.cos(i * 2 * math.pi / n) * 0.1,
                        math.sin(i * 2 * math.pi / n) * 0.1, 0.0)) for i in range(n)]
    hi = [bm.verts.new((0.6 + math.cos(i * 2 * math.pi / n) * 0.07,
                        math.sin(i * 2 * math.pi / n) * 0.07, 0.18)) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bm.faces.new(hi)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    ob = new_mesh("Shade", bm, [m])
    uv_unwrap(ob)
    return ob


def main():
    reset()
    build_shade()
    build_lantern()
    build_moth()
    build_stone()
    build_bad_prop()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OUT))
    print("BUILT", OUT)


main()

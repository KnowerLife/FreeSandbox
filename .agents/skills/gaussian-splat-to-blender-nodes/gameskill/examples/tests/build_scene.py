"""Build the 'Lantern Moth' test scene and save it.

  blender -b --factory-startup -P tests/build_scene.py -- <out.blend>

Scene layout (metres, Z-up):
  GS_REFERENCE      hidden splat stand-in (a few emissive points on the lantern)
  SCENE_PROCEDURAL  empty mesh hosts driven by live Geometry Nodes:
                      Lantern_Body  (lantern cage, procedural)
                      Moth_Body     (low-poly moth, procedural)
                      Garden_Stone  (instanced stones, procedural)
  CAMERAS           one hero camera
  LIGHTING          sun + area
  QA                empty marker

The procedural hosts are what audit_blend.py is expected to accept: empty base
meshes, enabled GN modifiers, no reference dependencies, node materials.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "scene.blend"


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def gn_group(name):
    ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
    ng.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    return ng


def host(name, coll, ng):
    me = bpy.data.meshes.new(name + "_base")  # empty base mesh on purpose
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    mod = ob.modifiers.new("GN", "NODES")
    mod.node_group = ng
    return ob


def mat(name, color, rough=0.5, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*color, 1)
        bsdf.inputs["Emission Strength"].default_value = emit
    nt.links.new(bsdf.outputs[0], out.inputs["Surface"])
    return m


def lantern_group():
    """Cage: a UV sphere shell + a torus ring, joined, with a warm emissive core."""
    ng = gn_group("GN_Lantern")
    n, l = ng.nodes, ng.links
    gi, go = n.new("NodeGroupInput"), n.new("NodeGroupOutput")
    sphere = n.new("GeometryNodeMeshUVSphere")
    sphere.inputs["Segments"].default_value = 16
    sphere.inputs["Rings"].default_value = 8
    sphere.inputs["Radius"].default_value = 0.18
    # ring: a circle swept by a small circle (there is no Mesh Torus node in Geometry Nodes)
    ring_path = n.new("GeometryNodeCurvePrimitiveCircle")
    ring_path.inputs["Resolution"].default_value = 24
    ring_path.inputs["Radius"].default_value = 0.18
    ring_prof = n.new("GeometryNodeCurvePrimitiveCircle")
    ring_prof.inputs["Resolution"].default_value = 6
    ring_prof.inputs["Radius"].default_value = 0.02
    torus = n.new("GeometryNodeCurveToMesh")
    l.new(ring_path.outputs["Curve"], torus.inputs["Curve"])
    l.new(ring_prof.outputs["Curve"], torus.inputs["Profile Curve"])
    join = n.new("GeometryNodeJoinGeometry")
    l.new(sphere.outputs["Mesh"], join.inputs[0])
    l.new(torus.outputs["Mesh"], join.inputs[0])
    setmat = n.new("GeometryNodeSetMaterial")
    setmat.inputs["Material"].default_value = bpy.data.materials["M_LanternGlass"]
    l.new(join.outputs[0], setmat.inputs["Geometry"])
    l.new(setmat.outputs[0], go.inputs[0])
    return ng


def moth_group():
    """Low-poly moth: two wing planes + a body capsule, joined."""
    ng = gn_group("GN_Moth")
    n, l = ng.nodes, ng.links
    go = n.new("NodeGroupOutput")
    body = n.new("GeometryNodeMeshCylinder")
    body.inputs["Vertices"].default_value = 6
    body.inputs["Radius"].default_value = 0.03
    body.inputs["Depth"].default_value = 0.16
    wing = n.new("GeometryNodeMeshGrid")
    wing.inputs["Size X"].default_value = 0.22
    wing.inputs["Size Y"].default_value = 0.14
    wing.inputs["Vertices X"].default_value = 3
    wing.inputs["Vertices Y"].default_value = 2
    xf = n.new("GeometryNodeTransform")
    xf.inputs["Translation"].default_value = (0.13, 0, 0.02)
    xf.inputs["Rotation"].default_value = (0, math.radians(12), 0)
    l.new(wing.outputs["Mesh"], xf.inputs["Geometry"])
    xf2 = n.new("GeometryNodeTransform")
    xf2.inputs["Translation"].default_value = (-0.13, 0, 0.02)
    xf2.inputs["Rotation"].default_value = (0, math.radians(-12), 0)
    l.new(wing.outputs["Mesh"], xf2.inputs["Geometry"])
    join = n.new("GeometryNodeJoinGeometry")
    for s in (body.outputs["Mesh"], xf.outputs[0], xf2.outputs[0]):
        l.new(s, join.inputs[0])
    setmat = n.new("GeometryNodeSetMaterial")
    setmat.inputs["Material"].default_value = bpy.data.materials["M_MothWing"]
    l.new(join.outputs[0], setmat.inputs["Geometry"])
    l.new(setmat.outputs[0], go.inputs[0])
    return ng


def stone_group():
    """Instanced garden stones on a seeded point distribution."""
    ng = gn_group("GN_Stones")
    n, l = ng.nodes, ng.links
    go = n.new("NodeGroupOutput")
    pts = n.new("GeometryNodePoints")
    pts.inputs["Count"].default_value = 14
    rnd = n.new("FunctionNodeRandomValue")
    rnd.data_type = "FLOAT_VECTOR"
    rnd.inputs["Min"].default_value = (-1.2, -0.8, 0.0)
    rnd.inputs["Max"].default_value = (1.2, 0.8, 0.0)
    rnd.inputs["Seed"].default_value = 7
    l.new(rnd.outputs["Value"], pts.inputs["Position"])
    ico = n.new("GeometryNodeMeshIcoSphere")
    ico.inputs["Radius"].default_value = 0.09
    ico.inputs["Subdivisions"].default_value = 1
    setmat = n.new("GeometryNodeSetMaterial")
    setmat.inputs["Material"].default_value = bpy.data.materials["M_Stone"]
    l.new(ico.outputs["Mesh"], setmat.inputs["Geometry"])
    inst = n.new("GeometryNodeInstanceOnPoints")
    l.new(pts.outputs["Points"], inst.inputs["Points"])
    l.new(setmat.outputs[0], inst.inputs["Instance"])
    l.new(inst.outputs[0], go.inputs[0])
    return ng


def build():
    reset()
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"

    ref = collection("GS_REFERENCE")
    proc = collection("SCENE_PROCEDURAL")
    cams = collection("CAMERAS")
    lights = collection("LIGHTING")
    qa = collection("QA")

    # Materials first (GN groups reference them by name).
    mat("M_LanternGlass", (1.0, 0.72, 0.28), rough=0.25, emit=2.0)
    mat("M_MothWing", (0.55, 0.42, 0.30), rough=0.7)
    mat("M_Stone", (0.42, 0.44, 0.46), rough=0.9)

    # Hidden splat stand-in: emissive points on the lantern silhouette.
    me = bpy.data.meshes.new("GS_LanternPoints")
    verts = []
    for i in range(48):
        a = 2 * math.pi * i / 48
        verts.append((0.18 * math.cos(a), 0.18 * math.sin(a), 0.9 + 0.18 * math.sin(2 * a)))
    me.from_pydata(verts, [], [])
    gs = bpy.data.objects.new("GS_LanternPoints", me)
    ref.objects.link(gs)
    gs.hide_render = True
    ref.hide_render = True

    # Procedural hosts.
    lantern = host("Lantern_Body", proc, lantern_group())
    lantern.location = (0, 0, 0.9)
    moth = host("Moth_Body", proc, moth_group())
    moth.location = (0.55, 0.0, 1.15)
    moth.rotation_euler = (0, 0, math.radians(20))
    stones = host("Garden_Stone", proc, stone_group())
    stones.location = (0, 0, 0.02)

    # Hero camera.
    cam = bpy.data.objects.new("CAM_Hero", bpy.data.cameras.new("CAM_Hero"))
    cams.objects.link(cam)
    cam.location = (2.4, -2.6, 1.7)
    d = Vector((0, 0, 1.0)) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 50
    sc.camera = cam

    # Lighting.
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    lights.objects.link(sun)
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(55), 0, math.radians(35))
    area = bpy.data.objects.new("Fill", bpy.data.lights.new("Fill", "AREA"))
    lights.objects.link(area)
    area.location = (-2, -2, 2.5)
    area.data.energy = 120
    area.data.size = 2.0

    # QA marker.
    qa_empty = bpy.data.objects.new("QA_Marker", None)
    qa.objects.link(qa_empty)
    qa_empty.location = (0, 0, 0)

    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x, sc.render.resolution_y = 640, 640
    sc.frame_set(1)

    os.makedirs(os.path.dirname(os.path.abspath(OUT)) or ".", exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OUT))
    print("BUILT", OUT)


if __name__ == "__main__":
    build()

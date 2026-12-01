"""GameSkill example: "Lantern Path", a Geometry Nodes generator built with the skill's nodekit and its NK
library. Paper lanterns on posts along any curve, stepping stones between them, for our made-up game
"Lantern Moth" (a moth carrying a lantern through a night garden).

    blender -b --factory-startup --python lantern_path.py -- --out out/lantern_path.blend [--render out/a.png]

Groups:
    Lantern Path Post     one post with a hanging lantern: NK Rod for the post, NK Profile Revolve body
    Lantern Path          modifier group: resample the Path curve, a post every Spacing, stones between
"""
import argparse
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]  # the skill folder (ZIP layout) or onsite/<slug> (repo layout)
SKILL = ROOT if (ROOT / "SKILL.md").exists() else ROOT / "upstream"
sys.path.insert(0, str(SKILL))
sys.dont_write_bytecode = True
import bpy  # noqa: E402
from nodekit import inspect  # noqa: E402
from nodekit import scene as S  # noqa: E402
from nodekit.graph import Graph, once  # noqa: E402
from library.shapes import rod  # noqa: E402
from library.materials import lin  # noqa: E402


def flat_material(name, hexstr, emit=0.0):
    m = bpy.data.materials.new(name)
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = lin(hexstr)
    m.diffuse_color = lin(hexstr)  # what Workbench shows
    if emit:
        bsdf.inputs["Emission Color"].default_value = lin(hexstr)
        bsdf.inputs["Emission Strength"].default_value = emit
    return m


def join(g, *geos):
    """Join Geometry; its multi-input socket takes one link per geometry (newest first)."""
    j = g.node("GeometryNodeJoinGeometry")
    for x in reversed(geos):
        g.connect(x, j.i("Geometry"))
    return j["Geometry"]


@once
def lantern_post():
    g = Graph("Lantern Path Post", description="One garden post with a paper lantern hanging from its arm, "
                                              "base at the origin, arm along +X")
    h = g.input("Height", "FLOAT", 1.4, min=0.2, max=5.0, subtype="DISTANCE", desc="Post height")
    size = g.input("Lantern Size", "FLOAT", 0.18, min=0.02, max=1.0, subtype="DISTANCE",
                   desc="Lantern radius")
    wood = g.input("Post Material", "MATERIAL", desc="Material of post and arm")
    paper = g.input("Lantern Material", "MATERIAL", desc="Material of the lantern")
    with g.frame("Post and arm from NK Rod"):
        post = g.group(rod(), Start=(0.0, 0.0, 0.0), End=g.combine(0.0, 0.0, h), Radius=0.035)
        arm = g.group(rod(), Start=g.combine(0.0, 0.0, g.math("MULTIPLY", h, 0.95)),
                      End=g.combine(0.35, 0.0, g.math("MULTIPLY", h, 0.95)), Radius=0.02)
        wood_geo = g.node("GeometryNodeSetMaterial", Geometry=join(g, post["Mesh"], arm["Mesh"]), Material=wood)
    with g.frame("Lantern: a squashed sphere hanging under the arm tip"):
        ball = g.node("GeometryNodeMeshUVSphere", Segments=12, Rings=8, Radius=size)
        ball = g.node("GeometryNodeTransform", Geometry=ball["Mesh"],
                      Translation=g.combine(0.35, 0.0, g.math("SUBTRACT", g.math("MULTIPLY", h, 0.95),
                                                                g.math("MULTIPLY", size, 1.4))),
                      Scale=(1.0, 1.0, 1.25))
        ball = g.node("GeometryNodeSetMaterial", Geometry=ball["Geometry"], Material=paper)
    g.output("Geometry", "GEOMETRY", join(g, wood_geo["Geometry"], ball["Geometry"]), desc="Post, arm and lantern")
    return g.finish()


@once
def lantern_path():
    g = Graph("Lantern Path", modifier=True,
              description="Lantern posts every Spacing along the Path curve, stepping stones between them")
    g.input("Geometry", "GEOMETRY", desc="Ignored; everything follows Path", hide_value=True)
    path = g.input("Path", "OBJECT", desc="Curve object the path follows", panel="Primary")
    spacing = g.input("Spacing", "FLOAT", 2.0, min=0.3, max=20.0, subtype="DISTANCE", panel="Primary",
                      desc="Distance between lantern posts")
    stones = g.input("Stones Per Gap", "INT", 3, min=0, max=20, panel="Primary",
                     desc="Stepping stones between two posts")
    height = g.input("Post Height", "FLOAT", 1.4, min=0.2, max=5.0, subtype="DISTANCE", panel="Lanterns",
                     desc="Height of each post")
    size = g.input("Lantern Size", "FLOAT", 0.18, min=0.02, max=1.0, subtype="DISTANCE", panel="Lanterns",
                   desc="Lantern radius")
    wood = g.input("Post Material", "MATERIAL", panel="Materials", desc="Posts")
    paper = g.input("Lantern Material", "MATERIAL", panel="Materials", desc="Lanterns")
    rock = g.input("Stone Material", "MATERIAL", panel="Materials", desc="Stepping stones")
    with g.frame("Read the Path curve in this object's space"):
        info = g.node("GeometryNodeObjectInfo", props={"transform_space": "RELATIVE"}, Object=path)
    with g.frame("A post every Spacing along the curve"):
        rs = g.node("GeometryNodeResampleCurve", Curve=info["Geometry"], Mode="Length", Length=spacing)
        pts = g.node("GeometryNodeCurveToPoints", props={"mode": "EVALUATED"}, Curve=rs["Curve"])
        post = g.group(lantern_post(), Height=height, **{"Lantern Size": size, "Post Material": wood,
                                                         "Lantern Material": paper})
        yaw = g.node("FunctionNodeAlignRotationToVector", props={"axis": "Y", "pivot_axis": "Z"},
                     Vector=pts["Tangent"])  # stay upright, turn the arm across the path
        posts = g.node("GeometryNodeInstanceOnPoints", Points=pts["Points"], Instance=post["Geometry"],
                       Rotation=yaw["Rotation"])
    with g.frame("Stepping stones: Stones Per Gap between two posts"):
        step = g.math("DIVIDE", spacing, g.math("ADD", stones, 1.0))
        rs2 = g.node("GeometryNodeResampleCurve", Curve=info["Geometry"], Mode="Length", Length=step)
        spts = g.node("GeometryNodeCurveToPoints", props={"mode": "EVALUATED"}, Curve=rs2["Curve"])
        stone = g.node("GeometryNodeMeshIcoSphere", Radius=0.22, Subdivisions=1)
        stone = g.node("GeometryNodeTransform", Geometry=stone["Mesh"], Scale=(1.0, 0.8, 0.25))
        stone = g.node("GeometryNodeSetMaterial", Geometry=stone["Geometry"], Material=rock)
        syaw = g.node("FunctionNodeAlignRotationToVector", props={"axis": "X", "pivot_axis": "Z"},
                      Vector=spts["Tangent"])
        sinst = g.node("GeometryNodeInstanceOnPoints", Points=spts["Points"], Instance=stone["Geometry"],
                       Rotation=syaw["Rotation"])
    real = g.node("GeometryNodeRealizeInstances", Geometry=join(g, posts["Instances"], sinst["Instances"]))
    g.output("Geometry", "GEOMETRY", real["Geometry"], desc="Posts, lanterns and stones")
    return g.finish()


def garden_path(sc, name="Garden Path", pts=((0, -2, 0), (2.5, 3, 0), (-2, 8, 0), (1, 13, 0))):
    """Our own short winding garden path (a Bezier curve in the XY plane)."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    ob = bpy.data.objects.new(name, cu)
    sc.collection.objects.link(ob)
    return ob


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--render")
    a = ap.parse_args(argv)
    sc = S.reset()
    sc.name = "Lantern Garden"
    crv = garden_path(sc)
    wood = flat_material("Post Wood", "#5A3B24")
    paper = flat_material("Lantern Paper", "#FFB347", emit=2.0)
    rock = flat_material("Path Stone", "#8C8F94")
    ob, mod = S.holder("Lantern Path", crv, lantern_path(), sc=sc)
    inspect.set_modifier_inputs(mod, {"Path": crv.name, "Post Material": wood, "Lantern Material": paper,
                                      "Stone Material": rock})
    S.ground(sc=sc, size=80.0, color="#3E5A3A")
    S.light_world(sc=sc, sun_elev=20, strength=3.0)
    S.camera(loc=(7.5, -7.5, 4.5), target=(0.0, 5.0, 0.4), lens=28.0)
    S.render_setup(sc=sc, width=960, height=540, samples=8, engine="BLENDER_WORKBENCH")
    sc.display.shading.color_type = "MATERIAL"
    sc.frame_set(1)
    st = inspect.evaluated_stats(ob, sc)
    print(f"STATS verts {st['verts']} faces {st['faces']} warnings {[w.message for w in mod.node_warnings]}")
    problems = inspect.check_groups(prefix="Lantern Path")
    print("LINT", len(problems), *problems, sep="\n  ")
    out = pathlib.Path(a.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out))
    if a.render:
        sc.render.filepath = str(pathlib.Path(a.render).resolve())
        bpy.ops.render.render(write_still=True)
        print("RENDERED", sc.render.filepath)


main()

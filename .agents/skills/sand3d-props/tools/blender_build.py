"""Runs inside Blender: build a sand3d program, export it, print a report (GameSkill, MIT).

blender -b --factory-startup --python tools/blender_build.py -- PROGRAM.py:FUNC --out OUT.glb [--also OUT.urdf]
Prints one line 'SAND3D_BUILD {json}' with the parts, joints, triangle counts, bounds (m),
open (non-manifold) edges per part and a digest of every vertex, then exits 0 (1 on error)."""
import hashlib, importlib.util, json, os, sys, traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "vendor"))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def opt(name, default=None, many=False):
    vals = [argv[i + 1] for i, a in enumerate(argv[:-1]) if a == name]
    return vals if many else (vals[-1] if vals else default)


def main():
    import bpy, bmesh
    import sand3d as s3d
    from sand3d import joints as sj
    target, out = argv[0], opt("--out")
    path, _, func = target.partition(":")
    s3d.empty_scene()
    spec = importlib.util.spec_from_file_location("s3d_program", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    root = getattr(mod, func or "build")()
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    s3d.export(root, out)
    for extra in opt("--also", many=True):
        s3d.export(root, extra)
    scale = {"mm": 0.001, "cm": 0.01, "m": 1.0}.get(s3d.units(), 0.001)
    parts, digest = [], hashlib.sha256()
    for ob in sorted((o for o in bpy.context.scene.objects if o.type == "MESH"), key=lambda o: o.name):
        bm = bmesh.new(); bm.from_mesh(ob.data); bm.transform(ob.matrix_world)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        co = [v.co for v in bm.verts]
        lo = [min(c[i] for c in co) * scale for i in range(3)] if co else [0, 0, 0]
        hi = [max(c[i] for c in co) * scale for i in range(3)] if co else [0, 0, 0]
        open_edges = sum(1 for e in bm.edges if not e.is_manifold)
        for c in sorted((round(c.x, 3), round(c.y, 3), round(c.z, 3)) for c in co):
            digest.update(repr(c).encode())
        parts.append({"name": ob.name, "tris": len(bm.faces), "open_edges": open_edges,
                      "min": [round(x, 4) for x in lo], "max": [round(x, 4) for x in hi]})
        bm.free()
    js = []
    for ob in bpy.context.scene.objects:
        for j in sj.joints_of(ob):
            d = j if isinstance(j, dict) else getattr(j, "__dict__", {})
            js.append({"child": ob.name, **{k: (v if isinstance(v, (int, float, str, list, tuple, type(None))) else str(v))
                                             for k, v in d.items() if k in ("name", "kind", "axis", "range", "value")}})
    lo = [min(p["min"][i] for p in parts) for i in range(3)] if parts else [0] * 3
    hi = [max(p["max"][i] for p in parts) for i in range(3)] if parts else [0] * 3
    rep = {"version": s3d.__version__, "unit": s3d.units(), "out": out, "parts": parts, "joints": js,
           "size_m": [round(hi[i] - lo[i], 4) for i in range(3)], "tris": sum(p["tris"] for p in parts),
           "open_edges": sum(p["open_edges"] for p in parts), "digest": digest.hexdigest()}
    shot = opt("--render")
    if shot:
        render(bpy, shot, lo, hi)
        rep["render"] = shot
    print("SAND3D_BUILD " + json.dumps(rep), flush=True)


def render(bpy, shot, lo, hi):
    """Workbench still from the front-left, material colours, no GPU needed."""
    from mathutils import Vector
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.display.shading.show_shadows = True
    sc.display.shading.show_cavity = True
    sc.render.resolution_x, sc.render.resolution_y = 960, 720
    sc.render.film_transparent = False
    if sc.world is None:
        sc.world = bpy.data.worlds.new("w")
    sc.world.color = (0.82, 0.84, 0.86)
    k = 1.0 / {"mm": 0.001, "cm": 0.01, "m": 1.0}.get(__import__("sand3d").units(), 0.001)
    c = Vector([(lo[i] + hi[i]) / 2 * k for i in range(3)])
    r = max(hi[i] - lo[i] for i in range(3)) * k
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.location = c + Vector((-1.5, -2.2, 1.3)) * r
    cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.clip_end = r * 50
    cam.data.lens = 50
    sc.camera = cam
    sc.render.filepath = os.path.abspath(shot)
    bpy.ops.render.render(write_still=True)


try:
    main(); code = 0
except Exception:
    traceback.print_exc(); print("SAND3D_ERROR " + traceback.format_exc().strip().splitlines()[-1], flush=True); code = 1
sys.stdout.flush(); sys.stderr.flush()
os._exit(code)

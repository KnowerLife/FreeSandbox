"""Inspect a saved .blend and print one @@JSON@@ line with shape-key facts.

  blender -b --factory-startup -P tests/inspect.py -- <file.blend> [mesh]
"""
import json
import sys

import bpy

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
path = args[0]
mesh = args[1] if len(args) > 1 else "Head"
bpy.ops.wm.open_mainfile(filepath=bpy.path.abspath(path))

out = {"objects": sorted(o.name for o in bpy.data.objects)}
ob = bpy.data.objects.get(mesh)
if ob is None:
    out["error"] = f"no object {mesh}"
else:
    sk = ob.data.shape_keys
    out["has_keys"] = sk is not None
    if sk:
        kbs = sk.key_blocks
        basis = kbs[0]
        rows = {}
        for kb in kbs[1:]:
            d = max((kb.data[i].co - basis.data[i].co).length for i in range(len(kb.data)))
            rows[kb.name] = round(d, 6)
        out["names"] = [kb.name for kb in kbs]
        out["count"] = len(kbs) - 1
        out["max_offset"] = rows
        out["unsculpted"] = [k for k, v in rows.items() if v < 1e-6]
        out["relative"] = bool(sk.use_relative)
        # Driver info per key.
        ad = sk.animation_data
        drv = {}
        if ad:
            for fc in ad.drivers:
                drv[fc.data_path] = {"type": fc.driver.type,
                                     "vars": [v.type for v in fc.driver.variables]}
        out["drivers"] = drv
    # Modifier order: shape keys evaluate before modifiers, so a Subsurf must be last.
    out["modifiers"] = [m.type for m in ob.modifiers]
    out["verts"] = len(ob.data.vertices)
    out["tris"] = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    # Symmetry of the basis on X (for the mirror rule).
    if sk:
        b = sk.key_blocks[0]
        xs = sorted(round(v.co.x, 4) for v in b.data)
        out["symmetric_x"] = all(abs(a + c) < 1e-3 for a, c in zip(xs, reversed(xs)))
ctrl = bpy.data.objects.get("FaceCtrl")
if ctrl:
    out["ctrl_props"] = sorted(k for k in ctrl.keys() if k != "_RNA_UI")

print("@@JSON@@" + json.dumps(out, separators=(",", ":"), default=str))

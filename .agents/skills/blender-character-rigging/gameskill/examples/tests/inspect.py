"""Inspect a saved .blend and print one @@JSON@@ line with the facts run_tests.py checks.
  blender -b --factory-startup -P tests/inspect.py -- <file.blend> [--armature NAME]
"""
import json
import sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
path = argv[0]
arm_name = None
if "--armature" in argv:
    arm_name = argv[argv.index("--armature") + 1]
bpy.ops.wm.open_mainfile(filepath=path)

out = {"objects": {}, "armatures": {}, "actions": list(bpy.data.actions.keys())}
for ob in bpy.data.objects:
    d = {"type": ob.type, "parent": ob.parent.name if ob.parent else None,
         "modifiers": [{"type": m.type, "object": getattr(m.object, "name", None) if m.type == "ARMATURE" else None}
                       for m in ob.modifiers]}
    if ob.type == "MESH":
        d["verts"] = len(ob.data.vertices)
        d["groups"] = [g.name for g in ob.vertex_groups]
        d["materials"] = [m.name for m in ob.data.materials if m]
        # per-vertex influence stats
        mx = 0
        unw = 0
        for v in ob.data.vertices:
            ws = [g.weight for g in v.groups if g.weight > 1e-4]
            mx = max(mx, len(ws))
            if not ws:
                unw += 1
        d["max_influences"] = mx
        d["unweighted"] = unw
    out["objects"][ob.name] = d

for arm in bpy.data.armatures:
    ob = next((o for o in bpy.data.objects if o.type == "ARMATURE" and o.data == arm), None)
    if ob is None:
        continue
    bones = arm.bones
    roots = [b.name for b in bones if b.parent is None]
    deform = [b.name for b in bones if b.use_deform]
    out["armatures"][ob.name] = {
        "bones": len(bones), "deform": len(deform), "roots": roots,
        "names": [b.name for b in bones],
        "deform_names": deform,
        "scale": list(ob.scale), "rotation": list(ob.rotation_euler),
        "collections": [c.name for c in arm.collections],
        "constraints_on_deform": sum(1 for pb in ob.pose.bones
                                     if pb.constraints and arm.bones[pb.name].use_deform),
    }

if arm_name and arm_name in out["armatures"]:
    out["focus"] = out["armatures"][arm_name]
print("@@JSON@@" + json.dumps(out, default=str))

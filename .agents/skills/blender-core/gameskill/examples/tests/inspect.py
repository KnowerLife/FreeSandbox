"""Inspect a saved .blend and print one @@JSON@@ line with facts the tests check.
  blender -b --factory-startup -P tests/inspect.py -- <file.blend>
"""
import json
import sys

import bpy

path = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.open_mainfile(filepath=path)
sc = bpy.context.scene
bpy.context.view_layer.update()

objs = {}
for o in bpy.data.objects:
    d = {"type": o.type, "parent": o.parent.name if o.parent else None,
         "collections": [c.name for c in o.users_collection],
         "modifiers": [m.type for m in o.modifiers],
         "location": [round(v, 4) for v in o.location],
         "scale": [round(v, 4) for v in o.scale]}
    if o.type == "MESH":
        me = o.data
        me.calc_loop_triangles()
        d["tris"] = len(me.loop_triangles)
        d["verts"] = len(me.vertices)
        d["materials"] = [m.name for m in me.materials if m]
        d["dims"] = [round(v, 4) for v in o.dimensions]
        d["vgroups"] = [g.name for g in o.vertex_groups]
    if o.type == "ARMATURE":
        d["bones"] = [b.name for b in o.data.bones]
    objs[o.name] = d

# Action fcurves: 5.x channelbag path, fall back to action.fcurves if present.
actions = {}
for a in bpy.data.actions:
    paths = []
    try:
        if hasattr(a, "fcurves") and len(a.fcurves):
            paths = [fc.data_path for fc in a.fcurves]
        else:
            for layer in a.layers:
                for strip in layer.strips:
                    for slot in a.slots:
                        cb = strip.channelbag(slot)
                        if cb:
                            paths += [fc.data_path for fc in cb.fcurves]
    except Exception as e:  # noqa: BLE001
        paths = [f"ERR {e}"]
    actions[a.name] = sorted(set(paths))

print("@@JSON@@" + json.dumps({
    "ok": True,
    "blender": bpy.app.version_string,
    "engine": sc.render.engine,
    "units": {"system": sc.unit_settings.system, "scale": sc.unit_settings.scale_length},
    "frame_range": [sc.frame_start, sc.frame_end, sc.render.fps],
    "collections": [c.name for c in bpy.data.collections],
    "objects": objs,
    "actions": actions,
    "materials": [m.name for m in bpy.data.materials],
    "camera": sc.camera.name if sc.camera else None,
}, separators=(",", ":")))

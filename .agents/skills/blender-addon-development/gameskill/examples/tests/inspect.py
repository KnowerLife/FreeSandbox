"""Inspect a .blend and print one @@JSON@@ line.
  blender -b --factory-startup -P tests/inspect.py -- <file.blend> [--addon <dir>] [--call <op>]
"""
import json, os, sys
sys.dont_write_bytecode = True  # keep the skill folder clean
import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
blend = argv[0]
addon_dir = None
call = None
i = 1
while i < len(argv):
    if argv[i] == "--addon":
        addon_dir = argv[i + 1]; i += 2
    elif argv[i] == "--call":
        call = argv[i + 1]; i += 2
    else:
        i += 1

bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend))
info = {"objects": {}, "actions": [], "scene_props": {}, "addon": {}}

for o in bpy.data.objects:
    info["objects"][o.name] = {
        "type": o.type,
        "loc": [round(v, 4) for v in o.location],
        "parent": o.parent.name if o.parent else None,
        "materials": [m.name for m in o.data.materials] if o.type == "MESH" else [],
    }
for a in bpy.data.actions:
    info["actions"].append({"name": a.name, "frame_range": list(a.frame_range)})
for k in bpy.context.scene.keys():
    if k != "_RNA_UI":
        info["scene_props"][k] = str(bpy.context.scene[k])

# Optionally register an addon package and call an operator
if addon_dir:
    sys.path.insert(0, os.path.dirname(os.path.abspath(addon_dir)))
    pkg = os.path.basename(os.path.abspath(addon_dir))
    try:
        mod = __import__(pkg)
        mod.register()
        info["addon"]["registered"] = True
        info["addon"]["classes"] = [c.__name__ for c in mod.classes]
        if call:
            op = getattr(bpy.ops, call.split(".")[0])
            res = getattr(op, call.split(".")[1])()
            info["addon"]["call_result"] = list(res)
            info["addon"]["after"] = {o.name: [round(v, 4) for v in o.location]
                                      for o in bpy.data.objects if o.select_get()}
        mod.unregister()
        info["addon"]["unregistered"] = True
    except Exception as e:
        info["addon"]["error"] = repr(e)

print("@@JSON@@" + json.dumps(info))

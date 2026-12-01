"""Inside Blender: open a built .blend, change controls / the path, report evaluated stats.
  blender -b <file.blend> --python tests/probe.py -- <skill_dir> <dump.json>
Prints one line @@JSON@@{...}."""
import json
import sys

import bpy

skill, dump = sys.argv[sys.argv.index("--") + 1:][:2]
sys.path.insert(0, skill)
sys.dont_write_bytecode = True
from nodekit import inspect  # noqa: E402

sc = bpy.context.scene
ob = bpy.data.objects["Lantern Path"]
mod = next(m for m in ob.modifiers if m.type == "NODES")
res = {"inputs": sorted(inspect.modifier_inputs(mod))}


def stats():
    sc.frame_set(1)
    return inspect.evaluated_stats(ob, sc)["faces"], [w.message for w in mod.node_warnings]


res["faces_default"], res["warn_default"] = stats()
inspect.set_modifier_inputs(mod, {"Spacing": 1.0})
res["faces_dense"], _ = stats()
inspect.set_modifier_inputs(mod, {"Spacing": 4.0})
res["faces_sparse"], _ = stats()
inspect.set_modifier_inputs(mod, {"Spacing": 2.0, "Stones Per Gap": 0})
res["faces_no_stones"], _ = stats()
inspect.set_modifier_inputs(mod, {"Stones Per Gap": 3})
# new input: a straight path the graph has never seen
cu = bpy.data.curves.new("Straight", "CURVE")
cu.dimensions = "3D"
sp = cu.splines.new("POLY")
sp.points.add(1)
sp.points[0].co, sp.points[1].co = (0, 0, 0, 1), (0, 10, 0, 1)
straight = bpy.data.objects.new("Straight", cu)
sc.collection.objects.link(straight)
inspect.set_modifier_inputs(mod, {"Path": "Straight"})
res["faces_straight"], res["warn_straight"] = stats()
res["lint"] = inspect.check_groups(prefix="Lantern Path")
inspect.dump_groups(dump, prefix="Lantern Path")
print("@@JSON@@" + json.dumps(res))

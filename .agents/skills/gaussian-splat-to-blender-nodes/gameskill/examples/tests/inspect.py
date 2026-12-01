"""Inspect a saved .blend and print one @@JSON@@ line.

  blender -b --factory-startup -P tests/inspect.py -- <file.blend> [--mode scene|audit]
"""
import json
import sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
path = argv[0]
mode = "scene"
if "--mode" in argv:
    mode = argv[argv.index("--mode") + 1]

bpy.ops.wm.open_mainfile(filepath=path)


def scene_info():
    info = dict(collections={}, objects={}, materials=[], node_groups=[])
    for c in bpy.data.collections:
        info["collections"][c.name] = dict(hide_render=c.hide_render,
                                           objects=[o.name for o in c.objects])
    for o in bpy.data.objects:
        entry = dict(type=o.type, parent=o.parent.name if o.parent else None,
                     location=list(o.location), hide_render=o.hide_render,
                     modifiers=[dict(type=m.type,
                                     group=m.node_group.name if getattr(m, "node_group", None) else None,
                                     show_render=m.show_render, show_viewport=m.show_viewport)
                                for m in o.modifiers])
        if o.type == "MESH":
            entry["base_vertices"] = len(o.data.vertices)
            entry["materials"] = [m.name if m else None for m in o.data.materials]
        info["objects"][o.name] = entry
    for m in bpy.data.materials:
        info["materials"].append(dict(name=m.name, use_nodes=m.use_nodes,
                                      users=m.users))
    for g in bpy.data.node_groups:
        info["node_groups"].append(dict(name=g.name, bl_idname=g.bl_idname,
                                        nodes=len(g.nodes), links=len(g.links)))
    info["scene_camera"] = bpy.context.scene.camera.name if bpy.context.scene.camera else None
    info["engine"] = bpy.context.scene.render.engine
    return info


def evaluated_info():
    """Evaluate the procedural collection and report counts."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    out = {}
    coll = bpy.data.collections.get("SCENE_PROCEDURAL")
    if coll:
        for o in coll.all_objects:
            ev = o.evaluated_get(dg)
            me = ev.to_mesh()
            try:
                out[o.name] = dict(vertices=len(me.vertices), faces=len(me.polygons))
            finally:
                ev.to_mesh_clear()
    per = {}
    for i in dg.object_instances:
        if i.is_instance and i.parent and i.parent.original.name in out:
            per[i.parent.original.name] = per.get(i.parent.original.name, 0) + 1
    for name, n in per.items():
        out[name]["instances"] = n
    return dict(objects=out, instances=sum(per.values()))


if mode == "scene":
    print("@@JSON@@" + json.dumps(scene_info()))
else:
    print("@@JSON@@" + json.dumps(evaluated_info()))

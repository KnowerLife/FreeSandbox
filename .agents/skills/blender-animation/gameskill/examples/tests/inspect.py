"""Inspect a saved .blend and print one @@JSON@@ line with the facts run_tests.py checks.
  blender -b --factory-startup -P tests/inspect.py -- <file.blend>
  blender -b --factory-startup -P tests/inspect.py -- --rigify
"""
import json, sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
MARK = "@@JSON@@"


def action_info(a):
    cbs = [cb for layer in a.layers for strip in layer.strips for cb in strip.channelbags]
    return {"name": a.name, "range": [round(a.frame_range[0], 2), round(a.frame_range[1], 2)],
            "slots": [f"{s.target_id_type}:{s.name_display}" for s in a.slots],
            "fcurves": sum(len(cb.fcurves) for cb in cbs),
            "fake_user": a.use_fake_user, "cyclic": a.use_cyclic}


def fly_loop_identical():
    a = bpy.data.actions.get("Fly")
    if not a:
        return None
    cbs = [cb for layer in a.layers for strip in layer.strips for cb in strip.channelbags]
    for cb in cbs:
        for fc in cb.fcurves:
            kps = fc.keyframe_points
            if len(kps) < 2:
                continue
            if abs(kps[0].co[1] - kps[-1].co[1]) > 1e-4:
                return False
    return True


if argv and argv[0] == "--rigify":
    try:
        bpy.ops.preferences.addon_enable(module="rigify")
        print(MARK + json.dumps({"rigify": True}))
    except Exception as e:
        print(MARK + json.dumps({"rigify": False, "error": str(e)}))
    sys.exit(0)

path = argv[0]
bpy.ops.wm.open_mainfile(filepath=path)
scene = bpy.context.scene
arm = bpy.data.objects.get("RIG_Moth")
info = {
    "fps": scene.render.fps,
    "actions": [action_info(a) for a in bpy.data.actions],
    "wing_rotation_modes": [arm.pose.bones[f"wing_{s}"].rotation_mode for s in ("L", "R")] if arm else [],
    "fly_loop_identical": fly_loop_identical(),
    "nla_tracks": [{"name": t.name, "mute": t.mute,
                    "strips": [s.name for s in t.strips]} for t in (arm.animation_data.nla_tracks if arm and arm.animation_data else [])],
    "constraints_muted": all(c.mute for pb in arm.pose.bones for c in pb.constraints) if arm else None,
}
print(MARK + json.dumps(info))

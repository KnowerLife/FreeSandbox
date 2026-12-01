"""Build the 'Lantern Moth' test scene: a low-poly moth character (armature with
root/hips/spine/head + wing bones), a lantern prop parented to a hand bone, and
garden stones. Two clips are authored on the moth rig: 'Fly' (a loop) and
'Glide' (a one-shot). The lantern is animated by a separate action so the
bake_action.py script has something to bake onto the export skeleton.

  blender -b --factory-startup -P tests/build_scene.py -- <out.blend>
"""
import math
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "test.blend"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 1, 24


def mat(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    return m


# --- Moth body: a small low-poly mesh -------------------------------------
bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.18, location=(0, 0, 1.0))
body = bpy.context.object
body.name = "Moth_Body"
body.data.materials.append(mat("MothBody", (0.55, 0.42, 0.30)))

# Wings: two flattened cones
for side, sx in (("L", -1), ("R", 1)):
    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.35, depth=0.02,
                                    location=(sx * 0.28, 0, 1.05))
    w = bpy.context.object
    w.name = f"Moth_Wing_{side}"
    w.rotation_euler = (0, math.radians(90), 0)
    w.data.materials.append(mat(f"Wing{side}", (0.85, 0.80, 0.55)))

# --- Lantern prop ---------------------------------------------------------
bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.06, depth=0.22, location=(0.35, 0, 0.85))
lantern = bpy.context.object
lantern.name = "Lantern"
lantern.data.materials.append(mat("LanternGlass", (1.0, 0.75, 0.25)))

# --- Garden stones --------------------------------------------------------
for i, (x, y, s) in enumerate([(-0.9, 0.4, 0.22), (0.9, -0.3, 0.18), (0.0, 0.9, 0.15)]):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=s, location=(x, y, s * 0.6))
    st = bpy.context.object
    st.name = f"Stone_{i}"
    st.data.materials.append(mat(f"Stone{i}", (0.35, 0.38, 0.42)))

# --- Armature: root -> hips -> spine -> head, plus wing bones -------------
bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
arm = bpy.context.object
arm.name = "RIG_Moth"
eb = arm.data.edit_bones
eb.remove(eb[0])
root = eb.new("root"); root.head = (0, 0, 0); root.tail = (0, 0, 0.2)
hips = eb.new("hips"); hips.head = (0, 0, 0.2); hips.tail = (0, 0, 0.5); hips.parent = root
spine = eb.new("spine"); spine.head = (0, 0, 0.5); spine.tail = (0, 0, 0.9); spine.parent = hips
head = eb.new("head"); head.head = (0, 0, 0.9); head.tail = (0, 0, 1.15); head.parent = spine
for side, sx in (("L", -1), ("R", 1)):
    wb = eb.new(f"wing_{side}")
    wb.head = (0, 0, 0.9); wb.tail = (sx * 0.35, 0, 1.0); wb.parent = spine
bpy.ops.object.mode_set(mode="OBJECT")

# Parent body/wings to the armature with automatic weights (simple, deterministic)
for ob in (body, bpy.data.objects["Moth_Wing_L"], bpy.data.objects["Moth_Wing_R"]):
    ob.parent = arm
    ob.parent_type = "ARMATURE"
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm

# Lantern parented to the head bone (bone parent) so it follows the moth
lantern.parent = arm
lantern.parent_type = "BONE"
lantern.parent_bone = "head"
lantern.matrix_parent_inverse = arm.matrix_world.inverted()

# --- Author clips on the rig ---------------------------------------------
arm.animation_data_create()
arm.pose.bones["hips"].rotation_mode = "QUATERNION"
arm.pose.bones["spine"].rotation_mode = "QUATERNION"
arm.pose.bones["wing_L"].rotation_mode = "QUATERNION"
arm.pose.bones["wing_R"].rotation_mode = "QUATERNION"


def make_action(name, frames, cyclic=False):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    act.use_cyclic = cyclic
    arm.animation_data.action = act
    slot = act.slots.new(id_type="OBJECT", name=arm.name)
    arm.animation_data.action_slot = slot
    from bpy_extras import anim_utils
    cb = anim_utils.action_ensure_channelbag_for_slot(act, slot)
    for f, wing_angle in frames:
        q = __import__("mathutils").Quaternion((0, 1, 0), math.radians(wing_angle))
        for side in ("L", "R"):
            path = f'pose.bones["wing_{side}"].rotation_quaternion'
            for i in range(4):
                fc = cb.fcurves.ensure(path, index=i, group_name=f"wing_{side}")
                fc.keyframe_points.insert(f, q[i])
    return act


# Fly: 24-frame loop, wings flap up/down, first == last
fly = make_action("Fly", [(1, 0), (7, 55), (13, 0), (19, -55), (25, 0)], cyclic=True)
# Glide: 12-frame one-shot, gentle wing hold
glide = make_action("Glide", [(1, 10), (6, 25), (12, 10)])

# Lantern sway action (separate object action) - bake_action.py will bake it
lantern.animation_data_create()
lantern.animation_data.action = None
lact = bpy.data.actions.new("LanternSway")
lact.use_fake_user = True
lantern.animation_data.action = lact
lslot = lact.slots.new(id_type="OBJECT", name=lantern.name)
lantern.animation_data.action_slot = lslot
from bpy_extras import anim_utils
lcb = anim_utils.action_ensure_channelbag_for_slot(lact, lslot)
for f, ang in [(1, 0), (12, 8), (24, 0)]:
    fc = lcb.fcurves.ensure("rotation_euler", index=1, group_name="Lantern")
    fc.keyframe_points.insert(f, math.radians(ang))

# Leave the rig on Fly so the scene plays something
arm.animation_data.action = fly
arm.animation_data.action_slot = fly.slots[0]

scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(OUT))
print("BUILT", OUT)

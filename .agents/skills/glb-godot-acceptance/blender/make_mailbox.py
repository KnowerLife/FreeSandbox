"""GameSkill glb-godot-acceptance example: the "moss mailbox", an invented garden prop (a post, a box with a moss
roof, a front flap and a side flag) exported as GLB with an "open" clip and two convex collider proxies.

  blender -b --factory-startup -P blender/make_mailbox.py -- --out example/moss-mailbox.glb
  blender -b --factory-startup -P blender/make_mailbox.py -- --out /tmp/broken.glb --broken

--broken makes the usual mistakes on purpose so the acceptance check has something to catch: modelled in
centimetres (100x), origin in the middle instead of at the base, no collider proxies, the clip left as "NlaTrack",
and a roof subdivided far over budget.
Blender 4.2+ (tested on 5.2.3), no add-ons.
"""
import math, sys
import bpy

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
out = argv[argv.index("--out") + 1] if "--out" in argv else "moss-mailbox.glb"
broken = "--broken" in argv

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 1, 19


def mat(name, rgb, rough=0.7, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


WOOD = mat("wood", (0.42, 0.27, 0.15))
DARK = mat("wood-dark", (0.25, 0.16, 0.09))
MOSS = mat("moss", (0.24, 0.42, 0.16), 0.9)
TIN = mat("tin", (0.62, 0.64, 0.66), 0.35, 0.8)
RED = mat("flag-red", (0.75, 0.12, 0.08), 0.5)


def box(name, size, loc, m):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(m)
    return o


def pivot(o, point):
    """Move o's origin to a world point without moving the mesh (for hinges)."""
    scene.cursor.location = point
    bpy.context.view_layer.objects.active = o
    for s in bpy.context.selected_objects:
        s.select_set(False)
    o.select_set(True)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    scene.cursor.location = (0, 0, 0)


# Blender: Z up, -Y is the front (becomes +Z, Godot's model front, in the GLB). Metres.
post = box("post", (0.08, 0.08, 1.0), (0, 0, 0.5), DARK)
foot = box("foot", (0.3, 0.3, 0.04), (0, 0, 0.02), DARK)
body = box("box", (0.44, 0.3, 0.24), (0, 0, 1.12), WOOD)
bpy.ops.mesh.primitive_cylinder_add(vertices=24 if not broken else 128, radius=0.155, depth=0.47,
                                    location=(0, 0, 1.24), rotation=(0, math.pi / 2, 0))
roof = bpy.context.object
roof.name = "roof"
roof.scale = (1, 1.04, 0.85)
bpy.ops.object.transform_apply(scale=True, rotation=True)
roof.data.materials.append(MOSS)
if broken:
    sub = roof.modifiers.new("sub", "SUBSURF")
    sub.levels = sub.render_levels = 3
    bpy.ops.object.modifier_apply(modifier="sub")
flap = box("flap", (0.4, 0.02, 0.2), (0, -0.16, 1.12), TIN)
pivot(flap, (0, -0.16, 1.02))           # hinge along the bottom edge
flag_pole = box("flag", (0.02, 0.02, 0.16), (0.235, 0.05, 1.12), RED)
banner = box("flag-banner", (0.02, 0.1, 0.06), (0.235, 0.0, 1.17), RED)
banner.parent = flag_pole
banner.matrix_parent_inverse = flag_pole.matrix_world.inverted()
pivot(flag_pole, (0.235, 0.05, 1.04))   # flag swings up around X

colliders = []
if not broken:
    colliders.append(box("post-convcolonly", (0.3, 0.3, 1.0), (0, 0, 0.5), DARK))
    colliders.append(box("box-convcolonly", (0.46, 0.32, 0.4), (0, 0, 1.2), DARK))


def keys(o, frames_angles, axis):
    o.rotation_mode = "XYZ"
    for f, deg in frames_angles:
        o.rotation_euler[axis] = math.radians(deg)
        o.keyframe_insert("rotation_euler", index=axis, frame=f)
    act = o.animation_data.action
    track = o.animation_data.nla_tracks.new()
    track.name = "NlaTrack" if broken else "open"
    track.strips.new("open", 1, act)
    o.animation_data.action = None


keys(flap, [(1, 0), (12, 95), (19, 88)], 0)          # flap drops open towards the front
keys(flag_pole, [(1, 0), (8, 0), (19, -80)], 0)      # flag tips back: "there is mail"

if broken:
    # modelled in centimetres, origin in the middle
    for o in bpy.data.objects:
        if o.parent is None:
            o.location = [v * 100 for v in o.location]
            o.location.z -= 70
            o.scale = (100, 100, 100)

bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_animation_mode="NLA_TRACKS",
                          export_apply=False, export_yup=True)
tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" and not o.name.endswith("colonly")
           for p in o.data.polygons)
print("WROTE %s (%s, %d triangles in visible meshes, %d collider proxies)" % (out, "broken" if broken else "ok", tris, len(colliders)))

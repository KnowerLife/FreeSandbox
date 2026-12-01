"""Blender (headless) -> GLB with game tags for the Godot post-import hook (GameSkill godot-blender-import-hook, MIT).

usage:
  blender -b scene.blend --python blender/export_tagged.py -- --out assets/scene.glb
  blender -b --factory-startup --python blender/export_tagged.py -- --demo --out example/potting-shed.glb

Tags are Blender custom properties on objects (Object Properties > Custom Properties), exported as glTF extras:
  collider = "box" | "convex" | "trimesh"    -> Godot hook adds a StaticBody3D + CollisionShape3D
  group    = "lights" (comma list ok)        -> node added to those groups (saved in the scene)
  remove   = 1                               -> node deleted on import (guides, reference images)
Before export: apply rotation and scale on every mesh (so sizes are real metres), Y up, modifiers applied.
"""
import sys
import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
out = argv[argv.index('--out') + 1] if '--out' in argv else '//export.glb'
demo = '--demo' in argv or '--demo-bad' in argv

def box(name, size, loc, color):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object; o.name = name; o.scale = size
    m = bpy.data.materials.new(name + '_mat'); m.diffuse_color = color + (1.0,)
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = color + (1.0,)
    o.data.materials.append(m)
    return o

if demo:
    # An original prop for the example: a small potting shed (floor, walls, a lantern, a layout guide).
    bpy.ops.wm.read_factory_settings(use_empty=True)
    floor = box('ShedFloor', (2.4, 2.0, 0.1), (0, 0, 0.05), (0.35, 0.25, 0.15)); floor['collider'] = 'box'
    back = box('ShedWallBack', (2.4, 0.1, 1.8), (0, 0.95, 1.0), (0.45, 0.55, 0.4)); back['collider'] = 'convex'
    side = box('ShedWallSide', (0.1, 2.0, 1.8), (-1.15, 0, 1.0), (0.45, 0.55, 0.4)); side['collider'] = 'trimesh'
    bench = box('PottingBench', (1.2, 0.5, 0.8), (0.4, 0.6, 0.5), (0.5, 0.35, 0.2)); bench['collider'] = 'convex'; bench['group'] = 'interactable'
    lamp = box('Lantern', (0.15, 0.15, 0.25), (-0.6, 0.7, 1.5), (1.0, 0.8, 0.3)); lamp['group'] = 'lights,interactable'
    guide = box('LayoutGuide', (3.0, 3.0, 0.01), (0, 0, 0.0), (1.0, 0.0, 1.0)); guide['remove'] = 1
    if '--demo-bad' in argv:   # test only: a tag the hook must report
        lamp['collider'] = 'sphere'

# real sizes: apply rotation and scale to meshes
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        o.select_set(True)
if bpy.context.selected_objects:
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

bpy.ops.export_scene.gltf(filepath=bpy.path.abspath(out), export_format='GLB', export_extras=True, export_yup=True,
                          export_apply=True, use_selection=False)
tags = {o.name: {k: o[k] for k in o.keys() if k in ('collider', 'group', 'remove')} for o in bpy.context.scene.objects}
print('EXPORT_TAGGED', out, {k: v for k, v in tags.items() if v})

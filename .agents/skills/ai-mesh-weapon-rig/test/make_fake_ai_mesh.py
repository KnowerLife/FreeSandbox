# Test helper (GameSkill original, MIT): turn the procedural prop into what an image-to-3D model hands you,
# so the AI route can be tested without a generator: one welded shell (voxel remesh), no materials,
# colours only in a baked texture, UV seams, a tilted orientation and an OBJ file.
#   blender -b --factory-startup -P test/make_fake_ai_mesh.py -- example/rivet-launcher.parts.json out/fake-ai
import bpy, sys, json, math, os
argv = sys.argv[sys.argv.index('--') + 1:]
spec = json.load(open(argv[0])); out = argv[1]; os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name, c):
    m = bpy.data.materials.new(name); m.use_nodes = True
    lin = [((x / 255 + 0.055) / 1.055) ** 2.4 if x / 255 > 0.04045 else x / 255 / 12.92 for x in c]
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin, 1); return m
parts = []
for k, p in spec['parts'].items():
    b = p['build']
    if b['shape'] == 'box':
        bpy.ops.mesh.primitive_cube_add(size=1, location=b['at']); o = bpy.context.object; o.scale = b['size']
    else:
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=b['radius'], depth=b['depth'], location=b['at'], rotation=(math.pi / 2, 0, 0)); o = bpy.context.object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    o.data.materials.append(mat(k, p['color'])); parts.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); src = bpy.context.object; src.name = 'src'
# one shell: remesh a copy (parts that touch fuse, like a generated mesh)
shell = src.copy(); shell.data = src.data.copy(); shell.name = 'shell'; bpy.context.scene.collection.objects.link(shell)
md = shell.modifiers.new('remesh', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = 0.003
bpy.context.view_layer.objects.active = shell; bpy.ops.object.modifier_apply(modifier='remesh')
shell.data.materials.clear()
bpy.ops.object.select_all(action='DESELECT'); shell.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(island_margin=0.01); bpy.ops.object.mode_set(mode='OBJECT')
img = bpy.data.images.new('tex', 512, 512); bm = bpy.data.materials.new('baked'); bm.use_nodes = True
tn = bm.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = img; bm.node_tree.nodes.active = tn
bm.node_tree.links.new(tn.outputs['Color'], bm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
shell.data.materials.append(bm)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 1; sc.cycles.device = 'CPU'
sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = 0.004; sc.render.bake.use_pass_direct = False; sc.render.bake.use_pass_indirect = False
bpy.ops.object.select_all(action='DESELECT'); src.select_set(True); shell.select_set(True); bpy.context.view_layer.objects.active = shell
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=4)
img.filepath_raw = os.path.join(out, 'texture.png'); img.file_format = 'PNG'; img.save()
bpy.data.objects.remove(src)
# tilt it like a generator would (the rig script must find forward and up on its own)
shell.rotation_euler = (math.radians(17), math.radians(-24), math.radians(131)); shell.scale = (2.7, 2.7, 2.7)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.select_all(action='DESELECT'); shell.select_set(True)
bpy.ops.wm.obj_export(filepath=os.path.join(out, 'mesh.obj'), export_selected_objects=True, export_materials=False, export_uv=True, export_normals=True)
print('[fake-ai] faces', len(shell.data.polygons))

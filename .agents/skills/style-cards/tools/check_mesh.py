"""Check a GLB against a mesh style card's hard limits, inside Blender. PASS/FAIL lines; exit 0 or 1.
usage: blender -b --factory-startup --python tools/check_mesh.py -- model.glb voxel-chunky
"""
import bpy, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import card as cards

args = sys.argv[sys.argv.index('--') + 1:]
glb, card = args[0], cards.load(args[1])
lim, res = card['limits'], []
add = lambda ok, name, detail='': res.append((bool(ok), name, detail))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if card['kind'] != 'mesh':
    add(False, 'card kind', f"{card['id']} is an {card['kind']} card; use check_image.py")
else:
    dg = bpy.context.evaluated_depsgraph_get()
    tris, smooth, faces, mats, imgs, off_grid, tilted = 0, 0, 0, set(), set(), 0, 0
    g = lim.get('grid')
    for o in meshes:
        me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); tris += len(me.loop_triangles)
        mw = o.matrix_world
        cn = me.corner_normals
        for poly in me.polygons:
            faces += 1
            n = poly.normal
            if any((cn[li].vector - n).length > 1e-3 for li in poly.loop_indices): smooth += 1
            if lim.get('axis_aligned') and max(abs(n.x), abs(n.y), abs(n.z)) < 0.999: tilted += 1
        if g:
            for v in me.vertices:
                w = mw @ v.co
                if any(abs(c / g - round(c / g)) > 1e-3 for c in w): off_grid += 1
        for s in o.material_slots:
            if s.material:
                mats.add(s.material.name)
                if s.material.use_nodes:
                    for nd in s.material.node_tree.nodes:
                        if nd.type == 'TEX_IMAGE' and nd.image: imgs.add(nd.image.name)
        o.evaluated_get(dg).to_mesh_clear()
    add(meshes, 'has mesh objects', f'{len(meshes)}')
    add(tris <= lim['max_tris'], f"at most {lim['max_tris']:,} triangles", f'{tris:,}')
    if lim.get('shading') == 'flat':
        add(smooth == 0, 'every face flat shaded', f'{smooth} of {faces} faces smooth')
    add(len(mats) <= lim['max_materials'], f"at most {lim['max_materials']} materials", f'{len(mats)}')
    add(len(imgs) <= lim.get('textures', 0), f"at most {lim.get('textures', 0)} image textures", f'{len(imgs)}')
    if g:
        add(off_grid == 0, f'every vertex on the {g} m grid', f'{off_grid} off-grid vertices')
    if lim.get('axis_aligned'):
        add(tilted == 0, 'every face axis-aligned', f'{tilted} tilted faces')
for o, n, d in res: print(('PASS ' if o else 'FAIL ') + n + (': ' + d if d else ''), flush=True)
sys.stdout.flush()
import os; os._exit(0 if all(o for o, _, _ in res) else 1)

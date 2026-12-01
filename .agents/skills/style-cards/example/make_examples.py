"""One subject, three style cards: a lighthouse on a rock as low-poly-flat and voxel-chunky meshes (GLB + render),
and a 64x64 render for pixel-32 that tools/pixelize.py then locks to the card palette. Deterministic.
usage: blender -b --factory-startup --python example/make_examples.py -- <out_dir>
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1:][0]
os.makedirs(OUT, exist_ok=True)
COL = {'rock': (0.28, 0.27, 0.30), 'moss': (0.30, 0.45, 0.25), 'white': (0.92, 0.90, 0.84), 'red': (0.70, 0.16, 0.14),
       'lamp': (1.0, 0.80, 0.35), 'roof': (0.25, 0.10, 0.10)}


def h(n):
    s = math.sin(n * 12.9898 + 78.233) * 43758.5453
    return s - math.floor(s)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return {k: material(k, c) for k, c in COL.items()}


def material(name, rgb):
    m = bpy.data.materials.new(name); m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF'); bsdf.inputs['Base Color'].default_value = (*rgb, 1); bsdf.inputs['Roughness'].default_value = .9
    return m


def cone(r1, r2, height, z, sides, m):
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=r1, radius2=r2, depth=height, location=(0, 0, z + height / 2))
    o = bpy.context.object; o.data.materials.append(m); return o


def lowpoly(M):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.7, location=(0, 0, -.2))
    rock = bpy.context.object; rock.scale = (1, .85, .45)
    for i, v in enumerate(rock.data.vertices):
        v.co *= .85 + h(i) * .3
    rock.data.materials.append(M['rock']); rock.data.materials.append(M['moss'])
    for p in rock.data.polygons:
        if p.normal.z > .6 and h(p.index + 50) > .35: p.material_index = 1
    parts = [rock]
    z = .45
    for k in range(4):                                  # red and white bands, tapering
        r1, r2 = .55 - k * .04, .51 - k * .04
        parts.append(cone(r1, r2, .45, z, 8, M['red' if k % 2 == 0 else 'white'])); z += .45
    parts.append(cone(.62, .62, .08, z, 8, M['roof']))  # gallery shares the roof colour: 6 materials max
    parts.append(cone(.32, .32, .38, z + .08, 8, M['lamp']))
    parts.append(cone(.42, 0, .38, z + .46, 8, M['roof']))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = rock
    bpy.ops.object.join()
    o = bpy.context.object; o.name = 'Lighthouse_LowPoly'
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for p in o.data.polygons: p.use_smooth = False
    return o


def voxel(M, g=.25):
    """Fill a voxel grid from the same shapes, then emit only faces between filled and empty cells."""
    cells = {}
    for ix in range(-8, 9):
        for iy in range(-8, 9):
            for iz in range(-4, 22):
                x, y, z = (ix + .5) * g, (iy + .5) * g, (iz + .5) * g
                r = math.hypot(x, y)
                if (x / 1.6) ** 2 + (y / 1.35) ** 2 + ((z - .05) / .55) ** 2 < 1 + (h(ix * 31 + iy * 7) - .5) * .25 and z < .45:
                    cells[(ix, iy, iz)] = 'moss' if z > .2 and h(ix * 13 + iy) > .4 else 'rock'
                elif .45 <= z < 2.25 and r < .55 - (z - .45) * .09:
                    cells[(ix, iy, iz)] = 'red' if int((z - .45) / .45) % 2 == 0 else 'white'
                elif 2.25 <= z < 2.5 and r < .7:
                    cells[(ix, iy, iz)] = 'roof'
                elif 2.5 <= z < 2.75 and r < .4:
                    cells[(ix, iy, iz)] = 'lamp'
                elif 2.75 <= z < 3.25 and r < .45 - (z - 2.75) * .8:
                    cells[(ix, iy, iz)] = 'roof'
    me = bpy.data.meshes.new('Lighthouse_Voxel'); o = bpy.data.objects.new('Lighthouse_Voxel', me)
    bpy.context.collection.objects.link(o)
    names = sorted(set(cells.values()))
    for n in names: me.materials.append(M[n])
    bm = bmesh.new(); verts = {}
    def V(i, j, k):
        if (i, j, k) not in verts: verts[(i, j, k)] = bm.verts.new((i * g, j * g, k * g))
        return verts[(i, j, k)]
    dirs = {(1, 0, 0): [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)], (-1, 0, 0): [(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)],
            (0, 1, 0): [(0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)], (0, -1, 0): [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)],
            (0, 0, 1): [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)], (0, 0, -1): [(0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)]}
    for (i, j, k), n in cells.items():
        for d, quad in dirs.items():
            if (i + d[0], j + d[1], k + d[2]) in cells: continue
            f = bm.faces.new([V(i + a, j + b, k + c) for a, b, c in quad]); f.material_index = names.index(n); f.smooth = False
    bm.to_mesh(me); bm.free()
    return o


def render(path, res, aa=True, size=4.6, light='STUDIO'):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = light; sc.display.shading.color_type = 'MATERIAL'
    sc.display.shading.show_shadows = True
    sc.display.render_aa = '8' if aa else 'OFF'
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = res; sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam)
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = size
    d = Vector((math.cos(math.radians(-45)), math.sin(math.radians(-45)), .0)); d.z = math.tan(math.radians(30)) * d.length
    cam.location = Vector((0, 0, 1.45)) + d.normalized() * 20
    cam.rotation_euler = (Vector((0, 0, 1.45)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True)


M = reset(); lowpoly(M)
export(os.path.join(OUT, 'lighthouse-lowpoly.glb')); render(os.path.join(OUT, 'lighthouse-lowpoly.png'), 512)
# pixel art wants clean flat colours plus a hand-placed light/dark split, so render flat and shade by face direction
render(os.path.join(OUT, 'lighthouse-pixel-raw.png'), 64, aa=False, light='FLAT')
M = reset(); voxel(M)
export(os.path.join(OUT, 'lighthouse-voxel.glb')); render(os.path.join(OUT, 'lighthouse-voxel.png'), 512)
print('MADE', OUT)

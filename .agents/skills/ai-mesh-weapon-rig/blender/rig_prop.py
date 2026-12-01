# GameSkill original (MIT). Split one prop mesh into parts, rig it for a first-person viewmodel,
# bake fire / reload / inspect clips and export a GLB. Blender 4.2+ (tested on 5.2.3), headless:
#
#   blender -b --factory-startup -P blender/rig_prop.py -- --spec example/rivet-launcher.parts.json \
#       --out out/rivet-launcher.glb [--report out/report.json] [--renders out/renders]
#       [--obj mesh.obj --texture texture.png]      # AI route: split a generated mesh by its baked colours
#
# Without --obj the prop is built from the "build" primitives in the spec (the seamless tested example).
# Every vertex is weighted 1.0 to exactly one bone: rigid parts on one skinned mesh, which is what a
# viewmodel needs and what engines import without surprises.
import bpy, bmesh, sys, json, math, os
from mathutils import Vector, Matrix

def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = {'spec': None, 'out': None, 'report': None, 'renders': None, 'obj': None, 'texture': None}
    i = 0
    while i < len(a):
        k = a[i].lstrip('-')
        if k not in out or i + 1 >= len(a): sys.exit(f'unknown or incomplete argument: {a[i]}')
        out[k] = a[i + 1]; i += 2
    if not out['spec'] or not out['out']: sys.exit('usage: -- --spec parts.json --out prop.glb [--report r.json] [--renders dir] [--obj m.obj --texture t.png]')
    if bool(out['obj']) != bool(out['texture']): sys.exit('--obj and --texture go together')
    return out

A = args()
MODE = 'ai' if A['obj'] else 'procedural'
SPEC = json.load(open(A['spec']))
PARTS = SPEC['parts']; L = SPEC['length_m']; T = SPEC['travel']; RIG = SPEC['rig']
names = list(PARTS)
report = {'mode': MODE, 'spec': os.path.basename(A['spec']), 'steps': []}
def step(name, **kw): report['steps'].append({'step': name, **kw}); print('[rig]', name, json.dumps(kw)[:300])
for d in (A['out'], A['report']):
    if d and os.path.dirname(d): os.makedirs(os.path.dirname(d), exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; scene.render.fps = 30

def srgb(c): return [x / 255 for x in c]
def lin(c): return [((x / 255 + 0.055) / 1.055) ** 2.4 if x / 255 > 0.04045 else x / 255 / 12.92 for x in c]
def make_mat(name, rgb):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(rgb), 1); b.inputs['Roughness'].default_value = 0.55
    m.diffuse_color = (*lin(rgb), 1)
    return m

# ---------------------------------------------------------------- 1. one mesh
if MODE == 'procedural':
    objs = {}
    for k, p in PARTS.items():
        b = p['build']
        if b['shape'] == 'box':
            bpy.ops.mesh.primitive_cube_add(size=1, location=b['at']); o = bpy.context.object; o.scale = b['size']
            bpy.ops.object.transform_apply(scale=True)
            if b.get('bevel'):
                md = o.modifiers.new('bev', 'BEVEL'); md.width = b['bevel']; md.segments = 2; bpy.ops.object.modifier_apply(modifier='bev')
        elif b['shape'] == 'cylinder':   # axis along +Y (forward)
            bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=b['radius'], depth=b['depth'], location=b['at'], rotation=(math.pi / 2, 0, 0)); o = bpy.context.object
            bpy.ops.object.transform_apply(rotation=True)
        else: sys.exit(f'unknown shape {b["shape"]} for {k}')
        o.name = k; o.data.materials.append(make_mat(k, p['color'])); objs[k] = o
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs.values(): o.select_set(True)
    bpy.context.view_layer.objects.active = objs[names[0]]; bpy.ops.object.join()
    mesh = bpy.context.object; mesh.name = 'prop'
    step('built the prop from the spec primitives and joined them into one mesh', faces=len(mesh.data.polygons))
else:
    bpy.ops.wm.obj_import(filepath=A['obj'])
    mesh = bpy.context.selected_objects[0]; mesh.name = 'prop'
    bpy.context.view_layer.objects.active = mesh
    # the OBJ importer converts Y-up to Z-up with an object rotation; bake it into the vertices first
    step('applied the importer object transform', rotation_deg=[round(math.degrees(a), 1) for a in mesh.rotation_euler])
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    img = bpy.data.images.load(A['texture'])
    step('loaded the AI mesh', faces=len(mesh.data.polygons), verts=len(mesh.data.vertices))

me = mesh.data
bm = bmesh.new(); bm.from_mesh(me)
if MODE == 'ai':
    # textured OBJ exports duplicate vertices along every UV seam; weld them so faces connect again
    nv = len(bm.verts); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    step('welded UV-seam duplicates', verts_before=nv, verts_after=len(bm.verts))

def flood(bm, allowed=None):
    """Connected face components (optionally only through faces in `allowed`)."""
    bm.faces.ensure_lookup_table()
    seen, comps = set(), []
    for f in bm.faces:
        if f.index in seen or (allowed is not None and f.index not in allowed): continue
        stack, comp = [f], []; seen.add(f.index)
        while stack:
            g = stack.pop(); comp.append(g.index)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen and (allowed is None or h.index in allowed): seen.add(h.index); stack.append(h)
        comps.append(comp)
    return comps
isl = flood(bm)
step('loose parts in the input mesh', islands=len(isl), largest_share=round(max(len(c) for c in isl) / len(bm.faces), 3))

# ---------------------------------------------------------------- 2. label every face with a part
label = [None] * len(bm.faces)
if MODE == 'procedural':
    for f in bm.faces: label[f.index] = me.materials[f.material_index].name.split('.')[0]
    method = 'material per primitive'
else:
    W, H = img.size; px = list(img.pixels)
    uvl = bm.loops.layers.uv.active
    pal = {k: srgb(PARTS[k]['color']) for k in names}
    def sample(u, v):
        x = min(W - 1, max(0, int(u * W))); y = min(H - 1, max(0, int(v * H))); i = (y * W + x) * 4
        return px[i:i + 3]
    # opponent space (same formula as src/spec.js): shading changes luminance more than chroma
    def opp(c): r, g, b = c; return (0.3 * r + 0.59 * g + 0.11 * b, r - g, (r + g) / 2 - b)
    def dist(c, p):
        a, b = opp(c), opp(p); return 0.35 * (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
    for f in bm.faces:
        u = sum(l[uvl].uv.x for l in f.loops) / len(f.loops); v = sum(l[uvl].uv.y for l in f.loops) / len(f.loops)
        c = sample(u, v); label[f.index] = min(names, key=lambda k: dist(c, pal[k]))
    for _ in range(3):   # neighbour majority vote removes speckle along shading changes
        new = label[:]
        for f in bm.faces:
            votes = {}
            for e in f.edges:
                for h in e.link_faces:
                    if h is not f: votes[label[h.index]] = votes.get(label[h.index], 0) + 1
            if votes:
                best = max(votes, key=votes.get)
                if votes[best] >= 2 and best != label[f.index]: new[f.index] = best
        label = new
    method = 'baked colour, nearest palette entry, 3 neighbour-vote passes'
def fragments():
    out = {}
    for k in names:
        sizes = sorted((len(c) for c in flood(bm, {i for i, l in enumerate(label) if l == k})), reverse=True)
        out[k] = sizes
    return {'fragments': {k: len(v) for k, v in out.items()}, 'main_fragment_share': {k: (round(v[0] / sum(v), 3) if v else 0) for k, v in out.items()}}
step('labelled faces', method=method, faces_per_part={k: label.count(k) for k in names}, **fragments())
missing = [k for k in names if label.count(k) == 0]
if missing: sys.exit(f'no faces found for parts {missing}: check the palette in the spec against the texture')

# ---------------------------------------------------------------- 3. orient (AI route) + spatial hints
def centroid(part):
    vs = [bm.faces[i].calc_center_median() for i, l in enumerate(label) if l == part]
    return sum(vs, Vector()) / len(vs)
if MODE == 'ai':
    import numpy as np
    P0 = np.array([v.co[:] for v in bm.verts]); P0 = P0 - P0.mean(0)
    w, V = np.linalg.eigh(np.cov(P0.T)); axes = [Vector(V[:, i]) for i in range(3)]
    O = SPEC['orient']
    fv = centroid(O['forward'][1]) - centroid(O['forward'][0]); uv = centroid(O['up'][1]) - centroid(O['up'][0])
    method_o = O.get('method', 'pairs')
    if method_o == 'pca':   # snap to the nearest principal axes (good when the pairs are only roughly aligned)
        f0 = max(axes, key=lambda a: abs(a.dot(fv.normalized()))); fwd = f0 if f0.dot(fv) > 0 else -f0
        rest = [a for a in axes if a is not f0]
        u0 = max(rest, key=lambda a: abs(a.dot(uv.normalized()))); up = u0 if u0.dot(uv) > 0 else -u0
    else:                   # 'pairs': forward is the first pair exactly, up is the second made perpendicular to it
        fwd = fv.normalized(); up = (uv - uv.dot(fwd) * fwd).normalized()
    side = fwd.cross(up)
    bmesh.ops.transform(bm, matrix=Matrix((side, fwd, up)).to_4x4(), verts=bm.verts)
    xs = [v.co for v in bm.verts]; ymin = min(c.y for c in xs); ymax = max(c.y for c in xs)
    s = L / (ymax - ymin); c0 = sum(xs, Vector()) / len(xs)
    bmesh.ops.transform(bm, matrix=Matrix.Scale(s, 4) @ Matrix.Translation(-c0), verts=bm.verts)
    step('oriented from the spec part pairs, scaled to length', method=method_o, forward=O['forward'], up=O['up'], length_m=L, scale=round(s, 4))
    bm.faces.ensure_lookup_table()
    for h in SPEC.get('hints', []):
        ys = [v.co.y for v in bm.verts]; y0, y1 = min(ys), max(ys); moved = 0
        for f in bm.faces:
            if label[f.index] not in h['among']: continue
            y = f.calc_center_median().y
            inside = y > y1 - h['fraction'] * (y1 - y0) if h['rule'] == 'front' else y < y0 + h['fraction'] * (y1 - y0)
            others = [p for p in h['among'] if p != h['part']]
            want = h['part'] if inside else (others[0] if len(others) == 1 else label[f.index])
            if want != label[f.index]: label[f.index] = want; moved += 1
        step('spatial hint', hint=h, faces_moved=moved)
    # small fragments (< 5 % of a part) take the label that surrounds them, until stable
    for _ in range(6):
        changed = 0
        for k in names:
            comps = flood(bm, {i for i, l in enumerate(label) if l == k})
            if not comps: continue
            big = max(len(c) for c in comps); tot = sum(len(c) for c in comps)
            for c in comps:
                if len(c) == big or len(c) >= 0.05 * tot: continue
                cs = set(c); votes = {}
                for i in c:
                    for e in bm.faces[i].edges:
                        for h in e.link_faces:
                            if h.index not in cs: votes[label[h.index]] = votes.get(label[h.index], 0) + 1
                if votes:
                    best = max(votes, key=votes.get)
                    for i in c: label[i] = best
                    changed += 1
        if not changed: break
    step('after hints and fragment merge', faces_per_part={k: label.count(k) for k in names}, **fragments())

# ---------------------------------------------------------------- 4. split by label, cap cuts, measure
bm.to_mesh(me); bm.free(); mesh.data.update()
parts_obj = {}; report['parts'] = {}
for k in names:
    o = mesh.copy(); o.data = mesh.data.copy(); o.name = k; scene.collection.objects.link(o)
    b2 = bmesh.new(); b2.from_mesh(o.data); b2.faces.ensure_lookup_table()
    bmesh.ops.delete(b2, geom=[f for f in b2.faces if label[f.index] != k], context='FACES')
    comps = flood(b2); tot = sum(len(c) for c in comps) or 1; big = max(len(c) for c in comps)
    drop = [b2.faces[i] for c in comps if len(c) < 0.05 * tot and len(c) != big for i in c]
    if drop: bmesh.ops.delete(b2, geom=drop, context='FACES')
    open_before = sum(1 for e in b2.edges if e.is_boundary)
    if MODE == 'ai':
        bmesh.ops.holes_fill(b2, edges=[e for e in b2.edges if e.is_boundary], sides=0)
        bmesh.ops.triangulate(b2, faces=b2.faces)
    rec = {'faces': len(b2.faces), 'open_edges_before_cap': open_before,
           'open_edges_after_cap': sum(1 for e in b2.edges if e.is_boundary),
           'non_manifold_edges': sum(1 for e in b2.edges if not e.is_manifold)}
    b2.to_mesh(o.data); b2.free()
    parts_obj[k] = o; report['parts'][k] = rec
bpy.data.objects.remove(mesh)
if MODE == 'ai':
    budget = 12000; total = sum(len(o.data.polygons) for o in parts_obj.values())
    for k, o in parts_obj.items():
        o.data.materials.clear(); o.data.materials.append(make_mat(k, PARTS[k]['color']))
        small = k in (RIG['trigger'], RIG['muzzle'])
        md = o.modifiers.new('dec', 'DECIMATE'); md.ratio = min(1, max(0.02, budget / total * (1.6 if small else 1)))
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='dec')
        report['parts'][k]['faces_decimated'] = len(o.data.polygons)
step('split into part objects', parts=report['parts'])

def bbox(o):
    ws = [o.matrix_world @ v.co for v in o.data.vertices]
    return Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws))), Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
bb = {k: bbox(o) for k, o in parts_obj.items()}
report['bbox'] = {k: [[round(x, 4) for x in a], [round(x, 4) for x in b]] for k, (a, b) in bb.items()}

# ---------------------------------------------------------------- 5. armature: root + moving parts + sockets
arm = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm); scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
def bone(name, head, tail, parent=None):
    b = arm.edit_bones.new(name); b.head = head; b.tail = tail
    if parent: b.parent = arm.edit_bones[parent]
    return b
mid = lambda a, b: (a + b) / 2
g0, g1 = bb[RIG['root_at']]; gc = mid(g0, g1)
bone('root', gc, gc + Vector((0, 0.05, 0)))
cv0, cv1 = bb[RIG['slide']]; cz = (cv0.z + cv1.z) / 2
bone('slide', Vector((0, cv0.y, cz)), Vector((0, cv1.y, cz)), 'root')                       # points +Y: local -Y is back
tr0, tr1 = bb[RIG['trigger']]; ty = (tr0.y + tr1.y) / 2
bone('trigger', Vector((0, ty, tr1.z)), Vector((0, ty, tr0.z)), 'root')                     # pivot at the top, points down
mg0, mg1 = bb[RIG['mag']]; my = (mg0.y + mg1.y) / 2
bone('mag', Vector((0, my, mg1.z)), Vector((0, my, mg0.z)), 'root')                          # points down: local +Y is the drop
nz0, nz1 = bb[RIG['muzzle']]; muzzle = Vector(((nz0.x + nz1.x) / 2, nz1.y, (nz0.z + nz1.z) / 2))
bone('socket_muzzle', muzzle, muzzle + Vector((0, 0.03, 0)), 'root')
bone('socket_eject', Vector((cv1.x, mid(cv0, cv1).y, cv1.z)), Vector((cv1.x + 0.03, mid(cv0, cv1).y, cv1.z)), 'slide')
bone('socket_mag', Vector((0, my, mg1.z)), Vector((0, my + 0.03, mg1.z)), 'mag')
bone('socket_grip', gc, gc + Vector((0, 0, -0.03)), 'root')
for b in arm.edit_bones: b.use_deform = not b.name.startswith('socket_')
bpy.ops.object.mode_set(mode='OBJECT')

bpy.ops.object.select_all(action='DESELECT')
for k, o in parts_obj.items():
    vg = o.vertex_groups.new(name=PARTS[k]['bone']); vg.add(range(len(o.data.vertices)), 1.0, 'REPLACE'); o.select_set(True)
bpy.context.view_layer.objects.active = parts_obj[RIG['root_at']]; bpy.ops.object.join()
prop = bpy.context.object; prop.name = 'prop_mesh'
prop.parent = rig; md = prop.modifiers.new('rig', 'ARMATURE'); md.object = rig
step('rigged', bones=[b.name for b in arm.bones], deform=[b.name for b in arm.bones if b.use_deform])

# ---------------------------------------------------------------- 6. clips as NLA tracks (one glTF animation each)
rig.animation_data_create()
P = rig.pose.bones
def key(pb, frame, loc=None, rot=None):
    if loc is not None: pb.location = loc; pb.keyframe_insert('location', frame=frame)
    if rot is not None: pb.rotation_mode = 'XYZ'; pb.rotation_euler = rot; pb.keyframe_insert('rotation_euler', frame=frame)
def clip(name, frames, fn):
    act = bpy.data.actions.new(name); rig.animation_data.action = act
    for pb in P: pb.location = (0, 0, 0); pb.rotation_mode = 'XYZ'; pb.rotation_euler = (0, 0, 0)
    fn()
    tr = rig.animation_data.nla_tracks.new(); tr.name = name
    s = tr.strips.new(name, 1, act); s.frame_end = frames
    rig.animation_data.action = None
r = math.radians
def fire():      # 0.3 s: trigger pull, cover kicks back and returns, small muzzle rise
    key(P['slide'], 1, loc=(0, 0, 0)); key(P['slide'], 3, loc=(0, -T['slide_m'], 0)); key(P['slide'], 8, loc=(0, 0, 0))
    key(P['trigger'], 1, rot=(0, 0, 0)); key(P['trigger'], 2, rot=(r(T['trigger_deg']), 0, 0)); key(P['trigger'], 6, rot=(0, 0, 0))
    key(P['root'], 1, rot=(0, 0, 0)); key(P['root'], 2, rot=(r(6), 0, 0)); key(P['root'], 9, rot=(0, 0, 0))
def reload_():   # 1.5 s: tilt, cartridge drops and returns, cover cycles
    key(P['mag'], 1, loc=(0, 0, 0)); key(P['mag'], 10, loc=(0, T['mag_drop_m'], 0)); key(P['mag'], 26, loc=(0, T['mag_drop_m'], 0)); key(P['mag'], 36, loc=(0, 0, 0))
    key(P['slide'], 1, loc=(0, 0, 0)); key(P['slide'], 38, loc=(0, 0, 0)); key(P['slide'], 41, loc=(0, -T['slide_m'], 0)); key(P['slide'], 44, loc=(0, 0, 0))
    key(P['root'], 1, rot=(0, 0, 0)); key(P['root'], 8, rot=(0, r(-18), r(8))); key(P['root'], 38, rot=(0, r(-18), r(8))); key(P['root'], 46, rot=(0, 0, 0))
def inspect():   # 2 s: turn it to one side, then the other
    key(P['root'], 1, rot=(0, 0, 0)); key(P['root'], 20, rot=(r(10), 0, r(-50))); key(P['root'], 40, rot=(r(-8), 0, r(35))); key(P['root'], 60, rot=(0, 0, 0))
clip('fire', 9, fire); clip('reload', 46, reload_); clip('inspect', 60, inspect)
step('clips', fire_frames=9, reload_frames=46, inspect_frames=60, fps=30)

# ---------------------------------------------------------------- 7. mechanism check at key poses
def pose_at(name, frame):
    for t in rig.animation_data.nla_tracks: t.mute = t.name != name
    scene.frame_set(frame); bpy.context.view_layer.update()
def posed_bbox(group):
    dg = bpy.context.evaluated_depsgraph_get(); ev = prop.evaluated_get(dg); m = ev.to_mesh()
    gi = prop.vertex_groups[group].index
    ws = [prop.matrix_world @ m.vertices[v.index].co for v in prop.data.vertices if any(g.group == gi for g in v.groups)]
    ev.to_mesh_clear()
    return Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws))), Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
mech = {}
pose_at('reload', 1); mag0 = posed_bbox('mag')
pose_at('reload', 18); mag1 = posed_bbox('mag'); body1 = posed_bbox('root')
mech['mag_drop_m'] = round(mag0[0].z - mag1[0].z, 4)
mech['mag_clears_body'] = mag1[1].z < bb[names[0]][0].z - 0.002
def slide_in_root(): return (P['root'].matrix.inverted() @ P['slide'].matrix).translation.y
pose_at('fire', 1); y0 = slide_in_root(); pose_at('fire', 3); y1 = slide_in_root()
mech['slide_travel_m'] = round(y0 - y1, 4)
mech['slide_travel_ok'] = 0.5 * T['slide_m'] <= mech['slide_travel_m'] <= T['slide_m'] + 0.002
pose_at('fire', 1)
mech['muzzle_is_front'] = bool(arm.bones['socket_muzzle'].head_local.y >= max(b.y for _, b in bb.values()) - 0.005)
report['mechanism'] = mech
step('mechanism check', **mech)
for t in rig.animation_data.nla_tracks: t.mute = False
scene.frame_set(1)

# ---------------------------------------------------------------- 8. export
bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); prop.select_set(True)
bpy.ops.export_scene.gltf(filepath=A['out'], export_format='GLB', use_selection=True, export_animations=True,
    export_animation_mode='NLA_TRACKS', export_skins=True, export_all_influences=False, export_yup=True)
report['glb_bytes'] = os.path.getsize(A['out'])
step('exported', glb=os.path.basename(A['out']), bytes=report['glb_bytes'])

# ---------------------------------------------------------------- 9. optional pose renders (Workbench, side view)
if A['renders']:
    os.makedirs(A['renders'], exist_ok=True)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 0.5
    scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'MATERIAL'
    scene.render.resolution_x = scene.render.resolution_y = 480
    scene.world = bpy.data.worlds.new('w')
    report['renders'] = []
    for tag, clipname, frame in [('rest', 'fire', 1), ('fire', 'fire', 3), ('reload', 'reload', 18), ('inspect', 'inspect', 20)]:
        pose_at(clipname, frame)
        cam.location = (0.6, 0.02, -0.04); cam.rotation_euler = (math.pi / 2, 0, math.pi / 2)
        f = os.path.join(A['renders'], f'{tag}.png'); scene.render.filepath = f; bpy.ops.render.render(write_still=True)
        report['renders'].append(os.path.basename(f))
if A['report']: json.dump(report, open(A['report'], 'w'), indent=1)
print('[rig] done')

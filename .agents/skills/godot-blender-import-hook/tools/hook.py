#!/usr/bin/env python3
"""Install and check the Godot post-import hook for tagged Blender exports (GameSkill godot-blender-import-hook, MIT).

usage:
  python3 tools/hook.py install PROJECT_DIR [--force]
      copies godot/post_import.gd to res://addons/gameskill_import_hook/ and makes it the default import script for
      scenes ([importer_defaults] in project.godot); also points existing .glb/.gltf .import files at it if they
      have no import script yet. Reimport afterwards (the editor does it on focus; headless: godot --headless --import).
  python3 tools/hook.py check PROJECT_DIR res://path/model.glb --godot GODOT [--collider NAME=box|convex|trimesh ...]
                         [--removed NAME ...] [--group NAME=GROUP ...]
      imports headless, then loads the imported scene and prints PASS/FAIL for each expectation, plus every body.
Exit 0 all pass, 1 a check failed, 2 could not run.
"""
import os, re, shutil, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOOK_RES = 'res://addons/gameskill_import_hook/post_import.gd'
SHAPES = {'box': 'BoxShape3D', 'convex': 'ConvexPolygonShape3D', 'trimesh': 'ConcavePolygonShape3D'}

def install(proj, force):
    pg = os.path.join(proj, 'project.godot')
    if not os.path.isfile(pg):
        print(f'ERROR no project.godot in {proj}'); sys.exit(2)
    dst = os.path.join(proj, 'addons', 'gameskill_import_hook'); os.makedirs(dst, exist_ok=True)
    shutil.copy(os.path.join(HERE, 'godot', 'post_import.gd'), os.path.join(dst, 'post_import.gd'))
    text = open(pg).read()
    entry = '[importer_defaults]\n\nscene={\n"import_script/path": "%s"\n}\n' % HOOK_RES
    if '[importer_defaults]' in text:
        sec = text.split('[importer_defaults]', 1)[1].split('\n[', 1)[0]
        if re.search(r'^scene=', sec, re.M):
            if HOOK_RES in sec:
                print('project.godot already uses the hook')
            elif not force:
                print('FAIL project.godot already has importer_defaults for scenes; merge "import_script/path" by hand or use --force'); sys.exit(1)
            else:
                text = re.sub(r'(\[importer_defaults\][^\[]*?)^scene=\{.*?^\}\n', lambda m: m.group(1) + 'scene={\n"import_script/path": "%s"\n}\n' % HOOK_RES, text, flags=re.M | re.S)
        else:
            text = text.replace('[importer_defaults]\n', '[importer_defaults]\n\nscene={\n"import_script/path": "%s"\n}\n' % HOOK_RES, 1)
    else:
        text = text.rstrip('\n') + '\n\n' + entry
    open(pg, 'w').write(text)
    updated = 0
    for d, dirs, files in os.walk(proj):
        dirs[:] = [x for x in dirs if x not in ('.godot', 'addons', '.git')]
        for f in files:
            if f.endswith(('.glb.import', '.gltf.import', '.blend.import')):
                p = os.path.join(d, f); t = open(p).read()
                if re.search(r'^import_script/path=""', t, re.M):
                    open(p, 'w').write(re.sub(r'^import_script/path=""', f'import_script/path="{HOOK_RES}"', t, flags=re.M)); updated += 1
    print(f'installed {HOOK_RES}; default import script for scenes; {updated} existing .import files pointed at it')

PROBE = '''extends SceneTree
func _init():
	var ps = load("%s")
	if ps == null:
		print("HOOK_CHECK_LOAD_FAILED")
		quit()
		return
	var root = ps.instantiate()
	var stack = [root]
	while stack.size() > 0:
		var n = stack.pop_back()
		print("HOOK_NODE ", n.name, " ", n.get_class(), " groups=", ",".join(n.get_groups().filter(func(g): return not str(g).begins_with("_"))))
		if n is CollisionShape3D:
			print("HOOK_SHAPE ", n.get_parent().get_parent().name, " ", n.shape.get_class() if n.shape else "none")
		for c in n.get_children():
			stack.append(c)
	quit()
'''

def check(proj, res, godot, colliders, removed, groups):
    work = tempfile.mkdtemp(prefix='hook-check-'); p = os.path.join(work, 'p')
    try:
        shutil.copytree(proj, p, ignore=shutil.ignore_patterns('.godot', '.git'))
        r = subprocess.run([godot, '--headless', '--path', p, '--import'], capture_output=True, text=True, timeout=600)
        out = r.stdout + r.stderr
        lines = [l for l in out.splitlines() if 'POST_IMPORT' in l]
        hook_ran = any(res in l and l.startswith('POST_IMPORT ') for l in lines)
        oks = []
        def ok(c, name, fix=''):
            oks.append(bool(c)); print(f"{'PASS' if c else 'FAIL'} {name}" + ('' if c else f'\n     fix: {fix}'))
        ok(hook_ran, f'post-import hook ran on {res}', 'run tools/hook.py install, then reimport (delete the .import file or Reimport in the editor)')
        for l in lines:
            print('     ' + l.strip())
        open(os.path.join(p, '__hook_probe.gd'), 'w').write(PROBE % res)
        r = subprocess.run([godot, '--headless', '--path', p, '--script', 'res://__hook_probe.gd'], capture_output=True, text=True, timeout=600)
        out2 = r.stdout
        if 'HOOK_CHECK_LOAD_FAILED' in out2 or 'HOOK_NODE' not in out2:
            print(f'ERROR could not load {res}'); sys.exit(2)
        nodes = {}
        for m in re.finditer(r'^HOOK_NODE (\S+) (\S+) groups=(.*)$', out2, re.M):
            nodes[m.group(1)] = (m.group(2), [g for g in m.group(3).split(',') if g])
        shapes = dict(re.findall(r'^HOOK_SHAPE (\S+) (\S+)$', out2, re.M))
        for name, kind in colliders:
            ok(shapes.get(name) == SHAPES[kind], f'{name} has a {kind} collider ({SHAPES[kind]})', f'set custom property collider = "{kind}" on {name} in Blender and export with extras' + (f'; found {shapes.get(name)}' if name in shapes else ''))
        for name in removed:
            ok(name not in nodes, f'{name} was removed on import', f'set custom property remove = 1 on {name}')
        for name, g in groups:
            ok(name in nodes and g in nodes[name][1], f'{name} is in group "{g}"', f'set custom property group = "{g}" on {name}')
        print('bodies: ' + ', '.join(f'{k}={v}' for k, v in sorted(shapes.items())))
        problems = [l for l in out.splitlines() if 'POST_IMPORT_PROBLEM' in l]
        ok(not problems, 'hook reported no tag problems', '; '.join(problems)[:300])
        sys.exit(0 if all(oks) else 1)
    finally:
        shutil.rmtree(work, ignore_errors=True)

def main():
    a = sys.argv[1:]
    if not a or a[0] not in ('install', 'check'):
        print(__doc__); sys.exit(2)
    if a[0] == 'install':
        install(a[1], '--force' in a); return
    def multi(flag):
        out = []
        while flag in a:
            i = a.index(flag); out.append(a[i + 1]); del a[i:i + 2]
        return out
    godot = os.environ.get('GODOT')
    if '--godot' in a:
        i = a.index('--godot'); godot = a[i + 1]; del a[i:i + 2]
    cols = [tuple(x.split('=', 1)) for x in multi('--collider')]
    rem = multi('--removed'); grp = [tuple(x.split('=', 1)) for x in multi('--group')]
    if len(a) < 3 or not godot:
        print(__doc__); sys.exit(2)
    for _, k in cols:
        if k not in SHAPES: print(f'ERROR collider kind {k}: use box, convex or trimesh'); sys.exit(2)
    check(a[1], a[2], godot, cols, rem, grp)

if __name__ == '__main__':
    main()

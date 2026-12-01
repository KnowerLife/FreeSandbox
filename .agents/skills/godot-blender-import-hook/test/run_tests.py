#!/usr/bin/env python3
"""godot-blender-import-hook self-test (GameSkill, MIT). PASS/FAIL lines, exit 0 when all pass.
usage: GODOT=... BLENDER=... python3 test/run_tests.py [--shot OUT.png]"""
import glob, os, shutil, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GODOT = os.environ.get('GODOT', 'godot'); BLENDER = os.environ.get('BLENDER', 'blender')
results = []
def ok(c, name, detail=''):
    results.append(bool(c)); print(f"{'PASS' if c else 'FAIL'} {name}{(' - ' + detail) if detail else ''}", flush=True)
def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=600, **kw); return r.returncode, r.stdout + r.stderr
def hook(*a):
    return run([sys.executable, os.path.join(ROOT, 'tools', 'hook.py'), *a])
EXPECT = ['--collider', 'ShedFloor=box', '--collider', 'ShedWallBack=convex', '--collider', 'ShedWallSide=trimesh', '--collider', 'PottingBench=convex',
          '--removed', 'LayoutGuide', '--group', 'Lantern=lights', '--group', 'Lantern=interactable', '--group', 'PottingBench=interactable']
RES = 'res://assets/potting-shed.glb'
tmp = tempfile.mkdtemp(prefix='hook-test-')
def fresh(name, glb_args=('--demo',)):
    p = os.path.join(tmp, name); shutil.copytree(os.path.join(ROOT, 'example', 'project'), p)
    code, out = run([BLENDER, '-b', '--factory-startup', '--python', os.path.join(ROOT, 'blender', 'export_tagged.py'), '--', *glb_args, '--out', os.path.join(p, 'assets', 'potting-shed.glb')])
    return p, code, out
try:
    p, code, out = fresh('main')
    ok(code == 0 and 'EXPORT_TAGGED' in out and "'LayoutGuide': {'remove': 1}" in out, 'Blender 5.2 headless exports the tagged potting shed GLB with extras')
    code, out = hook('install', p)
    pg = open(os.path.join(p, 'project.godot')).read()
    ok(code == 0 and '[importer_defaults]' in pg and 'res://addons/gameskill_import_hook/post_import.gd' in pg
       and os.path.isfile(os.path.join(p, 'addons', 'gameskill_import_hook', 'post_import.gd')), 'install copies the hook and sets it as the default scene import script')
    code, out = hook('install', p)
    ok(code == 0 and 'already uses the hook' in out and open(os.path.join(p, 'project.godot')).read() == pg, 'install is idempotent')
    code, out = hook('check', p, RES, '--godot', GODOT, *EXPECT)
    ok(code == 0 and out.count('PASS ') == 10 and 'colliders=4 removed=1 grouped=3 problems=0' in out,
       'Godot 4.7 import: 4 colliders of the tagged kinds, guide removed, 3 groups, no problems (10/10)', f'exit {code}')

    p2, _, _ = fresh('nohook')
    code, out = hook('check', p2, RES, '--godot', GODOT, *EXPECT)
    ok(code == 1 and 'FAIL post-import hook ran' in out and 'FAIL LayoutGuide was removed' in out and 'fix:' in out,
       'without the hook: the check fails (hook did not run, guide still there) with fixes')

    run([GODOT, '--headless', '--path', p2, '--import'])
    had = open(os.path.join(p2, 'assets', 'potting-shed.glb.import')).read()
    code, out = hook('install', p2)
    now = open(os.path.join(p2, 'assets', 'potting-shed.glb.import')).read()
    ok('import_script/path=""' in had and '1 existing .import files' in out and 'gameskill_import_hook' in now, 'install also points an already-imported GLB at the hook')
    code, out = hook('check', p2, RES, '--godot', GODOT, *EXPECT)
    ok(code == 0, 'that project passes after install + reimport', f'exit {code}')

    p3, _, _ = fresh('bad', ('--demo-bad',))
    hook('install', p3)
    code, out = hook('check', p3, RES, '--godot', GODOT, *EXPECT)
    ok(code == 1 and "unknown collider 'sphere'" in out, 'an unknown collider tag is reported (Lantern collider = "sphere")')

    p4 = os.path.join(tmp, 'conflict'); shutil.copytree(os.path.join(ROOT, 'example', 'project'), p4)
    with open(os.path.join(p4, 'project.godot'), 'a') as f: f.write('\n[importer_defaults]\n\nscene={\n"import_script/path": "res://my_hook.gd"\n}\n')
    code, out = hook('install', p4)
    ok(code == 1 and 'merge' in out and 'my_hook.gd' in open(os.path.join(p4, 'project.godot')).read(), 'install refuses to overwrite another import script without --force')
    code, out = hook('install', p4, '--force')
    t = open(os.path.join(p4, 'project.godot')).read()
    ok(code == 0 and 'gameskill_import_hook' in t and 'my_hook.gd' not in t and t.count('scene={') == 1, '--force replaces it cleanly')

    shot = sys.argv[sys.argv.index('--shot') + 1] if '--shot' in sys.argv else None
    if shot:
        shutil.copy(os.path.join(ROOT, 'test', 'shot_scene.gd'), os.path.join(p, 'shot_scene.gd'))
        run([GODOT, '--headless', '--path', p, '--import'])
        cmd = [GODOT, '--path', p, '--rendering-driver', 'opengl3', '--script', 'res://shot_scene.gd', '--write-movie', os.path.join(tmp, 'f.png'), '--fixed-fps', '30', '--quit-after', '12']
        if not os.environ.get('DISPLAY') and shutil.which('xvfb-run'): cmd = ['xvfb-run', '-a'] + cmd
        run(cmd)
        frames = sorted(glob.glob(os.path.join(tmp, 'f0*.png')))
        if frames: shutil.copy(frames[-1], os.path.abspath(shot))
        ok(bool(frames), 'screenshot rendered', shot)
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print(f'{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)

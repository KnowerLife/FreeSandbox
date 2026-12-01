#!/usr/bin/env python3
"""sand3d-props self-test (GameSkill, MIT). PASS/FAIL lines, exit 0 when all pass.
usage: BLENDER=/path/to/blender python3 test/run_tests.py [--shot OUT.png]"""
import hashlib, json, os, struct, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
results = []
def ok(c, name, detail=''):
    results.append(bool(c)); print(f"{'PASS' if c else 'FAIL'} {name}{(' - ' + detail) if detail else ''}", flush=True)
def run(*a):
    p = subprocess.run([sys.executable, *a], capture_output=True, text=True, timeout=900, cwd=ROOT); return p.returncode, p.stdout + p.stderr
tmp = tempfile.mkdtemp(prefix='s3d-test-')
S3D, CHK = os.path.join(ROOT, 'tools', 's3d.py'), os.path.join(ROOT, 'tools', 'glbcheck.py')
shot = os.path.abspath(sys.argv[sys.argv.index('--shot') + 1]) if '--shot' in sys.argv else None

bad = []
for line in open(os.path.join(ROOT, 'vendor', 'sand3d.sha256')):
    h, f = line.split()
    if hashlib.sha256(open(os.path.join(ROOT, 'vendor', f), 'rb').read()).hexdigest() != h: bad.append(f)
ok(not bad and os.path.isfile(os.path.join(ROOT, 'vendor', 'sand3d', 'LICENSE')), 'bundled sand3d 1.6.3 is unchanged (17 files match the manifest) and keeps its Apache-2.0 LICENSE', ','.join(bad))

rest = os.path.join(tmp, 'chest.glb')
code, out = run(S3D, 'build', 'example/supply_chest.py:chest', '--out', rest, '--also', os.path.join(tmp, 'chest.urdf'), '--twice')
ok(code == 0 and '5 parts' in out and '3 joints' in out, 'the supply chest builds in background Blender: 5 parts, 3 joints', out.strip().splitlines()[0] if out else '')
ok('PASS every part is closed' in out, 'every part is a closed mesh (0 open edges)')
ok('PASS two fresh Blender processes give the same mesh digest' in out, 'two fresh Blender processes build the same mesh')
code, out = run(CHK, rest, '--expect-joint', 'lid_hinge=revolute', '--expect-joint', 'hasp_hinge=revolute', '--expect-joint', 'drawer_slide=prismatic',
                '--size', '0.74,0.474,0.61', '--max-tris', '2000', '--min-parts', '5')
ok(code == 0 and out.count('PASS') == 7, 'glbcheck: the GLB carries all 3 joints in extras, is 0.74 x 0.474 x 0.61 m and under 2000 triangles')
urdf = open(os.path.join(tmp, 'chest.urdf')).read() if os.path.exists(os.path.join(tmp, 'chest.urdf')) else ''
ok(urdf.count('type="revolute"') == 2 and urdf.count('type="prismatic"') == 1, 'the URDF export has 2 revolute joints and 1 prismatic joint')

opened = os.path.join(tmp, 'open.glb')
code, out = run(S3D, 'build', 'example/supply_chest.py:chest_open', '--out', opened, *(['--render', shot] if shot else []))
r0 = json.load(open(os.path.join(tmp, 'chest.report.json'))); r1 = json.load(open(os.path.join(tmp, 'open.report.json'))) if code == 0 else {'parts': []}
p0 = {p['name']: p for p in r0['parts']}; p1 = {p['name']: p for p in r1['parts']}
ok(code == 0 and p1['lid']['max'][2] > p0['lid']['max'][2] + 0.25 and p1['lid']['min'][1] > 0.2, 'posed open: the lid swings up and back about its rear hinge',
   f"lid top {p0['lid']['max'][2]} -> {p1.get('lid', {}).get('max', [0, 0, 0])[2]} m")
ok(code == 0 and abs((p0['drawer']['min'][1] - p1['drawer']['min'][1]) - 0.18) < 0.002 and p1['drawer']['max'][2] == p0['drawer']['max'][2],
   'posed open: the drawer slides 180 mm straight out of the plinth')
ok(code == 0 and p1['plinth'] == p0['plinth'] and p1['body'] == p0['body'], 'parts without a joint stay put when the chest is posed')

code, out = run(S3D, 'build', 'example/broken_pose.py:overswung', '--out', os.path.join(tmp, 'bad.glb'))
ok(code == 1 and 'outside its range (0, 110)' in out and not os.path.exists(os.path.join(tmp, 'bad.glb')), 'a pose past the joint range fails with the reason and writes no GLB', out.strip()[:120])
code, out = run(CHK, rest, '--expect-joint', 'lid_hinge=prismatic', '--size', '1,1,1')
ok(code == 1 and out.count('FAIL') == 2, 'glbcheck fails a wrong joint kind and a wrong size')
junk = os.path.join(tmp, 'junk.glb'); open(junk, 'wb').write(b'not a glb at all')
code, out = run(CHK, junk)
ok(code == 2 and 'not a GLB' in out, 'glbcheck rejects a file that is not a GLB')
code, out = subprocess.run([sys.executable, S3D, 'build', 'example/supply_chest.py:chest', '--out', os.path.join(tmp, 'x.glb'), '--blender', '/nonexistent'],
                           capture_output=True, text=True, env={k: v for k, v in os.environ.items() if k != 'BLENDER'} | {'PATH': '/usr/bin:/bin'}).returncode, ''
ok(code != 0, 'without a Blender the runner stops with a hint instead of guessing')
if shot:
    data = open(shot, 'rb').read() if os.path.exists(shot) else b''
    ok(data[:8] == b'\x89PNG\r\n\x1a\n' and len(data) > 20000 and struct.unpack('>II', data[16:24]) == (960, 720), 'workbench render of the open chest written (960x720 PNG)')
n = len(results); p = sum(results)
print(f"{p}/{n} passed"); sys.exit(0 if p == n else 1)

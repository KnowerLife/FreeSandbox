#!/usr/bin/env python3
"""video-to-sprite-sheet self-test (GameSkill, MIT). PASS/FAIL lines, exit 0 when all pass.
usage: [GODOT=/path/to/godot] python3 test/run_tests.py [--shot OUT.png]   (needs ffmpeg and ffprobe)"""
import json, os, shutil, struct, subprocess, sys, tempfile, zlib
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GODOT = os.environ.get('GODOT')
results = []
def ok(c, name, detail=''):
    results.append(bool(c)); print(f"{'PASS' if c else 'FAIL'} {name}{(' - ' + detail) if detail else ''}", flush=True)
def run(*a, cwd=ROOT):
    p = subprocess.run(list(a), capture_output=True, text=True, timeout=600, cwd=cwd); return p.returncode, p.stdout + p.stderr
def read_png(path):
    """Decode the RGBA PNGs vid2sheet writes (8-bit RGBA, filter 0)."""
    b = open(path, 'rb').read(); i = 8; idat = b''; w = h = 0
    while i < len(b):
        n, t = struct.unpack('>I4s', b[i:i + 8]); d = b[i + 8:i + 8 + n]; i += 12 + n
        if t == b'IHDR': w, h = struct.unpack('>II', d[:8])
        elif t == b'IDAT': idat += d
    raw = zlib.decompress(idat); st = w * 4
    assert all(raw[y * (st + 1)] == 0 for y in range(h)), 'unexpected PNG filter'
    return w, h, b''.join(raw[y * (st + 1) + 1:(y + 1) * (st + 1)] for y in range(h))
tmp = tempfile.mkdtemp(prefix='v2s-')
shot = os.path.abspath(sys.argv[sys.argv.index('--shot') + 1]) if '--shot' in sys.argv else None
V2S = [sys.executable, os.path.join(ROOT, 'tools', 'vid2sheet.py')]
clip = os.path.join(tmp, 'kettlebot.mp4')
code, out = run(sys.executable, 'example/make_clip.py', clip)
c2, probe = run('ffprobe', '-v', 'error', '-count_frames', '-show_entries', 'stream=width,height,nb_read_frames,codec_name', '-of', 'csv=p=0', clip)
ok(code == 0 and probe.strip() == 'h264,320,320,72', 'our Kettlebot test clip renders: 3 s, 24 fps, H.264 at CRF 28 on a noisy green screen', probe.strip())

out_dir = os.path.join(tmp, 'sheet')
code, out = run(*V2S, clip, '--out', out_dir, '--name', 'kettlebot_walk', '--fps', '12', '--cell', '64', '--colors', '12', '--res-dir', 'res://sprites/')
key = next((l.split()[1] for l in out.splitlines() if l.startswith('key ')), '#000000')
kr, kg, kb = (int(key[i:i + 2], 16) for i in (1, 3, 5))
ok(code == 0 and kg > 150 and kg > kr + 60 and kg > kb + 60, 'the key colour is found automatically from the corners (a green)', key)
meta = json.load(open(os.path.join(out_dir, 'kettlebot_walk.json'))) if code == 0 else {}
li, lj = meta.get('loop', [0, 0])
ok(code == 0 and (lj - li) % 6 == 0 and lj > li and meta['seam'] < 0.01, 'auto loop finds a whole walk cycle (6 frames at 12 fps, or a multiple) with a near-zero seam', f"{li}:{lj} seam {meta.get('seam', 0):.4f}")
w, h, px = read_png(os.path.join(out_dir, 'kettlebot_walk.png'))
nf = len(meta.get('frames', []))
ok(w == 64 * nf and h == 64 and nf == lj - li, 'the sheet is one row of 64x64 cells, one per loop frame, and the JSON frame list matches', f'{w}x{h}, {nf} frames')
alphas = set(px[3::4])
ok(alphas <= {0, 255}, 'alpha is hard (0 or 255 only), as pixel sprites need')
opaque = [(px[i], px[i + 1], px[i + 2]) for i in range(0, len(px), 4) if px[i + 3]]
fringe = sum(1 for r, g, b in opaque if g > max(r, b) + 24)
ok(len(opaque) > nf * 600 and fringe == 0, 'keyed and despilled: no green fringe pixels left on the character', f'{len(opaque)} opaque, {fringe} greenish')
cols = {c for c in opaque}
ok(len(cols) <= 12, '--colors 12 limits the sheet to 12 colours', f'{len(cols)} colours')
bottom = [any(px[((63) * w + f * 64 + x) * 4 + 3] for x in range(64)) for f in range(nf)]
xs = [x % 64 for i, x in ((i, (i // 4) % w) for i in range(0, len(px), 4)) if px[i + 3]]
ok(any(bottom) and abs((min(xs) + max(xs)) / 2 - 32) <= 3, 'feet sit on the bottom row of the cell and the character is centred (anchor bottom-centre)', f'x {min(xs)}..{max(xs)}')
ok(meta.get('jitter_px', 9) < 2.0, 'one crop box for all frames: horizontal jitter under 2 px', f"{meta.get('jitter_px', 0):.2f} px")

pal_dir = os.path.join(tmp, 'pal')
code, out = run(*V2S, clip, '--out', pal_dir, '--name', 'kb', '--palette', 'example/sweetie16.txt')
pal = {tuple(int(l.strip()[i:i + 2], 16) for i in (1, 3, 5)) for l in open(os.path.join(ROOT, 'example', 'sweetie16.txt')) if l.startswith('#') and len(l.strip()) == 7}
_, _, ppx = read_png(os.path.join(pal_dir, 'kb.png')) if code == 0 else (0, 0, b'')
pcols = {(ppx[i], ppx[i + 1], ppx[i + 2]) for i in range(0, len(ppx), 4) if ppx[i + 3]}
ok(code == 0 and len(pal) == 16 and pcols and pcols <= pal, '--palette maps every pixel onto a fixed 16-colour palette (Sweetie 16)', f'{len(pcols)} of 16 used')

if GODOT:
    proj = os.path.join(tmp, 'godot'); os.makedirs(os.path.join(proj, 'sprites'))
    for f in ('kettlebot_walk.png', 'kettlebot_walk.tres'): shutil.copy(os.path.join(out_dir, f), os.path.join(proj, 'sprites', f))
    open(os.path.join(proj, 'project.godot'), 'w').write('config_version=5\n[application]\nconfig/name="v2s"\n')
    open(os.path.join(proj, 'check.gd'), 'w').write('extends SceneTree\nfunc _init():\n\tvar sf = load("res://sprites/kettlebot_walk.tres")\n\tvar a = sf.get_animation_names()\n'
        '\tvar t = sf.get_frame_texture(a[0], sf.get_frame_count(a[0]) - 1)\n\tprint("SF|", a[0], "|", sf.get_frame_count(a[0]), "|", sf.get_animation_speed(a[0]), "|", sf.get_animation_loop(a[0]), "|", t.region.size, "|", t.atlas.get_size())\n\tquit()\n')
    run(GODOT, '--headless', '--path', proj, '--import', cwd=proj)
    code, out = run(GODOT, '--headless', '--path', proj, '-s', 'check.gd', cwd=proj)
    line = next((l for l in out.splitlines() if l.startswith('SF|')), '')
    ok(line == f'SF|kettlebot_walk|{nf}|12.0|true|(64.0, 64.0)|({64.0 * nf}, 64.0)', 'Godot 4 loads the .tres as a looping SpriteFrames animation at 12 fps over the sheet', line)
else:
    ok(False, 'Godot check (set GODOT to run it)')

code, out = run(*V2S, clip, '--out', os.path.join(tmp, 'bad'), '--sim', '1.0')
ok(code == 1 and 'no opaque pixels after keying' in out, 'a key that removes everything fails with a hint instead of writing an empty sheet')
code, out = run(*V2S, os.path.join(tmp, 'missing.mp4'), '--out', os.path.join(tmp, 'x'))
ok(code == 2 and 'clip not found' in out, 'a missing clip fails clearly (exit 2)')
short = os.path.join(tmp, 'short.mp4'); run(sys.executable, 'example/make_clip.py', short, '--seconds', '0.4')
code, out = run(*V2S, short, '--out', os.path.join(tmp, 'short'))
ok(code == 0 and 'WARN only' in out, 'a clip too short for a loop warns and keeps every frame')
if shot:
    run('ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'color=c=0x2b2f3a:s={w * 4 + 32}x{64 * 4 + 32}', '-i', os.path.join(out_dir, 'kettlebot_walk.png'),
        '-filter_complex', '[1]scale=iw*4:ih*4:flags=neighbor[s];[0][s]overlay=16:16', '-frames:v', '1', shot)
    ok(os.path.exists(shot) and open(shot, 'rb').read(4) == b'\x89PNG', 'screenshot: the walk sheet at 4x on a dark background')
shutil.rmtree(tmp, ignore_errors=True)
n = len(results); p = sum(results)
print(f"{p}/{n} passed"); sys.exit(0 if p == n else 1)

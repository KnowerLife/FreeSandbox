#!/usr/bin/env python3
"""pixel-snap-cleanup self-test (GameSkill, MIT). Prints PASS/FAIL lines, exit 0 when all pass.

usage: python3 test/run_tests.py [--godot GODOT_BINARY] [--shot shots/before-after.png]
Env: SNAPPER=path to a built Pixel Snapper (else tools/build_snapper.sh builds one; needs cargo).
"""
import json, os, shutil, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from pixtool import read_png, write_png  # noqa: E402

PAL = '1d2b53,7e2553,ff004d,ff77a8,fff1e8,008751,00e436,ab5236,ffccaa,000000'
OUT = os.path.join(ROOT, 'out', 'test')
results = []

def ok(cond, name, detail=''):
    results.append(bool(cond))
    print(f"{'PASS' if cond else 'FAIL'} {name}{(' - ' + detail) if detail else ''}", flush=True)

def run(*cmd):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, cwd=ROOT)
    return r.returncode, (r.stdout + r.stderr).replace(OUT + os.sep, '')

def py(*cmd):
    return run(sys.executable, *cmd)

def tool(*cmd):
    return py(os.path.join(ROOT, 'tools', 'pixtool.py'), *cmd)

def compare(a, b):
    _, out = tool('compare', a, b, '--shift', '1')
    vals = dict(l.split(' ', 1) for l in out.strip().splitlines())
    return float(vals['match'].rstrip('%')), float(vals['alpha_match'].rstrip('%'))

def naive_downscale(src, dst, gw, gh):
    """What people try first: sample the centre of each assumed cell."""
    w, h, rows = read_png(src)
    out = [[rows[min(h - 1, int((y + 0.5) * h / gh))][min(w - 1, int((x + 0.5) * w / gw))] for x in range(gw)] for y in range(gh)]
    write_png(dst, gw, gh, out)

def nearest_resize(rows, w, h, nw, nh):
    return [[rows[int(y * h / nh)][int(x * w / nw)] for x in range(nw)] for y in range(nh)]

def main():
    args = sys.argv[1:]
    godot = args[args.index('--godot') + 1] if '--godot' in args else None
    shot = args[args.index('--shot') + 1] if '--shot' in args else None
    shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
    p = lambda n: os.path.join(OUT, n)

    snapper = os.environ.get('SNAPPER')
    if not snapper:
        code, out = run('sh', os.path.join(ROOT, 'tools', 'build_snapper.sh'))
        snapper = out.strip().splitlines()[-1] if code == 0 else ''
        ok(code == 0 and os.path.exists(snapper), 'build bundled Pixel Snapper', snapper if code == 0 else out[-400:])
    else:
        ok(os.path.exists(snapper), 'use prebuilt Pixel Snapper', snapper)
    if not snapper or not os.path.exists(snapper):
        print('cannot continue without the snapper'); sys.exit(1)

    # 1. our own sprite is clean; the AI-looking copies are not
    py('example/make_moss_cap.py', p('truth.png'))
    code, out = tool('check', p('truth.png'), '--palette', PAL)
    ok(code == 0 and 'CLEAN' in out.splitlines()[-1], 'hand-made 32x32 moss cap is CLEAN')

    cases = [(5.6, 1), (7.3, 1), (7.3, 2), (9.1, 1), (9.1, 2)]
    for scale, seed in cases:
        tag = f'{scale}-{seed}'
        tool('fake', p('truth.png'), p(f'fake-{tag}.png'), '--scale', scale, '--seed', seed)
        code, out = tool('check', p(f'fake-{tag}.png'))
        ok(code != 0 and out.strip().endswith('NOT CLEAN'), f'fake {tag}: check flags the AI-looking input', 'NOT CLEAN')
        naive_downscale(p(f'fake-{tag}.png'), p(f'naive-{tag}.png'), 32, 32)
        code, out = tool('check', p(f'naive-{tag}.png'), '--palette', PAL)
        ok(code != 0, f'fake {tag}: plain downscale is still NOT CLEAN (soft alpha / stray colours)')
        code, out = py('tools/snap.py', snapper, p(f'fake-{tag}.png'), p(f'clean-{tag}.png'), '--grid', '32x32', '--palette', PAL)
        ok(code == 0, f'fake {tag}: snap.py ends CLEAN at 32x32', ' | '.join(out.strip().splitlines()))
        if code == 0:
            m, am = compare(p(f'clean-{tag}.png'), p('truth.png'))
            ok(m >= 98.0 and am >= 99.0, f'fake {tag}: matches the original sprite', f'match {m}% alpha {am}%')

    # 2. animation frames: one fixed pixel size, same grid, then a sheet
    frames = []
    for i in range(4):
        py('example/make_moss_cap.py', p(f'truth-f{i}.png'), '--bob', i)
        tool('fake', p(f'truth-f{i}.png'), p(f'fake-f{i}.png'), '--scale', 7.3, '--seed', 10 + i)
        frames.append(p(f'fake-f{i}.png'))
    code, out = py('tools/snap.py', snapper, *frames, '--out-dir', p('frames'), '--grid', '32x32', '--palette', PAL)
    ok(code == 0 and 'fixed --pixel-size' in out, '4 bob frames snapped with one fixed pixel size, all CLEAN', out.strip().splitlines()[0])
    worst = min(compare(os.path.join(p('frames'), f'fake-f{i}.png'), p(f'truth-f{i}.png'))[0] for i in range(4)) if code == 0 else 0
    ok(worst >= 98.0, 'every frame matches its original', f'worst match {worst}%')
    code, out = tool('sheet', p('sheet.png'), *[os.path.join(p('frames'), f'fake-f{i}.png') for i in range(4)], '--json', p('sheet.json'), '--fps', 8)
    sw, sh, _ = read_png(p('sheet.png')) if code == 0 else (0, 0, None)
    meta = json.load(open(p('sheet.json'))) if code == 0 else {}
    nframes = len(meta.get('frames', []))
    ok(code == 0 and (sw, sh) == (128, 32) and nframes == 4, 'sprite sheet 128x32 with 4-frame JSON', f'{sw}x{sh}, {nframes} frames')

    # 3. guards
    code, out = tool('fit', p('truth.png'), p('cut.png'), 20, 20)
    ok(code != 0, 'fit refuses to cut rows/columns that have art', out.strip()[-90:])
    w, h, rows = read_png(p('truth.png')); rows = [list(r) for r in rows]
    r0 = list(rows[16]); r0[16] = (r0[16][0], r0[16][1], r0[16][2], 140); rows[16] = r0
    write_png(p('soft.png'), w, h, rows)
    code, out = tool('check', p('soft.png'), '--palette', PAL)
    ok(code != 0 and 'FAIL binary_alpha' in out, 'check catches one half-transparent pixel')
    w, h, rows = read_png(p('truth.png')); rows = [list(r) for r in rows]
    rows[16][16] = (0x12, 0x34, 0x56, 255); write_png(p('offpal.png'), w, h, rows)
    code, out = tool('check', p('offpal.png'), '--palette', PAL)
    ok(code != 0 and 'FAIL off_palette' in out, 'check catches one off-palette pixel')

    # 4. Godot import
    clean = p('clean-7.3-1.png')
    tool('upscale', clean, p('preview-8x.png'), 8)
    if godot:
        code, out = py('tools/godot_import_check.py', godot, clean, os.path.join(p('frames'), 'fake-f0.png'), '--size', '32x32')
        ok(code == 0, 'Godot 4 imports the cleaned sprites lossless, nearest filter, 32x32', ' | '.join(out.strip().splitlines()))
        code, out = py('tools/godot_import_check.py', godot, p('preview-8x.png'), '--size', '32x32')
        ok(code != 0 and 'FAIL godot loads' in out, 'Godot check fails a sprite at the wrong size')
    else:
        print('SKIP godot import check (no --godot)')

    if shot:
        fw, fh, frows = read_png(p('fake-7.3-1.png'))
        left = nearest_resize(frows, fw, fh, 256, 256)
        cw, chh, crows = read_png(clean)
        right = nearest_resize(crows, cw, chh, 256, 256)
        bg = (40, 44, 52, 255)
        def over(px):
            a = px[3] / 255.0
            return tuple(int(px[i] * a + bg[i] * (1 - a)) for i in range(3)) + (255,)
        canvas = [[bg] * (256 * 2 + 48) for _ in range(256 + 32)]
        for y in range(256):
            for x in range(256):
                canvas[y + 16][x + 16] = over(left[y][x])
                canvas[y + 16][x + 256 + 32] = over(right[y][x])
        os.makedirs(os.path.dirname(os.path.abspath(shot)), exist_ok=True)
        write_png(shot, 256 * 2 + 48, 256 + 32, canvas)
        print(f'wrote {shot} (left: AI-looking input, right: cleaned 32x32 shown 8x)')

    print(f'{sum(results)}/{len(results)} passed')
    sys.exit(0 if all(results) else 1)

if __name__ == '__main__':
    main()

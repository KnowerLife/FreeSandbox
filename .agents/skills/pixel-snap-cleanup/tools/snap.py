#!/usr/bin/env python3
"""Turn AI "fake pixel" images into true pixel art at a grid you choose (GameSkill pixel-snap-cleanup, MIT).

usage:
  python3 tools/snap.py SNAPPER IN.png OUT.png --grid 32x32 [--palette HEX,HEX,...] [--colors 16]
  python3 tools/snap.py SNAPPER F1.png F2.png ... --out-dir DIR --grid 32x32 [...]   (animation frames)

SNAPPER is the binary printed by tools/build_snapper.sh.
Steps for each image:
  1. Pixel Snapper with auto-detect. If the result is not the grid size, run again with
     --pixel-size = input width / grid width (frames always use this one fixed size so they line up).
  2. pixtool finish: alpha to 0/255, colours to the palette (or the snapper's own colours).
  3. pixtool fit: drop or add empty rows/columns to reach exactly the grid. Stops if art would be cut.
  4. pixtool check: must say CLEAN.
Exit 0 only when every image ends CLEAN at the grid size.
"""
import os, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from pixtool import read_png  # noqa: E402

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr

def snap_one(snapper, src, dst, gw, gh, palette, colors, fixed_px):
    w, h, _ = read_png(src)
    tmp = tempfile.mkdtemp(prefix='snap-')
    raw = os.path.join(tmp, 'raw.png')
    px = fixed_px
    if px is None:
        code, out = run([snapper, src, raw, str(colors)])
        if code != 0:
            print(f'FAIL {src}: snapper error\n{out}'); return False
        sw, sh, _ = read_png(raw)
        if (sw, sh) == (gw, gh):
            print(f'{src}: auto-detect gave {sw}x{sh}')
        else:
            px = w / gw
            print(f'{src}: auto-detect gave {sw}x{sh}, not {gw}x{gh}; retrying with --pixel-size {px:.3f}')
    if px is not None:
        code, out = run([snapper, src, raw, str(colors), '--pixel-size', f'{px:.4f}'])
        if code != 0:
            print(f'FAIL {src}: snapper error\n{out}'); return False
    fin = os.path.join(tmp, 'fin.png')
    cmd = [sys.executable, os.path.join(HERE, 'pixtool.py'), 'finish', raw, fin]
    if palette: cmd += ['--palette', palette]
    code, out = run(cmd)
    if code: print(f'FAIL {src}: finish\n{out}'); return False
    code, out = run([sys.executable, os.path.join(HERE, 'pixtool.py'), 'fit', fin, dst, str(gw), str(gh)])
    if code: print(f'FAIL {src}: {out.strip()}'); return False
    cmd = [sys.executable, os.path.join(HERE, 'pixtool.py'), 'check', dst, '--max-colors', str(colors)]
    if palette: cmd += ['--palette', palette]
    code, out = run(cmd)
    verdict = out.strip().splitlines()[-1] if out.strip() else '?'
    print(f"{'PASS' if code == 0 else 'FAIL'} {dst}: {gw}x{gh} {verdict}")
    return code == 0

def main():
    a = sys.argv[1:]
    def opt(name, default=None):
        if name in a:
            i = a.index(name); v = a[i + 1]; del a[i:i + 2]; return v
        return default
    grid = opt('--grid'); palette = opt('--palette'); colors = int(opt('--colors', '16')); out_dir = opt('--out-dir')
    if not grid or len(a) < 2:
        print(__doc__); sys.exit(2)
    gw, gh = (int(v) for v in grid.lower().split('x'))
    snapper, files = a[0], a[1:]
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
        w, _, _ = read_png(files[0])
        px = w / gw   # one size for all frames
        print(f'{len(files)} frames: fixed --pixel-size {px:.3f}')
        ok = all([snap_one(snapper, f, os.path.join(out_dir, os.path.basename(f)), gw, gh, palette, colors, px) for f in files])
    else:
        if len(files) != 2:
            print('one input and one output, or use --out-dir for frames'); sys.exit(2)
        ok = snap_one(snapper, files[0], files[1], gw, gh, palette, colors, None)
    sys.exit(0 if ok else 1)

if __name__ == '__main__':
    main()

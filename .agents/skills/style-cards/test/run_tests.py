#!/usr/bin/env python3
"""Style cards test: the 16 cards are well formed, the checkers catch what they should, and one subject switched
between three cards (pixel-32, low-poly-flat, voxel-chunky) passes each card. PASS/FAIL lines.
usage: BLENDER=/path/to/blender python3 test/run_tests.py
"""
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
import png, card as cards, check_image  # noqa: E402

BLENDER = os.environ.get('BLENDER', 'blender')
OUT = ROOT / 'example' / 'out'
failed = 0


def check(ok, name, detail=''):
    global failed
    failed += 0 if ok else 1
    print(('PASS ' if ok else 'FAIL ') + name + (': ' + detail if detail else ''), flush=True)


def img_ok(path, card_id):
    res = check_image.check(str(path), cards.load(card_id))
    return all(o for o, _, _ in res), [n for o, n, _ in res if not o]


def mesh(path, card_id):
    r = subprocess.run([BLENDER, '-b', '--factory-startup', '--python', str(ROOT / 'tools' / 'check_mesh.py'), '--', str(path), card_id],
                       capture_output=True, text=True, timeout=120)
    lines = [l for l in r.stdout.splitlines() if l.startswith(('PASS ', 'FAIL '))]
    return r.returncode == 0 and lines and all(l.startswith('PASS') for l in lines), [l[5:].split(':')[0] for l in lines if l.startswith('FAIL')]


def build(out):
    r = subprocess.run([BLENDER, '-b', '--factory-startup', '--python', str(ROOT / 'example' / 'make_examples.py'), '--', str(out)],
                       capture_output=True, text=True, timeout=240)
    subprocess.run([sys.executable, str(ROOT / 'tools' / 'pixelize.py'), str(out / 'lighthouse-pixel-raw.png'), 'pixel-32',
                    str(out / 'lighthouse-pixel.png'), '--outline', '--preview', '8'], check=True)
    return r.returncode == 0 and 'MADE' in r.stdout


def main():
    # 1. the cards
    files = sorted((ROOT / 'cards').glob('*.json'))
    cs = [json.loads(p.read_text()) for p in files]
    check(len(cs) == 16, '16 style cards', ', '.join(c['id'] for c in cs))
    bad = [p.name for p, c in zip(files, cs) if c['id'] != p.stem or not {'name', 'kind', 'use_for', 'limits', 'prompt', 'avoid'} <= set(c)]
    check(not bad, 'every card has id = file name, name, kind, use_for, limits, prompt, avoid', ', '.join(bad))
    img = [c for c in cs if c['kind'] == 'image']; msh = [c for c in cs if c['kind'] == 'mesh']
    check(all('max_colours' in c['limits'] and 'alpha' in c['limits'] for c in img), f'{len(img)} image cards set max_colours and alpha')
    check(all('max_tris' in c['limits'] and 'max_materials' in c['limits'] for c in msh), f'{len(msh)} mesh cards set max_tris and max_materials')
    pals = [c for c in cs if 'palette' in c['limits']]
    check(all(len(c['limits']['palette']) <= c['limits']['max_colours'] for c in pals), 'palettes fit their colour limit', ', '.join(c['id'] for c in pals))
    blk = cards.block(cards.load('pixel-32'))
    check('Hard limits' in blk and '#1b1a24' in blk and 'Avoid:' in blk, 'card.py prints a paste-ready block with the limits and palette')

    # 2. one subject, three cards
    if OUT.exists(): shutil.rmtree(OUT)
    check(build(OUT), 'Blender builds the lighthouse as low-poly and voxel GLBs and renders all three', str(OUT.relative_to(ROOT)))
    ok, why = img_ok(OUT / 'lighthouse-pixel.png', 'pixel-32')
    check(ok, 'pixel version passes pixel-32 (64x64, binary alpha, card palette only)', ', '.join(why))
    ok, why = img_ok(OUT / 'lighthouse-pixel-raw.png', 'pixel-32')
    check(not ok and any('palette' in w for w in why), 'the raw render before pixelize.py fails pixel-32 (off-palette)', ', '.join(why))
    ok, why = mesh(OUT / 'lighthouse-lowpoly.glb', 'low-poly-flat')
    check(ok, 'low-poly GLB passes low-poly-flat (tris, flat shading, 6 materials, no textures)', ', '.join(why))
    ok, why = mesh(OUT / 'lighthouse-voxel.glb', 'voxel-chunky')
    check(ok, 'voxel GLB passes voxel-chunky (0.25 m grid, axis-aligned, flat)', ', '.join(why))
    ok, why = mesh(OUT / 'lighthouse-lowpoly.glb', 'voxel-chunky')
    check(not ok and set(why) >= {'every vertex on the 0.25 m grid', 'every face axis-aligned'}, 'low-poly GLB is rejected by voxel-chunky on grid and axes', ', '.join(why))
    ok, why = img_ok(OUT / 'lighthouse-lowpoly.png', 'pixel-32')
    check(not ok and any('alpha' in w for w in why), 'the smooth low-poly render is rejected by pixel-32 (soft alpha, colours)', ', '.join(why))
    ok, why = mesh(OUT / 'lighthouse-voxel.glb', 'pixel-32')
    check(not ok, 'a mesh checked against an image card is refused, not passed')

    # 3. synthetic images for the other image cards
    tmp = Path(tempfile.mkdtemp())
    try:
        B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
        w = h = 32
        dith = [((255, 255, 255, 255) if (x / w) * 16 > B[(y % 4) * 4 + x % 4] else (0, 0, 0, 255)) for y in range(h) for x in range(w)]
        png.write(tmp / 'dither.png', w, h, dith)
        check(img_ok(tmp / 'dither.png', 'one-bit-dither')[0], 'an ordered-dither gradient passes one-bit-dither')
        dith[5] = (128, 128, 128, 255); png.write(tmp / 'grey.png', w, h, dith)
        check(not img_ok(tmp / 'grey.png', 'one-bit-dither')[0], 'one grey pixel fails one-bit-dither')
        four = [png.hex_rgb(c) + (255,) for c in cards.load('pixel-4-tone')['limits']['palette']]
        tile = [four[(x // 2 + y // 2) % 4] for y in range(16) for x in range(16)]
        png.write(tmp / 'four.png', 16, 16, tile)
        check(img_ok(tmp / 'four.png', 'pixel-4-tone')[0], 'a 16x16 tile in the four shades passes pixel-4-tone')
        tile[0] = (0, 0, 0, 0); png.write(tmp / 'four-hole.png', 16, 16, tile)
        check(not img_ok(tmp / 'four-hole.png', 'pixel-4-tone')[0], 'a transparent pixel fails pixel-4-tone (must be opaque)')
        png.write(tmp / 'odd.png', 30, 30, [four[0]] * 900)
        check(not img_ok(tmp / 'odd.png', 'pixel-4-tone')[0], 'a 30x30 canvas fails the 8 px grid')
        # fixed-palette cards (1.1.0): a tile using every colour passes, one near-miss colour fails
        for cid in ('pixel-pico8-16', 'pixel-cga-4', 'pixel-dmg-green-4', 'pixel-endesga-32'):
            c = cards.load(cid); pal = [png.hex_rgb(h) + (255,) for h in c['limits']['palette']]
            n = c['limits']['canvas_multiple'] * 2
            tile = [pal[(x + y * 3) % len(pal)] for y in range(n) for x in range(n)]
            png.write(tmp / f'{cid}.png', n, n, tile)
            used = len(set(tile))
            check(img_ok(tmp / f'{cid}.png', cid)[0] and used == len(pal), f'a {n}x{n} tile using all {used} colours passes {cid}')
            r, g, b, a = tile[1]; tile[1] = (min(255, r + 9), g, b, a)
            png.write(tmp / f'{cid}-off.png', n, n, tile)
            ok2, why2 = img_ok(tmp / f'{cid}-off.png', cid)
            check(not ok2 and any('palette' in w for w in why2), f'one pixel nudged off the palette fails {cid}')
        # determinism: a second build gives the same pixel art and render
        build(tmp / 'again')
        same = all(png.read(str(OUT / f)) == png.read(str(tmp / 'again' / f)) for f in ('lighthouse-pixel.png', 'lighthouse-pixel-raw.png'))
        check(same, 'a second build gives pixel-identical pixel art')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    # contact sheet: one subject, three cards
    ims = [png.read(str(OUT / f)) for f in ('lighthouse-pixel@8x.png', 'lighthouse-lowpoly.png', 'lighthouse-voxel.png')]
    W, H = sum(i[0] for i in ims) + 40, 512
    sheet = [(250, 248, 242, 255)] * (W * H); x0 = 10
    for w, h, px in ims:
        for y in range(h):
            for x in range(w):
                p = px[y * w + x]
                if p[3]:
                    a = p[3] / 255; b = sheet[y * W + x0 + x]
                    sheet[y * W + x0 + x] = tuple(int(p[i] * a + b[i] * (1 - a)) for i in range(3)) + (255,)
        x0 += w + 10
    (ROOT / 'shots').mkdir(exist_ok=True)
    png.write(str(ROOT / 'shots' / 'style-switch.png'), W, H, sheet)
    check((ROOT / 'shots' / 'style-switch.png').stat().st_size > 10000, 'shots/style-switch.png written (pixel-32 | low-poly-flat | voxel-chunky)')
    print(f'DONE {failed} failed')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())

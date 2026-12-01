#!/usr/bin/env python3
"""Check a PNG against an image style card's hard limits. Prints PASS/FAIL lines; exit 0 when all pass, 1 otherwise.
usage: python3 tools/check_image.py art.png pixel-32 [--json]
"""
import json, sys
from collections import Counter
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import png, card as cards


def check(path, card):
    lim, res = card['limits'], []
    w, h, px = png.read(path)
    add = lambda ok, name, detail='': res.append((bool(ok), name, detail))
    if card['kind'] != 'image':
        add(False, 'card kind', f"{card['id']} is a {card['kind']} card; use check_mesh.py"); return res
    m = lim.get('canvas_multiple', 1)
    add(w % m == 0 and h % m == 0, f'canvas is a multiple of {m} px', f'{w}x{h}')
    alphas = Counter(p[3] for p in px)
    if lim.get('alpha') == 'none':
        add(set(alphas) == {255}, 'fully opaque', f'{sum(v for a, v in alphas.items() if a < 255)} see-through pixels')
    elif lim.get('alpha') == 'binary':
        soft = sum(v for a, v in alphas.items() if 0 < a < 255)
        add(soft == 0, 'alpha is 0 or 255 only (no soft edges)', f'{soft} soft-alpha pixels')
    solid = Counter(p[:3] for p in px if p[3] >= 128)
    total = sum(solid.values())
    add(total > 0, 'has visible pixels', f'{total}')
    if not total: return res
    cov, n = lim.get('coverage', 1.0), lim['max_colours']
    top = sum(c for _, c in solid.most_common(n)) / total
    if cov >= 1.0:
        add(len(solid) <= n, f'at most {n} colours', f'{len(solid)} colours')
    else:
        add(top >= cov, f'{n} colours cover at least {cov:.0%} of the art (edges may blend)', f'{top:.1%} with {len(solid)} distinct')
    if 'palette' in lim:
        pal = {png.hex_rgb(c) for c in lim['palette']}
        off = sum(c for rgb, c in solid.items() if rgb not in pal)
        add(off == 0, 'every visible pixel is a palette colour', f'{off} pixels off-palette')
    return res


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    res = check(args[0], cards.load(args[1]))
    if '--json' in sys.argv:
        print(json.dumps([{'ok': o, 'check': n, 'detail': d} for o, n, d in res]))
    else:
        for o, n, d in res: print(('PASS ' if o else 'FAIL ') + n + (': ' + d if d else ''))
    sys.exit(0 if all(o for o, _, _ in res) else 1)

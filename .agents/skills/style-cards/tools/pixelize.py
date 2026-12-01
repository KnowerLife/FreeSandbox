#!/usr/bin/env python3
"""Lock a small render to a card: snap every pixel to the card palette (or to the N most used colours),
make alpha binary, and write an optional nearest-neighbour preview. Stdlib only.
usage: python3 tools/pixelize.py render.png pixel-32 out.png [--outline] [--preview 8]
"""
import sys
from collections import Counter
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import png, card as cards


def nearest(c, pal):
    return min(pal, key=lambda p: (p[0] - c[0]) ** 2 * 3 + (p[1] - c[1]) ** 2 * 4 + (p[2] - c[2]) ** 2 * 2)


def lock(src, card, out, preview=0, outline=False):
    w, h, px = png.read(src); lim = card['limits']
    if 'palette' in lim:
        pal = [png.hex_rgb(c) for c in lim['palette']]
    else:
        pal = [c for c, _ in Counter(p[:3] for p in px if p[3] >= 128).most_common(lim['max_colours'])]
    keep_alpha = lim.get('alpha') != 'none'
    bg = pal[0]
    res = []
    for p in px:
        if p[3] < 128: res.append((0, 0, 0, 0) if keep_alpha else bg + (255,))
        else: res.append(nearest(p[:3], pal) + (255,))
    if outline and keep_alpha:      # a 1 px outline in the darkest palette colour around the silhouette
        dark = min(pal, key=sum) + (255,)
        solid = [p[3] == 255 for p in res]
        for y in range(h):
            for x in range(w):
                if solid[y * w + x]: continue
                if any(0 <= x + dx < w and 0 <= y + dy < h and solid[(y + dy) * w + x + dx] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    res[y * w + x] = dark
    png.write(out, w, h, res)
    if preview:
        k = preview; big = [res[(y // k) * w + x // k] for y in range(h * k) for x in range(w * k)]
        png.write(str(Path(out).with_suffix('')) + f'@{k}x.png', w * k, h * k, big)


if __name__ == '__main__':
    a = sys.argv; k = int(a[a.index('--preview') + 1]) if '--preview' in a else 0
    lock(a[1], cards.load(a[2]), a[3], k, '--outline' in a)

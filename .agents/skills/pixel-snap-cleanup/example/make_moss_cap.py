#!/usr/bin/env python3
"""Draw our own 32x32 'moss cap' toadstool prop (green cap, pink lichen spots, no face) (GameSkill original, not from any game) with a fixed
10-colour palette. usage: python3 example/make_moss_cap.py OUT.png [--bob N]  (N = squash/bob frame 0-3)"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools"))
from pixtool import write_png
PAL = {'.': None, 'o': (29, 43, 83), 'r': (126, 37, 83), 'R': (255, 0, 77), 'p': (255, 119, 168),
       'w': (255, 241, 232), 'g': (0, 135, 81), 'G': (0, 228, 54), 'b': (171, 82, 54), 'y': (255, 204, 170), 'k': (0, 0, 0)}
PALETTE_HEX = '1d2b53,7e2553,ff004d,ff77a8,fff1e8,008751,00e436,ab5236,ffccaa,000000'

def sprite(bob=0):
    W = H = 32; px = [['.'] * W for _ in range(H)]
    lift = (0, 1, 2, 1)[bob % 4]   # the cap and stem rise and fall; the grass stays

    for y in range(H):
        for x in range(W):
            cx, cy = x - 15.5, y - 12.0 + lift
            if (cx / 13.0) ** 2 + (cy / 9.0) ** 2 <= 1.0 and y <= 15 - lift: px[y][x] = 'g' if y > 6 - lift else 'G'
            if 10 <= x <= 21 and 15 - lift <= y <= 27 and px[y][x] == '.': px[y][x] = 'y' if x in (10, 11) else 'w'
            if 6 <= x <= 25 and 26 <= y <= 27 and (px[y][x] == '.' or y == 27): px[y][x] = 'b'
            if 4 <= x <= 27 and 28 <= y <= 29: px[y][x] = 'b' if (x + y) % 3 else 'r'
    for (sx, sy, r) in [(9, 9 - lift, 2), (17, 6 - lift, 2), (23, 10 - lift, 1.5), (13, 13 - lift, 1.2)]:
        for y in range(H):
            for x in range(W):
                if px[y][x] in 'gG' and (x - sx) ** 2 + (y - sy) ** 2 <= r * r: px[y][x] = 'p'
    for (fx, fy) in [(7, 25), (24, 25), (23, 24)]:   # tiny moss sprouts at the foot
        px[fy][fx] = 'G'
    out = [row[:] for row in px]  # 1-pixel dark outline
    for y in range(H):
        for x in range(W):
            if px[y][x] == '.' and any(0 <= y + dy < H and 0 <= x + dx < W and px[y + dy][x + dx] != '.' for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out[y][x] = 'o'
    return [[(PAL[c] + (255,)) if PAL[c] else (0, 0, 0, 0) for c in row] for row in out]
if __name__ == '__main__':
    args = sys.argv[1:]
    bob = int(args[args.index('--bob') + 1]) if '--bob' in args else 0
    out = next((a for a in args if a.endswith('.png')), 'moss-cap.png')
    write_png(out, 32, 32, sprite(bob))
    print(f'Wrote {out} (32x32, bob frame {bob})')

#!/usr/bin/env python3
"""Render our test clip: Kettlebot, an original little kettle-shaped robot walking in place on a green screen,
like an image-to-video result (GameSkill video-to-sprite-sheet example, MIT). Pure Python + ffmpeg.

python3 example/make_clip.py OUT.mp4 [--fps 24] [--seconds 3] [--noise 6]
The walk cycle is 12 frames at 24 fps (0.5 s), so a perfect loop is 6 frames at 12 fps. H.264 at CRF 28 adds
the block noise and soft edges a generated clip has; a slow 2 px drift and grain make the background imperfect."""
import math, random, subprocess, sys

args = sys.argv[1:]
out = args[0]
def opt(n, d): return type(d)(args[args.index(n) + 1]) if n in args else d
FPS, SECS, NOISE = opt('--fps', 24), opt('--seconds', 3.0), opt('--noise', 6)
W, H = 320, 320
GREEN = (52, 190, 70)
BODY, DARK, LIGHT, EYE, CHEEK = (196, 92, 60), (60, 40, 50), (240, 170, 120), (250, 240, 220), (230, 120, 140)
rng = random.Random(7)


def frame(t):
    img = bytearray(W * H * 3)
    drift = 2 * math.sin(t * 0.7)
    for y in range(H):
        g = GREEN[1] - int(y * 0.06)           # a soft gradient, like a lit screen
        row = bytes((GREEN[0], g, GREEN[2])) * W
        img[y * W * 3:(y + 1) * W * 3] = row
    phase = (t * FPS % 12) / 12 * 2 * math.pi  # 12-frame walk cycle
    cx, base = W / 2 + drift, 270
    bob = abs(math.sin(phase)) * 6
    def disc(x0, y0, r, col, sx=1.0):
        for y in range(max(0, int(y0 - r)), min(H, int(y0 + r) + 1)):
            for x in range(max(0, int(x0 - r * sx)), min(W, int(x0 + r * sx) + 1)):
                if ((x - x0) / sx) ** 2 + (y - y0) ** 2 <= r * r:
                    i = (y * W + x) * 3; img[i:i + 3] = bytes(col)
    def rect(x0, y0, x1, y1, col):
        for y in range(max(0, int(y0)), min(H, int(y1))):
            for x in range(max(0, int(x0)), min(W, int(x1))):
                i = (y * W + x) * 3; img[i:i + 3] = bytes(col)
    for side, ph in ((-1, phase), (1, phase + math.pi)):            # legs swing opposite
        fx = cx + side * 18 + 16 * math.sin(ph)
        lift = max(0.0, math.sin(ph + math.pi / 2)) * 10
        rect(cx + side * 18 - 5, base - 60 - bob, cx + side * 18 + 5, base - 20 - lift, DARK)
        rect(fx - 14, base - 22 - lift, fx + 14, base - 10 - lift, DARK)
    by = base - 100 - bob
    disc(cx, by, 62, DARK, 1.15); disc(cx, by, 56, BODY, 1.15)        # kettle body with outline
    rect(cx - 40, by - 70, cx + 40, by - 58, DARK); disc(cx, by - 74, 10, DARK)   # lid and knob
    for k in range(12):                                               # spout
        disc(cx + 66 + k * 2.2, by - 4 - k * 2.0, 9 - k * 0.3, DARK)
    disc(cx - 20, by - 18, 18, LIGHT, 1.0)                            # highlight
    disc(cx - 18, by + 4, 9, EYE); disc(cx + 18, by + 4, 9, EYE)
    disc(cx - 16, by + 6, 4, DARK); disc(cx + 20, by + 6, 4, DARK)
    disc(cx - 34, by + 22, 6, CHEEK); disc(cx + 34, by + 22, 6, CHEEK)
    for _ in range(NOISE * 400):                                      # sensor grain
        i = rng.randrange(W * H) * 3
        for c in range(3):
            img[i + c] = max(0, min(255, img[i + c] + rng.randint(-NOISE * 3, NOISE * 3)))
    return img


n = int(FPS * SECS)
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                      '-c:v', 'libx264', '-crf', '28', '-pix_fmt', 'yuv420p', out], stdin=subprocess.PIPE)
for k in range(n):
    p.stdin.write(frame(k / FPS))
p.stdin.close()
sys.exit(p.wait())

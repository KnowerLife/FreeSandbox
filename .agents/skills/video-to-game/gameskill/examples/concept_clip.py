#!/usr/bin/env python3
"""Our stand-in for step 1 of the skill: a 12-second concept clip for an original game, "Lantern Glide",
rendered in code instead of by a video model (no existing game, character or level in it).

A paper lantern glides over a night valley, seen from behind and a little above. It slowly sinks; when it
drifts over a glowing warm-air vent it is lifted, with a burst of sparks at 6 s (the key moment).
usage: python3 concept_clip.py clip.mp4      (needs numpy, Pillow and ffmpeg)"""
import math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H, FPS, SECONDS = 640, 360, 24, 12
FOV = math.radians(50)
F = (H / 2) / math.tan(FOV / 2)
SKY_TOP, SKY_LOW = np.array([24, 26, 52]), np.array([86, 64, 96])
GROUND_NEAR, GROUND_FAR = np.array([22, 34, 40]), np.array([62, 54, 80])
HILL = [(46, 44, 74), (34, 36, 60)]
VENT, LANTERN, CAP, MOTE = (255, 150, 60), (255, 182, 88), (58, 40, 42), (255, 232, 170)
SPEED = 9.0
VENTS = [(-2.5, -24.0), (3.0, -54.0), (-1.0, -81.0), (2.0, -104.0)]   # x, z on the ground


KEYS = [(0.0, 0.0)] + [(-vz / SPEED, vx) for vx, vz in VENTS] + [(13.0, 0.0)]


def steer(t):
    """The lantern drifts from vent to vent (eased between key points)."""
    for (t0, x0), (t1, x1) in zip(KEYS, KEYS[1:]):
        if t <= t1:
            u = (t - t0) / (t1 - t0)
            return x0 + (x1 - x0) * (0.5 - 0.5 * math.cos(math.pi * u))
    return KEYS[-1][1]


def lantern_path(t):
    """x, altitude, z of the lantern at time t: sinking, lifted when it crosses a vent."""
    alt, s, dt = 5.0, 0.0, 1 / 96
    while s < t:
        lift = any(math.hypot(steer(s) - vx, -SPEED * s - vz) < 3.0 for vx, vz in VENTS)
        alt += (5.0 if lift else -1.0) * dt
        s += dt
    return steer(t), alt, -SPEED * t


def project(p, cam):
    """World point -> screen (camera looks along -z, slightly down)."""
    dx, dy, dz = p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]
    pitch = math.radians(14)
    y2 = dy * math.cos(pitch) - dz * math.sin(pitch)
    z2 = dy * math.sin(pitch) + dz * math.cos(pitch)
    if z2 > -0.1:
        return None
    return W / 2 + F * dx / -z2, H / 2 - F * y2 / -z2, -z2


def frame(t):
    lx, la, lz = lantern_path(t)
    cam = (lx * 0.6, la + 4.0, lz + 9.0)
    horizon = H / 2 - F * math.tan(math.radians(14))
    yy = np.arange(H)[:, None]
    sky = SKY_TOP + (SKY_LOW - SKY_TOP) * np.clip(yy / max(horizon, 1), 0, 1)[..., None]
    g = np.clip((yy - horizon) / (H - horizon), 0, 1)[..., None] ** 0.6
    ground = GROUND_FAR + (GROUND_NEAR - GROUND_FAR) * g
    img = np.where((yy < horizon)[..., None], sky, ground).repeat(W, axis=1).astype(np.uint8)
    im = Image.fromarray(img, "RGB")
    d = ImageDraw.Draw(im)
    # two hill ranges, sliding a little with the camera
    for k, col in enumerate(HILL):
        pts = [(0, horizon + 2)]
        for x in range(0, W + 20, 20):
            u = (x + cam[0] * (6 + 6 * k)) / W
            pts.append((x, horizon - 18 - 22 * k * 0.6 - 26 * (0.5 + 0.5 * math.sin(u * 7.1 + k * 2.3)) * (1 - 0.3 * k)))
        pts.append((W, horizon + 2))
        d.polygon(pts, fill=col)
    glow = Image.new("RGB", (W, H))
    gd = ImageDraw.Draw(glow)
    for vx, vz in VENTS:
        c = project((vx, 0, vz), cam)
        if not c:
            continue
        sx, sy, depth = c
        r = F * 2.4 / depth
        fade = max(0.25, min(1.0, 30 / depth))
        col = tuple(int(v * fade) for v in VENT)
        d.ellipse([sx - r, sy - r * 0.32, sx + r, sy + r * 0.32], fill=col)
        top = project((vx, 9, vz), cam)
        if top:
            gd.polygon([(sx - r * 0.8, sy), (sx + r * 0.8, sy), (top[0] + r * 0.4, top[1]), (top[0] - r * 0.4, top[1])],
                       fill=tuple(int(v * 0.35 * fade) for v in VENT))
        gd.ellipse([sx - r * 1.3, sy - r * 0.5, sx + r * 1.3, sy + r * 0.5], fill=col)
    # floating motes of light ahead
    for i in range(26):
        mz = -6.0 * i - 10
        mx = 5.5 * math.sin(i * 2.17)
        my = 3 + 3 * (0.5 + 0.5 * math.sin(i * 1.3 + t * 0.8))
        c = project((mx, my, mz), cam)
        if c and c[2] > 1:
            s = max(1.0, F * 0.12 / c[2])
            gd.ellipse([c[0] - s, c[1] - s, c[0] + s, c[1] + s], fill=MOTE)
    # the lantern
    c = project((lx, la, lz), cam)
    sx, sy, depth = c
    s = F * 0.9 / depth
    d.rounded_rectangle([sx - s * 0.55, sy - s * 0.75, sx + s * 0.55, sy + s * 0.75], radius=s * 0.45, fill=LANTERN)
    d.rectangle([sx - s * 0.32, sy - s * 0.95, sx + s * 0.32, sy - s * 0.72], fill=CAP)
    d.rectangle([sx - s * 0.32, sy + s * 0.72, sx + s * 0.32, sy + s * 0.88], fill=CAP)
    gd.ellipse([sx - s * 1.6, sy - s * 1.6, sx + s * 1.6, sy + s * 1.6], fill=(120, 66, 26))
    # the key moment: a burst of sparks as the lantern is lifted at 6 s
    if 5.7 < t < 7.2:
        k = (t - 5.7) / 1.5
        for i in range(18):
            a = i * 0.35 + 0.4
            rr = s * (1.2 + 3.2 * k)
            px, py = sx + math.cos(a * 2.1) * rr, sy + s * 1.2 - math.sin(a) * rr * 0.4 + 30 * k
            d.ellipse([px - 2.5, py - 2.5, px + 2.5, py + 2.5], fill=(255, 214, 130))
    glow = glow.filter(ImageFilter.GaussianBlur(7))
    im = Image.fromarray(np.clip(np.asarray(im, np.int16) + np.asarray(glow, np.int16), 0, 255).astype(np.uint8))
    return im


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "clip.mp4"
    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                           "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", out],
                          stdin=subprocess.PIPE)
    for n in range(FPS * SECONDS):
        ff.stdin.write(frame(n / FPS).tobytes())
    ff.stdin.close()
    sys.exit(ff.wait())


if __name__ == "__main__":
    main()

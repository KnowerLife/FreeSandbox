"""Draws an original made-up creature (the "pebble walker": an orange egg on two legs) walking in place on
#00ff00 with a known cycle, and encodes it with ffmpeg. Test input for run_video_hands_on.py; no video model."""
import argparse, json, math, os, shutil, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageDraw

def capsule(draw, x0, y0, x1, y1, w, color):
    r = w / 2.0
    draw.line([(x0, y0), (x1, y1)], fill=color, width=int(round(w)))
    draw.ellipse([x0 - r, y0 - r, x0 + r, y0 + r], fill=color)
    draw.ellipse([x1 - r, y1 - r, x1 + r, y1 + r], fill=color)

def render_frame(size, view, t, period, phase, touch_edge):
    S = size * 2
    img = Image.new("RGB", (S, S), (0, 255, 0))
    d = ImageDraw.Draw(img)
    body_col = (232, 135, 58)
    far_col = (168, 90, 32)
    outline = (58, 36, 20)
    ground = 0.86 * S
    stride = 0.11 * S
    lift = 0.05 * S
    legw = 14 * 2
    p0 = 2 * math.pi * (t / period + phase)
    p1 = p0 + math.pi

    if view == "side":
        cx = 0.5 * S
        if touch_edge:
            cx = 0.83 * S  # body clear of the edge; only the forward foot crosses it, mid-stride
        body_w = 0.30 * S
        body_h = 0.34 * S
        bob = 3 * 2 * abs(math.cos(p0))
        by = 0.55 * S + bob
        hip_y = by + body_h * 0.30
        hip_x = cx
        legs = [(hip_x - 0.02 * S, p0, far_col), (hip_x + 0.02 * S, p1, body_col)]
        for hx, p, col in legs:
            fx = hx + stride * math.cos(p)
            fy = ground - lift * max(0.0, math.sin(p))
            capsule(d, hx, hip_y, fx, fy, legw, col)
            d.ellipse([fx - 0.045 * S, fy - 0.02 * S, fx + 0.045 * S, fy + 0.02 * S], fill=col)
        # tail
        d.polygon([(cx - body_w * 0.45, by - body_h * 0.05),
                   (cx - body_w * 0.62, by - body_h * 0.18),
                   (cx - body_w * 0.42, by + body_h * 0.10)], fill=body_col)
        # body
        d.ellipse([cx - body_w / 2, by - body_h / 2, cx + body_w / 2, by + body_h / 2],
                  fill=body_col, outline=outline, width=6)
        # eyes
        ex = cx + body_w * 0.18
        ey = by - body_h * 0.12
        er = 0.025 * S
        for dx in (0, 0.05 * S):  # both eyes inside the body outline
            d.ellipse([ex + dx - er, ey - er, ex + dx + er, ey + er], fill=outline)
    else:
        cx = 0.5 * S
        if touch_edge:
            cx = 0.92 * S
        body_w = 0.34 * S
        body_h = 0.36 * S
        sway = 2 * 2 * math.sin(p0)
        bx = cx + sway
        by = 0.55 * S
        hip_y = by + body_h * 0.30
        hip_sep = 0.07 * S
        legs = [(bx - hip_sep, p0, body_col), (bx + hip_sep, p1, far_col)]
        for hx, p, col in legs:
            fy = ground - lift * max(0.0, math.sin(p))
            capsule(d, hx, hip_y, hx, fy, legw, col)
            d.ellipse([hx - 0.045 * S, fy - 0.02 * S, hx + 0.045 * S, fy + 0.02 * S], fill=col)
        d.ellipse([bx - body_w / 2, by - body_h / 2, bx + body_w / 2, by + body_h / 2],
                  fill=body_col, outline=outline, width=6)
        ex = bx
        ey = by - body_h * 0.12
        er = 0.035 * S
        for dx in (-0.07 * S, 0.07 * S):
            d.ellipse([ex + dx - er, ey - er, ex + dx + er, ey + er], fill=outline)

    return img.resize((size, size), Image.LANCZOS)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--view", choices=["side", "front"], default="side")
    ap.add_argument("--period", type=float, default=16)
    ap.add_argument("--frames", type=int, default=64)
    ap.add_argument("--phase", type=float, default=0.0)
    ap.add_argument("--size", type=int, default=384)
    ap.add_argument("--fps", type=int, default=24)
    ap.add_argument("--touch-edge", action="store_true")
    a = ap.parse_args()

    tmp = tempfile.mkdtemp(prefix="walkclip_")
    try:
        for i in range(a.frames):
            fr = render_frame(a.size, a.view, i, a.period, a.phase, a.touch_edge)
            fr.save(os.path.join(tmp, "frame_%04d.png" % i))
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(a.fps),
               "-i", os.path.join(tmp, "frame_%04d.png"),
               "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "10",
               "-preset", "medium", a.out]
        subprocess.run(cmd, check=True)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    print(json.dumps({"out": a.out, "view": a.view, "period": a.period,
                      "frames": a.frames, "fps": a.fps, "size": a.size}))

if __name__ == "__main__":
    main()

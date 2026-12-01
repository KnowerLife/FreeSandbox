#!/usr/bin/env python3
"""vid2sheet.py - AI video clip to game sprite sheet (GameSkill video-to-sprite-sheet, MIT)"""
import argparse, json, os, struct, subprocess, sys, zlib
from collections import Counter

def fail(msg, code=2):
    print("FAIL " + msg)
    sys.exit(code)

def run(cmd, **kw):
    try:
        return subprocess.run(cmd, check=True, **kw)
    except FileNotFoundError:
        fail("missing tool: " + cmd[0])
    except subprocess.CalledProcessError as e:
        fail("command failed: %s" % " ".join(cmd))

def probe(ffprobe, path):
    r = run([ffprobe, "-v", "error", "-show_streams", "-of", "json", path],
            stdout=subprocess.PIPE)
    data = json.loads(r.stdout.decode("utf-8", "replace"))
    for s in data.get("streams", []):
        if s.get("codec_type") == "video":
            w = int(s.get("width", 0)); h = int(s.get("height", 0))
            if w <= 0 or h <= 0:
                fail("no video stream")
            fr = s.get("avg_frame_rate", "0/1")
            try:
                a, b = fr.split("/"); fps = float(a) / float(b) if float(b) else 0.0
            except Exception:
                fps = 0.0
            dur = float(s.get("duration", 0) or 0)
            return w, h, fps, dur
    fail("no video stream")

def work_size(w, h, work):
    wh = max(2, int(round(work * w / h)))
    if wh % 2: wh += 1
    return wh, work

def read_raw(ffmpeg, path, vf, pix, w, h, extra=None):
    cmd = [ffmpeg, "-v", "error", "-i", path]
    if extra: cmd += extra
    cmd += ["-vf", vf, "-f", "rawvideo", "-pix_fmt", pix, "-"]
    r = run(cmd, stdout=subprocess.PIPE)
    return r.stdout

def median(vals):
    s = sorted(vals); n = len(s)
    return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) // 2

def auto_key(ffmpeg, path, w, h):
    data = read_raw(ffmpeg, path, "scale=%d:%d" % (w, h), "rgb24", w, h,
                    ["-vframes", "1"])
    if len(data) < w * h * 3:
        fail("could not read first frame")
    rs, gs, bs = [], [], []
    for cy in (0, h - 8):
        for cx in (0, w - 8):
            for y in range(cy, cy + 8):
                base = (y * w + cx) * 3
                for x in range(8):
                    o = base + x * 3
                    rs.append(data[o]); gs.append(data[o + 1]); bs.append(data[o + 2])
    return (median(rs), median(gs), median(bs))

def despill_and_alpha(frames, w, h, key, alpha_thr):
    kr, kg, kb = key
    green = kg > kr and kg > kb
    blue = kb > kr and kb > kg
    red = kr > kg and kr > kb
    thr = int(255 * alpha_thr)
    for buf in frames:
        for i in range(0, len(buf), 4):
            a = buf[i + 3]
            if a == 0:
                continue
            r = buf[i]; g = buf[i + 1]; b = buf[i + 2]
            if green:
                m = r if r > b else b
                if g > m: g = m
            elif blue:
                m = r if r > g else g
                if b > m: b = m
            elif red:
                m = g if g > b else b
                if r > m: r = m
            buf[i] = r; buf[i + 1] = g; buf[i + 2] = b
            buf[i + 3] = 255 if a >= thr else 0

def signature(buf, w, h):
    # 32x32 alpha + luma
    sig = [0.0] * (32 * 32 * 2)
    sx = w / 32.0; sy = h / 32.0
    for gy in range(32):
        y0 = int(gy * sy); y1 = max(y0 + 1, int((gy + 1) * sy))
        for gx in range(32):
            x0 = int(gx * sx); x1 = max(x0 + 1, int((gx + 1) * sx))
            sa = 0; sl = 0; n = 0
            for y in range(y0, min(y1, h)):
                base = y * w
                for x in range(x0, min(x1, w)):
                    o = (base + x) * 4
                    a = buf[o + 3]
                    sa += a
                    if a:
                        sl += (buf[o] * 299 + buf[o + 1] * 587 + buf[o + 2] * 114) // 1000
                    n += 1
            idx = (gy * 32 + gx) * 2
            sig[idx] = sa / (n * 255.0) if n else 0.0
            sig[idx + 1] = sl / (n * 255.0) if n else 0.0
    return sig

def sig_dist(a, b):
    s = 0.0
    for i in range(len(a)):
        d = a[i] - b[i]
        s += d if d >= 0 else -d
    return s / len(a)

def find_loop(frames, w, h, minf, maxf):
    n = len(frames)
    sigs = [signature(f, w, h) for f in frames]
    best = None; best_d = None
    for i in range(n):
        for j in range(i + minf, min(i + maxf, n - 1) + 1):
            if j >= n: break
            d = sig_dist(sigs[i], sigs[j])
            if best_d is None or d < best_d - 1e-12 or (abs(d - best_d) < 1e-12 and (j - i) > (best[1] - best[0])):
                best_d = d; best = (i, j)
    if best is None:                       # too few frames to search: keep them all, report the real seam
        print("WARN only %d frames: too short to search for a loop of %d+ frames; using all of them" % (n, minf))
        return 0, n, sig_dist(sigs[-1], sigs[0]) if n > 1 else 0.0
    return best[0], best[1], best_d

def union_box(frames, w, h):
    x0, y0, x1, y1 = w, h, -1, -1
    for buf in frames:
        for y in range(h):
            base = y * w
            for x in range(w):
                if buf[(base + x) * 4 + 3]:
                    if x < x0: x0 = x
                    if x > x1: x1 = x
                    if y < y0: y0 = y
                    if y > y1: y1 = y
    if x1 < 0:
        return None
    return x0, y0, x1 + 1, y1 + 1

def centroid_x(buf, w, h):
    s = 0; n = 0
    for y in range(h):
        base = y * w
        for x in range(w):
            if buf[(base + x) * 4 + 3]:
                s += x; n += 1
    return s / n if n else 0.0

def downscale_cell(buf, w, h, box, cell, alpha_thr):
    bx0, by0, bx1, by1 = box
    bw = bx1 - bx0; bh = by1 - by0
    scale = min(cell / bw, cell / bh)
    dw = max(1, int(round(bw * scale))); dh = max(1, int(round(bh * scale)))
    if dw > cell: dw = cell
    if dh > cell: dh = cell
    ox = (cell - dw) // 2
    oy = cell - dh
    out = bytearray(cell * cell * 4)
    thr = int(255 * alpha_thr)
    for dy in range(dh):
        sy0 = by0 + int(dy * bh / dh); sy1 = by0 + max(sy0 - by0 + 1, int((dy + 1) * bh / dh))
        if sy1 > by1: sy1 = by1
        for dx in range(dw):
            sx0 = bx0 + int(dx * bw / dw); sx1 = bx0 + max(sx0 - bx0 + 1, int((dx + 1) * bw / dw))
            if sx1 > bx1: sx1 = bx1
            sr = sg = sb = sa = 0; n = 0
            for y in range(sy0, sy1):
                base = y * w
                for x in range(sx0, sx1):
                    o = (base + x) * 4
                    a = buf[o + 3]
                    if a:
                        sr += buf[o] * a; sg += buf[o + 1] * a; sb += buf[o + 2] * a
                        sa += a
                    n += 1
            if n == 0 or sa == 0:
                continue
            avg_a = sa // n
            if avg_a < thr:
                continue
            r = sr // sa; g = sg // sa; b = sb // sa
            o = ((oy + dy) * cell + (ox + dx)) * 4
            out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255
    return out

def median_cut(pixels, n):
    boxes = [pixels]
    while len(boxes) < n:
        # pick box with largest range
        best = -1; best_range = -1; best_ch = 0
        for bi, box in enumerate(boxes):
            if len(box) < 2: continue
            for ch in range(3):
                vals = [p[ch] for p in box]
                rng = max(vals) - min(vals)
                if rng > best_range:
                    best_range = rng; best = bi; best_ch = ch
        if best < 0: break
        box = boxes.pop(best)
        box.sort(key=lambda p: p[best_ch])
        mid = len(box) // 2
        boxes.append(box[:mid]); boxes.append(box[mid:])
    pal = []
    for box in boxes:
        if not box: continue
        r = sum(p[0] for p in box) // len(box)
        g = sum(p[1] for p in box) // len(box)
        b = sum(p[2] for p in box) // len(box)
        pal.append((r, g, b))
    return pal

def map_palette(cells, pal):
    used = set()
    for buf in cells:
        for i in range(0, len(buf), 4):
            if not buf[i + 3]: continue
            r = buf[i]; g = buf[i + 1]; b = buf[i + 2]
            best = 0; bd = None
            for pi, (pr, pg, pb) in enumerate(pal):
                d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2
                if bd is None or d < bd:
                    bd = d; best = pi
            pr, pg, pb = pal[best]
            buf[i] = pr; buf[i + 1] = pg; buf[i + 2] = pb
            used.add(best)
    return len(used)

def write_png(path, w, h, rgba):
    def chunk(t, d):
        c = t + d
        return struct.pack(">I", len(d)) + c + struct.pack(">I", zlib.crc32(c) & 0xffffffff)
    raw = bytearray()
    stride = w * 4
    for y in range(h):
        raw.append(0)
        raw += rgba[y * stride:(y + 1) * stride]
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)

def write_tres(path, name, cell, fps, nframes, res_dir="res://"):
    lines = []
    lines.append('[gd_resource type="SpriteFrames" load_steps=%d format=3]' % (nframes + 2))
    lines.append('')
    lines.append('[ext_resource type="Texture2D" path="%s%s.png" id="1_tex"]' % (res_dir if res_dir.endswith("/") else res_dir + "/", name))
    lines.append('')
    for i in range(nframes):
        lines.append('[sub_resource type="AtlasTexture" id="atlas_%d"]' % i)
        lines.append('atlas = ExtResource("1_tex")')
        lines.append('region = Rect2(%d, 0, %d, %d)' % (i * cell, cell, cell))
        lines.append('')
    frames = ", ".join('{"duration": 1.0, "texture": SubResource("atlas_%d")}' % i for i in range(nframes))
    lines.append('[resource]')
    lines.append('resource_name = "%s"' % name)
    lines.append('animations = [{"frames": [%s], "loop": true, "name": &"%s", "speed": %s}]' % (frames, name, fps))
    with open(path, "w") as f:
        f.write("\n".join(lines) + "\n")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip")
    ap.add_argument("--out", required=True)
    ap.add_argument("--name", default=None)
    ap.add_argument("--fps", type=float, default=12)
    ap.add_argument("--cell", type=int, default=64)
    ap.add_argument("--key", default="auto")
    ap.add_argument("--sim", type=float, default=0.18)
    ap.add_argument("--blend", type=float, default=0.04)
    ap.add_argument("--loop", default="auto")
    ap.add_argument("--min-frames", type=int, default=6)
    ap.add_argument("--max-frames", type=int, default=24)
    ap.add_argument("--colors", type=int, default=0)
    ap.add_argument("--palette", default=None)
    ap.add_argument("--alpha", type=float, default=0.5)
    ap.add_argument("--work", type=int, default=256)
    ap.add_argument("--ffmpeg", default="ffmpeg")
    ap.add_argument("--res-dir", default="res://", help="Godot folder the PNG will live in, e.g. res://sprites/")
    ap.add_argument("--max-seam", type=float, default=0.05, help="warn when the loop seam is above this")
    args = ap.parse_args()

    ffmpeg = args.ffmpeg
    ffprobe = os.path.join(os.path.dirname(ffmpeg), "ffprobe") if os.path.dirname(ffmpeg) else "ffprobe"
    if not os.path.exists(ffprobe) and os.path.dirname(ffmpeg):
        ffprobe = "ffprobe"

    if not os.path.isfile(args.clip):
        fail("clip not found: " + args.clip)

    w0, h0, src_fps, dur = probe(ffprobe, args.clip)
    w, h = work_size(w0, h0, args.work)

    if args.key == "auto":
        key = auto_key(ffmpeg, args.clip, w, h)
    else:
        k = args.key.lstrip("#")
        if len(k) != 6:
            fail("bad --key")
        key = (int(k[0:2], 16), int(k[2:4], 16), int(k[4:6], 16))
    key_hex = "#%02x%02x%02x" % key
    print("key " + key_hex)

    vf = "fps=%s,scale=%d:%d,colorkey=0x%02X%02X%02X:%s:%s,format=rgba" % (
        args.fps, w, h, key[0], key[1], key[2], args.sim, args.blend)
    raw = read_raw(ffmpeg, args.clip, vf, "rgba", w, h)
    fsize = w * h * 4
    n = len(raw) // fsize
    if n == 0:
        fail("no frames extracted")
    frames = [bytearray(raw[i * fsize:(i + 1) * fsize]) for i in range(n)]

    despill_and_alpha(frames, w, h, key, args.alpha)

    if args.loop == "all":
        li, lj, seam = 0, n, 0.0
    elif args.loop == "auto":
        li, lj, seam = find_loop(frames, w, h, args.min_frames, args.max_frames)
    else:
        a, b = args.loop.split(":")
        li, lj = int(a), int(b)
        seam = 0.0
    if lj > n: lj = n
    if li >= lj:
        fail("empty loop range")
    print("loop %d:%d seam %.4f" % (li, lj, seam))
    if seam > args.max_seam:
        print("WARN loop seam %.4f is above %.4f: the cycle will pop; try a longer --max-frames or regenerate the clip as a loop" % (seam, args.max_seam))

    sel = frames[li:lj]
    box = union_box(sel, w, h)
    if box is None:
        fail("no opaque pixels after keying (wrong --key or --sim?)", 1)

    cxs = [centroid_x(f, w, h) for f in sel]
    mean_cx = sum(cxs) / len(cxs)
    jitter = max(abs(c - mean_cx) for c in cxs)

    cells = [downscale_cell(f, w, h, box, args.cell, args.alpha) for f in sel]

    pal = None
    if args.palette:
        pal = []
        import re
        with open(args.palette) as f:
            for line in f:                       # "#rrggbb" or "rrggbb" per line; anything else is a comment
                m = re.match(r"\s*#?([0-9a-fA-F]{6})\b", line)
                if m:
                    c = m.group(1)
                    pal.append((int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)))
        if not pal:
            fail("empty palette")
    elif args.colors > 0:
        allpx = []
        for buf in cells:
            for i in range(0, len(buf), 4):
                if buf[i + 3]:
                    allpx.append((buf[i], buf[i + 1], buf[i + 2]))
        if allpx:
            pal = median_cut(allpx, args.colors)

    if pal:
        used = map_palette(cells, pal)
    else:
        used = 0
        seen = set()
        for buf in cells:
            for i in range(0, len(buf), 4):
                if buf[i + 3]:
                    seen.add((buf[i], buf[i + 1], buf[i + 2]))
        used = len(seen)
    print("colours %d" % used)

    os.makedirs(args.out, exist_ok=True)
    name = args.name or os.path.splitext(os.path.basename(args.clip))[0]
    cell = args.cell
    nf = len(cells)
    sheet_w = cell * nf
    sheet = bytearray(sheet_w * cell * 4)
    for i, buf in enumerate(cells):
        for y in range(cell):
            src = y * cell * 4
            dst = (y * sheet_w + i * cell) * 4
            sheet[dst:dst + cell * 4] = buf[src:src + cell * 4]

    png_path = os.path.join(args.out, name + ".png")
    write_png(png_path, sheet_w, cell, sheet)

    meta = {
        "name": name,
        "cell": [cell, cell],
        "fps": args.fps,
        "frames": [{"x": i * cell, "y": 0, "w": cell, "h": cell} for i in range(nf)],
        "anchor": [cell // 2, cell - 1],
        "loop": [li, lj],
        "source": os.path.basename(args.clip),
        "key": key_hex,
        "seam": seam,
        "jitter_px": jitter,
        "colours": used,
    }
    with open(os.path.join(args.out, name + ".json"), "w") as f:
        json.dump(meta, f, indent=2)

    write_tres(os.path.join(args.out, name + ".tres"), name, cell, args.fps, nf, args.res_dir)

    print("SHEET %s %d frames %dpx fps %s" % (png_path, nf, cell, args.fps))
    sys.exit(0)

if __name__ == "__main__":
    main()

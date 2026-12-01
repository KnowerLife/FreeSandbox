#!/usr/bin/env python3
"""
pixtool.py - checks and fixes for "true pixel" game art (GameSkill pixel-snap-cleanup, MIT).

Commands:
  check PATH [--cell N] [--max-colors K] [--palette HEX,HEX,...] [--json]
                                               Judge whether a PNG is clean pixel art.
  finish IN OUT [--alpha-cut 128] [--palette HEX,...]
                                               After snapping: alpha to 0/255, colours to the nearest palette entry.
  fit IN OUT W H                               Crop/pad empty rows and columns to exactly W x H cells.
  compare A B [--shift N]                      Share of pixels two same-size images agree on.
  fake IN OUT --scale 7.3 --seed 1             Make a test image that looks like AI "fake pixel" art.
  sheet OUT.png FRAME1.png ... [--json OUT.json] [--fps 8]
                                               Pack frames into a sprite sheet.
  upscale IN OUT N                             Nearest-neighbour integer upscale.

Uses only the Python standard library.
"""

import argparse
import json
import math
import random
import struct
import sys
import zlib


# ---------------------------------------------------------------------------
# PNG I/O
# ---------------------------------------------------------------------------

def _paeth(a, b, c):
    p = a + b - c
    pa = abs(p - a)
    pb = abs(p - b)
    pc = abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def read_png(path):
    """Read a PNG file. Returns (w, h, rows) where rows is a list of h lists
    of w (r,g,b,a) tuples. Supports 8-bit colour types 0,2,3,4,6,
    non-interlaced, all 5 filter types."""
    with open(path, 'rb') as f:
        data = f.read()

    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError('not a PNG file')

    pos = 8
    width = height = None
    bit_depth = colour_type = None
    idat = bytearray()
    palette = None
    trns = None

    while pos < len(data):
        length = struct.unpack('>I', data[pos:pos+4])[0]
        chunk_type = data[pos+4:pos+8]
        chunk_data = data[pos+8:pos+8+length]
        pos += 12 + length

        if chunk_type == b'IHDR':
            width, height, bit_depth, colour_type, compression, filter_method, interlace = struct.unpack(
                '>IIBBBBB', chunk_data)
            if bit_depth != 8:
                raise ValueError('only 8-bit depth supported')
            if colour_type not in (0, 2, 3, 4, 6):
                raise ValueError('unsupported colour type')
            if compression != 0 or filter_method != 0:
                raise ValueError('unsupported compression/filter method')
            if interlace != 0:
                raise ValueError('interlaced PNG not supported')
        elif chunk_type == b'PLTE':
            palette = [tuple(chunk_data[i:i+3]) for i in range(0, len(chunk_data), 3)]
        elif chunk_type == b'tRNS':
            trns = chunk_data
        elif chunk_type == b'IDAT':
            idat.extend(chunk_data)
        elif chunk_type == b'IEND':
            break

    if width is None or height is None:
        raise ValueError('missing IHDR')

    raw = zlib.decompress(bytes(idat))

    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[colour_type]
    stride = width * channels
    rows = []
    prev = bytearray(stride)
    idx = 0

    for y in range(height):
        if idx >= len(raw):
            raise ValueError('truncated image data')
        ftype = raw[idx]
        idx += 1
        line = bytearray(stride)
        for x in range(stride):
            if idx >= len(raw):
                raise ValueError('truncated image data')
            v = raw[idx]
            idx += 1
            left = line[x - channels] if x >= channels else 0
            up = prev[x]
            ul = prev[x - channels] if x >= channels else 0
            if ftype == 0:
                pass
            elif ftype == 1:
                v = (v + left) & 0xFF
            elif ftype == 2:
                v = (v + up) & 0xFF
            elif ftype == 3:
                v = (v + (left + up) // 2) & 0xFF
            elif ftype == 4:
                v = (v + _paeth(left, up, ul)) & 0xFF
            else:
                raise ValueError('invalid filter type')
            line[x] = v
        rows.append(line)
        prev = line

    # Convert to RGBA tuples
    result = []
    for y in range(height):
        row = []
        line = rows[y]
        for x in range(width):
            if colour_type == 0:
                g = line[x]
                a = 255
                if trns is not None and len(trns) >= 2:
                    tg = struct.unpack('>H', trns[:2])[0]
                    if g == tg:
                        a = 0
                row.append((g, g, g, a))
            elif colour_type == 2:
                r, g, b = line[x*3], line[x*3+1], line[x*3+2]
                a = 255
                if trns is not None and len(trns) >= 6:
                    tr = struct.unpack('>H', trns[0:2])[0]
                    tg = struct.unpack('>H', trns[2:4])[0]
                    tb = struct.unpack('>H', trns[4:6])[0]
                    if r == tr and g == tg and b == tb:
                        a = 0
                row.append((r, g, b, a))
            elif colour_type == 3:
                pi = line[x]
                if pi >= len(palette):
                    raise ValueError('palette index out of range')
                r, g, b = palette[pi]
                a = 255
                if trns is not None and pi < len(trns):
                    a = trns[pi]
                row.append((r, g, b, a))
            elif colour_type == 4:
                g = line[x*2]
                a = line[x*2+1]
                row.append((g, g, g, a))
            elif colour_type == 6:
                r, g, b, a = line[x*4], line[x*4+1], line[x*4+2], line[x*4+3]
                row.append((r, g, b, a))
        result.append(row)

    return width, height, result


def write_png(path, w, h, rows):
    """Write an 8-bit RGBA PNG with filter 0 and zlib level 9."""
    def chunk(ctype, cdata):
        c = ctype + cdata
        return struct.pack('>I', len(cdata)) + c + struct.pack('>I', zlib.crc32(c) & 0xFFFFFFFF)

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            r, g, b, a = rows[y][x]
            raw.extend((r, g, b, a))

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', ihdr)
    png += chunk(b'IDAT', zlib.compress(bytes(raw), 9))
    png += chunk(b'IEND', b'')

    with open(path, 'wb') as f:
        f.write(png)


# ---------------------------------------------------------------------------
# fake
# ---------------------------------------------------------------------------

def _bilinear_sample(rows, w, h, fx, fy):
    """Sample with bilinear interpolation, premultiplied alpha. Returns (r,g,b,a)."""
    x0 = int(math.floor(fx))
    y0 = int(math.floor(fy))
    tx = fx - x0
    ty = fy - y0

    def get(px, py):
        px = max(0, min(w - 1, px))
        py = max(0, min(h - 1, py))
        r, g, b, a = rows[py][px]
        return r * a / 255.0, g * a / 255.0, b * a / 255.0, a

    x1 = min(w - 1, x0 + 1)
    y1 = min(h - 1, y0 + 1)

    p00 = get(x0, y0)
    p10 = get(x1, y0)
    p01 = get(x0, y1)
    p11 = get(x1, y1)

    def lerp(a, b, t):
        return a + (b - a) * t

    top = tuple(lerp(p00[i], p10[i], tx) for i in range(4))
    bot = tuple(lerp(p01[i], p11[i], tx) for i in range(4))
    val = tuple(lerp(top[i], bot[i], ty) for i in range(4))

    a = val[3]
    if a < 1e-6:
        return (0, 0, 0, 0)
    return (val[0] / a * 255.0, val[1] / a * 255.0, val[2] / a * 255.0, a)


def cmd_fake(args):
    """Make an "AI-looking" fake-pixel image from a clean sprite: cells of drifting, unequal size (the grid
    the art was never snapped to), soft edges from a light blur, colour noise and soft alpha."""
    w, h, src = read_png(args.input)
    rnd = random.Random(args.seed)
    def edges(n, phase):
        # cumulative cell borders; each cell is scale +- 0.45 px, so the grid drifts across the image
        out, pos = [0.0], 0.0
        for i in range(n):
            pos += args.scale * (1.0 + 0.06 * math.sin(i * 0.61 + phase)) + rnd.uniform(-0.12, 0.12)
            out.append(pos)
        return out
    ex, ey = edges(w, 0.3), edges(h, 2.1)
    ow, oh = int(round(ex[-1])), int(round(ey[-1]))
    def cell(borders, v):
        lo, hi = 0, len(borders) - 2
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if borders[mid] <= v: lo = mid
            else: hi = mid - 1
        return lo
    base = [[src[cell(ey, y + 0.5)][cell(ex, x + 0.5)] for x in range(ow)] for y in range(oh)]
    out = []
    for y in range(oh):
        row = []
        for x in range(ow):
            acc = [0.0, 0.0, 0.0, 0.0]; wsum = 0.0
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = min(max(y + dy, 0), oh - 1), min(max(x + dx, 0), ow - 1)
                    p = base[yy][xx]; k = 4.0 if dx == dy == 0 else 1.0
                    a = p[3] / 255.0
                    acc[0] += p[0] * a * k; acc[1] += p[1] * a * k; acc[2] += p[2] * a * k; acc[3] += p[3] * k; wsum += k
            alpha = acc[3] / wsum
            if alpha < 40:
                row.append((0, 0, 0, 0)); continue
            am = alpha / 255.0
            noise = lambda: (rnd.random() + rnd.random() + rnd.random() - 1.5) * 7.0
            rgb = [min(255, max(0, int(round(acc[i] / wsum / am + noise())))) for i in range(3)]
            row.append((rgb[0], rgb[1], rgb[2], int(round(alpha))))
        out.append(row)
    write_png(args.output, ow, oh, out)
    print(f"Wrote {args.output} ({ow}x{oh}), cells {args.scale}px +-6%, seed {args.seed}")


def cmd_finish(args):
    """Make a snapped image game-ready: alpha to 0/255 at --alpha-cut, colours to the nearest --palette entry."""
    w, h, rows = read_png(args.input)
    pal = [tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in args.palette.split(',')] if args.palette else None
    out = []
    for row in rows:
        r2 = []
        for (r, g, b, a) in row:
            if a < args.alpha_cut:
                r2.append((0, 0, 0, 0)); continue
            if pal:
                r, g, b = min(pal, key=lambda c: (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2)
            r2.append((r, g, b, 255))
        out.append(r2)
    write_png(args.output, w, h, out)
    print(f"Wrote {args.output} ({w}x{h})")


def cmd_check(args):
    try:
        w, h, rows = read_png(args.path)
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(2)

    cell = args.cell if args.cell else 1
    max_colors = args.max_colors
    palette_hex = args.palette

    # Parse palette
    palette = None
    if palette_hex:
        palette = set()
        for hx in palette_hex.split(','):
            hx = hx.strip().lstrip('#')
            if len(hx) != 6:
                print(f"ERROR: invalid palette colour '{hx}'", file=sys.stderr)
                sys.exit(2)
            palette.add(tuple(int(hx[i:i+2], 16) for i in (0, 2, 4)))

    # Collect stats
    colors = set()
    alpha_levels = set()
    binary_alpha = True
    off_palette = 0
    opaque_pixels = 0

    for y in range(h):
        for x in range(w):
            r, g, b, a = rows[y][x]
            if a > 0:
                colors.add((r, g, b, a))
                alpha_levels.add(a)
                if a not in (0, 255):
                    binary_alpha = False
                if a == 255:
                    opaque_pixels += 1
                    if palette is not None and (r, g, b) not in palette:
                        off_palette += 1
            else:
                alpha_levels.add(0)

    # Uniform blocks
    if w % cell != 0 or h % cell != 0:
        uniform_blocks = 0.0
    else:
        total_blocks = (w // cell) * (h // cell)
        uniform_count = 0
        for by in range(h // cell):
            for bx in range(w // cell):
                first = rows[by * cell][bx * cell]
                uniform = True
                for dy in range(cell):
                    for dx in range(cell):
                        if rows[by * cell + dy][bx * cell + dx] != first:
                            uniform = False
                            break
                    if not uniform:
                        break
                if uniform:
                    uniform_count += 1
        uniform_blocks = uniform_count / total_blocks if total_blocks > 0 else 0.0

    # Criteria
    criteria = []
    criteria.append(('binary_alpha', binary_alpha,
                     f"alpha in {{0,255}}: {binary_alpha}"))
    if max_colors is not None:
        ok = len(colors) <= max_colors
        criteria.append(('colors', ok,
                         f"{len(colors)} <= {max_colors}"))
    criteria.append(('uniform_blocks', uniform_blocks == 1.0,
                     f"{uniform_blocks:.4f} == 1.0"))
    if palette is not None:
        ok = off_palette == 0
        criteria.append(('off_palette', ok,
                         f"{off_palette} off-palette opaque pixels"))

    fails = [name for name, ok, _ in criteria if not ok]
    ok = len(fails) == 0

    result = {
        'width': w,
        'height': h,
        'cell': cell,
        'colors': len(colors),
        'alpha_levels': len(alpha_levels),
        'binary_alpha': binary_alpha,
        'uniform_blocks': round(uniform_blocks, 6),
        'off_palette': off_palette if palette is not None else None,
        'ok': ok,
        'fails': fails,
    }

    if args.json:
        print(json.dumps(result, indent=2))
    else:
        for name, passed, detail in criteria:
            print(f"{'PASS' if passed else 'FAIL'} {name}: {detail}")
        print('CLEAN' if ok else 'NOT CLEAN')

    sys.exit(0 if ok else 1)


# ---------------------------------------------------------------------------
# detect
# ---------------------------------------------------------------------------

def _match(rows1, rows2, w, h, ox, oy):
    match = amatch = 0
    for y in range(h):
        for x in range(w):
            yy, xx = y + oy, x + ox
            p2 = rows2[yy][xx] if 0 <= yy < h and 0 <= xx < w else (0, 0, 0, 0)
            r1, g1, b1, a1 = rows1[y][x]; r2, g2, b2, a2 = p2
            t1, t2 = a1 < 128, a2 < 128
            amatch += t1 == t2
            match += (t1 and t2) or (not t1 and not t2 and abs(r1 - r2) <= 24 and abs(g1 - g2) <= 24 and abs(b1 - b2) <= 24)
    return match, amatch


def cmd_compare(args):
    """Same-size images: share of pixels that agree (both transparent, or both opaque within 24 levels).
    --shift N also tries offsets up to N cells and reports the best one."""
    w1, h1, rows1 = read_png(args.a)
    w2, h2, rows2 = read_png(args.b)
    if w1 != w2 or h1 != h2:
        print(f"ERROR: images must be the same size ({w1}x{h1} vs {w2}x{h2})", file=sys.stderr)
        sys.exit(1)
    best = None
    for oy in range(-args.shift, args.shift + 1):
        for ox in range(-args.shift, args.shift + 1):
            m, am = _match(rows1, rows2, w1, h1, ox, oy)
            if best is None or m > best[0]:
                best = (m, am, ox, oy)
    total = w1 * h1
    print(f"match {best[0] / total * 100.0:.1f}%")
    print(f"alpha_match {best[1] / total * 100.0:.1f}%")
    if args.shift:
        print(f"offset {best[2]},{best[3]}")


def cmd_fit(args):
    """Crop or pad fully transparent rows/columns until the image is exactly W x H cells. Takes empty lines from
    the side with the wider empty margin; refuses (exit 1) to cut a line that has opaque pixels."""
    w, h, rows = read_png(args.input)
    rows = [list(r) for r in rows]
    def empty_row(r): return all(p[3] < 128 for p in r)
    def margins_rows():
        top = next((i for i, r in enumerate(rows) if not empty_row(r)), len(rows))
        bottom = next((i for i, r in enumerate(reversed(rows)) if not empty_row(r)), len(rows))
        return top, bottom
    def transpose(rr): return [list(c) for c in zip(*rr)]
    for axis in ('y', 'x'):
        target = args.h if axis == 'y' else args.w
        if axis == 'x':
            rows = transpose(rows)
        while len(rows) > target:
            top, bottom = margins_rows()
            if top == 0 and bottom == 0:
                print(f"FAIL fit: {axis} has {len(rows)} lines with content, cannot reach {target} without cutting art", file=sys.stderr)
                sys.exit(1)
            if top > bottom: rows.pop(0)
            else: rows.pop()
        while len(rows) < target:
            top, bottom = margins_rows()
            blank = [(0, 0, 0, 0)] * len(rows[0])
            if top <= bottom: rows.insert(0, list(blank))
            else: rows.append(list(blank))
        if axis == 'x':
            rows = transpose(rows)
    write_png(args.output, args.w, args.h, rows)
    print(f"Wrote {args.output} ({args.w}x{args.h}) from {w}x{h}")


# ---------------------------------------------------------------------------
# sheet
# ---------------------------------------------------------------------------

def cmd_sheet(args):
    frames = []
    fw = fh = None

    for path in args.frames:
        w, h, rows = read_png(path)
        if fw is None:
            fw, fh = w, h
        elif w != fw or h != fh:
            print(f"ERROR: frame {path} has size {w}x{h}, expected {fw}x{fh}", file=sys.stderr)
            sys.exit(1)
        frames.append((path, rows))

    total_w = fw * len(frames)
    sheet_rows = []
    for y in range(fh):
        row = []
        for _, rows in frames:
            row.extend(rows[y])
        sheet_rows.append(row)

    write_png(args.out, total_w, fh, sheet_rows)

    duration = round(1000 / args.fps)
    json_frames = []
    for i, (path, _) in enumerate(frames):
        json_frames.append({
            'filename': path,
            'frame': {'x': i * fw, 'y': 0, 'w': fw, 'h': fh},
            'duration': duration,
        })

    meta = {
        'image': args.out,
        'size': {'w': total_w, 'h': fh},
        'frameSize': {'w': fw, 'h': fh},
        'fps': args.fps,
    }

    output = {'frames': json_frames, 'meta': meta}

    if args.json:
        with open(args.json, 'w') as f:
            json.dump(output, f, indent=2)
        print(f"Wrote {args.out} and {args.json}")
    else:
        print(f"Wrote {args.out}")


# ---------------------------------------------------------------------------
# upscale
# ---------------------------------------------------------------------------

def cmd_upscale(args):
    w, h, rows = read_png(args.input)
    n = args.n
    out_w = w * n
    out_h = h * n

    out_rows = []
    for y in range(h):
        for _ in range(n):
            row = []
            for x in range(w):
                px = rows[y][x]
                for _ in range(n):
                    row.append(px)
            out_rows.append(row)

    write_png(args.output, out_w, out_h, out_rows)
    print(f"Wrote {args.output} ({out_w}x{out_h})")


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(description='True pixel art PNG toolbox')
    sub = parser.add_subparsers(dest='command', required=True)

    # fake
    p_fake = sub.add_parser('fake', help='Create an AI-looking fake pixel image')
    p_fake.add_argument('input')
    p_fake.add_argument('output')
    p_fake.add_argument('--scale', type=float, default=7.3)
    p_fake.add_argument('--seed', type=int, default=1)

    # check
    p_check = sub.add_parser('check', help='Check if PNG is clean pixel art')
    p_check.add_argument('path')
    p_check.add_argument('--cell', type=int, default=None)
    p_check.add_argument('--max-colors', type=int, default=None)
    p_check.add_argument('--palette', default=None)
    p_check.add_argument('--json', action='store_true')

    # finish
    p_finish = sub.add_parser('finish', help='Binary alpha and nearest-palette colours after snapping')
    p_finish.add_argument('input')
    p_finish.add_argument('output')
    p_finish.add_argument('--alpha-cut', type=int, default=128)
    p_finish.add_argument('--palette', default=None)

    # compare
    p_compare = sub.add_parser('compare', help='Compare two images')
    p_compare.add_argument('a')
    p_compare.add_argument('b')
    p_compare.add_argument('--shift', type=int, default=0)

    # fit
    p_fit = sub.add_parser('fit', help='Crop/pad empty rows and columns to exactly W x H')
    p_fit.add_argument('input')
    p_fit.add_argument('output')
    p_fit.add_argument('w', type=int)
    p_fit.add_argument('h', type=int)

    # sheet
    p_sheet = sub.add_parser('sheet', help='Pack frames into a sprite sheet')
    p_sheet.add_argument('out')
    p_sheet.add_argument('frames', nargs='+')
    p_sheet.add_argument('--json', default=None)
    p_sheet.add_argument('--fps', type=int, default=8)

    # upscale
    p_upscale = sub.add_parser('upscale', help='Nearest-neighbour integer upscale')
    p_upscale.add_argument('input')
    p_upscale.add_argument('output')
    p_upscale.add_argument('n', type=int)

    args = parser.parse_args()

    if args.command == 'fake':
        cmd_fake(args)
    elif args.command == 'check':
        cmd_check(args)
    elif args.command == 'finish':
        cmd_finish(args)
    elif args.command == 'compare':
        cmd_compare(args)
    elif args.command == 'fit':
        cmd_fit(args)
    elif args.command == 'sheet':
        cmd_sheet(args)
    elif args.command == 'upscale':
        cmd_upscale(args)


if __name__ == '__main__':
    main()

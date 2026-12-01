"""Minimal PNG read/write with the Python standard library (8-bit greyscale, RGB, RGBA, palette; no interlace)."""
import struct, zlib


def _paeth(a, b, c):
    p = a + b - c; pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    return a if pa <= pb and pa <= pc else (b if pb <= pc else c)


def read(path):
    """Return (width, height, pixels) where pixels is a list of (r, g, b, a) tuples, row by row."""
    data = open(path, 'rb').read()
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError(f'{path}: not a PNG')
    pos, idat, plte, trns = 8, b'', None, None
    while pos < len(data):
        n, kind = struct.unpack('>I4s', data[pos:pos + 8]); body = data[pos + 8:pos + 8 + n]; pos += 12 + n
        if kind == b'IHDR': w, h, depth, ctype, _, _, inter = struct.unpack('>IIBBBBB', body)
        elif kind == b'PLTE': plte = [tuple(body[i:i + 3]) for i in range(0, len(body), 3)]
        elif kind == b'tRNS': trns = body
        elif kind == b'IDAT': idat += body
        elif kind == b'IEND': break
    if depth != 8 or inter:
        raise ValueError(f'{path}: only 8-bit, non-interlaced PNGs are supported')
    bpp = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[ctype]
    raw, stride, out, prev = zlib.decompress(idat), w * bpp, [], bytearray(w * bpp)
    for y in range(h):
        f = raw[y * (stride + 1)]; line = bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for i in range(stride):
            a = line[i - bpp] if i >= bpp else 0; b = prev[i]; c = prev[i - bpp] if i >= bpp else 0
            line[i] = (line[i] + (0, a, b, (a + b) // 2, _paeth(a, b, c))[f]) & 255
        prev = line
        for x in range(w):
            p = line[x * bpp:(x + 1) * bpp]
            if ctype == 6: out.append(tuple(p))
            elif ctype == 2: out.append((p[0], p[1], p[2], 255))
            elif ctype == 0: out.append((p[0], p[0], p[0], 255))
            elif ctype == 4: out.append((p[0], p[0], p[0], p[1]))
            else: out.append(plte[p[0]] + ((trns[p[0]] if trns and p[0] < len(trns) else 255),))
    return w, h, out


def write(path, w, h, pixels):
    """Write RGBA pixels (list of 4-tuples) as an 8-bit RGBA PNG."""
    rows = b''.join(b'\x00' + bytes(v for px in pixels[y * w:(y + 1) * w] for v in px) for y in range(h))
    chunk = lambda k, b: struct.pack('>I', len(b)) + k + b + struct.pack('>I', zlib.crc32(k + b) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
                           + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))


def hex_rgb(s):
    s = s.lstrip('#'); return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))

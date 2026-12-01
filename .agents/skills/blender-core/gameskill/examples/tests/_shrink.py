"""Shrink a screenshot PNG: 5 bits per channel, no alpha, Sub-filtered.

Runs inside Blender (uses bpy + numpy, both bundled). Keeps the image size;
cuts a noisy 1280x520 render from ~650 KB to ~100 KB so the all-skills ZIP
stays under the static asset limit.
"""
import struct
import zlib

import bpy
import numpy as np


def _chunk(tag, data):
    return (struct.pack(">I", len(data)) + tag + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))


def shrink(path, bits=5):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    rgb = np.clip(np.rint(px.reshape(h, w, 4)[::-1, :, :3] * 255), 0, 255).astype(np.uint8)
    rgb = (rgb >> (8 - bits)) << (8 - bits)
    flat = rgb.reshape(h, w * 3).astype(np.int16)
    sub = flat.copy()
    sub[:, 3:] = (flat[:, 3:] - flat[:, :-3]) % 256
    raw = np.concatenate([np.ones((h, 1), np.uint8), sub.astype(np.uint8)], axis=1)
    data = (b"\x89PNG\r\n\x1a\n"
            + _chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + _chunk(b"IDAT", zlib.compress(raw.tobytes(), 9))
            + _chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(data)

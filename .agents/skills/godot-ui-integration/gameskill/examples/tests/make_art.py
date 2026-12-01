#!/usr/bin/env python3
"""Generate the example art (run once; outputs are committed): a 9-slice
panel frame, a card frame, a banner, and a coin drawn on a white background
that white_bg_to_alpha.py turns into a cutout."""
from PIL import Image, ImageDraw
import os
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def frame(size, border, fill, edge, radius, path):
    im = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=edge)
    d.rounded_rectangle([border, border, size[0] - 1 - border, size[1] - 1 - border], radius=max(1, radius - border), fill=fill)
    im.save(path)

frame((96, 96), 6, (36, 30, 52, 245), (214, 170, 92, 255), 18, os.path.join(here, "assets/panel.png"))
frame((64, 64), 4, (58, 50, 80, 255), (140, 120, 170, 255), 10, os.path.join(here, "assets/card.png"))
frame((300, 80), 5, (120, 40, 40, 255), (230, 200, 120, 255), 12, os.path.join(here, "assets/banner_panel.png"))
coin = Image.new("RGB", (128, 128), (255, 255, 255))
d = ImageDraw.Draw(coin)
d.ellipse([14, 14, 114, 114], fill=(226, 172, 40), outline=(150, 100, 10), width=6)
d.ellipse([40, 34, 62, 56], fill=(255, 255, 255))  # white highlight inside the coin (not edge-connected)
coin.save(os.path.join(here, "art_src/coin_src.png"))
print("art written")

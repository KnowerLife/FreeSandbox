"""A 4x1 sheet of simple figures on a chroma background (argv[2], default #ff00ff), with soft (anti-aliased) edges
so the slicer has a real fringe to clean."""
import sys
from PIL import Image, ImageDraw, ImageFilter
W, H = 256, 320
bg = sys.argv[2] if len(sys.argv) > 2 else "#ff00ff"
big = Image.new("RGB", (W * 4 * 2, H * 2), tuple(int(bg[i:i + 2], 16) for i in (1, 3, 5)))
d = ImageDraw.Draw(big)
cols = [(70, 140, 230), (240, 190, 60), (90, 200, 120), (220, 90, 90)]
for i, c in enumerate(cols):
    x = i * W * 2 + W
    d.ellipse([x - 70, 120, x + 70, 260], fill=(250, 220, 190))            # head
    d.rounded_rectangle([x - 90, 270, x + 90, 520], 40, fill=c)          # body
    d.rectangle([x - 70, 520, x - 20, 600], fill=(60, 60, 70))           # legs
    d.rectangle([x + 20, 520, x + 70, 600], fill=(60, 60, 70))
    d.ellipse([x - 40, 170, x - 20, 190], fill=(30, 30, 30)); d.ellipse([x + 20, 170, x + 40, 190], fill=(30, 30, 30))
sheet = big.resize((W * 4, H), Image.LANCZOS)   # downscale = anti-aliased magenta fringe
sheet.save(sys.argv[1]); print("sheet", sheet.size)

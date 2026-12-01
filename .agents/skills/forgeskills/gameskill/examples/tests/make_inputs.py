"""Our own test inputs for the ForgeSkills run (no existing IP).

    python3 tests/make_inputs.py <target render dir> <out dir>

sheet.png      - a Moss Courier turnaround sheet: dark backdrop, a title strip, the front
                 and side renders of our target model as two panels
cobble.png     - a 256 px cobblestone albedo built from whole-period waves, so it wraps
cobble_bad.png - the same albedo with a left-to-right light falloff, so it does not wrap
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

BG = (196, 198, 202)   # light neutral backdrop: dark trousers and boots must key cleanly
FRONT = (40, 120, 600, 700)   # x0, y0, x1, y1 of the front panel on the sheet
SIDE = (640, 120, 1200, 700)
sheet = Image.new("RGB", (1240, 740), BG)
d = ImageDraw.Draw(sheet)
d.rectangle((0, 0, 1240, 70), fill=(210, 200, 170))
d.text((24, 26), "MOSS COURIER  -  turnaround  -  Lantern Lane (GameSkill test sheet)", fill=(40, 35, 30))
d.line((620, 90, 620, 730), fill=(120, 120, 130), width=3)
for name, box in (("front", FRONT), ("side", SIDE)):
    im = Image.open(src / f"view_{name}.png").convert("RGBA")
    bbox = im.getbbox()
    im = im.crop(bbox)
    h = box[3] - box[1] - 40
    im = im.resize((max(1, round(im.width * h / im.height)), h), Image.LANCZOS)
    x = (box[0] + box[2]) // 2 - im.width // 2
    sheet.paste(im, (x, box[1] + 20), im)
    d.text((box[0] + 8, box[3] + 6), name.upper(), fill=(90, 90, 100))
sheet.save(out / "sheet.png")

n = 256
y, x = np.mgrid[0:n, 0:n] / n * 2 * np.pi
rng = np.random.default_rng(11)
h = np.zeros((n, n))
for _ in range(14):
    fx, fy = rng.integers(1, 9, 2)
    h += np.sin(fx * x + rng.uniform(0, 6.28)) * np.sin(fy * y + rng.uniform(0, 6.28)) / (fx + fy)
cells = np.abs(np.sin(4 * x + 0.4) * np.sin(4 * y + 0.4))   # stone cells, whole periods
grit = np.tile(rng.uniform(0, 1, (64, 64)), (4, 4))          # fine grit, repeats every 64 px
h = (h - h.min()) / (h.max() - h.min()) * 0.4 + cells ** 0.5 * 0.45 + grit * 0.15
alb = np.stack([0.42 + 0.35 * h, 0.40 + 0.30 * h, 0.36 + 0.25 * h], -1)
Image.fromarray((np.clip(alb, 0, 1) * 255).astype(np.uint8)).save(out / "cobble.png")
fall = np.linspace(0.45, 1.0, n)[None, :, None]
Image.fromarray((np.clip(alb * fall, 0, 1) * 255).astype(np.uint8)).save(out / "cobble_bad.png")
print("inputs written to", out)

"""Page image from look.mjs output (run tests/run_tests.py first). python3 tests/screenshot.py <out.png>"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

L = Path(__file__).resolve().parent.parent / "out" / "look"
img = Image.new("RGB", (1280, 520), (255, 255, 255))
d = ImageDraw.Draw(img)
font = ImageFont.load_default(size=18)
small = ImageFont.load_default(size=14)
still = Image.open(L / "lantern-corner-press.png").convert("RGB")
w, h = still.size
still = still.crop((int(w * .02), int(h * .22), int(w * .98), int(h * .98)))
still = still.resize((720, int(720 * still.height / still.width)), Image.NEAREST)
img.paste(still, (20, 50))
d.text((20, 16), "pixel-lantern-corner.html: tap the lamplighter, the pole carries the flame", font=font, fill=(40, 40, 50))
for k, n in enumerate(("ta", "tb", "tc", "td")):
    im = Image.open(L / f"lantern-corner-{n}.png").convert("RGB")
    im = im.crop((int(im.width * .1), int(im.height * .3), int(im.width * .9), int(im.height * .9))).resize((240, 180), Image.NEAREST)
    x, y = 770 + (k % 2) * 250, 50 + (k // 2) * 210
    img.paste(im, (x, y))
    d.text((x, y + 184), f"loop moment {k + 1} of 4", font=small, fill=(90, 90, 100))
d.text((770, 470), "320x240 kernel, dithered, ~53 KB, offline; look.mjs 11/11", font=small, fill=(90, 90, 100))
out = sys.argv[1] if len(sys.argv) > 1 else "screenshot.png"
img.save(out)
print("SCREENSHOT", out)

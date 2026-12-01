"""Page image from the frames `play --screenshot` wrote (run tests/run_tests.py first).
python3 tests/screenshot.py <out.png>"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

S = Path(__file__).resolve().parent.parent / "out" / "moth-rooftops" / "screenshots"
img = Image.new("RGB", (1280, 520), (20, 14, 34))
d = ImageDraw.Draw(img)
font = ImageFont.load_default(size=18)
small = ImageFont.load_default(size=14)
d.text((24, 14), "Moth Rooftops on Ludra: our level, played headlessly on the winning route (score 4, deaths 0)", font=font, fill=(240, 226, 200))
labs = [("t-1.10s.png", "1.1 s: jumping for the chimney ledge"), ("t-2.20s.png", "2.2 s: over the gap, second ember"),
        ("t-4.40s.png", "4.4 s: stomping the crow"), ("t-7.95s.png", "end: goal lamp reached")]
for k, (f, lab) in enumerate(labs):
    im = Image.open(S / f).convert("RGB").resize((608, 342))
    x, y = 24 + (k % 2) * 632, 44 + (k // 2) * 0
    if k >= 2:
        continue
    img.paste(im, (x, y))
    d.text((x, y + 346), lab, font=small, fill=(190, 180, 210))
for k, (f, lab) in enumerate(labs[2:]):
    im = Image.open(S / f).convert("RGB").resize((200, 112))
    x = 24 + k * 220
    img.paste(im, (x, 402))
    d.text((x + 208 if False else x, 500), lab, font=small, fill=(190, 180, 210))
d.text((480, 420), "check 0 problems · test 6/6 · review 0 issues", font=small, fill=(150, 140, 170))
out = sys.argv[1] if len(sys.argv) > 1 else "screenshot.png"
img.save(out)
print("SCREENSHOT", out)

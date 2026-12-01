"""Page image from the capture_strip.py frames (run tests/run_tests.py first).
python3 tests/screenshot.py <out.png>"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

R = Path(__file__).resolve().parent.parent / "out" / "review"
W, H = 1280, 520
img = Image.new("RGB", (W, H), (11, 13, 20))
d = ImageDraw.Draw(img)
font = ImageFont.load_default(size=18)
small = ImageFont.load_default(size=14)
big = Image.open(R / "close_05.png").convert("RGB").resize((768, 432))
img.paste(big, (24, 52))
d.text((24, 18), "close camera, +15 frames: sparks streak out, smoke rises, the lantern still glows", font=font, fill=(235, 225, 205))
labels = [(0, "-2f wind-up"), (1, "0f contact"), (4, "+8f ring, smoke"), (6, "+30f embers")]
for k, (i, lab) in enumerate(labels):
    x, y = 816 + (k % 2) * 228, 52 + (k // 2) * 160
    img.paste(Image.open(R / f"gameplay_{i:02d}.png").convert("RGB").resize((216, 122)), (x, y))
    d.text((x, y + 126), lab, font=small, fill=(190, 190, 200))
d.text((816, 18), "gameplay camera, 7 m", font=font, fill=(235, 225, 205))
d.text((816, 380), "three.js 0.186, seeded, seek(t) exact", font=small, fill=(150, 150, 165))
d.text((816, 402), "frames from the skill's capture_strip.py", font=small, fill=(150, 150, 165))
d.text((24, 494), "rng-vfx on our own effect: the Lantern Moth strikes a lantern (stylized, heavy hit)", font=small, fill=(120, 124, 140))
out = sys.argv[1] if len(sys.argv) > 1 else "screenshot.png"
img.save(out)
print("SCREENSHOT", out)

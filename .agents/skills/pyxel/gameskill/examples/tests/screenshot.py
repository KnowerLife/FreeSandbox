"""Page image from run_tests.py frames (run it first). python3 tests/screenshot.py <out.png>"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

O = Path(__file__).resolve().parent.parent / "out"
img = Image.new("RGB", (1280, 520), (22, 24, 34))
d = ImageDraw.Draw(img)
font = ImageFont.load_default(size=18)
small = ImageFont.load_default(size=14)
d.text((24, 16), "lantern_moth.py driven by pyxel-mcp: scheduled input, random_seed, state and frame checks", font=font, fill=(235, 230, 210))
for k, (name, lab) in enumerate((("start0", "frame 0"), ("win0", "seed 2: all lanterns lit, won"), ("hit", "seed 1: the bat hits, R restarts"))):
    im = Image.open(O / f"{name}.png").convert("RGB").resize((384, 288), Image.NEAREST)
    x = 24 + k * 412
    img.paste(im, (x, 56))
    d.text((x, 352), lab, font=small, fill=(190, 192, 205))
moth = Image.open(O / "moth.png").convert("RGB")
img.paste(moth.resize((64, 64), Image.NEAREST), (24, 400))
d.text((100, 420), "read_image: the code-drawn moth in image bank 0; read_audio: 3 sounds rendered", font=small, fill=(150, 152, 168))
out = sys.argv[1] if len(sys.argv) > 1 else "screenshot.png"
img.save(out)
print("SCREENSHOT", out)

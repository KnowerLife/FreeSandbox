"""Page image: our fake render -> pixelwright-make sprite -> pixelwright-animate frames.
Run after tests/run_tests.py.  python3 tests/screenshot.py <out.png>"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

EX = Path(__file__).resolve().parent.parent
OUT = EX / "out"
W, H = 1280, 520
import json
mk = json.loads((OUT / "make" / "lantern-moth.make.json").read_text())
img = Image.new("RGB", (W, H), (24, 26, 33))
d = ImageDraw.Draw(img)
font = ImageFont.load_default(size=20)
small = ImageFont.load_default(size=15)


def paste(src, x, y, scale, smooth=False):
    im = Image.open(src).convert("RGBA")
    im = im.resize((im.width * scale // 1, im.height * scale // 1), Image.BILINEAR if smooth else Image.NEAREST)
    bg = Image.new("RGBA", im.size, (52, 56, 68, 255))
    for yy in range(0, im.height, 16):
        for xx in range(0, im.width, 16):
            if (xx // 16 + yy // 16) % 2:
                bg.paste((60, 64, 78, 255), (xx, yy, xx + 16, yy + 16))
    bg.alpha_composite(im)
    img.paste(bg.convert("RGB"), (x, y))
    return im.size


d.text((40, 24), "1. fake AI render (x5, blurred, noisy)", font=font, fill=(230, 230, 230))
paste(OUT / "in" / "render.png", 40, 70, 2)
d.text((40, 440), f"{mk['steps']['input']['size'][0]}x{mk['steps']['input']['size'][1]} px, {mk['steps']['input']['colours']} colours", font=small, fill=(160, 166, 180))
d.text((420, 24), "2. pxw.py make: 32x32, PICO-8", font=font, fill=(230, 230, 230))
paste(OUT / "make" / "lantern-moth.png", 420, 70, 10)
d.text((420, 440), f"grid snapped, {mk['gates']['colours']} colours, gates: " + ("pass" if mk["ok"] else "FAIL"), font=small, fill=(160, 166, 180))
d.text((790, 24), "3. pxw.py frames: lantern flare", font=font, fill=(230, 230, 230))
sheet = OUT / "anim" / "lantern-post-use-8f.png"
frames = Image.open(sheet).convert("RGBA")
for i in range(8):
    f = frames.crop((i * 24, 0, i * 24 + 24, 40))
    tmp = OUT / f"_shot_f{i}.png"
    f.save(tmp)
    paste(tmp, 790 + (i % 4) * 116, 70 + (i // 4) * 182, 4)
    d.text((790 + (i % 4) * 116, 70 + (i // 4) * 182 + 162), f"f{i}", font=small, fill=(160, 166, 180))
    tmp.unlink()
d.text((790, 440), "only lamp pixels change; f0 = the still", font=small, fill=(160, 166, 180))
d.text((40, 485), "pixelwright on our own Lantern Moth art: numpy + Pillow only, no model, no paid API", font=small, fill=(120, 126, 140))
img.save(sys.argv[1] if len(sys.argv) > 1 else "screenshot.png")
print("SCREENSHOT", sys.argv[1] if len(sys.argv) > 1 else "screenshot.png")

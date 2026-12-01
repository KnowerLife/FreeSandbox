"""Page image: the art pxl rendered from the SKILL.md Template and the test animation
(out/work, written by run_tests.py), scaled up with nearest-neighbour."""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
O = Path(__file__).resolve().parents[1] / "out" / "work"
s = json.load(open(O.parent / "summary.json"))
F = lambda n, b=False: ImageFont.truetype("DejaVuSans-Bold.ttf" if b else "DejaVuSans.ttf", n)
im = Image.new("RGBA", (1280, 720), (24, 28, 36, 255)); d = ImageDraw.Draw(im)
d.text((48, 32), "pxl: rendered by the skill from SKILL.md's Template", font=F(30, True), fill=(235, 235, 235))
up = lambda p, k: (lambda i: i.resize((i.width * k, i.height * k), Image.NEAREST))(Image.open(p).convert("RGBA"))
meadow = up(O / "out/scenes/meadow.png", 4); im.alpha_composite(meadow, (48, 96))
d.text((48, 96 + meadow.height + 8), "scene meadow (160x96)", font=F(18), fill=(170, 180, 195))
x0 = 48 + meadow.width + 48; y = 96
for name in ["slime", "slime_red", "chest"]:
    sp = up(O / f"out/sprites/{name}.png", 8)
    im.alpha_composite(sp, (x0, y)); d.text((x0 + sp.width + 16, y + sp.height // 2 - 10), name, font=F(18), fill=(170, 180, 195))
    y += sp.height + 24
strip = up(O / "anim_out/anims/blob.png", 8); im.alpha_composite(strip, (x0, y))
d.text((x0 + strip.width + 16, y + strip.height // 2 - 10), "anim blob, 3 frames", font=F(18), fill=(170, 180, 195))
d.text((48, 672), f"Author tests {s['tests']} (Node {s['node'].lstrip('v')}); mirror, outline, palette swap, sheet JSON, GIF and error hints checked",
       font=F(18), fill=(120, 200, 110))
im.convert("RGB").save(sys.argv[1]); print("SCREENSHOT")

"""Page image: per-skill bars of compile results from out/results.json."""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
HERE = Path(__file__).resolve().parent
r = json.load(open(HERE.parent / "out" / "results.json"))
s = r["summary"]; t = r["totals"]
skills = sorted(s, key=lambda k: -(s[k]["ok"] + s[k]["context"] + s[k]["documented"]))
W, row = 1280, 13
H = 90 + row * len(skills) + 40
im = Image.new("RGB", (W, H), (24, 28, 36)); d = ImageDraw.Draw(im)
try:
    f = ImageFont.truetype("DejaVuSans.ttf", 11); fb = ImageFont.truetype("DejaVuSans-Bold.ttf", 18)
except OSError:
    f = fb = ImageFont.load_default()
d.text((20, 18), f"GodotPrompter in Godot 4.7.2: {sum(t.values())} complete GDScript files from {len(skills)} skills", font=fb, fill=(235, 235, 235))
d.text((20, 46), f"green: compiles as-is ({t['ok']})   grey: needs a name from outside the skill ({t['context']})   blue: documented ({t['documented']})   red: error ({t['error']})", font=f, fill=(200, 200, 200))
mx = max(sum(v.values()) for v in s.values()); x0 = 230; scale = (W - x0 - 40) / mx
for i, k in enumerate(skills):
    y = 80 + i * row
    d.text((20, y), k, font=f, fill=(210, 210, 210))
    x = x0
    for kind, col in (("ok", (88, 166, 72)), ("context", (110, 118, 130)), ("documented", (70, 130, 220)), ("error", (220, 70, 70))):
        w = s[k][kind] * scale
        if w: d.rectangle([x, y + 2, x + w - 1, y + row - 3], fill=col)
        x += w
im.save(sys.argv[1] if len(sys.argv) > 1 else HERE.parent.parent / "screenshot.png")
print("SCREENSHOT")

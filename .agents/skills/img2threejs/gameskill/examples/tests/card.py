"""Page image: the numbers from out/summary.json."""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
s = json.load(open(Path(__file__).resolve().parents[1] / "out" / "summary.json"))
im = Image.new("RGB", (1280, 640), (24, 28, 36)); d = ImageDraw.Draw(im)
F = lambda n, b=False: ImageFont.truetype("DejaVuSans-Bold.ttf" if b else "DejaVuSans.ttf", n)
d.text((60, 50), "img2threejs, checked without an AI vision model", font=F(34, True), fill=(235, 235, 235))
rows = [("Author's test suite (forge/tests)", f'{s["ran"]} tests  {s["result"]}'), ("Installer tests", s["installer"]),
        ("Strict-quality gate on a starter spec", f'BLOCKED, exit {s["gate"]["exit"]}, {s["gate"]["failureCount"]} failures')]
for i, (k, v) in enumerate(rows):
    y = 150 + i * 110
    d.rectangle([60, y, 1220, y + 86], outline=(70, 80, 95), width=2)
    d.text((84, y + 14), k, font=F(22), fill=(170, 180, 195)); d.text((84, y + 44), v, font=F(28, True), fill=(120, 200, 110))
for j, c in enumerate(s["gate"]["first"]):
    d.text((60, 500 + j * 30), "• " + c[:100], font=F(18), fill=(200, 200, 200))
im.save(sys.argv[1]); print("SCREENSHOT")

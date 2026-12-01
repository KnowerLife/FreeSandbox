import sys
from PIL import Image, ImageDraw
rows = [l.split()[1:] for l in sys.stdin if l.startswith("TRACE")]
W, H = 640, 360
im = Image.new("RGB", (W, H), (36, 38, 46)); d = ImageDraw.Draw(im)
X = lambda t: 50 + t / 6.0 * 560
Y = lambda x: 300 - x / 10.0 * 240
d.text((50, 16), "GuardAgent (skill's own C#): patrol 0-5, player appears at x=8 at 3 s", fill=(230, 230, 235))
d.line([(X(0), Y(8)), (X(6), Y(8))], fill=(90, 90, 100))
d.text((X(0) + 4, Y(8) - 14), "player x=8", fill=(150, 150, 160))
d.line([(X(3), 40), (X(3), 300)], fill=(120, 90, 90))
pts = [(X(float(t)), Y(float(x))) for t, x, _, _ in rows]
d.line(pts, fill=(110, 200, 140), width=3)
last = 0
for t, x, s, h in rows:
    if int(h) > last:
        last = int(h); cx, cy = X(float(t)), Y(float(x)); d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], outline=(240, 110, 110), width=2)
d.text((50, 320), f"red rings = attacks ({last} in 3 s, cooldown 0.8 s)   x axis: time 0-6 s", fill=(200, 200, 205))
im.save(sys.argv[1]); print("SCREENSHOT saved")

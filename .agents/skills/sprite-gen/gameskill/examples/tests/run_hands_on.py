"""Hands-on, no AI provider: slice a chroma-key grid sheet with scripts/slice_sheet_cells.py and
check the cut-outs. Writes out/cells/ and the page image ../screenshot.png."""
import json, shutil, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw
HERE = Path(__file__).resolve().parent
SKILL = HERE.parents[2] / "upstream"
OUT = HERE.parent / "out" / "hands_on"
passed = failed = 0
def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok); failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)
if OUT.exists(): shutil.rmtree(OUT)
OUT.mkdir(parents=True)
subprocess.run([sys.executable, str(HERE / "make_sheet.py"), str(OUT / "sheet.png")], check=True)
r = subprocess.run([sys.executable, str(SKILL / "scripts/slice_sheet_cells.py"), "--sheet", str(OUT / "sheet.png"), "--out-dir", str(OUT / "cells"),
                    "--chroma-key", "#ff00ff", "--grid", "4x1", "--names", "blue,yellow,green,red"], capture_output=True, text=True, cwd=SKILL)
cells = sorted((OUT / "cells").glob("*.png"))
check("slice_sheet_cells.py cuts the 4x1 chroma sheet into 4 PNGs", r.returncode == 0 and len(cells) == 4, (r.stdout + r.stderr).strip().splitlines()[-1][:160] if (r.stdout + r.stderr).strip() else "")
pink = []; clear = []; opaque = []
for c in cells:
    im = Image.open(c).convert("RGBA"); px = list(im.get_flattened_data())
    n = len(px)
    pink.append(sum(1 for p in px if p[3] > 16 and p[0] > 200 and p[2] > 200 and p[1] < 80))
    clear.append(sum(1 for p in px if p[3] == 0) / n)
    opaque.append(sum(1 for p in px if p[3] == 255) / n)
check("cut-outs have a transparent background", cells and min(clear) > 0.3, "transparent share " + ", ".join(f"{v:.2f}" for v in clear))
check("no magenta fringe left on visible pixels", cells and max(pink) == 0, f"magenta-ish visible pixels per cell: {pink}")
check("the figures survive (opaque body pixels kept)", cells and min(opaque) > 0.15, "opaque share " + ", ".join(f"{v:.2f}" for v in opaque))
# edge colour vs body colour on the body's left edge, at 60% height
for c in cells:
    im = Image.open(c).convert("RGBA"); w, h = im.size; y = int(h * 0.6)
    row = [im.getpixel((x, y)) for x in range(w)]
    i = next((k for k, p in enumerate(row) if p[3] > 0), None)
    if i is not None:
        print(f"INFO {c.stem}: first edge pixel rgba{row[i]}, body rgba{row[min(i + 12, w - 1)]}")
# docs/chroma-alpha.md: red subjects are magenta-adjacent, use a green key. Check that advice.
subprocess.run([sys.executable, str(HERE / "make_sheet.py"), str(OUT / "sheet_green.png"), "#00ff00"], check=True)
subprocess.run([sys.executable, str(SKILL / "scripts/slice_sheet_cells.py"), "--sheet", str(OUT / "sheet_green.png"), "--out-dir", str(OUT / "cells_green"),
                "--chroma-key", "#00ff00", "--grid", "4x1", "--names", "blue,yellow,green,red"], capture_output=True, text=True, cwd=SKILL)
def edge(path):
    im = Image.open(path).convert("RGBA"); w, h = im.size; y = int(h * 0.6)
    row = [im.getpixel((x, y)) for x in range(w)]
    i = next(k for k, p in enumerate(row) if p[3] > 0)
    return row[i + 12]
m, g = edge(OUT / "cells/red.png"), edge(OUT / "cells_green/red.png")
check("red figure keeps its colour with a green key, as docs/chroma-alpha.md advises", g[3] == 255 and abs(g[0] - 220) < 20 and abs(g[1] - 90) < 20,
      f"magenta key gives rgba{m} 12 px inside the edge, green key gives rgba{g}")
# page image: sheet on top, cut-outs on a checkerboard below
sheet = Image.open(OUT / "sheet.png").convert("RGBA")
W = 1280; img = Image.new("RGBA", (W, 840), (24, 28, 36, 255)); d = ImageDraw.Draw(img)
img.alpha_composite(sheet.resize((W - 80, int(sheet.height * (W - 80) / sheet.width))), (40, 40))
y0 = 40 + int(sheet.height * (W - 80) / sheet.width) + 40
for k, c in enumerate(cells):
    im = Image.open(c).convert("RGBA"); im.thumbnail((280, 340))
    x = 40 + k * 305
    for yy in range(0, 340, 20):
        for xx in range(0, 280, 20):
            d.rectangle([x + xx, y0 + yy, x + xx + 19, y0 + yy + 19], fill=(200, 200, 200, 255) if (xx + yy) // 20 % 2 else (150, 150, 150, 255))
    img.alpha_composite(im, (x + (280 - im.width) // 2, y0 + (340 - im.height) // 2))
img.convert("RGB").save(HERE.parents[1] / "screenshot.png")
print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)

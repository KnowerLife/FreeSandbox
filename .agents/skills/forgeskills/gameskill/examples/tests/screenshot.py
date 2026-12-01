"""One image of the ForgeSkills run, made from what tests/run_tests.py left in out/.

    python3 tests/screenshot.py <out.png>
Top: our Moss Courier sheet crop, then passes 0-3 (Blender renders) with their IoU and
gate result. Bottom: overlay.py's disagreement sheet for pass 0, the cobblestone albedo and
its derived normal map, and the Godot Lantern Lane frame measured by ablation_capture.gd.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

EX = Path(__file__).resolve().parents[1]
OUT = EX / "out"
W, H = 1280, 720
img = Image.new("RGB", (W, H), (236, 236, 232))
d = ImageDraw.Draw(img)
d.rectangle((0, 0, W, 34), fill=(42, 46, 40))
d.text((14, 11), "ForgeSkills on GameSkill's Moss Courier: measure -> build -> render -> compare -> one change -> repeat",
       fill=(235, 235, 225))


def tile(path, box, label, alpha_bg=(250, 250, 248)):
    x0, y0, x1, y1 = box
    d.rectangle(box, fill=alpha_bg, outline=(170, 170, 165))
    if Path(path).is_file():
        im = Image.open(path).convert("RGBA")
        bb = im.getbbox()
        if bb and im.getextrema()[3][0] == 0:
            im = im.crop(bb)
        im.thumbnail((x1 - x0 - 10, y1 - y0 - 34))
        bg = Image.new("RGBA", im.size, alpha_bg + (255,))
        bg.alpha_composite(im)
        img.paste(bg.convert("RGB"), (x0 + (x1 - x0 - im.width) // 2, y0 + 5))
    d.text((x0 + 6, y1 - 24), label, fill=(30, 30, 30))


tile(OUT / "in" / "ref_front.png", (10, 44, 250, 380), "reference (our sheet, measured)")
for i, mode in enumerate(("blockout", "fixed", "capped", "final")):
    rep = OUT / f"compare_{mode}.json"
    r = json.loads(rep.read_text()) if rep.is_file() else {}
    ok = "PASS" if r.get("overall_pass") else "FAIL"
    tile(OUT / "blender" / mode / "view_front.png", (260 + i * 255, 44, 505 + i * 255, 380),
         f"pass {i} {mode}: IoU {r.get('silhouette_iou', 0):.2f} {ok}")
tile(OUT / "diag_blockout.png", (10, 390, 470, 710), "overlay.py, pass 0: red = reference only, cyan = render")
tile(OUT / "in" / "cobble.png", (480, 390, 640, 560), "albedo")
tile(OUT / "tex" / "cobble_normal.png", (480, 545, 640, 710), "tex_to_maps normal")
tile(OUT / "ablation" / "v0_full.png", (650, 390, 1270, 710), "Godot 4.7 Lantern Lane, ablation_capture.gd (real renderer)")
img.save(sys.argv[1] if len(sys.argv) > 1 else "screenshot.png", optimize=True)
print("screenshot written")

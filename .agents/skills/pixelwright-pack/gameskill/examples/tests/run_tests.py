"""pixelwright checks on our own Lantern Moth art (no AI model, no paid API).

1. doctor: numpy + Pillow found, every effect listed;
2. pixelwright-make: snap finds the x5 grid of our fake render, make returns a
   32x32 PICO-8 sprite whose pixels match the moth we drew, with every gate;
3. the painted image is reported as not pixel art (scale 1), as SKILL.md says;
4. pixelwright-animate: grid, mask, frames for a lantern post, gates pass,
   pixels outside the lamp never change, rest frame equals the still;
5. a too-weak flare fails the noticeable gate and exits 1 (gates are real);
6. tile, swap, palettes, pack and the review page;
7. the same recipe twice gives the same bytes; a usage error exits 2.
Needs Python 3.9+ with numpy and Pillow."""
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
EX = HERE.parent
PACK = HERE.parents[2]
SKILL = PACK / "upstream" / "pixelwright"
PXW = SKILL / "scripts" / "pxw.py"
OUT = EX / "out"
IN = OUT / "in"
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok)
    failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)


def pxw(*args, cwd=IN):
    r = subprocess.run([sys.executable, str(PXW), *map(str, args)], cwd=cwd,
                       capture_output=True, text=True, timeout=300)
    try:
        js = json.loads(r.stdout)
    except ValueError:
        js = None
    return r.returncode, js, r.stdout + r.stderr


def rgba(p):
    return np.asarray(Image.open(p).convert("RGBA"))


def crop(a):
    ys, xs = np.where(a[..., 3] > 0)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir()
subprocess.run([sys.executable, str(HERE / "make_inputs.py")], check=True, capture_output=True)

# 0. flat pack layout, as the ZIP installs it: <skills>/<skill>/ for the three
# skills and <skills>/pixelwright-pack/upstream-support/ for the plugin-root files
import re  # noqa: E402
SUBS = ("pixelwright", "pixelwright-make", "pixelwright-animate")
INSTALL = {s: PACK / "upstream" / s for s in SUBS}
INSTALL["pixelwright-pack"] = PACK


def resolve(sub, link):
    parts = (Path(sub) / link).parts
    stack = []
    for part in parts:
        if part == "..":
            if not stack:
                return None
            stack.pop()
        elif part != ".":
            stack.append(part)
    if not stack or stack[0] not in INSTALL:
        return None
    root, rest = stack[0], stack[1:]
    if root == "pixelwright-pack" and rest[:1] == ["upstream-support"]:
        return PACK / "support" / Path(*rest[1:])
    return INSTALL[root] / Path(*rest) if rest else INSTALL[root]


bad, total = [], 0
for sub in SUBS:
    for md in [INSTALL[sub] / "SKILL.md", *sorted((INSTALL[sub] / "references").glob("*.md"))]:
        rel = md.parent.relative_to(INSTALL[sub])
        for link in re.findall(r"\]\(([^)#:]+)\)", md.read_text()):
            total += 1
            r = resolve(str(Path(sub) / rel), link)
            if not (r and r.exists()):
                bad.append(f"{sub}/{rel}/{link}")
check("every relative link in the three skills resolves in the flat install", total > 20 and not bad, f"{total} links, missing {bad}")
for sib in ("pixelwright-make", "pixelwright-animate"):
    s = INSTALL[sib] / "SKILL.md"
    check(f"{sib} finds pxw.py at ../pixelwright/scripts/pxw.py", "../pixelwright/scripts/pxw.py" in s.read_text() and resolve(sib, "../pixelwright/scripts/pxw.py").exists())
r = subprocess.run([sys.executable, str(INSTALL["pixelwright-animate"] / "scripts" / "sw.py"), "doctor"], capture_output=True, text=True, timeout=120)
check("pixelwright-animate's old sw.py name still runs pxw.py doctor from the flat layout", r.returncode == 0 and '"ok": true' in r.stdout, (r.stdout + r.stderr)[-160:])

# 1. doctor
code, js, out = pxw("doctor")
check("pxw.py doctor says ok: true", code == 0 and js and js["ok"] is True, f"version {js and js.get('version')}")
check("doctor lists the pulse effect used below", js and "pulse" in js.get("effects", []))

# 2. make
code, js, out = pxw("snap", "render.png", OUT / "snapped.png")
check("snap finds the x5 grid of the fake render", code == 0 and js["scale"] == [5.0, 5.0], f"scale {js and js['scale']}")
check("snap recovers the (3, 2) offset", js and abs(js["offset"][0] - 3) < 0.5 and abs(js["offset"][1] - 2) < 0.5, f"offset {js and js['offset']}")
code, js, out = pxw("make", "recipe.json", OUT / "make", "--root", ".")
check("make exits 0 with ok: true", code == 0 and js and js["ok"] is True, out[-200:] if code else "")
g = (js or {}).get("gates", {})
check("make gates: alpha binary, in palette, within budget, size", g.get("alpha_binary") and g.get("colours_outside_palette") == 0 and g.get("within_budget") and g.get("size_ok"), json.dumps({k: g.get(k) for k in ("colours", "colours_outside_palette")}))
check("artwright not installed: the aw gate says skipped, not passed", "skipped" in json.dumps(g.get("aw_pixel")))
sprite = rgba(OUT / "make" / "lantern-moth.png")
check("sprite is 32x32", sprite.shape[:2] == (32, 32), str(sprite.shape))
check("every alpha is 0 or 255", set(np.unique(sprite[..., 3])) <= {0, 255})
pico = {(0, 0, 0), (29, 43, 83), (126, 37, 83), (0, 135, 81), (171, 82, 54), (95, 87, 79), (194, 195, 199), (255, 241, 232),
        (255, 0, 77), (255, 163, 0), (255, 236, 39), (0, 228, 54), (41, 173, 255), (131, 118, 156), (255, 119, 168), (255, 204, 170)}
used = {tuple(p[:3]) for p in sprite.reshape(-1, 4) if p[3]}
check("every opaque colour is PICO-8", used <= pico, f"{len(used)} colours")
a, b = crop(rgba(IN / "moth_native.png")), crop(sprite)
same = a.shape == b.shape and float(np.all(a == b, axis=2).mean())
check("sprite matches the moth we drew (>= 99% of pixels)", same and same >= 0.99, f"{same:.3f}" if same else f"shape {a.shape} vs {b.shape}")
bg = json.loads((OUT / "make" / "lantern-moth.make.json").read_text())["steps"]["background"]
check("background holes: the gaps between wing and body are cleared", bg.get("enclosed_cleared", 0) > 0, json.dumps(bg))
for f in ("lantern-moth.x4.png", "lantern-moth.gpl", "lantern-moth.make.json"):
    check(f"make writes {f}", (OUT / "make" / f).exists())

# 3. painted art is not snapped
code, js, out = pxw("snap", "painted.png", OUT / "painted-snap.png")
check("painted image: snap reports scale 1 (not pixel art, do not snap)", code == 0 and js["scale"] == [1, 1], f"scale {js and js['scale']}")

# 4. animate
code, js, out = pxw("grid", "lantern_post.png", OUT / "grid.png")
check("grid writes the 8x coordinate view", code == 0 and (OUT / "grid.png").exists())
code, js, out = pxw("mask", "brief.json", OUT / "mask.png", "--root", ".")
check("mask: no empty regions", code == 0 and js["empty_regions"] == [], json.dumps(js and js.get("pixels_per_region")))
code, js, out = pxw("frames", "brief.json", OUT / "anim", "--root", ".")
use = (js or {}).get("animations", {}).get("use", {})
check("frames exits 0 and the use animation passes", code == 0 and use.get("pass") is True, json.dumps({k: use.get(k) for k in ("changed_outside_mask", "new_colours", "noticeable")}))
sheet = rgba(OUT / "anim" / "lantern-post-use-8f.png")
still = rgba(IN / "lantern_post.png")
check("sheet is 8 frames of 24x40", sheet.shape[:2] == (40, 24 * 8), str(sheet.shape))
frames = [sheet[:, i * 24:(i + 1) * 24] for i in range(8)]
check("rest frame equals the still exactly", np.array_equal(frames[0], still))
lamp = np.zeros(still.shape[:2], bool)
lamp[9:15, 16:20] = True
outside = all(np.array_equal(f[~lamp], still[~lamp]) for f in frames)
check("no pixel outside the lamp changes on any frame", outside)
peak = max(int(np.abs(f[lamp].astype(int) - still[lamp].astype(int)).sum()) for f in frames)
check("the lamp visibly flares", peak > 0, f"peak change {peak}")
gates = json.loads((OUT / "anim" / "lantern-post.gates.json").read_text())
check("gates.json is written and agrees", json.dumps(gates).count('"pass": true') >= 1)

# 5. a weak flare fails
weak = json.loads((IN / "brief.json").read_text())
weak["animations"]["use"]["tracks"][0]["curve"] = [0, 0.02, 0.03, 0.02, 0, 0, 0, 0]
weak["noticeable"] = {"share": 0.5, "luma": 200}
(IN / "brief-weak.json").write_text(json.dumps(weak))
code, js, out = pxw("frames", "brief-weak.json", OUT / "anim-weak", "--root", ".")
w = (js or {}).get("animations", {}).get("use", {})
check("too-weak flare fails the noticeable gate and exits 1", code == 1 and w.get("noticeable") is False and w.get("pass") is False, f"exit {code}")

# 6. other tools
tile = Image.new("RGBA", (16, 16))
for y in range(16):
    for x in range(16):
        tile.putpixel((x, y), ((0, 135, 81) if x + (y % 4 == 0) < 8 else (0, 228, 54)) + (255,))
tile.save(IN / "grass.png")
code, js, out = pxw("tile", "grass.png", OUT / "grass-tile.png")
check("tile closes a hard wrap seam (seam ratio from > 5 to <= 1.5, no new colours)", code == 0 and js and js["seam_ratio_before"] > 5 and js["seam_ratio"] <= 1.5 and js["new_colours"] == 0, js and f"{js['seam_ratio_before']} -> {js['seam_ratio']}")
ember = {"%02x%02x%02x" % c: "%02x%02x%02x" % c for c in used}
ember["ffec27"] = "ff004d"  # swap maps every colour; only the glow changes
(IN / "ember.json").write_text(json.dumps(ember))
(IN / "ember-partial.json").write_text(json.dumps({"ffec27": "ff004d"}))
code, js, out = pxw("swap", OUT / "make" / "lantern-moth.png", OUT / "moth-ember.png", "--map", "ember.json")
swapped = rgba(OUT / "moth-ember.png") if (OUT / "moth-ember.png").exists() else None
check("swap recolours the lantern glow only", code == 0 and swapped is not None and not (np.all(swapped[..., :3] == (255, 236, 39), axis=2)).any() and (np.all(swapped[..., :3] == (255, 0, 77), axis=2)).any(), out[:160].replace("\n", " "))
code, js, out = pxw("swap", OUT / "make" / "lantern-moth.png", OUT / "moth-partial.png", "--map", "ember-partial.json")
check("swap with unmapped colours says ok: false and lists them", code == 1 and js and js["ok"] is False and len(js["unmapped"]) == len(used) - 1, f"unmapped {js and len(js['unmapped'])}")
code, js, out = pxw("palettes")
check("palettes lists pico-8", code == 0 and "pico-8" in out)
fdir = OUT / "anim" / "lantern-post-use-8f"
code, js, out = pxw("pack", OUT / "repacked.png", *sorted(fdir.glob("f*.png")))
check("pack rebuilds the same sheet from the frames", code == 0 and np.array_equal(rgba(OUT / "repacked.png"), sheet), out[:120])
batch = OUT / "batch" / "lantern-post"
batch.mkdir(parents=True)
shutil.copy(IN / "brief.json", batch / "brief.json")
shutil.copytree(OUT / "anim", batch / "out")
r = subprocess.run([sys.executable, str(PXW), "review", str(OUT / "batch"), "--print-page"], capture_output=True, text=True, timeout=60)
check("review --print-page lists the animation", r.returncode == 0 and "lantern-post" in r.stdout and "<html" in r.stdout.lower(), f"{len(r.stdout)} bytes")

# 7. determinism and usage errors
h1 = hashlib.sha256((OUT / "make" / "lantern-moth.png").read_bytes()).hexdigest()
pxw("make", "recipe.json", OUT / "make2", "--root", ".")
h2 = hashlib.sha256((OUT / "make2" / "lantern-moth.png").read_bytes()).hexdigest()
check("same recipe twice gives the same bytes", h1 == h2)
code, js, out = pxw("make")
check("usage error exits 2", code == 2)

print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)

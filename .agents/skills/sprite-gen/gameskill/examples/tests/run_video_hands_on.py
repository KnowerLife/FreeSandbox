"""Hands-on, no video model: the video path (video-frames -> video-loop -> video-cycle-align) on clips of an
original made-up creature drawn by make_walk_clip.py with a known cycle, then the aligned strip loaded in Godot 4.
Writes out/video_hands_on/ and ../screenshot-video.png."""
import json, os, shutil, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw
HERE = Path(__file__).resolve().parent            # .../examples/tests
SKILL = HERE.parents[2] / "upstream"              # the tool's source folder (run commands with cwd=SKILL)
OUT = HERE.parent / "out" / "video_hands_on"
GODOT = os.environ.get("GODOT", "/home/box/tools/godot47/Godot_v4.7.2-stable_linux.x86_64")
passed = failed = 0
def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok); failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)

def sg(*args):
    return subprocess.run([sys.executable, "-m", "sprite_gen.cli", *args], cwd=SKILL, capture_output=True, text=True, timeout=600)

def make_clip(path, *flags):
    subprocess.run([sys.executable, str(HERE / "make_walk_clip.py"), str(path), *flags], check=True, capture_output=True)

def load_json(p):
    return json.loads(Path(p).read_text())

if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir(parents=True)

# 1. Make clips
make_clip(OUT / "side.mp4", "--view", "side")
make_clip(OUT / "side2.mp4", "--view", "side", "--period", "18", "--frames", "72", "--phase", "0.4")
make_clip(OUT / "front.mp4", "--view", "front", "--phase", "0.3")
make_clip(OUT / "edge.mp4", "--view", "side", "--touch-edge", "--phase", "0.25")

# 2. video-frames for side, side2, front
for name in ("side", "side2", "front"):
    clip = OUT / f"{name}.mp4"
    # --spill full: the creature has no green of its own (what video-set's --spill auto picks from its canvas)
    r = sg("video-frames", "--clip", str(clip), "--out-dir", str(OUT / name / "frames"), "--spill", "full")
    rep = load_json(OUT / name / "frames" / "frames.report.json")
    check(f"video-frames keys the {name} clip",
          r.returncode == 0 and rep["status"] == "passed" and (OUT / name / "frames" / "keyed").is_dir(),
          f"{rep['frames']} frames at {rep['fps']} fps")
    if name == "side":
        check("the clip's own fps and frame count are recorded",
              rep["fps"] == 24.0 and rep["frames"] == 64)
        pngs = sorted((OUT / name / "frames" / "keyed").glob("*.png"))
        min_clear = 1.0
        green_total = 0
        for p in pngs:
            im = Image.open(p).convert("RGBA")
            px = list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())
            n = len(px)
            clear = sum(1 for (r_, g_, b_, a_) in px if a_ == 0)
            min_clear = min(min_clear, clear / n)
            green_total += sum(1 for (r_, g_, b_, a_) in px if a_ > 16 and g_ > 150 and r_ < 120 and b_ < 120)
        check("with --spill full, keyed frames are transparent around the creature with no green left",
              min_clear > 0.8 and green_total == 0,
              f"min clear share {min_clear:.3f}, green visible {green_total}")
        # the default --spill small leaves the 2 px slit of key between the legs opaque (H.264 4:2:0 chroma)
        sg("video-frames", "--clip", str(clip), "--out-dir", str(OUT / "side_small" / "frames"))
        small = 0
        for p in sorted((OUT / "side_small" / "frames" / "keyed").glob("*.png")):
            im = Image.open(p).convert("RGBA")
            small += sum(1 for (r_, g_, b_, a_) in (im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()) if a_ > 16 and g_ > 150 and r_ < 120 and b_ < 120)
        print(f"INFO default --spill small leaves {small} green visible pixels (the slit between the legs); --spill full leaves {green_total}", flush=True)

# 3. edge clip refused
r = sg("video-frames", "--clip", str(OUT / "edge.mp4"), "--out-dir", str(OUT / "edge" / "frames"))
rep = load_json(OUT / "edge" / "frames" / "frames.report.json")
err_lines = [ln for ln in r.stderr.splitlines() if ln.strip()]
last_err = err_lines[-1][:160] if err_lines else ""
check("a clip whose stride crosses the edge mid-walk is refused",
      r.returncode != 0 and rep["status"] == "refused", last_err)
check("a refused clip leaves keyed.refused/ and no keyed/",
      (OUT / "edge" / "frames" / "keyed.refused").is_dir() and not (OUT / "edge" / "frames" / "keyed").exists())

# 4. video-loop
for name, period in (("side", 16), ("side2", 18), ("front", 16)):
    r = sg("video-loop", "--frames-dir", str(OUT / name / "frames" / "keyed"),
           "--out-dir", str(OUT / name / "loop"), "--fps", "24", "--state", "walk",
           "--cycle", "auto", "--anchor", "motion-auto", "--facing", "right",
           "--name", f"{name}-walk")
    sj = load_json(OUT / name / "loop" / f"{name}-walk.strip.json")
    lr = load_json(OUT / name / "loop" / f"{name}-walk.loop.report.json")
    check(f"video-loop finds the true {period}-frame cycle of {name}",
          r.returncode == 0 and lr["status"] == "passed" and sj["frames"] == period and sj["loop"] is True,
          f"{sj['frames']} frames, {sj['cycle_seconds']} s, seam ratio {lr['resampled_seam_ratio']}")
    png = OUT / name / "loop" / f"{name}-walk.strip.png"
    gif = OUT / name / "loop" / f"{name}-walk.gif"
    webp = OUT / name / "loop" / f"{name}-walk.webp"
    ok = (Image.open(png).size == (sj["frames"] * sj["w"], sj["h"]) and gif.exists() and webp.exists()
          and Image.open(gif).n_frames == sj["frames"])
    check(f"{name} strip PNG, GIF and WebP agree with strip.json", ok)

# 5. video-cycle-align
setdir = OUT / "set"
setdir.mkdir(parents=True)
for name in ("side", "side2", "front"):
    shutil.copytree(OUT / name / "loop", setdir / name)
r = sg("video-cycle-align",
       "--loop-dir", str(setdir / "side"), "--loop-dir", str(setdir / "side2"), "--loop-dir", str(setdir / "front"),
       "--view", "side@right", "--view", "side@right", "--view", "front",
       "--between", "nearest", "--report", str(setdir / "align.json"))
al = load_json(setdir / "align.json")
rows = {row["name"]: row for row in al["loops"]}
side2_sj = load_json(setdir / "side2" / "side2-walk.strip.json")
check("video-cycle-align gives the set one cycle length (the median)",
      r.returncode == 0 and al["applied"] and al["length"] == 16
      and all(row["to"] == 16 for row in al["loops"]) and side2_sj["frames"] == 16,
      f"lengths {al['lengths']} -> {al['length']}")
check("both side loops now start as the same own foot lands",
      rows["side-walk"]["start_foot"] == rows["side2-walk"]["start_foot"] == al["start_foot"]
      and al["start_foot"] in ("left", "right")
      and rows["side-walk"]["turned_on"] == "stride" and rows["side2-walk"]["turned_on"] == "stride",
      f"foot {al['start_foot']}, turned_by {rows['side-walk'].get('turned_by')} / {rows['side2-walk'].get('turned_by')}")
check("the front loop, whose feet the view cannot tell apart, is named instead of guessed",
      rows["front-walk"]["start_foot"] is None and any("front-walk" in w for w in al["warnings"]))

# 6. --foot
r = sg("video-cycle-align",
       "--loop-dir", str(setdir / "side"), "--loop-dir", str(setdir / "side2"), "--loop-dir", str(setdir / "front"),
       "--view", "side@right", "--view", "side@right", "--view", "front",
       "--between", "nearest", "--foot", f"{setdir / 'front'}=left",
       "--report", str(setdir / "align2.json"))
al2 = load_json(setdir / "align2.json")
rows2 = {row["name"]: row for row in al2["loops"]}
check("--foot names the front loop's foot and records who said it",
      r.returncode == 0 and rows2["front-walk"]["start_foot_source"] == "given")

# 7. Godot import
sj_side = load_json(setdir / "side" / "side-walk.strip.json")
if Path(GODOT).exists():
    r = subprocess.run([GODOT, "--headless", "--script", str(HERE / "check_strip.gd"), "--",
                        str(setdir / "side" / "side-walk.strip.png"),
                        str(sj_side["frames"]), str(sj_side["w"]), str(sj_side["h"])],
                       capture_output=True, text=True, timeout=600)
    ok_line = next((ln for ln in r.stdout.splitlines() if ln.startswith("STRIP_OK")), "")
    check("Godot 4 cuts the aligned strip into SpriteFrames",
          r.returncode == 0 and "STRIP_OK" in r.stdout, ok_line)
else:
    check("Godot 4 cuts the aligned strip into SpriteFrames", False, "set GODOT")

# 8. Page image
W = 1280
BG = (24, 28, 36)
rows_spec = []
raw_side = sorted((OUT / "side" / "frames" / "raw").glob("*.png"))[:8]
rows_spec.append(("clip (side, raw frames 0-7)", "raw", raw_side))
for name in ("side", "side2", "front"):
    sj = load_json(setdir / name / f"{name}-walk.strip.json")
    foot = rows2.get(f"{name}-walk", {}).get("start_foot")
    label = f"{name}: {sj['frames']} frames after video-cycle-align, start foot {foot}"
    rows_spec.append((label, "strip", (name, sj)))
raw_edge = sorted((OUT / "edge" / "frames" / "raw").glob("*.png"))
rows_spec.append(("refused: stride crosses the right edge", "edge", raw_edge[5] if len(raw_edge) > 5 else None))

# compute heights
LABEL_H = 18
PAD = 10
row_heights = []
for label, kind, data in rows_spec:
    if kind == "raw":
        row_heights.append(LABEL_H + 140 + PAD)
    elif kind == "strip":
        name, sj = data
        row_heights.append(LABEL_H + int(round(sj["h"] * 70 / sj["w"])) + PAD)
    else:
        row_heights.append(LABEL_H + 140 + PAD)
H = sum(row_heights) + PAD
img = Image.new("RGB", (W, H), BG)
draw = ImageDraw.Draw(img)
y = PAD
for (label, kind, data), rh in zip(rows_spec, row_heights):
    draw.text((PAD, y), label, fill=(255, 255, 255))
    y += LABEL_H
    if kind == "raw":
        x = PAD
        for p in data:
            im = Image.open(p).convert("RGBA").resize((140, 140))
            img.paste(im, (x, y), im)
            x += 140 + 6
    elif kind == "strip":
        name, sj = data
        strip = Image.open(setdir / name / f"{name}-walk.strip.png").convert("RGBA")
        fw, fh = sj["w"], sj["h"]
        cell_w = 70
        scale = cell_w / fw
        cell_h = max(1, int(round(fh * scale)))
        x = PAD
        for i in range(sj["frames"]):
            cell = strip.crop((i * fw, 0, (i + 1) * fw, fh)).resize((cell_w, cell_h))
            # checkerboard
            for cy in range(0, cell_h, 20):
                for cx in range(0, cell_w, 20):
                    shade = (150, 150, 150) if ((cx // 20 + cy // 20) % 2 == 0) else (200, 200, 200)
                    draw.rectangle([x + cx, y + cy, x + min(cx + 19, cell_w - 1), y + min(cy + 19, cell_h - 1)], fill=shade)
            img.paste(cell, (x, y), cell)
            draw.line([(x, y + cell_h), (x + cell_w, y + cell_h)], fill=(80, 80, 80), width=1)
            x += cell_w + 4
    else:
        if data is not None:
            im = Image.open(data).convert("RGBA").resize((140, 140))
            img.paste(im, (PAD, y), im)
            draw.rectangle([PAD, y, PAD + 139, y + 139], outline=(255, 0, 0), width=3)
    y += rh - LABEL_H

img.save(HERE.parents[1] / "screenshot-video.png")

print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)

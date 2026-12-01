#!/usr/bin/env python3
"""GameSkill checks for pixel-blocks-motion (GameSkill's copy without the author's brand assets).

Assembles the skill as it ships (SKILL.md, scripts/, examples/, gameskill/) in a temp folder,
renders the upstream examples and GameSkill's Lantern Run with the skill's own render.mjs,
and checks the brand carve-outs. Needs node, ffmpeg, ffprobe, Python 3 with Pillow.
Prints PASS/FAIL lines and RESULT n/m. --shot PATH writes a probe still of Lantern Run there.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

EX = Path(__file__).resolve().parents[1]
ROOT = EX.parents[1]
shot_to = sys.argv[sys.argv.index("--shot") + 1] if "--shot" in sys.argv else None
results = []


def px(im):
    return im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok or not detail else f" -- {str(detail)[-400:]}"))


def sh(cmd, cwd):
    p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=300)
    return p.returncode, p.stdout + p.stderr


def probe(path, entries):
    rc, out = sh(["ffprobe", "-v", "error", "-show_entries", entries, "-of", "json", str(path)], ".")
    return json.loads(out) if rc == 0 else {}


TOMATO = {(0xE9, 0x41, 0x17), (0xE9, 0x54, 0x28), (0xD4, 0x31, 0x12), (0xB7, 0x28, 0x16), (0x9E, 0x27, 0x10),
          (0x55, 0x4E, 0x2F), (0x53, 0x32, 0x28), (0x1E, 0x1B, 0x19), (0xF1, 0xE2, 0xD5), (0xD4, 0xAF, 0x9D), (0xD6, 0x91, 0x66)}

with tempfile.TemporaryDirectory() as td:
    skill = Path(td) / "pixel-blocks-motion"
    if (ROOT / "SKILL.md").exists():
        shutil.copytree(ROOT, skill)
    else:  # GameSkill repo layout: onsite/<slug>/upstream + gameskill
        shutil.copytree(ROOT / "upstream", skill)
        shutil.copytree(ROOT / "gameskill", skill / "gameskill")
    ex = skill / "examples"
    render = ["node", "scripts/render.mjs"]

    # 1. carve-outs: nothing of the author's brand ships
    files = [p.relative_to(skill).as_posix() for p in skill.rglob("*") if p.is_file()]
    check("no chiptune-120bpm.mp3, no Hiragino glyph tables, no watermark in the skill folder",
          not any(f.endswith("chiptune-120bpm.mp3") and "lantern" not in f for f in files)
          and not any(re.match(r"examples/cjk-.*\.json$", f) for f in files)
          and not any("watermark" in f for f in files), files)
    pixel = (skill / "scripts/pixel.mjs").read_text()
    check("pixel.mjs has the lantern hero and no tomato sprite or TOMATO_INKS",
          "lantern: [" in pixel and "tomato" not in pixel.lower() and "TOMATO_INKS" not in pixel)
    text = "\n".join((skill / f).read_text() for f in files if f.endswith((".mjs", ".md", ".py")) and not f.startswith(("gameskill/", "upstream-support/"))
                     and f not in ("CHANGES.md", "ATTRIBUTION.md"))
    check("no file outside THIRD_PARTY notes names the tomato or 番茄 any more",
          "tomato" not in text.lower().replace("renoise-motion-skills-tomato", "") and "番茄" not in text)

    # 2. our replacements
    tables = {}
    for name, size, font in [("cjk-12", 12, "NotoSansCJK-Regular.ttc"), ("cjk-16", 16, "NotoSansCJK-Regular.ttc"), ("cjk-title", 16, "NotoSansCJK-Bold.ttc")]:
        tables[name] = json.loads((skill / "gameskill/glyphs" / f"{name}.json").read_text())
        t = tables[name]
        ok = t["font"] == font and t["size"] == size and all(
            len(g["rows"]) == size or not g["rows"] for g in t["glyphs"].values()) and all(
            any("#" in r for r in g["rows"]) for c, g in t["glyphs"].items() if not c.isspace())
        check(f"{name}: baked from {font}, {len(t['glyphs'])} glyphs, {size} rows each, none blank", ok, t["font"])
    clipped = [c for t in tables.values() for c, g in t["glyphs"].items() if g["rows"] and "#" in g["rows"][0] and "#" in g["rows"][-1]]  # ink on both edges = cut off
    bottom = sum(1 for t in tables.values() for g in t["glyphs"].values() if g["rows"] and "#" in g["rows"][-1])
    total = sum(1 for t in tables.values() for g in t["glyphs"].values() if g["rows"])
    check(f"glyphs are centred in the cell, not cut off (bottom row inked in {bottom}/{total})", not clipped and bottom < total * 0.3, clipped)
    used = set()
    for f in ["launch-intro.mjs", "data-story.mjs", "level-up.mjs"]:
        used |= set(re.findall(r"[\u3000-\u9fff\uff00-\uffef]", (ex / f).read_text().split("\n", 12)[-1]))
    have = set(tables["cjk-12"]["glyphs"]) | set(tables["cjk-16"]["glyphs"]) | set(tables["cjk-title"]["glyphs"])
    check("every CJK character the examples draw is in a GameSkill table", not (used - have), sorted(used - have))

    mp3 = skill / "gameskill/assets/lantern-chiptune-120bpm.mp3"
    d = float(probe(mp3, "format=duration").get("format", {}).get("duration", 0))
    check("GameSkill chiptune: 24 s mp3 (covers music.from 0, 8 and 16 plus an 8 s scene)", 23.9 < d < 24.2, d)
    wavs = []
    for i in (1, 2):
        rc, out = sh(["node", "gameskill/tools/make-chiptune.mjs", f"{td}/c{i}.wav"], skill)
        wavs.append(hashlib.sha256(Path(f"{td}/c{i}.wav").read_bytes()).hexdigest() if rc == 0 else out)
    check("make-chiptune.mjs regenerates the track deterministically", wavs[0] == wavs[1] and len(wavs[0]) == 64, wavs)
    rc, out = sh(["ffmpeg", "-hide_banner", "-i", f"{td}/c1.wav", "-af", "silencedetect=n=-45dB:d=0.3", "-f", "null", "-"], skill)
    check("the track has no silent gap longer than 0.3 s", "silence_start" not in out, out)

    # 3. the upstream examples render with the replacements
    for scene, frm in [("launch-intro", 0), ("data-story", 8), ("level-up", 16)]:
        out = Path(td) / f"{scene}.mp4"
        rc, log = sh(render + [f"examples/{scene}.mjs", "--out", str(out)], skill)
        info = probe(out, "stream=codec_type,width,height:format=duration")
        kinds = sorted(s["codec_type"] for s in info.get("streams", []))
        dur = float(info.get("format", {}).get("duration", 0))
        check(f"{scene}: renders an 8 s MP4 with video + mixed audio (music from {frm} s)",
              rc == 0 and kinds == ["audio", "video"] and 7.9 < dur < 8.3, log)
    rc, log = sh(render + ["examples/reel.mjs", "--out", f"{td}/reel.mp4"], skill)
    dur = float(probe(f"{td}/reel.mp4", "format=duration").get("format", {}).get("duration", 0))
    check("reel: launch intro + data story back to back, 16 s with continuous music", rc == 0 and 15.9 < dur < 16.3, log)

    stills = "0.25,1.6,3.0,4.2,6.05,7.9"
    qa = Path(td) / "qa-launch"
    rc, log = sh(render + ["examples/launch-intro.mjs", "--stills", stills, "--out", str(qa)], skill)
    colors = set()
    for p in qa.glob("still-*.png"):
        colors |= set(px(Image.open(p).convert("RGB")))
    check("launch-intro stills: no tomato colours anywhere, hero lemon present, under 40 colours (no AA)",
          rc == 0 and not (colors & TOMATO) and (0xFF, 0xE1, 0x4D) in colors and len(colors) < 40, (len(colors), colors & TOMATO))
    im = Image.open(qa / "still-0.25.png").convert("RGB")
    check("probe still at 0.25 s is not empty (INSERT COIN blink + grid boot) and scaled ×6 to 1920x1080",
          im.size == (1920, 1080) and len(set(px(im))) > 3, im.size)

    # 4. GameSkill's own example
    sc = "gameskill/examples/lantern-run.mjs"
    qa = Path(td) / "qa-run"
    rc, log = sh(render + [sc, "--stills", "0.2,2.2,3.0,4.6,6.05,7.9", "--out", str(qa)], skill)
    check("lantern-run: probe stills + contact sheet", rc == 0 and (qa / "sheet.png").exists(), log)
    a = Image.open(qa / "still-7.90.png").convert("RGB")
    rc2, _ = sh(render + [sc, "--stills", "7.9", "--out", f"{td}/qa-run2"], skill)
    check("lantern-run: the same still renders byte-identical twice (pure function of t)",
          (qa / "still-7.90.png").read_bytes() == Path(f"{td}/qa-run2/still-7.90.png").read_bytes())
    # last frame: PRESS START lit (white text in the middle band) and the full title on top
    mid = a.crop((0, 100 * 6, 1920, 116 * 6))
    top = a.crop((0, 30 * 6, 1920, 58 * 6))
    check("lantern-run last frame reads: PRESS START lit, full LANTERN RUN title, lantern on the floor",
          (0xF4, 0xF6, 0xFF) in set(px(mid)) and sum(1 for p in px(top) if p in {(0xFF, 0x3E, 0x9A), (0x33, 0xE1, 0xFF), (0xFF, 0xE1, 0x4D), (0x8C, 0xFF, 0x5A)}) > 20000
          and (0xFF, 0xE1, 0x4D) in set(px(a.crop((0, 140 * 6, 1920, 166 * 6)))))
    f = Image.open(qa / "still-6.05.png").convert("RGB")
    check("lantern-run flash at beat 12 inverts the frame (navy ground becomes light)",
          f.getpixel((5, 600)) != (0x0B, 0x10, 0x30) and a.getpixel((5, 600)) in {(0x0B, 0x10, 0x30), (0x15, 0x1D, 0x4F)}, (f.getpixel((5, 600)), a.getpixel((5, 600))))
    if shot_to:
        shutil.copy(qa / "sheet.png", shot_to)

    out = Path(td) / "lantern-run.mp4"
    rc, log = sh(render + [sc, "--out", str(out)], skill)
    info = probe(out, "stream=codec_type:format=duration")
    check("lantern-run: 8 s MP4 with GameSkill music + chip SFX",
          rc == 0 and sorted(s["codec_type"] for s in info.get("streams", [])) == ["audio", "video"], log)
    rc, out2 = sh(["ffmpeg", "-hide_banner", "-i", str(out), "-af", "ebur128", "-f", "null", "-"], skill)
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", out2)
    check("mix is normalised near -14 LUFS (within 2 LU)", m and abs(float(m[-1]) + 14) <= 2, m[-1:] if m else out2)
    rc, log = sh(render + [sc, "--out", f"{td}/lantern-run.gif", "--scale", "2"], skill)
    g = Image.open(f"{td}/lantern-run.gif") if rc == 0 else None
    check("lantern-run: silent GIF at ×2 (640x360), many frames", g is not None and g.size == (640, 360) and g.n_frames > 100, log)

    # 5. the glyph baker works with an openly licensed font
    font = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
    if os.path.exists(font):
        rc, log = sh(["python3", "scripts/bake-glyphs.py", "灯笼", "--size", "16", "--font", font, "--index", "2", "--out", f"{td}/t.json"], skill)
        t = json.loads(Path(f"{td}/t.json").read_text()) if rc == 0 else {}
        check("bake-glyphs.py bakes new characters from Noto Sans CJK", set(t.get("glyphs", {})) == {"灯", "笼"}, log)

passed = sum(results)
print(f"RESULT {passed}/{len(results)}")
sys.exit(0 if passed == len(results) else 1)

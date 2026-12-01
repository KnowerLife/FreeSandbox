#!/usr/bin/env python3
"""GameSkill checks for reanimate on the original Lantern Menu title screen.

The reference (ref.html) animates with CSS keyframes; clone.html rebuilds the motion with
the Web Animations API from a motion spec, and clone.html?bad=1 is a wrong first attempt
(linear easings, slower stagger). The skill's own scripts capture, inspect, fit easings and
compare them. Prints PASS/FAIL lines and RESULT n/m.

Env: REANIMATE_WORK (scratch folder for the scripts' dependencies, default /tmp/gs-reanimate).
Option: --sheet PATH copies the bad-clone compare sheet there (the page screenshot).
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

EX = Path(__file__).resolve().parents[1]
ROOT = EX.parents[1]  # the skill folder in the ZIP, or onsite/<slug> in the GameSkill repo
SKILL = ROOT if (ROOT / "SKILL.md").exists() else ROOT / "upstream"
MENU = EX / "lantern-menu"
WORK = Path(os.environ.get("REANIMATE_WORK", "/tmp/gs-reanimate"))
SCRIPTS = WORK / "scripts"
OUT = WORK / "runs"
sheet_to = sys.argv[sys.argv.index("--sheet") + 1] if "--sheet" in sys.argv else None

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok or not detail else f" -- {str(detail)[-400:]}"))


def run(*args, timeout=300):
    p = subprocess.run(["bun", str(SCRIPTS / args[0]), *map(str, args[1:])], capture_output=True, text=True,
                       timeout=timeout, cwd=WORK)
    return p.returncode, p.stdout + p.stderr


def load(path):
    return json.loads(Path(path).read_text())


def capture(page, out, *extra):
    return run("capture.ts", "--url", f"file://{MENU / page}", "--out", OUT / out, "--viewport", "480x320",
               "--selector", "#menu", "--clock", "virtual", "--duration", 2000, "--fps", 25,
               "--track", ".title, .b1, .b3, .glow", *extra)


def easing(track, selector, prop, *extra):
    rc, out = run("easing.ts", "--track", OUT / track / "track.json", "--selector", selector, "--prop", prop, *extra)
    try:
        return json.loads(out[out.index("{"):out.rindex("}") + 1])
    except ValueError:
        return {"error": out}


# setup: the skill's scripts, with their own pinned dependencies, in a scratch folder
if SCRIPTS.exists():
    for item in SCRIPTS.iterdir():
        if item.name != "node_modules":
            shutil.rmtree(item) if item.is_dir() else item.unlink()
WORK.mkdir(parents=True, exist_ok=True)
shutil.copytree(SKILL / "scripts", SCRIPTS, dirs_exist_ok=True)
shutil.rmtree(OUT, ignore_errors=True)
OUT.mkdir()
p = subprocess.run(["bash", str(SCRIPTS / "setup.sh")], capture_output=True, text=True, timeout=900)
check("setup.sh installs playwright, pixelmatch and a static ffmpeg and prints ready",
      p.returncode == 0 and "ready:" in p.stdout, p.stdout + p.stderr)

# 1. capture the reference
rc, out = capture("ref.html", "ref")
frames = load(OUT / "ref/frames.json") if (OUT / "ref/frames.json").exists() else {}
check("capture.ts (virtual clock) records 51 frames, video.mp4, inspect.json and track.json",
      rc == 0 and frames.get("count") == 51 and all((OUT / "ref" / f).exists() for f in ("video.mp4", "inspect.json", "track.json")),
      out)
anims = {a["name"] + ":" + a["target"]: a for a in load(OUT / "ref/inspect.json").get("animations", []) if "name" in a} if rc == 0 else {}
drop = anims.get("drop:div.title", {})
check("inspect.json gives the title's exact CSS timing: 700 ms, delay 200, cubic-bezier(0.34, 1.56, 0.64, 1)",
      drop.get("timing", {}).get("duration") == 700 and drop.get("timing", {}).get("delay") == 200
      and drop.get("keyframes", [{}])[0].get("easing") == "cubic-bezier(0.34, 1.56, 0.64, 1)", drop)
delays = sorted(a["timing"]["delay"] for k, a in anims.items() if k.startswith("rise:"))
check("inspect.json gives the button stagger: delays 700, 820, 940 ms", delays == [700, 820, 940], delays)

# 2. easing fits from the tracked positions alone
fit = easing("ref", ".title", "translateY")
top = (fit.get("bestFits") or [{}])[0]
check("easing.ts names the title's curve from pixels: easeOutBack, overshoot ~10%, ~700 ms",
      "easeOutBack" in top.get("name", "") and 5 < fit.get("overshootPct", 0) < 15 and abs(top.get("durationMs", 0) - 700) <= 40, fit)
fit = easing("ref", ".b3", "opacity")
check("easing.ts finds the third button's start at ~940 ms", abs(fit.get("delayMs", 0) - 940) <= 40, fit)

# 3. the good clone
rc, out = capture("clone.html", "clone")
rc2, out2 = run("compare.ts", "--ref", OUT / "ref/frames", "--clone", OUT / "clone/frames", "--out", OUT / "cmp-clone")
rep = load(OUT / "cmp-clone/report.json") if rc2 == 0 or (OUT / "cmp-clone/report.json").exists() else {}
check("WAAPI clone passes compare.ts: pixels and timing, mean mismatch 0, timing error 0 s",
      rep.get("pass") == {"pixels": True, "timing": True} and rep.get("meanMismatch") == 0
      and all(v == 0 for v in rep.get("motion", {}).get("timingError", {}).values()), out + out2)

# 4. the wrong first attempt
rc, out = capture("clone.html?bad=1", "bad")
rc2, out2 = run("compare.ts", "--ref", OUT / "ref/frames", "--clone", OUT / "bad/frames", "--out", OUT / "cmp-bad")
bad = load(OUT / "cmp-bad/report.json") if (OUT / "cmp-bad/report.json").exists() else {}
err = bad.get("motion", {}).get("timingError", {})
check("linear, slow-stagger attempt fails both: mismatch > 5%, end and peak late by more than 80 ms",
      bad.get("pass") == {"pixels": False, "timing": False} and bad.get("meanMismatch", 0) > 0.05
      and err.get("endS", 0) > 0.08 and err.get("peakS", 0) > 0.08, bad.get("pass"))
fit = easing("bad", ".title", "translateY", "--compare-track", OUT / "ref/track.json")
check("easing.ts on the wrong attempt reports linear with no overshoot, so the fix is the easing",
      (fit.get("bestFits") or [{}])[0].get("name") == "linear" and fit.get("overshootPct", 1) == 0, fit)

# 5. sheets
rc, out = run("sheet.ts", "filmstrip", "--frames", OUT / "ref/frames", "--out", OUT / "film")
check("sheet.ts filmstrip writes labelled sheets of the reference", rc == 0 and list((OUT / "film").glob("*.png")), out)
rc, out = run("sheet.ts", "compare", "--ref", OUT / "ref/frames", "--clone", OUT / "bad/frames", "--diff",
              OUT / "cmp-bad/diff", "--out", OUT / "sheets-bad", "--every", 3, "--offset", bad.get("offset", 0))
sheets = sorted((OUT / "sheets-bad").glob("compare-*.png"))
check("sheet.ts compare writes reference | clone | diff sheets for the failed attempt", rc == 0 and sheets, out)
if sheet_to and sheets:
    shutil.copy(sheets[0], sheet_to)

# 6. a video reference
rc, out = run("frames.ts", "--in", OUT / "ref/video.mp4", "--probe")
check("frames.ts --probe reads the recorded video: 480x320, about 2 s",
      rc == 0 and '"width": 480' in out and '"height": 320' in out and '"durationS": 2.0' in out, out)
rc, out = run("frames.ts", "--in", OUT / "ref/video.mp4", "--out", OUT / "vid", "--fps", 10, "--crop", "0,0,240,160")
vf = load(OUT / "vid/frames.json") if (OUT / "vid/frames.json").exists() else {}
from struct import unpack
size = unpack(">II", (OUT / "vid/0001.png").read_bytes()[16:24]) if (OUT / "vid/0001.png").exists() else None
check("frames.ts extracts 20 cropped frames (240x160) at 10 fps", vf.get("count") == 20 and size == (240, 160), out)

# 7. canvas with Math.random on the virtual clock
def embers(out, seed):
    return run("capture.ts", "--url", f"file://{MENU / 'embers.html'}", "--out", OUT / out, "--viewport", "320x200",
               "--selector", "#embers", "--clock", "virtual", "--seed", seed, "--trigger", "none",
               "--duration", 1000, "--fps", 20)

embers("emb1", 7); embers("emb2", 7); embers("emb3", 8)
titles = [load(OUT / f"emb{i}/inspect.json").get("title") for i in (1, 2, 3)]
check("--seed 7 gives the same Math.random sequence on two captures; --seed 8 a different one",
      titles[0] == titles[1] and titles[0] != titles[2] and titles[0].startswith("embers "), titles)
rc, out = run("compare.ts", "--ref", OUT / "emb1/frames", "--clone", OUT / "emb2/frames", "--out", OUT / "cmp-emb", "--no-diffs")
emb = load(OUT / "cmp-emb/report.json") if (OUT / "cmp-emb/report.json").exists() else {}
check("two virtual-clock captures of the random embers pass compare.ts with mean mismatch < 0.1%",
      emb.get("pass") == {"pixels": True, "timing": True} and emb.get("meanMismatch", 1) < 0.001, emb.get("meanMismatch"))

passed = sum(results)
print(f"RESULT {passed}/{len(results)}")
sys.exit(0 if passed == len(results) else 1)

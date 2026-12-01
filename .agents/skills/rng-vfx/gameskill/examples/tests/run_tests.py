"""rng-vfx checks on our own effect: the Lantern Moth strikes a lantern (three.js, stylized, heavy).
1. the skill's reference files and its on-screen scale numbers;
2. our page installs (three from npm) and exposes the window.fx API SKILL.md describes;
3. the effect has what SKILL.md asks for: fast arrival, a hold, long uneven dissipation,
   a world that reacts (bloom and light), determinism, a close camera;
4. the skill's own scripts/capture_strip.py renders the stills and the motion sheet.
Needs Node + npm, Python 3 with Pillow and Playwright (Chromium)."""
import json
import math
import re
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
EX = HERE.parent
SKILL = HERE.parents[2] / "upstream"
SRC = EX / "lantern-burst"
OUT = EX / "out"
PAGE = OUT / "lantern-burst"
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok)
    failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)


if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir()
shutil.copytree(SRC, PAGE)  # npm installs into out/, never into the shipped example

# 1. the skill itself
text = (SKILL / "SKILL.md").read_text()
refs = sorted(set(re.findall(r"`(references/[\w/.-]+\.md)`", text)))
missing = [r for r in refs if not (SKILL / r).exists()]
check("every references/*.md SKILL.md names ships", refs and not missing, f"{len(refs)} named, missing {missing}")
for eng in ("unity", "unreal", "threejs"):
    check(f"engine reference for {eng} ships", (SKILL / "references" / "engines" / f"{eng}.md").exists())
ppm = 1080 / (2 * 10 * math.tan(math.radians(20)))
check("SKILL.md's scale example holds: 1.8 m at 10 m, 40 deg, 1080p is about 270 px", abs(1.8 * ppm - 270) < 10, f"{1.8 * ppm:.0f} px")
check("and a 2 cm spark is about 3 px, a 2 m slash about 300 px", abs(0.02 * ppm - 3) < 0.5 and abs(2 * ppm - 300) < 10, f"{0.02 * ppm:.1f} px, {2 * ppm:.0f} px")
ours = 540 / (2 * 7 * math.tan(math.radians(22.5)))
src = (PAGE / "fx.js").read_text()
check("our brief's px-per-metre comment matches the formula", f"{ours:.0f} px per metre" in src, f"{ours:.0f}")

# 2. install and API
if not (PAGE / "node_modules" / "three").exists():
    r = subprocess.run(["npm", "install", "--no-audit", "--no-fund"], cwd=PAGE, capture_output=True, text=True, timeout=300)
    check("npm install three", r.returncode == 0, r.stderr[-200:])
ver = json.loads((PAGE / "node_modules" / "three" / "package.json").read_text())["version"]
check("three is the pinned 0.186.1", ver == "0.186.1", ver)
r = subprocess.run(["node", "--check", str(PAGE / "fx.js")], capture_output=True, text=True)
check("fx.js parses as a module", r.returncode == 0, r.stderr[-200:])
check("no Math.random in the effect (seeded only)", "Math.random" not in src)
r = subprocess.run([sys.executable, str(HERE / "probe.py"), str(PAGE)], capture_output=True, text=True, timeout=600)
try:
    pr = json.loads(r.stdout.strip().splitlines()[-1])
except (ValueError, IndexError):
    pr = {"errors": [r.stdout[-300:] + r.stderr[-300:]]}
(OUT / "probe.json").write_text(json.dumps(pr, indent=1))
check("page loads with no page or console errors", r.returncode == 0 and not pr.get("errors"), "; ".join(pr.get("errors", []))[:200])
api = pr.get("api", [])
check("window.fx has duration, contact, pause, play, seek, setCamera, setBloom",
      set(api) >= {"duration", "contact", "pause", "play", "seek", "setCamera", "setBloom"}, ",".join(api))

# 3. the effect
L = pr.get("luma", {})
if L:
    base = L["-2f"]
    check("fast arrival: contact frame is over twice as bright as 2 frames before", L["0f"] > 2 * base, f"{base} -> {L['0f']}")
    check("short strong hold: +2f still at least 90% of the contact brightness", L["+2f"] >= 0.9 * L["0f"], f"{L['0f']} -> {L['+2f']}")
    check("long dissipation: +15f still brighter than before contact", L["+15f"] > base * 1.2, f"{L['+15f']} vs {base}")
    check("uneven fade: the first 8 frames lose more than frames 15 to 30",
          (L["+2f"] - L["+8f"]) > (L["+15f"] - L["+30f"]), f"{L['+2f'] - L['+8f']:.1f} vs {L['+15f'] - L['+30f']:.1f}")
    check("it leaves: at 95% of the duration the frame is back near the start", L["95%"] < base * 1.5, f"{L['95%']} vs {base}")
else:
    check("luma timeline measured", False)
check("seek(t) renders the same frame twice (deterministic)", pr.get("deterministic") is True)
check("bloom on adds light (world reacts in the glow)", pr.get("bloom_off_luma") is not None and L and pr["bloom_off_luma"] < L["+2f"], f"off {pr.get('bloom_off_luma')} vs on {L.get('+2f') if L else None}")
check("close camera gives a different frame", pr.get("close_differs") is True)

# 4. the skill's capture script
r = subprocess.run([sys.executable, str(SKILL / "scripts" / "capture_strip.py"), str(PAGE), str(OUT / "review"), "--size", "640x360"],
                   capture_output=True, text=True, timeout=900)
check("capture_strip.py exits 0 with no page errors", r.returncode == 0 and "page error" not in r.stdout, (r.stdout + r.stderr).strip().splitlines()[-1][:160] if (r.stdout + r.stderr).strip() else "")
for f, n in (("gameplay.png", 10), ("close.png", 10)):
    p = OUT / "review" / f
    singles = sorted((OUT / "review").glob(f.replace(".png", "_*.png")))
    check(f"{f} sheet and its {n} single frames", p.exists() and len(singles) == n, f"{len(singles)} singles")
m = OUT / "review" / "motion_gameplay.png"
check("motion_gameplay.png: 37 consecutive frames (-6f..+30f) at 6 per row", m.exists() and Image.open(m).size == (320 * 6, 180 * 7), str(Image.open(m).size) if m.exists() else "missing")

print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)

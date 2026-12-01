"""diorama (sloemo01) checks on our own scene, Lantern Pond, built the way SKILL.md says:
copy the templates in (camera, palette, post, lighting, water, splash, people, poses, build, qa),
write only the scene, then prove it with the skill's own QA harness in headless Chrome.
1. our scene + the copied templates bundle with the template build.mjs (index.html + one offline page);
2. qa/shoot.mjs: 4 beats x 3 viewports, no console errors, real frames, palette-snapped colours;
3. two freezes at the same t give the same pixels (everything is a function of t);
4. qa/audit.mjs passes with our audit contract (slab, camera, render scale, two movers);
5. qa/frames.mjs: the lamplighter's walk and the moth's flight both read ok;
6. qa/sweep.mjs, qa/portrait.mjs and qa/strip.mjs + tile.py run clean;
7. the author's QA scripts as shipped (--use-angle=metal) get no WebGL on Linux; our patched copy does.
Needs Node 22, npm, python3 + Pillow and Chrome or Chromium (CHROME_PATH, default /usr/bin/google-chrome)."""
import json
import os
import re
import shutil
import socket
import subprocess
import time
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
EX = HERE.parent
SKILL = HERE.parents[2] / "upstream"
PATCHES = HERE.parents[2] / "patches.json"
P = EX / "out" / "lantern-pond"
CHROME = os.environ.get("CHROME_PATH") or shutil.which("google-chrome") or shutil.which("chromium") or "/usr/bin/google-chrome"
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok)
    failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail != "" else ""), flush=True)


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


PORT = free_port()
BASE = f"http://127.0.0.1:{PORT}/index.html"


def node(script, env=None, timeout=240):
    e = dict(os.environ, BASE_URL=BASE, CHROME_PATH=CHROME, **(env or {}))
    try:
        r = subprocess.run(["node", script], cwd=P, env=e, capture_output=True, text=True, timeout=timeout)
        return r.returncode, r.stdout + r.stderr
    except subprocess.TimeoutExpired:
        return -9, "timeout"


def colours(png, box=None):
    im = Image.open(png).convert("RGB")
    if box:
        im = im.crop(box)
    return len(set(im.get_flattened_data()))


md = (SKILL / "SKILL.md").read_text()
need = ["camera.js", "palette.js", "post.js", "build.mjs", "qa/shoot.mjs", "qa/audit.mjs", "qa/frames.mjs"]
check("SKILL.md names the copy-in templates and they ship", all((SKILL / "templates" / n).exists() for n in need) and "templates/" in md)

r = subprocess.run(["sh", str(HERE / "setup.sh"), str(SKILL)], cwd=EX, capture_output=True, text=True, timeout=600)
check("setup: templates copied in next to our scene, three/esbuild/playwright-core installed", r.returncode == 0 and (P / "node_modules" / "three").exists(), (r.stdout + r.stderr)[-200:])
ours = sorted(str(p.relative_to(P)) for p in (P / "src").rglob("*.js") if p.name in ("main.js", "config.js", "materials.js"))
check("only the scene is ours: main.js, config.js, materials.js", ours == ["src/config.js", "src/core/materials.js", "src/main.js"], ours)

r = subprocess.run(["node", "build.mjs"], cwd=P, capture_output=True, text=True, timeout=120)
page = P / "lantern-pond.html"
check("template build.mjs bundles our scene: dist/app.js, index.html, one offline page", r.returncode == 0 and (P / "dist/app.js").exists() and (P / "index.html").exists() and page.exists(), r.stdout.strip()[-120:])
html = page.read_text() if page.exists() else ""
check("the offline page needs no network (no http(s) script or import URLs)", html and not re.search(r"<script[^>]+src=\"https?:|from ['\"]https?:", html))
check("page title is our scene", "Lantern Pond" in (P / "index.html").read_text())

srv = subprocess.Popen(["python3", "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=P, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.0)
try:
    code, out = node("qa/shoot.mjs", {"SHOTS": "3.0:walk,6.4:reach,10.0:moth,9.95:fish"})
    shots = [P / "qa" / f"{v}-{b}.png" for v in ("wide", "ipad", "phone") for b in ("walk", "reach", "moth", "fish")]
    check("shoot.mjs: 4 beats x 3 viewports written", code == 0 and all(s.exists() for s in shots), out.strip()[-160:])
    check("shoot.mjs: no console or page errors at any viewport", out.count("no console errors") == 3, re.findall(r"\[\w+\][^\n]*", out))
    nc = [colours(s) for s in shots if s.exists()]
    check("frames are not blank (more than 12 colours each)", nc and min(nc) > 12, nc)
    check("palette snap holds: at most 64 colours plus paper white per frame", nc and max(nc) <= 65, max(nc) if nc else None)

    code, out = node("qa/shoot.mjs", {"SHOTS": "9.95:again", "QA_DIR": "qa/again"})
    a, b = P / "qa/wide-fish.png", P / "qa/again/wide-again.png"
    same = a.exists() and b.exists() and Image.open(a).tobytes() == Image.open(b).tobytes()
    check("deterministic: a second freeze at t=9.95 (mid-splash) gives identical pixels", code == 0 and same)

    code, out = node("qa/audit.mjs", {"LOOP": "14"})
    check("audit.mjs passes with our contract (slab, camera, render, 2 movers)", code == 0 and "audit passed" in out and '"movers":2' in out, out.strip()[-200:])

    for name, frm, to in (("lamplighter", "0.4", "5.8"), ("moth", "7.0", "13.4")):
        code, out = node("qa/frames.mjs", {"ENTITIES": f"({{{name}: window.__diorama.entities.{name}}})", "FROM": frm, "TO": to, "FPS": "12", "OUT": f"qa/frames-{name}"})
        row = re.search(rf"^{name}\s+.*$", out, re.M)
        check(f"frames.mjs: {name} {frm}-{to} s animates, stays in frame, no teleport (verdict ok)", code == 0 and row and row.group(0).rstrip().endswith("ok"), row.group(0) if row else out[-200:])

    code, out = node("qa/sweep.mjs", {"CAST": "Object.values(window.__diorama.entities).map((g) => ({ group: g }))", "FROM": "0", "TO": "14", "STEP": "0.5"})
    check("sweep.mjs: no jammed pair and no jump over 3 m across the 14 s loop", code == 0 and "no pair under" in out and "JUMP" not in out, out.strip()[-160:])

    code, out = node("qa/portrait.mjs", {"SHOTS": json.dumps([{"name": "lamplighter", "t": 6.6, "pos": [6.2, 2.2, 6.0], "tgt": [4.0, 1.1, 3.0]}])})
    check("portrait.mjs: close-up of the lamplighter reaching, no console errors", code == 0 and (P / "qa/p-lamplighter.png").exists() and "no console errors" in out)

    code, out = node("qa/strip.mjs", {"FROM": "0.5", "TO": "5.5", "N": "6", "OUT": "qa/strip-walk.png"})
    frames = sorted((P / "qa/frames").glob("f0*.png"))
    t = subprocess.run(["python3", "qa/tile.py", "qa/strip-walk.png", "--crop", "260,250,820,580", "--zoom", "2", *[str(f.relative_to(P)) for f in frames]], cwd=P, capture_output=True, text=True)
    check("strip.mjs + tile.py: six-frame walk strip", code == 0 and len(frames) == 6 and t.returncode == 0 and (P / "qa/strip-walk.png").exists(), (t.stdout + t.stderr)[-160:])

    # the author's bytes for one QA script, rebuilt from our disclosed patch
    orig = (P / "qa/shoot.mjs").read_text()
    for p in json.loads(PATCHES.read_text()):
        if p["file"] == "templates/qa/shoot.mjs":
            orig = orig.replace(p["replace"], p["find"])
    (P / "qa/shoot-as-shipped.mjs").write_text(orig)
    code, out = node("qa/shoot-as-shipped.mjs", {"SHOTS": "3.0:asshipped"}, timeout=120)
    check("the author's shoot.mjs (--use-angle=metal) gets no WebGL frame on Linux, which is why we patched it", "--use-angle=metal" in orig and (code != 0 or not (P / "qa/wide-asshipped.png").exists()), f"exit {code}")
finally:
    srv.terminate()
print(f"RESULT {passed}/{passed + failed}")
raise SystemExit(0 if failed == 0 else 1)

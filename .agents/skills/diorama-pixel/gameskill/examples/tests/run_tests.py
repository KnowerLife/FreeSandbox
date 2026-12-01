"""diorama-pixel checks on our own scene (lantern-corner.js, the Lantern Moth game), no AI model:
1. build.mjs writes one self-contained page; the same scene builds to the same bytes;
2. validate.mjs passes our scene and the author's three examples, and fails a scene that
   breaks the rules (Math.random, a URL) and a page whose kernel was edited;
3. look.mjs (headless Chromium, network blocked) passes all its checks and writes the images.
Needs Node 20+, npm, and Chrome or Chromium (CHROME_PATH, default /usr/bin/google-chrome)."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
EX = HERE.parent
SKILL = HERE.parents[2] / "upstream"
OUT = EX / "out"
passed = failed = 0


def check(name, ok, detail=""):
    global passed, failed
    passed += bool(ok)
    failed += not ok
    print(("PASS " if ok else "FAIL ") + name + (f": {detail}" if detail else ""), flush=True)


def run(cmd, cwd, timeout=300, env=None):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout, env=env)
    return r.returncode, r.stdout + r.stderr


if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir()
COPY = OUT / "diorama-pixel"
shutil.copytree(SKILL, COPY)
shutil.copy(EX / "lantern-corner.js", OUT / "lantern-corner.js")
code, out = run(["node", "--version"], OUT)
print("INFO node", out.strip())

# 1. build
code, out = run(["node", str(COPY / "scripts" / "build.mjs"), "lantern-corner.js"], OUT)
page = OUT / "pixel-lantern-corner.html"
check("build.mjs writes pixel-lantern-corner.html", code == 0 and page.exists(), out.strip()[:120])
html = page.read_text() if page.exists() else ""
check("the page is about 50 KB, as SKILL.md says", 30_000 < len(html.encode()) < 80_000, f"{len(html.encode())} bytes")
check("no http(s) URL and no external script or stylesheet in the page", not re.search(r"https?://", html) and not re.search(r"<script[^>]+src=|<link[^>]+href=", html))
h1 = hashlib.sha256(page.read_bytes()).hexdigest()
run(["node", str(COPY / "scripts" / "build.mjs"), "lantern-corner.js"], OUT)
check("the same scene builds to the same bytes", h1 == hashlib.sha256(page.read_bytes()).hexdigest())

# 2. validate
code, out = run(["node", str(COPY / "scripts" / "validate.mjs"), "lantern-corner.js", page.name], OUT)
oks = len(re.findall(r"^ok\s", out, re.M))
check("validate.mjs passes our scene and page", code == 0 and "FAIL" not in out and oks >= 18, f"{oks} ok lines")
for ex in sorted((COPY / "examples").glob("*.js")):
    shutil.copy(ex, OUT / ex.name)
    c1, o1 = run(["node", str(COPY / "scripts" / "build.mjs"), ex.name], OUT)
    name = re.search(r"name:\s*'([^']+)'", ex.read_text()).group(1)
    c2, o2 = run(["node", str(COPY / "scripts" / "validate.mjs"), ex.name, f"pixel-{name}.html"], OUT)
    check(f"author example {ex.name} builds and validates", c1 == 0 and c2 == 0 and "FAIL" not in o2)
bad = (EX / "lantern-corner.js").read_text().replace(
    "var t = c.t,", "var jitter = Math.random(); var t = c.t,").replace(
    "title: 'Lighting the lantern',", "title: 'Lighting the lantern', credit: 'https://example.com/lamp.png',")
(OUT / "bad.js").write_text(bad.replace("name: 'lantern-corner'", "name: 'bad'"))
code, out = run(["node", str(COPY / "scripts" / "validate.mjs"), "bad.js"], OUT)
fails = re.findall(r"^FAIL.*$", out, re.M)
check("validate.mjs rejects Math.random and a URL in a scene", code != 0 and any("clock" in f for f in fails) and any("URL" in f for f in fails), "; ".join(fails)[:200])
kernel = (COPY / "kit" / "pixel.js").read_text()
marker = kernel[2000:2040]
tampered = OUT / "pixel-tampered.html"
tampered.write_text(html.replace(marker, marker.replace(" ", "  ", 1), 1))
code, out = run(["node", str(COPY / "scripts" / "validate.mjs"), "lantern-corner.js", tampered.name], OUT)
check("validate.mjs rejects a page whose kernel was edited", code != 0 and re.search(r"^FAIL\s+\d+\s+kernel", out, re.M), (re.findall(r"^FAIL.*$", out, re.M) or [out[-120:]])[0][:160])

# 3. look
code, out = run(["npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund"], COPY)
check("npm ci --ignore-scripts installs playwright-core from the lockfile", code == 0, out.strip().splitlines()[-1][:120] if out.strip() else "")
env = dict(os.environ, CHROME_PATH=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"))
code, out = run(["node", str(COPY / "scripts" / "look.mjs"), "lantern-corner.js", "look"], OUT, timeout=600, env=env)
print(out.strip())
rep = OUT / "look" / "lantern-corner-look.json"
r = json.loads(rep.read_text()) if rep.exists() else {"checks": [], "images": []}
check("look.mjs exits 0", code == 0)
labels = {c["label"].split(":")[0]: c["pass"] for c in r["checks"]}
for k in ("fill", "motion", "seam", "pointer", "hover", "press", "reduced motion", "frame cost", "mobile", "no browser errors", "offline"):
    check(f"look check {k}", labels.get(k) is True)
check("look writes the still, four loop moments, hover, press and mobile", len([p for p in r["images"] if Path(p).exists()]) == 8, f"{len(r['images'])} images")
check("no network request and no browser error recorded", r.get("network") == [] and r.get("errors") == [])
print(f"RESULT {passed}/{passed + failed}")
sys.exit(1 if failed else 0)
